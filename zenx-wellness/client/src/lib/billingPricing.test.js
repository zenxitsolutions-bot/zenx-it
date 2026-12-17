import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateFeePricing } from './billingPricing.js';

test('discounted fees use exact minor units including decimals and full discounts', () => {
  assert.deepEqual(calculateFeePricing('1200', '200'), { baseMinor: 120000, discountMinor: 20000, totalMinor: 100000 });
  assert.equal(calculateFeePricing('0.30', '0.10').totalMinor, 20);
  assert.equal(calculateFeePricing('100', '100').totalMinor, 0);
  assert.equal(calculateFeePricing('100').totalMinor, 10000);
});
test('invalid or excessive discounts never produce a final fee', () => {
  for (const [base, discount] of [['100', '101'], ['100', '-1'], ['100', '1.111'], ['', '0'], ['1e3', '0'], ['10000001', '0'], ['100', 'NaN']]) assert.equal(calculateFeePricing(base, discount), null);
});
