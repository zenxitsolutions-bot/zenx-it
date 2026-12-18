import { clientPaymentOptions, onlinePaymentHistory, staffPaymentDefaults } from '../services/companyPayments.js';
import { reconcileOnlinePayment } from '../services/reconcileOnlinePayment.js';
import { Router } from 'express';
import { authenticate } from '../middleware/authenticate.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { blockIfMustChangePassword } from '../middleware/blockIfMustChangePassword.js';
import { assertPermission } from '../middleware/permissions.js';
import { validate } from '../middleware/validate.js';
import { billingConfigSchema, settlementSchema, automationSchema, accessSchema } from '../schemas/billing.schema.js';
import { redeemRewards, linkRewardUses, reversePaymentRewards, reverseStandaloneReward } from '../services/rewardRedemption.js';
import { referralBalances } from '../models/Referral.js';
import { readBilling, publicBilling, saveBillingConfig, recordPayment, auditBilling, billingOverview } from '../models/Billing.js';
import { saveAutomation } from '../services/billingService.js';
import { withAccountAccessTransaction } from '../models/AccessControl.js';
import { ApiError } from '../utils/ApiError.js';
import { z } from 'zod';
import { dateRangeQuerySchema } from '../schemas/dateRange.schema.js';

export const billingRouter = Router();
billingRouter.use(authenticate, blockIfMustChangePassword);
billingRouter.get('/overview', validate(dateRangeQuerySchema, 'query'), asyncHandler(async (req, res) => {
  if (!['admin', 'dietitian'].includes(req.user.role)) throw ApiError.forbidden();
  assertPermission(req, 'payments.view');
  res.json(await billingOverview(req.user, req.query));
}));
billingRouter.get('/me', asyncHandler(async (req, res) => {
  if (req.user.role !== 'client') throw ApiError.forbidden();
  const billing = publicBilling(await readBilling(req.user.id, req.user.companyId));
  res.json({ ...billing, companyPayments: await clientPaymentOptions(req.user.companyId, billing),
    onlinePayments: await onlinePaymentHistory(req.user.id, req.user.companyId), rewardBalances: await referralBalances(req.user) });
}));
// Lock the client row first, including the first setup: concurrent first writes and receipts
// are serialized. Ownership is checked again inside the transaction.
async function scoped(req, capability, operation) {
  if (!['admin', 'dietitian'].includes(req.user.role)) throw ApiError.forbidden();
  assertPermission(req, capability);
  return withAccountAccessTransaction(req.user.id, req.params.clientId, async ({ actor, target: client, conn }) => {
    req.user = actor;
    if (!['admin', 'dietitian'].includes(actor.role)) throw ApiError.forbidden();
    assertPermission(req, capability);
    if (!client || client.role !== 'client' || client.companyId !== req.user.companyId) throw ApiError.notFound();
    if (req.user.role === 'dietitian' && client.assignedDietitian !== req.user.id) throw ApiError.forbidden();
    const current = await readBilling(client.id, client.companyId, conn, true);
    await operation(conn, client, current);
    return { ...await readBilling(client.id, client.companyId, conn, true), onlinePayments: await onlinePaymentHistory(client.id, client.companyId, conn), companyPaymentDefaults: await staffPaymentDefaults(client.companyId, conn), rewardBalances: await referralBalances({ role: 'client', id: client.id, companyId: client.companyId }, conn) };
  });
}
billingRouter.get('/clients/:clientId', asyncHandler(async (req, res) => {
  res.json(await scoped(req, 'payments.view', async () => {}));
}));
billingRouter.put('/clients/:clientId', validate(billingConfigSchema), asyncHandler(async (req, res) => {
  res.json(await scoped(req, 'payments.manage', async (conn, client, current) => {
    if (req.body.totalMinor < (current.paidMinor ?? 0)) throw ApiError.badRequest('Total fee cannot be less than the amount paid');
    if ((current.payments.length || current.rewardUses?.some((r) => !r.reversedAt)) && current.currency !== req.body.currency) throw ApiError.badRequest('Currency cannot change after a receipt or reward use has been recorded');
    if (current.autoDeactivate && !req.body.dueDate) throw ApiError.badRequest('Automatic deactivation requires a due date');
    if (current.autoDeactivate && (current.dueDate !== req.body.dueDate || current.timezone !== req.body.timezone)) assertPermission(req, 'payments.automation');
    await saveBillingConfig(client.id, client.companyId, req.body, req.user.id, conn);
  }));
}));
billingRouter.patch('/clients/:clientId/automation', validate(automationSchema), asyncHandler(async (req, res) => {
  res.json(await scoped(req, 'payments.automation', async (conn, client, current) => {
    if (!current.configured || (req.body.autoDeactivate && !current.dueDate)) throw ApiError.badRequest('Save a fee and due date first');
    await saveAutomation(client.id, req.body, req.user.id, conn);
  }));
}));
billingRouter.patch('/clients/:clientId/access', validate(accessSchema), asyncHandler(async (req, res) => {
  res.json(await scoped(req, 'payments.access', async (conn, client, current) => {
    if (!current.configured) throw ApiError.badRequest('Set up payments first');
    await conn.execute('UPDATE client_billing SET access_override=?,override_until=?,override_reason=? WHERE client_id=?', [req.body.override, req.body.until, req.body.reason, client.id]);
    await auditBilling(client.id, req.user.id, 'access', req.body, conn);
  }));
}));
billingRouter.post('/clients/:clientId/online-reconcile', validate(z.object({ orderId: z.string().uuid() })), asyncHandler(async (req, res) => {
  res.json(await scoped(req, 'payments.manage', async (conn, client, current) => {
    await reconcileOnlinePayment({ conn, client, current, orderId: req.body.orderId, actorId: req.user.id });
  }));
}));
billingRouter.post('/clients/:clientId/receipts', validate(settlementSchema), asyncHandler(async (req, res) => {
  res.status(201).json(await scoped(req, 'payments.manage', async (conn, client, current) => {
    if (!current.configured) throw ApiError.badRequest('Set up payments first');
    if (req.body.amountMinor + req.body.rewardsMinor > current.remainingMinor) throw ApiError.badRequest('Money received plus rewards exceeds the remaining balance');
    const uses = await redeemRewards({ clientId: client.id, companyId: client.companyId, currency: current.currency,
      amountMinor: req.body.rewardsMinor, paidOn: req.body.paidOn, actorId: req.user.id }, conn);
    if (req.body.amountMinor > 0) {
      const paymentId = await recordPayment(client.id, req.body, req.user.id, conn);
      await linkRewardUses(uses, paymentId, conn);
    }
  }));
}));
billingRouter.post('/clients/:clientId/receipts/:receiptId/void', validate(z.object({ reason: z.string().trim().min(1).max(1000) }).strict()), asyncHandler(async (req, res) => {
  res.json(await scoped(req, 'payments.manage', async (conn, client, current) => {
    const receipt = current.payments.find((p) => p.id === req.params.receiptId);
    if (!receipt) throw ApiError.notFound();
    if (receipt.voidedAt) throw ApiError.conflict('Receipt is already voided');
    await conn.execute('UPDATE client_payments SET voided_at=UTC_TIMESTAMP(),void_reason=? WHERE id=?', [req.body.reason, receipt.id]);
    await auditBilling(client.id, req.user.id, 'void', { id: receipt.id, reason: req.body.reason }, conn);
    await reversePaymentRewards(client.id, client.companyId, receipt.id, req.user.id, req.body.reason, conn);
  }));
}));
billingRouter.post('/clients/:clientId/reward-uses/:useId/void', validate(z.object({ reason: z.string().trim().min(1).max(1000) }).strict()), asyncHandler(async (req, res) => {
  res.json(await scoped(req, 'payments.manage', async (conn, client) => {
    await reverseStandaloneReward(client.id, client.companyId, req.params.useId, req.user.id, req.body.reason, conn);
  }));
}));
