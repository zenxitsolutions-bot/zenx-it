import { Router } from 'express';
import { authenticate } from '../middleware/authenticate.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { blockIfMustChangePassword } from '../middleware/blockIfMustChangePassword.js';
import { assertPermission } from '../middleware/permissions.js';
import { validate } from '../middleware/validate.js';
import { billingConfigSchema, receiptSchema, automationSchema, accessSchema } from '../schemas/billing.schema.js';
import { readBilling, publicBilling, saveBillingConfig, recordPayment, auditBilling, billingOverview } from '../models/Billing.js';
import { saveAutomation } from '../services/billingService.js';
import { withAccountAccessTransaction } from '../models/AccessControl.js';
import { ApiError } from '../utils/ApiError.js';
import { z } from 'zod';

export const billingRouter = Router();
billingRouter.use(authenticate, blockIfMustChangePassword);
billingRouter.get('/overview', asyncHandler(async (req, res) => {
  if (!['admin', 'dietitian'].includes(req.user.role)) throw ApiError.forbidden();
  assertPermission(req, 'payments.view');
  res.json(await billingOverview(req.user));
}));
billingRouter.get('/me', asyncHandler(async (req, res) => {
  if (req.user.role !== 'client') throw ApiError.forbidden();
  res.json(publicBilling(await readBilling(req.user.id, req.user.companyId)));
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
    return readBilling(client.id, client.companyId, conn, true);
  });
}
billingRouter.get('/clients/:clientId', asyncHandler(async (req, res) => {
  res.json(await scoped(req, 'payments.view', async () => {}));
}));
billingRouter.put('/clients/:clientId', validate(billingConfigSchema), asyncHandler(async (req, res) => {
  res.json(await scoped(req, 'payments.manage', async (conn, client, current) => {
    if (req.body.totalMinor < (current.paidMinor ?? 0)) throw ApiError.badRequest('Total fee cannot be less than the amount paid');
    if (current.payments.length && current.currency !== req.body.currency) throw ApiError.badRequest('Currency cannot change after a receipt has been recorded');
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
billingRouter.post('/clients/:clientId/receipts', validate(receiptSchema), asyncHandler(async (req, res) => {
  res.status(201).json(await scoped(req, 'payments.manage', async (conn, client, current) => {
    if (!current.configured) throw ApiError.badRequest('Set up payments first');
    if (req.body.amountMinor > current.remainingMinor) throw ApiError.badRequest('Payment exceeds the remaining balance');
    await recordPayment(client.id, req.body, req.user.id, conn);
  }));
}));
billingRouter.post('/clients/:clientId/receipts/:receiptId/void', validate(z.object({ reason: z.string().trim().min(1).max(1000) }).strict()), asyncHandler(async (req, res) => {
  res.json(await scoped(req, 'payments.manage', async (conn, client, current) => {
    const receipt = current.payments.find((p) => p.id === req.params.receiptId);
    if (!receipt) throw ApiError.notFound();
    if (receipt.voidedAt) throw ApiError.conflict('Receipt is already voided');
    await conn.execute('UPDATE client_payments SET voided_at=UTC_TIMESTAMP(),void_reason=? WHERE id=?', [req.body.reason, receipt.id]);
    await auditBilling(client.id, req.user.id, 'void', { id: receipt.id, reason: req.body.reason }, conn);
  }));
}));
