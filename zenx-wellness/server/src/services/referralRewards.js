import { randomUUID } from 'node:crypto';
import { qualifiesForReferral } from './referralPolicy.js';

// Runs in the same transaction as the payment or client conversion. The referral row and
// unique (referral_id, client_id) credit key prevent duplicate rewards on retries.
export async function creditReferralRewards(clientId, companyId, actorId, conn) {
  const [rows] = await conn.query(`SELECT r.* FROM client_referrals r
    JOIN users f ON f.id=r.friend_id AND f.company_id=r.company_id AND f.role='client'
    JOIN users u ON u.id=r.referrer_id AND u.company_id=r.company_id AND u.role='client'
    WHERE r.friend_id=? AND r.company_id=? FOR UPDATE`, [clientId, companyId]);
  const r = rows[0];
  if (!r || r.approved_at) return false;
  const [payments] = await conn.query(`SELECT p.*,b.currency FROM client_payments p
    JOIN client_billing b ON b.client_id=p.client_id AND b.company_id=?
    WHERE p.client_id=? AND p.voided_at IS NULL ORDER BY p.created_at,p.id LIMIT 1 FOR UPDATE`, [companyId, clientId]);
  const payment = payments[0];
  if (!qualifiesForReferral(payment, payment?.currency, { currency: r.currency, minimumMinor: Number(r.minimum_minor) })) return false;
  for (const [recipientId, amount] of [[r.referrer_id, r.referrer_minor], [r.friend_id, r.friend_minor]]) {
    if (Number(amount) > 0) await conn.query(`INSERT INTO referral_credits (id,company_id,referral_id,client_id,currency,amount_minor)
      VALUES (?,?,?,?,?,?)`, [randomUUID(), companyId, r.id, recipientId, r.currency, amount]);
  }
  // Keep the existing completion columns for compatibility with earlier referral records.
  await conn.query('UPDATE client_referrals SET approved_at=UTC_TIMESTAMP(),approved_by=?,payment_id=? WHERE id=? AND company_id=?', [actorId, payment.id, r.id, companyId]);
  await conn.query('INSERT INTO billing_audit (id,client_id,actor_id,action,detail) VALUES (?,?,?,?,?)',
    [randomUUID(), clientId, actorId, 'referral_auto_reward', JSON.stringify({ referralId: r.id, paymentId: payment.id, referrerMinor: Number(r.referrer_minor), friendMinor: Number(r.friend_minor) })]);
  return true;
}

// Upgrade previously paid referrals without requiring a staff approval click. The lock order
// matches billing writes: company access-control row, client row, referral, then payment.
export async function backfillReferralRewards(conn, companyId) {
  if (!companyId) throw new Error('An explicit company is required to backfill referral rewards');
  const [pending] = await conn.query(`SELECT r.friend_id,r.company_id,p.recorded_by FROM client_referrals r
    JOIN client_payments p ON p.id=(SELECT id FROM client_payments WHERE client_id=r.friend_id AND voided_at IS NULL ORDER BY created_at,id LIMIT 1)
    WHERE r.company_id=? AND r.approved_at IS NULL AND r.friend_id IS NOT NULL`, [companyId]);
  let credited = 0;
  for (const r of pending) {
    await conn.beginTransaction();
    try {
      await conn.query('SELECT main_admin_user_id FROM company_access_control WHERE company_id=? FOR UPDATE', [r.company_id]);
      await conn.query('SELECT id FROM users WHERE id=? AND company_id=? FOR UPDATE', [r.friend_id, r.company_id]);
      if (await creditReferralRewards(r.friend_id, r.company_id, r.recorded_by, conn)) credited += 1;
      await conn.commit();
    } catch (error) { await conn.rollback(); throw error; }
  }
  return credited;
}
