import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { preparePayments, publicPayments, writePayments } from '../../src/models/CompanyPayments.js';
import { syncWellnessPayments } from '../../src/models/WellnessDb.js';
import { unseal } from '../../src/services/paymentSecurity.js';
import { readFile } from 'node:fs/promises';
import { pool } from '../../src/db/pool.js';
import { saveCompanyPayments } from '../../src/controllers/companyPayments.controller.js';

const originalFetch = globalThis.fetch;
after(() => { globalThis.fetch = originalFetch; });
test('standalone API deployments use identical payment security adapters', async () => {
  const admin = await readFile(new URL('../../src/services/paymentSecurity.js', import.meta.url), 'utf8');
  const wellness = await readFile(new URL('../../../zenx-wellness/shared/paymentSecurity.mjs', import.meta.url), 'utf8');
  assert.equal(admin, wellness);
});
test('company gateway setup verifies credentials and never returns secrets', async () => {
  process.env.COMPANY_PAYMENTS_ENCRYPTION_KEY = randomBytes(32).toString('hex');
  let calls = 0;
  globalThis.fetch = async (url, options) => {
    calls++; assert.equal(url, 'https://api.razorpay.com/v1/payments?count=1'); assert.equal(options.method, 'GET');
    return Response.json({ items: [] });
  };
  const input = { enabled: true, upiId: 'company@bank', receiverName: 'Company', keyId: 'rzp_test_fixture123', keySecret: 'test-secret', webhookSecret: 'test-webhook' };
  const prepared = await preparePayments(input, 'company-a'); assert.equal(calls, 1);
  assert.equal(unseal(prepared.cipher, 'company-a').keySecret, input.keySecret);
  const row = { company_id: 'company-a', settings_json: JSON.stringify(prepared.settings), credential_cipher: prepared.cipher, revision: 2, synced_revision: 1 };
  const publicValue = publicPayments(row); assert.equal(publicValue.syncPending, true); assert.equal(publicValue.gatewayVerified, true);
  assert(!JSON.stringify(publicValue).includes(input.keySecret)); assert(!JSON.stringify(publicValue).includes(input.webhookSecret));
  const unchanged = await preparePayments({ ...input, keySecret: '', webhookSecret: '' }, 'company-a', row);
  assert.equal(unseal(unchanged.cipher, 'company-a').keySecret, input.keySecret);
  await assert.rejects(preparePayments({ ...input, keyId: 'rzp_live_newKey', keySecret: '', webhookSecret: '' }, 'company-a', row), /Provide/);
  const disconnected = await preparePayments({ enabled: false, clearGateway: true }, 'company-a', row);
  assert.equal(disconnected.cipher, null); assert.equal(disconnected.settings.gatewayVerified, false);
  globalThis.fetch = async () => Response.json({}, { status: 401 });
  await assert.rejects(preparePayments(input, 'company-a'), /Could not verify/);
});
test('disabled legacy settings remain writable; enabling requires a merchant gateway', async () => {
  const key = process.env.COMPANY_PAYMENTS_ENCRYPTION_KEY; delete process.env.COMPANY_PAYMENTS_ENCRYPTION_KEY;
  try {
    const prepared = await preparePayments({ enabled: false, upiId: 'company@bank', receiverName: 'Company' }, 'company-a');
    assert.equal(prepared.cipher, null);
    let written;
    await writePayments('company-a', prepared, { execute: async (sql, params) => { written = { sql, params }; } });
    assert.equal(written.params[0], 'company-a'); assert.match(written.sql, /revision=revision\+1/);
    await assert.rejects(preparePayments({ enabled: true }, 'company-a'), /Connect the company merchant gateway/);
  } finally { process.env.COMPANY_PAYMENTS_ENCRYPTION_KEY = key; }
});
test('payment mirror requires exact company identity and does not fall back to slug', async () => {
  let writes = 0;
  const row = { company_id: 'company-a', settings_json: '{}', credential_cipher: null, revision: 4 };
  const missing = { query: async (sql, args) => { assert.equal(args[0], 'company-a'); assert(!sql.includes('slug')); return [[]]; }, execute: async () => { writes++; } };
  assert.equal(await syncWellnessPayments(row, missing), false); assert.equal(writes, 0);
  const found = { query: async () => [[{ id: 'company-a' }]], execute: async (sql, args) => { writes++; assert.equal(args[0], 'company-a'); assert.equal(args[3], 4); } };
  assert.equal(await syncWellnessPayments(row, found), true); assert.equal(writes, 1);
  assert.equal(await syncWellnessPayments(row, null), false);
});
test('a post-commit mirror outage returns saved configuration with sync pending', async (t) => {
  let connections = 0, commits = 0, writes = 0;
  t.mock.method(pool, 'query', async () => [[{ id: 'company-a' }]]);
  t.mock.method(pool, 'getConnection', async () => {
    if (++connections > 1) throw new Error('Synthetic database outage after commit');
    return { beginTransaction: async () => {}, commit: async () => { commits++; }, rollback: async () => {}, release: () => {},
      query: async () => [[{ id: 'company-a' }]], execute: async (sql) => {
        if (sql.startsWith('SELECT')) return [[]];
        writes++; return [{ affectedRows: 1 }];
      } };
  });
  let result, failure;
  await saveCompanyPayments({ params: { id: 'company-a' }, staff: { id: 'staff' }, body: { enabled: false, upiId: 'company@bank', receiverName: 'Company' } },
    { json: (body) => { result = body; } }, (error) => { failure = error; });
  assert.equal(failure, undefined); assert.equal(commits, 1); assert.equal(writes, 1);
  assert.equal(result.enabled, false); assert.equal(result.syncPending, true); assert.equal(result.upiId, 'company@bank');
});
