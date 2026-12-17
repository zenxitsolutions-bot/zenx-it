import test from 'node:test';
import assert from 'node:assert/strict';
import { assertReferralIdentity, qualifiesForReferral, referralCreditAmount } from '../../src/services/referralPolicy.js';

test('self referrals are rejected by id, normalised email or phone', () => {
  const referrer = { id: 'a', email: ' ME@example.com ', phone: '+919876543210' };
  for (const friend of [{ id: 'a' }, { id: 'b', email: 'me@example.com' }, { id: 'c', phone: '+919876543210' }]) {
    assert.throws(() => assertReferralIdentity(referrer, friend), /cannot refer yourself/);
  }
  assert.doesNotThrow(() => assertReferralIdentity(referrer, { id: 'other', email: 'friend@example.com' }));
});
test('reward requires a valid payment, sufficient amount and matching currency', () => {
  const s = { currency: 'INR', minimumMinor: 10000 };
  assert.equal(qualifiesForReferral(null, 'INR', s), false);
  assert.equal(qualifiesForReferral({ amount_minor: 9999 }, 'INR', s), false);
  assert.equal(qualifiesForReferral({ amount_minor: 10000 }, 'USD', s), false);
  assert.equal(qualifiesForReferral({ amount_minor: 10000, voided_at: new Date() }, 'INR', s), false);
  assert.equal(qualifiesForReferral({ amount_minor: '10000' }, 'INR', s), true);
});
test('credit cannot exceed unused credit or unpaid balance', () => {
  assert.equal(referralCreditAmount(20000, 5000), 5000);
  assert.equal(referralCreditAmount(2000, 5000), 2000);
  assert.equal(referralCreditAmount(2000, 0), 0);
  assert.equal(referralCreditAmount(-1, 5000), 0);
});
