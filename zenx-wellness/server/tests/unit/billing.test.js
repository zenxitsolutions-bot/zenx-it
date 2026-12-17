import { test } from 'node:test';
import assert from 'node:assert/strict';
import { billingState } from '../../src/services/billingPolicy.js';
import { billingSetupSchema, billingConfigSchema } from '../../src/schemas/billing.schema.js';
import { publicBilling } from '../../src/models/Billing.js';
import { getEffectivePermissions } from '../../../shared/permissions.js';
const config = { totalMinor: 10000, dueDate: '2026-12-08', timezone: 'Asia/Kolkata', autoDeactivate: true, graceDays: 2 };
test('deadline uses the billing timezone and grants the whole due date and grace period', () => {
  assert.equal(billingState(config, [], new Date('2026-12-10T18:29:59Z')).restricted, false);
  assert.equal(billingState(config, [], new Date('2026-12-10T18:30:00Z')).restricted, true);
  assert.equal(billingState({ ...config, autoDeactivate: false }, [], new Date('2026-12-20')).restricted, false);
});
test('partial, paid and voided receipts determine balance and lock', () => {
  const now = new Date('2026-12-20');
  assert.equal(billingState(config, [{ amountMinor: 2500 }], now).status, 'Partially paid');
  assert.equal(billingState(config, [{ amountMinor: 10000 }], now).restricted, false);
  assert.equal(billingState(config, [{ amountMinor: 10000, voidedAt: now }], now).status, 'Pending');
});
test('manual active overrides stay active unpaid and expire at local midnight', () => {
  const overridden = { ...config, accessOverride: 'active', overrideUntil: '2026-12-20' };
  assert.equal(billingState(overridden, [], new Date('2026-12-20T18:29:59Z')).restricted, false);
  assert.equal(billingState(overridden, [], new Date('2026-12-20T18:30:00Z')).restricted, true);
  assert.equal(billingState({ ...overridden, overrideUntil: null }, [], new Date('2030-01-01')).restricted, false);
  assert.equal(billingState({ ...config, accessOverride: 'inactive' }, [{ amountMinor: 10000 }]).restricted, true);
});
test('reject invalid civil dates, non-HTTPS links, unsafe money and setup overpayment', () => {
  const valid = { totalMinor: 10000, dueDate: '2026-12-08' };
  assert.equal(billingConfigSchema.safeParse(valid).success, true);
  for (const patch of [{ dueDate: '2026-02-30' }, { dueDate: '2026-12-08garbage' }, { paymentLink: 'javascript:alert(1)' }, { paymentLink: 'https://user:password@example.com' }, { totalMinor: 1.5 }, { totalMinor: -1 }]) assert.equal(billingConfigSchema.safeParse({ ...valid, ...patch }).success, false);
  assert.equal(billingSetupSchema.safeParse({ config: valid, initialPayment: { amountMinor: 10001, method: 'UPI', paidOn: '2026-12-08' } }).success, false);
  assert.equal(billingSetupSchema.safeParse({ config: { totalMinor: 100 }, automation: { autoDeactivate: true, graceDays: 0 } }).success, false);
});
test('client response omits staff notes, references, override reasons and receipt notes', () => {
  const result = publicBilling({ configured: true, staffNote: 'secret', overrideReason: 'secret', payments: [{ id: 'one', note: 'secret', reference: 'secret', voidReason: 'secret' }] });
  assert.equal(JSON.stringify(result).includes('secret'), false);
});
test('dietitians have no billing permissions without an admin grant', () => {
  const defaults = getEffectivePermissions({ role: 'dietitian' });
  for (const key of ['payments.view', 'payments.manage', 'payments.automation', 'payments.access']) assert.equal(defaults[key], false);
});

test('discount breakdown must be valid and match the final fee; legacy bills still work', () => {
  assert.equal(billingConfigSchema.safeParse({ totalMinor: 8000, pricing: { baseMinor: 10000, discountMinor: 2000 } }).success, true);
  assert.equal(billingConfigSchema.safeParse({ totalMinor: 0, pricing: { baseMinor: 10000, discountMinor: 10000 } }).success, true);
  for (const patch of [{ totalMinor: 9000, pricing: { baseMinor: 10000, discountMinor: 2000 } }, { totalMinor: 0, pricing: { baseMinor: 100, discountMinor: 101 } }, { totalMinor: 100, pricing: { baseMinor: 100, discountMinor: -1 } }]) assert.equal(billingConfigSchema.safeParse(patch).success, false);
  assert.equal(billingConfigSchema.safeParse({ totalMinor: 10000 }).success, true);
  assert.equal(billingSetupSchema.safeParse({ config: { totalMinor: 8000, pricing: { baseMinor: 10000, discountMinor: 2000 } }, initialPayment: { amountMinor: 8001, method: 'UPI', paidOn: '2026-12-16' } }).success, false);
});
