import { readBillingAccess, saveBillingConfig, recordPayment, auditBilling } from '../models/Billing.js';
import { ApiError } from '../utils/ApiError.js';
import { assertPermission } from '../middleware/permissions.js';

export async function createBillingSetup(req, client, setup, conn) {
  if (!setup) return;
  if (client.role !== 'client') throw ApiError.badRequest('Payments are only available for clients');
  assertPermission(req, 'payments.manage');
  if (setup.automation) assertPermission(req, 'payments.automation');
  await saveBillingConfig(client.id, client.companyId, setup.config, req.user.id, conn);
  if (setup.automation) await saveAutomation(client.id, setup.automation, req.user.id, conn);
  if (setup.initialPayment) await recordPayment(client.id, setup.initialPayment, req.user.id, conn);
}
export async function saveAutomation(clientId, values, actorId, conn) {
  await conn.execute('UPDATE client_billing SET auto_deactivate=?,grace_days=? WHERE client_id=?', [values.autoDeactivate, values.graceDays, clientId]);
  await auditBilling(clientId, actorId, 'automation', values, conn);
}
export async function withBillingFlag(user) {
  if (user.role !== 'client') return user;
  const billing = await readBillingAccess(user.id, user.companyId);
  return { ...user, billingRestricted: billing.restricted };
}
