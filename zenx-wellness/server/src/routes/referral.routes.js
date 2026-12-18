import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { authenticate } from '../middleware/authenticate.js';
import { blockIfMustChangePassword } from '../middleware/blockIfMustChangePassword.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { assertPermission } from '../middleware/permissions.js';
import { validate } from '../middleware/validate.js';
import { pool } from '../db/pool.js';
import { withAccountAccessTransaction } from '../models/AccessControl.js';
import { readBilling, auditBilling } from '../models/Billing.js';
import { referralSettings, referralCode, referralList, referralCredits, referralBalances } from '../models/Referral.js';
import { referralCreditAmount } from '../services/referralPolicy.js';
import { ApiError } from '../utils/ApiError.js';

const settingsSchema = z.object({ enabled: z.boolean(), currency: z.enum(['INR', 'USD', 'GBP', 'EUR', 'AUD', 'CAD']),
  referrerMinor: z.number().int().min(0).max(10000000), friendMinor: z.number().int().min(0).max(10000000),
  minimumMinor: z.number().int().min(1).max(100000000) });
export const referralRouter = Router();
referralRouter.use(authenticate, blockIfMustChangePassword);
function staff(req, permission) {
  if (!['admin', 'dietitian'].includes(req.user.role)) throw ApiError.forbidden();
  assertPermission(req, permission);
}
referralRouter.get('/', asyncHandler(async (req, res) => {
  if (req.user.role !== 'client') staff(req, 'referrals.view');
  const [settings, referrals, credits, balances] = await Promise.all([
    referralSettings(req.user.companyId), referralList(req.user), referralCredits(req.user), referralBalances(req.user),
  ]);
  res.json({ settings, referrals, credits, balances, ...(req.user.role === 'client' ? { code: await referralCode(req.user) } : {}) });
}));
referralRouter.put('/settings', validate(settingsSchema), asyncHandler(async (req, res) => {
  staff(req, 'referrals.manage');
  const companyId = req.user.companyId;
  await withAccountAccessTransaction(req.user.id, null, async ({ actor, conn }) => {
    // Apply the same persisted grant to either staff role, after the shared
    // account/permission lock. A stale session cannot follow a tenant move.
    if (actor.companyId !== companyId) throw ApiError.forbidden();
    staff({ user: actor }, 'referrals.manage');
    const s = req.body;
    await conn.query(`INSERT INTO referral_settings (company_id,enabled,currency,referrer_minor,friend_minor,minimum_minor,updated_by)
      VALUES (?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE enabled=VALUES(enabled),currency=VALUES(currency),
      referrer_minor=VALUES(referrer_minor),friend_minor=VALUES(friend_minor),minimum_minor=VALUES(minimum_minor),updated_by=VALUES(updated_by)`,
    [actor.companyId, s.enabled, s.currency, s.referrerMinor, s.friendMinor, s.minimumMinor, actor.id]);
  });
  res.json({ ok: true });
}));
referralRouter.post('/credits/:id/apply', asyncHandler(async (req, res) => {
  staff(req, 'referrals.manage');
  assertPermission(req, 'payments.manage');
  const [found] = await pool.query('SELECT client_id FROM referral_credits WHERE id=? AND company_id=?', [req.params.id, req.user.companyId]);
  if (!found[0]) throw ApiError.notFound();
  await withAccountAccessTransaction(req.user.id, found[0].client_id, async ({ actor, target, conn }) => {
    if (!['admin', 'dietitian'].includes(actor.role) || target.role !== 'client') throw ApiError.forbidden();
    assertPermission({ user: actor }, 'referrals.manage');
    assertPermission({ user: actor }, 'payments.manage');
    if (actor.role === 'dietitian' && target.assignedDietitian !== actor.id) throw ApiError.forbidden();
    const billing = await readBilling(target.id, actor.companyId, conn, true);
    const [rows] = await conn.query(`SELECT c.*,p.voided_at FROM referral_credits c JOIN client_referrals r ON r.id=c.referral_id
      JOIN client_payments p ON p.id=r.payment_id WHERE c.id=? AND c.company_id=? FOR UPDATE`, [req.params.id, actor.companyId]);
    const c = rows[0];
    if (!c || c.voided_at) throw ApiError.badRequest('The qualifying payment was voided. This credit needs administrator review.');
    if (!billing.configured || billing.currency !== c.currency) throw ApiError.badRequest('Set up a fee in the reward currency first');
    const amount = referralCreditAmount(Number(c.amount_minor)-Number(c.used_minor), billing.remainingMinor);
    if (!amount) throw ApiError.badRequest('No credit or unpaid balance remains');
    await conn.query('UPDATE referral_credits SET used_minor=used_minor+? WHERE id=?', [amount, c.id]);
    await conn.query('UPDATE client_billing SET total_minor=total_minor-? WHERE client_id=? AND company_id=?', [amount, target.id, actor.companyId]);
    await conn.query('INSERT INTO referral_credit_uses (id,credit_id,client_id,amount_minor,actor_id) VALUES (?,?,?,?,?)', [randomUUID(), c.id, target.id, amount, actor.id]);
    await auditBilling(target.id, actor.id, 'referral_credit', { creditId: c.id, amountMinor: amount, previousFeeMinor: billing.totalMinor, newFeeMinor: billing.totalMinor-amount }, conn);
  });
  res.json({ ok: true });
}));
