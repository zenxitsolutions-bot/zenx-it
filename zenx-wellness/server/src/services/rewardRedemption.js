import { randomUUID } from 'node:crypto';
import { ApiError } from '../utils/ApiError.js';

// Caller holds the same company/client locks as all other billing writes.
export async function redeemRewards({ clientId, companyId, currency, amountMinor, paidOn, actorId }, conn) {
  if (!amountMinor) return [];
  const [credits] = await conn.query(`SELECT c.* FROM referral_credits c
    JOIN client_referrals r ON r.id=c.referral_id AND r.company_id=c.company_id
    JOIN client_payments p ON p.id=r.payment_id AND p.voided_at IS NULL
    WHERE c.client_id=? AND c.company_id=? AND c.currency=? AND c.amount_minor>c.used_minor
    ORDER BY c.created_at,c.id FOR UPDATE`, [clientId, companyId, currency]);
  const available = credits.reduce((sum, c) => sum + Number(c.amount_minor)-Number(c.used_minor), 0);
  if (amountMinor > available) throw ApiError.badRequest('Rewards exceed the available balance in this currency. Refresh and try again.');
  let remaining = amountMinor;
  const uses = [];
  for (const c of credits) {
    if (!remaining) break;
    const amount = Math.min(remaining, Number(c.amount_minor)-Number(c.used_minor));
    const id = randomUUID();
    await conn.query('UPDATE referral_credits SET used_minor=used_minor+? WHERE id=? AND company_id=?', [amount, c.id, companyId]);
    await conn.query('INSERT INTO referral_credit_uses (id,credit_id,client_id,amount_minor,actor_id,paid_on) VALUES (?,?,?,?,?,?)', [id, c.id, clientId, amount, actorId, paidOn]);
    uses.push(id); remaining -= amount;
  }
  await conn.query('UPDATE client_billing SET total_minor=total_minor-? WHERE client_id=? AND company_id=?', [amountMinor, clientId, companyId]);
  await conn.query('INSERT INTO billing_audit (id,client_id,actor_id,action,detail) VALUES (?,?,?,?,?)', [randomUUID(), clientId, actorId, 'rewards_used', JSON.stringify({ amountMinor, currency, uses })]);
  return uses;
}

export async function linkRewardUses(uses, paymentId, conn) {
  for (const id of uses) await conn.query('UPDATE referral_credit_uses SET payment_id=? WHERE id=?', [paymentId, id]);
}

export async function reversePaymentRewards(clientId, companyId, paymentId, actorId, reason, conn) {
  const [uses] = await conn.query(`SELECT u.id,u.credit_id,u.amount_minor FROM referral_credit_uses u
    JOIN referral_credits c ON c.id=u.credit_id AND c.company_id=?
    WHERE u.client_id=? AND u.payment_id=? AND u.reversed_at IS NULL FOR UPDATE`, [companyId, clientId, paymentId]);
  await restoreRewardUses(uses, clientId, companyId, actorId, reason, conn);
}

export async function reverseStandaloneReward(clientId, companyId, useId, actorId, reason, conn) {
  const [uses] = await conn.query(`SELECT u.id,u.credit_id,u.amount_minor FROM referral_credit_uses u
    JOIN referral_credits c ON c.id=u.credit_id AND c.company_id=?
    WHERE u.id=? AND u.client_id=? AND u.payment_id IS NULL AND u.reversed_at IS NULL FOR UPDATE`, [companyId, useId, clientId]);
  if (!uses.length) throw ApiError.badRequest('Reward entry was already restored or belongs to a cash receipt. Void the linked receipt instead.');
  await restoreRewardUses(uses, clientId, companyId, actorId, reason, conn);
}

async function restoreRewardUses(uses, clientId, companyId, actorId, reason, conn) {
  let total = 0;
  for (const u of uses) {
    await conn.query('UPDATE referral_credits SET used_minor=used_minor-? WHERE id=? AND company_id=?', [u.amount_minor, u.credit_id, companyId]);
    await conn.query('UPDATE referral_credit_uses SET reversed_at=UTC_TIMESTAMP(),reverse_reason=? WHERE id=?', [reason, u.id]);
    total += Number(u.amount_minor);
  }
  if (total) {
    await conn.query('UPDATE client_billing SET total_minor=total_minor+? WHERE client_id=? AND company_id=?', [total, clientId, companyId]);
    await conn.query('INSERT INTO billing_audit (id,client_id,actor_id,action,detail) VALUES (?,?,?,?,?)', [randomUUID(), clientId, actorId, 'rewards_restored', JSON.stringify({ uses: uses.map((u) => u.id), amountMinor: total, reason })]);
  }
}
