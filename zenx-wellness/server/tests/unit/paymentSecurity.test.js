import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, createHmac } from 'node:crypto';
import { normalizePaymentSettings, seal, unseal, validSignature, upiIntent, razorpayRequest } from '../../../shared/paymentSecurity.mjs';
test('payment settings reject unsafe links, malformed UPI IDs and invalid objects', () => {
  for (const hostedUrl of ['javascript:alert(1)', 'http://example.com', 'https://user:password@example.com']) assert.throws(() => normalizePaymentSettings({ hostedUrl }));
  for (const value of [null, [], { upiId: 'wrong', receiverName: 'Name' }, { upiId: 'ok@bank' }, { keyId: 'random' }]) assert.throws(() => normalizePaymentSettings(value));
  assert.equal(normalizePaymentSettings({ upiId: 'company@bank', receiverName: 'Company' }).upiId, 'company@bank');
});
test('vault binds ciphertext to company and detects tampering; signatures require exact bytes', () => {
  process.env.COMPANY_PAYMENTS_ENCRYPTION_KEY = randomBytes(32).toString('hex');
  const value = seal({ secret: 'fixture' }, 'company-a');
  assert.equal(unseal(value, 'company-a').secret, 'fixture'); assert.throws(() => unseal(value, 'company-b'));
  assert(!value.includes('fixture'));
  const signature = createHmac('sha256', 'secret').update('{"ok":true}').digest('hex');
  assert(validSignature('{"ok":true}', signature, 'secret')); assert(!validSignature('{ "ok":true}', signature, 'secret'));
  assert(!validSignature('body', 'x', 'secret'));
  const url = upiIntent({ upiId: 'company@bank', receiverName: 'Company & Co' }, 12345);
  const params = new URL(url).searchParams; assert.equal(params.get('am'), '123.45'); assert.equal(params.get('pn'), 'Company & Co');
});
test('gateway adapter uses official QR/link API paths and rejects arbitrary paths', async () => {
  const credentials = { keyId: 'fixture', keySecret: 'fixture' };
  for (const path of ['/payments/qr_codes', '/payments/qr_codes/qr_fixture', '/payments/qr_codes/qr_fixture/payments?count=1', '/payment_links', '/payment_links/plink_fixture']) {
    await razorpayRequest(credentials, path, undefined, async (url) => { assert.equal(url, `https://api.razorpay.com/v1${path}`); return Response.json({}); });
  }
  await assert.rejects(razorpayRequest(credentials, '/qr_codes'), /Invalid gateway request/);
  await assert.rejects(razorpayRequest(credentials, '//evil.example/'), /Invalid gateway request/);
});
