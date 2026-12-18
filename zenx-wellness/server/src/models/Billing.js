import { randomUUID } from 'node:crypto';
import { pool } from '../db/pool.js';
import { billingState, localBillingDay } from '../services/billingPolicy.js';
import { creditReferralRewards } from '../services/referralRewards.js';

export async function readBilling(clientId, companyId, conn = pool, lock = false) {
  const [rows] = await conn.execute(`SELECT * FROM client_billing WHERE client_id=? AND company_id=?${lock ? ' FOR UPDATE' : ''}`, [clientId, companyId]);
  if (!rows.length) return { configured: false, restricted: false, payments: [] };
  const r = rows[0];
  const pricing = typeof r.pricing_details === 'string' ? JSON.parse(r.pricing_details) : r.pricing_details;
  const config = { pricing: pricing ?? null, totalMinor: Number(r.total_minor), currency: r.currency, dueDate: r.due_date, timezone: r.timezone,
    paymentLink: r.payment_link, staffNote: r.staff_note, clientNote: r.client_note,
    autoDeactivate: Boolean(r.auto_deactivate), graceDays: r.grace_days, accessOverride: r.access_override,
    overrideUntil: r.override_until, overrideReason: r.override_reason };
  const [receipts] = await conn.execute(`SELECT * FROM client_payments WHERE client_id=? ORDER BY paid_on DESC, created_at DESC${lock ? ' FOR UPDATE' : ''}`, [clientId]);
  const payments = receipts.map((p) => ({ id: p.id, amountMinor: Number(p.amount_minor), method: p.method, paidOn: p.paid_on,
    reference: p.reference, note: p.note, voidedAt: p.voided_at, voidReason: p.void_reason }));
  const [uses] = await conn.query(`SELECT u.*,c.currency,DATE_FORMAT(u.created_at,'%Y-%m-%d') AS created_day FROM referral_credit_uses u
    JOIN referral_credits c ON c.id=u.credit_id AND c.company_id=? WHERE u.client_id=? ORDER BY u.created_at DESC,u.id DESC`, [companyId, clientId]);
  const rewardUses = uses.map((u) => ({ id: u.id, amountMinor: Number(u.amount_minor), currency: u.currency,
    paidOn: u.paid_on || u.created_day, paymentId: u.payment_id, reversedAt: u.reversed_at }));
  return { ...config, payments, rewardUses, ...billingState(config, payments) };
}
export async function saveBillingConfig(clientId, companyId, config, actorId, conn) {
  await conn.execute(`INSERT INTO client_billing (client_id,company_id,total_minor,currency,due_date,timezone,payment_link,staff_note,client_note,pricing_details)
    VALUES (?,?,?,?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE total_minor=VALUES(total_minor),currency=VALUES(currency),due_date=VALUES(due_date),timezone=VALUES(timezone),payment_link=VALUES(payment_link),staff_note=VALUES(staff_note),client_note=VALUES(client_note),pricing_details=VALUES(pricing_details)`,
  [clientId, companyId, config.totalMinor, config.currency, config.dueDate, config.timezone, config.paymentLink, config.staffNote, config.clientNote, config.pricing ? JSON.stringify(config.pricing) : null]);
  await auditBilling(clientId, actorId, 'config', config, conn);
}
export async function recordPayment(clientId, payment, actorId, conn) {
  const id = randomUUID();
  await conn.execute('INSERT INTO client_payments (id,client_id,amount_minor,method,paid_on,reference,note,recorded_by) VALUES (?,?,?,?,?,?,?,?)',
    [id, clientId, payment.amountMinor, payment.method, payment.paidOn, payment.reference, payment.note, actorId]);
  await auditBilling(clientId, actorId, 'receipt', { id, ...payment }, conn);
  const [clients] = await conn.query("SELECT company_id FROM users WHERE id=? AND role='client'", [clientId]);
  if (clients[0]) await creditReferralRewards(clientId, clients[0].company_id, actorId, conn);
  return id;
}
export async function auditBilling(clientId, actorId, action, detail, conn) {
  await conn.execute('INSERT INTO billing_audit (id,client_id,actor_id,action,detail) VALUES (?,?,?,?,?)', [randomUUID(), clientId, actorId, action, JSON.stringify(detail)]);
}
export function publicBilling(billing) {
  if (!billing.configured) return { configured: false, restricted: false, payments: [] };
  const { totalMinor, pricing, currency, dueDate, timezone, clientNote, paymentLink, paidMinor, remainingMinor, status, overdue, restricted, payments, rewardUses } = billing;
  return { configured: true, totalMinor, pricing, currency, dueDate, timezone, clientNote, paymentLink, paidMinor, remainingMinor, status, overdue, restricted, rewardUses,
    payments: payments.map(({ id, amountMinor, method, paidOn, voidedAt }) => ({ id, amountMinor, method, paidOn, voidedAt })) };
}

// Every authenticated request checks access; aggregate receipts rather than loading history.
export async function readBillingAccess(clientId, companyId) {
  const [rows] = await pool.execute(`SELECT b.total_minor,b.due_date,b.timezone,b.auto_deactivate,b.grace_days,b.access_override,b.override_until,
    COALESCE((SELECT SUM(p.amount_minor) FROM client_payments p WHERE p.client_id=b.client_id AND p.voided_at IS NULL),0) AS paid_minor
    FROM client_billing b WHERE b.client_id=? AND b.company_id=?`, [clientId, companyId]);
  if (!rows.length) return { restricted: false };
  const r = rows[0];
  return billingState({ totalMinor: Number(r.total_minor), dueDate: r.due_date, timezone: r.timezone,
    autoDeactivate: Boolean(r.auto_deactivate), graceDays: r.grace_days, accessOverride: r.access_override, overrideUntil: r.override_until }, [{ amountMinor: Number(r.paid_minor) }]);
}

export async function billingOverview(user, { from, to } = {}) {
  const scope = user.role === 'dietitian' ? ' AND u.assigned_dietitian_id=?' : '';
  const params = [user.companyId, ...(user.role === 'dietitian' ? [user.id] : [])];
  const dueRange = `${from ? ' AND b.due_date>=?' : ''}${to ? ' AND b.due_date<=?' : ''}`;
  const paidRange = `${from ? ' AND p.paid_on>=?' : ''}${to ? ' AND p.paid_on<=?' : ''}`;
  const rangeParams = [...params, ...(from ? [from] : []), ...(to ? [to] : [])];
  const [rows] = await pool.execute(`SELECT u.id,u.name,b.*,
    COALESCE((SELECT SUM(p.amount_minor) FROM client_payments p WHERE p.client_id=u.id AND p.voided_at IS NULL),0) AS paid_minor
    FROM users u LEFT JOIN client_billing b ON b.client_id=u.id AND b.company_id=u.company_id
    WHERE u.role='client' AND u.company_id=?${scope}${dueRange} ORDER BY u.name,u.id`, rangeParams);
  const clients = rows.map((r) => {
    if (!r.client_id) return { id: r.id, name: r.name, configured: false };
    const config = { totalMinor: Number(r.total_minor), dueDate: r.due_date, timezone: r.timezone, autoDeactivate: Boolean(r.auto_deactivate), graceDays: r.grace_days, accessOverride: r.access_override, overrideUntil: r.override_until };
    const state = billingState(config, [{ amountMinor: Number(r.paid_minor) }]);
    return { id: r.id, name: r.name, currency: r.currency, ...config, ...state,
      pastDue: state.remainingMinor > 0 && Boolean(r.due_date) && localBillingDay(r.timezone) > r.due_date };
  });
  const [history] = await pool.execute(`SELECT p.id,p.client_id,u.name,p.amount_minor,p.method,p.paid_on,p.voided_at,b.currency
    FROM client_payments p JOIN users u ON u.id=p.client_id JOIN client_billing b ON b.client_id=u.id AND b.company_id=u.company_id
    WHERE u.role='client' AND u.company_id=?${scope}${paidRange} ORDER BY p.paid_on DESC,p.created_at DESC,p.id DESC LIMIT 500`, rangeParams);
  const [totals] = await pool.execute(`SELECT p.client_id,u.name,b.currency,SUM(p.amount_minor) AS paid_minor
    FROM client_payments p JOIN users u ON u.id=p.client_id JOIN client_billing b ON b.client_id=u.id AND b.company_id=u.company_id
    WHERE u.role='client' AND u.company_id=?${scope}${paidRange} AND p.voided_at IS NULL
    GROUP BY p.client_id,u.name,b.currency`,rangeParams);
  return { clients, collectionTotals:totals.map((r) => ({clientId:r.client_id,name:r.name,currency:r.currency,paidMinor:Number(r.paid_minor)})),
    history: history.map((r) => ({ id: r.id, clientId: r.client_id, name: r.name, amountMinor: Number(r.amount_minor), currency: r.currency, method: r.method, paidOn: r.paid_on, voided: Boolean(r.voided_at) })), historyLimit: 500 };
}
