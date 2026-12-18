import { test } from 'node:test';
import assert from 'node:assert/strict';
import { membershipSelectionDefaults } from './membershipDefaults.js';
import { calculateFeePricing } from './billingPricing.js';

test('membership selection copies duration and fee into editable client payment fields', () => {
  const plan = { _id: 'membership-1', duration: '3 months', amount: 3000.5 };
  const defaults = membershipSelectionDefaults(plan, true);
  assert.deepEqual(defaults, {
    planDuration: '3 months', 'billingConfig.total': '3000.50', 'billingConfig.currency': 'INR', setUpBilling: true,
  });
  assert.equal(plan.amount, 3000.5);
  assert.equal(Object.hasOwn(defaults, 'billingConfig.discount'), false);
  assert.deepEqual(calculateFeePricing(defaults['billingConfig.total'], '200.50'), {
    baseMinor: 300050, discountMinor: 20050, totalMinor: 280000,
  });
});

test('a zero-fee membership still enables payment setup with its explicit zero amount', () => {
  assert.deepEqual(membershipSelectionDefaults({ duration: '1 month', amount: 0 }, true), {
    planDuration: '1 month', 'billingConfig.total': '0.00', 'billingConfig.currency': 'INR', setUpBilling: true,
  });
});

test('payment permission gates all fee defaults while keeping membership duration', () => {
  assert.deepEqual(membershipSelectionDefaults({ duration: '6 months', amount: 6000 }), { planDuration: '6 months' });
});

test('legacy memberships and no-plan selection do not invent fees or erase manual client values', () => {
  for (const plan of [undefined, null, {}, { duration: null, amount: null }]) {
    assert.deepEqual(membershipSelectionDefaults(plan, true), {});
  }
  assert.deepEqual(membershipSelectionDefaults({ duration: '12 months', amount: null }, true), { planDuration: '12 months' });
  assert.deepEqual(membershipSelectionDefaults({ duration: null, amount: 100 }, true), {
    'billingConfig.total': '100.00', 'billingConfig.currency': 'INR', setUpBilling: true,
  });
});

test('invalid membership prices and durations never overwrite client inputs', () => {
  for (const amount of [-1, 0.001, Infinity, NaN, 10000001, '100']) {
    assert.deepEqual(membershipSelectionDefaults({ duration: 'invalid', amount }, true), {});
  }
});
