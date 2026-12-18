import { test } from 'node:test';
import assert from 'node:assert/strict';
import { membershipPlanFormSchema, membershipPlanFormValues, membershipPlanPayload, membershipAmountLabel } from './membershipPlan.js';

test('membership amount zero is preserved as a free membership and legacy missing defaults remain unset', () => {
  const values = membershipPlanFormValues({ name: 'Starter', amount: 0, duration: '1 month', active: true });
  const parsed = membershipPlanFormSchema.parse(values);
  assert.equal(membershipPlanPayload(parsed).amount, 0);
  assert.equal(membershipPlanPayload(parsed).duration, '1 month');
  const legacy = membershipPlanFormValues({ name: 'Legacy', active: false });
  assert.equal(legacy.amount, '');
  assert.equal(legacy.duration, '');
  assert.equal(legacy.active, 'false');
  assert.equal(membershipAmountLabel(null), 'Amount not set');
  assert.match(membershipAmountLabel(0), /0\.00/);
});

test('membership form accepts two decimal money values and requires an amount and supported duration', () => {
  const values = { ...membershipPlanFormValues(), name: 'Quarterly care', amount: '3000.50', duration: '3 months' };
  assert.deepEqual(membershipPlanPayload(membershipPlanFormSchema.parse(values)), {
    name: 'Quarterly care', amount: 3000.5, duration: '3 months', description: undefined,
  });
  for (const amount of ['', '-1', '3.001', '10000000.01', 'Infinity']) assert.equal(membershipPlanFormSchema.safeParse({ ...values, amount }).success, false);
  assert.equal(membershipPlanFormSchema.safeParse({ ...values, duration: '' }).success, false);
  assert.equal(membershipPlanFormSchema.safeParse({ ...values, duration: '9 months' }).success, false);
});
