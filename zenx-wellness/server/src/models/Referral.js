import { randomBytes, randomUUID } from 'node:crypto';
import { pool } from '../db/pool.js';
import { ApiError } from '../utils/ApiError.js';
import { assertReferralIdentity, qualifiesForReferral } from '../services/referralPolicy.js';
import { creditReferralRewards } from '../services/referralRewards.js';

export async function referralSettings(companyId, conn = pool) {
  const [rows] = await conn.query('SELECT * FROM referral_settings WHERE company_id=?', [companyId]);
  const r = rows[0];
  return { enabled: Boolean(r?.enabled), currency: r?.currency || 'INR',
    referrerMinor: Number(r?.referrer_minor || 0), friendMinor: Number(r?.friend_minor || 0),
    minimumMinor: Number(r?.minimum_minor || 100) };
}

export async function referralCode(user) {
  await pool.query('INSERT IGNORE INTO referral_codes (client_id,company_id,code) VALUES (?,?,?)',
    [user.id, user.companyId, randomBytes(9).toString('hex').toUpperCase()]);
  const [rows] = await pool.query('SELECT code FROM referral_codes WHERE client_id=? AND company_id=?', [user.id, user.companyId]);
  if (!rows[0]) throw new Error('Unable to create referral code');
  return rows[0].code;
}

export async function captureReferral(enquiry, code, conn) {
  if (!code) return;
  const settings = await referralSettings(enquiry.companyId, conn);
  if (!settings.enabled) throw ApiError.badRequest('This clinic is not accepting referral codes right now');
  const [rows] = await conn.query(`SELECT u.* FROM referral_codes c JOIN users u ON u.id=c.client_id AND u.company_id=c.company_id
    WHERE c.company_id=? AND c.code=? AND u.role='client' AND u.account_status='active'`, [enquiry.companyId, code]);
  const referrer = rows[0];
  if (!referrer) throw ApiError.badRequest('Referral code is invalid for this clinic');
  assertReferralIdentity(referrer, enquiry);
  const [existing] = await conn.query('SELECT id FROM users WHERE LOWER(email)=LOWER(?)', [enquiry.email]);
  if (existing.length) throw ApiError.badRequest('Referral codes are for new clients only');
  try {
    await conn.query(`INSERT INTO client_referrals
      (id,company_id,referrer_id,enquiry_id,friend_email,currency,referrer_minor,friend_minor,minimum_minor)
      VALUES (?,?,?,?,?,?,?,?,?)`, [randomUUID(), enquiry.companyId, referrer.id, enquiry.id, enquiry.email.trim().toLowerCase(),
      settings.currency, settings.referrerMinor, settings.friendMinor, settings.minimumMinor]);
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') throw ApiError.conflict('A referral already exists for this email. Please contact the clinic.');
    throw error;
  }
}

export async function convertReferral(enquiryId, client, conn) {
  const [rows] = await conn.query(`SELECT r.*,u.email,u.phone FROM client_referrals r JOIN users u ON u.id=r.referrer_id
    AND u.company_id=r.company_id WHERE r.enquiry_id=? AND r.company_id=? FOR UPDATE`, [enquiryId, client.companyId]);
  if (!rows[0]) return;
  assertReferralIdentity({ id: rows[0].referrer_id, email: rows[0].email, phone: rows[0].phone }, client);
  await conn.query('UPDATE client_referrals SET friend_id=? WHERE id=?', [client.id, rows[0].id]);
  await creditReferralRewards(client.id, client.companyId, client.id, conn);
}

export async function referralList(user) {
  const client = user.role === 'client';
  const scope = client ? ' AND r.referrer_id=?' : user.role === 'dietitian' ? ' AND f.assigned_dietitian_id=?' : '';
  const [rows] = await pool.query(`SELECT r.*,e.name AS friend_name,u.name AS referrer_name,b.currency AS billing_currency,
    p.amount_minor,p.voided_at,p.id AS first_payment_id
    FROM client_referrals r JOIN users u ON u.id=r.referrer_id AND u.company_id=r.company_id
    LEFT JOIN enquiries e ON e.id=r.enquiry_id AND e.company_id=r.company_id
    LEFT JOIN users f ON f.id=r.friend_id AND f.company_id=r.company_id
    LEFT JOIN client_billing b ON b.client_id=f.id AND b.company_id=r.company_id
    LEFT JOIN client_payments p ON p.id=(SELECT id FROM client_payments WHERE client_id=f.id AND voided_at IS NULL ORDER BY created_at,id LIMIT 1)
    WHERE r.company_id=?${scope} ORDER BY r.created_at DESC LIMIT 200`, [user.companyId, ...(scope ? [user.id] : [])]);
  return rows.map((r) => {
    const eligible = qualifiesForReferral(r.first_payment_id ? r : null, r.billing_currency, { currency: r.currency, minimumMinor: Number(r.minimum_minor) });
    const common = { id: r.id, createdAt: r.created_at, currency: r.currency,
      status: r.approved_at ? 'Rewards added' : r.friend_id ? 'Awaiting qualifying payment' : 'Enquiry received' };
    if (client) return common;
    return { ...common, referrerName: r.referrer_name, friendName: r.friend_name || 'Deleted enquiry', friendId: r.friend_id,
      referrerMinor: Number(r.referrer_minor), friendMinor: Number(r.friend_minor), eligible };
  });
}

// Aggregate the full ledger so balances never lose older rewards when history is limited.
export async function referralBalances(user, conn = pool) {
  const client = user.role === 'client';
  const scope = client ? ' AND c.client_id=?' : user.role === 'dietitian' ? ' AND u.assigned_dietitian_id=?' : '';
  const [rows] = await conn.query(`SELECT c.client_id,c.currency,u.name,SUM(c.amount_minor) AS earned_minor,
    SUM(c.used_minor) AS used_minor,
    SUM(CASE WHEN p.voided_at IS NULL THEN c.amount_minor-c.used_minor ELSE 0 END) AS available_minor,
    SUM(CASE WHEN p.voided_at IS NOT NULL THEN c.amount_minor-c.used_minor ELSE 0 END) AS held_minor
    FROM referral_credits c JOIN users u ON u.id=c.client_id AND u.company_id=c.company_id
    JOIN client_referrals r ON r.id=c.referral_id AND r.company_id=c.company_id
    JOIN client_payments p ON p.id=r.payment_id
    WHERE c.company_id=?${scope} GROUP BY c.client_id,c.currency,u.name ORDER BY u.name,c.currency`,
  [user.companyId, ...(scope ? [user.id] : [])]);
  return rows.map((r) => ({ clientId: r.client_id, ...(client ? {} : { name: r.name }), currency: r.currency,
    earnedMinor: Number(r.earned_minor), usedMinor: Number(r.used_minor), availableMinor: Number(r.available_minor), heldMinor: Number(r.held_minor) }));
}

export async function referralCredits(user) {
  const client = user.role === 'client';
  const scope = client ? ' AND c.client_id=?' : user.role === 'dietitian' ? ' AND u.assigned_dietitian_id=?' : '';
  const [rows] = await pool.query(`SELECT c.*,u.name,p.voided_at FROM referral_credits c JOIN users u ON u.id=c.client_id AND u.company_id=c.company_id
    JOIN client_referrals r ON r.id=c.referral_id AND r.company_id=c.company_id
    JOIN client_payments p ON p.id=r.payment_id
    WHERE c.company_id=?${scope} ORDER BY c.created_at DESC LIMIT 500`, [user.companyId, ...(scope ? [user.id] : [])]);
  return rows.map((r) => ({ id: r.id, clientId: r.client_id, ...(client ? {} : { name: r.name }), currency: r.currency,
    amountMinor: Number(r.amount_minor), usedMinor: Number(r.used_minor), onHold: Boolean(r.voided_at),
    availableMinor: r.voided_at ? 0 : Number(r.amount_minor)-Number(r.used_minor), createdAt: r.created_at }));
}
