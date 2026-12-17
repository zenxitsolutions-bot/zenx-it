import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID, createHmac } from 'node:crypto';
import { once } from 'node:events';
import { assertIntegrationTestsEnabled } from '../integrationOptIn.js';
import { app } from '../../src/app.js';
import { pool } from '../../src/db/pool.js';
import { createSession } from '../../src/models/AuthSession.js';
import { signAccessToken } from '../../src/utils/jwt.js';
import { seal } from '../../../shared/paymentSecurity.mjs';
assertIntegrationTestsEnabled();
const company = randomUUID(), otherCompany = randomUUID(), accounts = {}, remote = new Map();
const live = { keyId: 'rzp_live_fixture123', keySecret: 'fixture-only-secret', webhookSecret: 'fixture-only-webhook-secret' };
let server, base, orderSequence = 0;
const instruments = new Map(), instrumentPayments = new Map();
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, options = {}) => {
  if (!String(url).startsWith('https://api.razorpay.com/v1/')) return realFetch(url, options);
  const path = String(url).split('/v1')[1];
  if (['/payments/qr_codes', '/payment_links'].includes(path) && options.method === 'POST') {
    const body = JSON.parse(options.body), qr = path === '/payments/qr_codes', id = (qr ? 'qr_' : 'plink_') + 'fixture' + (++orderSequence);
    const remote = { ...body, id, status: qr ? 'active' : 'created', payments: [], image_url: 'https://rzp.io/i/fixture', short_url: 'https://rzp.io/i/payfixture' };
    instruments.set(id, remote); return Response.json(remote);
  }
  if (path.startsWith('/payments/qr_codes/') || path.startsWith('/payment_links/')) {
    const instrument = instruments.get(path.split('/')[path.startsWith('/payments/qr_codes/') ? 3 : 2]);
    if (!instrument) return Response.json({}, { status: 404 });
    return Response.json(path.includes('/payments?') ? { items: instrument.payments.map(p => instrumentPayments.get(p.payment_id)) } : instrument);
  }
  if (path.startsWith('/payments/') && instrumentPayments.has(path.split('/')[2])) return Response.json(instrumentPayments.get(path.split('/')[2]));
  if (path === '/orders' && options.method === 'POST') {
    const input = JSON.parse(options.body), id = `order_fixture${++orderSequence}`;
    const order = { ...input, id, status: 'paid' }; remote.set(id, order);
    return Response.json(order);
  }
  const order = path.startsWith('/orders/') ? remote.get(path.split('/').pop()) : [...remote.values()].find((r) => `pay_${r.id.slice(6)}` === path.split('/').pop());
  if (!order) return Response.json({}, { status: 404 });
  return Response.json(path.startsWith('/orders/') ? order : { id: `pay_${order.id.slice(6)}`, order_id: order.id,
    amount: order.amount, currency: order.currency, amount_refunded: order.refunded || 0, status: 'captured', captured: true, method: order.method || 'upi' });
};
async function request(key, path, method = 'GET', body) {
  const response = await realFetch(`${base}/api${path}`, { method, headers: { ...(key ? { Authorization: `Bearer ${accounts[key].token}` } : {}), 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  return { status: response.status, data: await response.json() };
}
async function account(name, role, companyId = company) {
  const id = randomUUID(), sid = randomUUID(), passwordHash = 'fixture-only';
  await pool.query('INSERT INTO users (id,name,email,password_hash,role,company_id) VALUES (?,?,?,?,?,?)', [id, name, `${id}@payments.test`, passwordHash, role, companyId]);
  await createSession({ id: sid, kind: 'wellness', accountId: id, companyId, refreshToken: randomUUID(), passwordHash, expiresAt: new Date(Date.now()+3600000) });
  accounts[name] = { id, token: signAccessToken({ id, role, companyId }, sid) };
  if (role === 'client') await pool.query("INSERT INTO client_billing (client_id,company_id,total_minor,currency,timezone,staff_note,client_note) VALUES (?,?,50000,'INR','Asia/Kolkata','','')", [id, companyId]);
}
async function setup(credentials = live, enabled = true) {
  await pool.query(`INSERT INTO company_payment_settings (company_id,settings_json,credential_cipher) VALUES (?,?,?) ON DUPLICATE KEY UPDATE settings_json=VALUES(settings_json),credential_cipher=VALUES(credential_cipher)`,
    [company, JSON.stringify({ enabled, upiId: 'merchant@bank', receiverName: 'Fixture company', hostedUrl: 'https://pay.example.test/company', keyId: credentials.keyId, gatewayVerified: true }), seal(credentials, company)]);
}
function confirmation(order, credentials = live) {
  const payment = `pay_${order.orderId.slice(6)}`;
  return { razorpay_order_id: order.orderId, razorpay_payment_id: payment,
    razorpay_signature: createHmac('sha256', credentials.keySecret).update(`${order.orderId}|${payment}`).digest('hex') };
}
before(async () => {
  for (const id of [company, otherCompany]) await pool.query('INSERT INTO companies (id,name,slug) VALUES (?,?,?)', [id, 'Payments fixture', id]);
  await account('admin', 'admin'); await account('dietitian', 'dietitian'); await account('client', 'client'); await account('otherClient', 'client', otherCompany);
  await setup(); server = app.listen(0, '127.0.0.1'); await once(server, 'listening'); base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => { globalThis.fetch = realFetch; server?.closeAllConnections(); if (server) await new Promise((resolve) => server.close(resolve)); await pool.end(); });

test('client payment options expose only the verified gateway, scoped to their tenant', async () => {
  const mine = await request('client', '/billing/me');
  assert.equal(mine.status, 200); assert.equal(mine.data.companyPayments.gatewayOnly, true);
  assert.equal(mine.data.companyPayments.qr, undefined); assert.equal(mine.data.companyPayments.hostedUrl, undefined);
  assert(!JSON.stringify(mine.data).includes(live.keySecret)); assert(!JSON.stringify(mine.data).includes(live.webhookSecret));
  assert.equal((await request('otherClient', '/billing/me')).data.companyPayments, null);
  assert.equal((await request(null, '/billing/checkout/order', 'POST')).status, 401);
  assert.equal((await request('admin', '/billing/checkout/order', 'POST')).status, 403);
  const staff = await request('admin', `/billing/clients/${accounts.client.id}`);
  assert.equal(staff.status, 200); assert.equal(staff.data.companyPaymentDefaults.upiId, undefined);
  assert.equal(staff.data.companyPaymentDefaults.razorpay, true);
  assert(!JSON.stringify(staff.data).includes(live.keySecret)); assert(!JSON.stringify(staff.data).includes(live.webhookSecret));
});
test('checkout ignores browser supplied tenant/amount, rejects forgeries, records once under replay', async () => {
  const created = await request('client', '/billing/checkout/order', 'POST', { amount: 1, companyId: otherCompany });
  assert.equal(created.status, 200, JSON.stringify(created.data)); assert.equal(created.data.amount, 50000);
  assert.equal((await request('client', '/billing/checkout/order', 'POST')).data.orderId, created.data.orderId);
  const body = confirmation(created.data);
  assert.equal((await request('otherClient', '/billing/checkout/verify', 'POST', body)).status, 404);
  assert.equal((await request('client', '/billing/checkout/verify', 'POST', { ...body, razorpay_signature: 'a'.repeat(64) })).status, 400);
  const results = await Promise.all([request('client', '/billing/checkout/verify', 'POST', body), request('client', '/billing/checkout/verify', 'POST', body)]);
  for (const r of results) { assert.equal(r.status, 200, JSON.stringify(r.data)); assert.equal(r.data.status, 'paid'); }
  const billing = await request('client', '/billing/me'); assert.equal(billing.data.remainingMinor, 0); assert.equal(billing.data.payments.length, 1); assert.equal(billing.data.payments[0].method, 'UPI');
});
test('signed webhook confirms without a browser session and duplicate delivery is harmless', async () => {
  await account('webhookClient', 'client');
  const { data: order } = await request('webhookClient', '/billing/checkout/order', 'POST');
  const body = JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { id: confirmation(order).razorpay_payment_id, order_id: order.orderId } } } });
  const hook = async (signature, tenant = company) => {
    const res = await realFetch(`${base}/api/payments/razorpay/webhook/${tenant}`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-razorpay-signature': signature }, body });
    return res.status;
  };
  assert.equal(await hook('a'.repeat(64)), 400);
  const signature = createHmac('sha256', live.webhookSecret).update(body).digest('hex');
  assert.equal(await hook(signature, otherCompany), 404); assert.equal(await hook(signature), 200); assert.equal(await hook(signature), 200);
  assert.equal((await request('webhookClient', '/billing/me')).data.payments.length, 1);
});
test('test-mode captured payments never reduce real balances or create receipts', async () => {
  await account('testClient', 'client'); const credentials = { ...live, keyId: 'rzp_test_fixture123' }; await setup(credentials);
  const { data: order } = await request('testClient', '/billing/checkout/order', 'POST');
  const result = await request('testClient', '/billing/checkout/verify', 'POST', confirmation(order, credentials));
  assert.equal(result.data.status, 'test_paid'); const billing = (await request('testClient', '/billing/me')).data;
  assert.equal(billing.remainingMinor, 50000); assert.equal(billing.payments.length, 0); await setup();
});
test('bill changes lead to review; staff reconciliation is scoped and idempotent', async () => {
  await account('reviewClient', 'client'); const { data: order } = await request('reviewClient', '/billing/checkout/order', 'POST');
  await pool.query('UPDATE client_billing SET total_minor=40000 WHERE client_id=?', [accounts.reviewClient.id]);
  assert.equal((await request('reviewClient', '/billing/checkout/verify', 'POST', confirmation(order))).data.status, 'review');
  const billing = (await request('reviewClient', '/billing/me')).data; assert.equal(billing.payments.length, 0);
  const path = `/billing/clients/${accounts.reviewClient.id}/online-reconcile`, values = { orderId: billing.onlinePayments[0].id };
  assert.equal((await request('reviewClient', path, 'POST', values)).status, 403);
  assert.equal((await request('admin', path, 'POST', values)).status, 400);
  await pool.query('UPDATE client_billing SET total_minor=50000 WHERE client_id=?', [accounts.reviewClient.id]);
  assert.equal((await request('admin', path, 'POST', values)).status, 200);
  assert.equal((await request('admin', path, 'POST', values)).status, 200);
  assert.equal((await request('reviewClient', '/billing/me')).data.payments.length, 1);
});
test('overdue restricted clients can still check out and restore billing access', async () => {
  await account('overdueClient', 'client');
  await pool.query("UPDATE client_billing SET auto_deactivate=1,due_date='2020-01-01',grace_days=0 WHERE client_id=?", [accounts.overdueClient.id]);
  assert.equal((await request('overdueClient', '/billing/me')).data.restricted, true);
  const created = await request('overdueClient', '/billing/checkout/order', 'POST'); assert.equal(created.status, 200, JSON.stringify(created.data));
  assert.equal((await request('overdueClient', '/billing/checkout/verify', 'POST', confirmation(created.data))).data.status, 'paid');
  assert.equal((await request('overdueClient', '/billing/me')).data.restricted, false);
});
test('refunded transactions cannot be recorded or applied during reconciliation', async () => {
  await account('refundClient', 'client');
  const { data: order } = await request('refundClient', '/billing/checkout/order', 'POST');
  remote.get(order.orderId).refunded = 1000;
  assert.equal((await request('refundClient', '/billing/checkout/verify', 'POST', confirmation(order))).status, 400);
  assert.equal((await request('refundClient', '/billing/me')).data.payments.length, 0);
  remote.get(order.orderId).refunded = 0;
  await pool.query('UPDATE client_billing SET total_minor=40000 WHERE client_id=?', [accounts.refundClient.id]);
  assert.equal((await request('refundClient', '/billing/checkout/verify', 'POST', confirmation(order))).data.status, 'review');
  remote.get(order.orderId).refunded = 1000;
  const billing = (await request('refundClient', '/billing/me')).data;
  await pool.query('UPDATE client_billing SET total_minor=50000 WHERE client_id=?', [accounts.refundClient.id]);
  assert.equal((await request('admin', `/billing/clients/${accounts.refundClient.id}/online-reconcile`, 'POST', { orderId: billing.onlinePayments[0].id })).status, 400);
  assert.equal((await request('refundClient', '/billing/me')).data.payments.length, 0);
});
test('manual receipts remain available when company online payment methods are disabled', async () => {
  await account('manualClient', 'client'); await setup(live, false);
  assert.equal((await request('manualClient', '/billing/me')).data.companyPayments, null);
  assert.equal((await request('manualClient', '/billing/checkout/order', 'POST')).status, 400);
  const staff = await request('admin', `/billing/clients/${accounts.manualClient.id}`);
  assert.equal(staff.data.companyPaymentDefaults, null);
  const saved = await request('admin', `/billing/clients/${accounts.manualClient.id}/receipts`, 'POST', {
    amountMinor: 10000, method: 'Cash', paidOn: '2026-12-16', reference: 'manual-fixture', note: 'Cash received and verified', rewardsMinor: 0,
  });
  assert.equal(saved.status, 201, JSON.stringify(saved.data));
  assert.equal(saved.data.payments[0].method, 'Cash'); assert.equal(saved.data.remainingMinor, 40000);
  const client = (await request('manualClient', '/billing/me')).data;
  assert.equal(client.payments.length, 1); assert.equal(client.payments[0].amountMinor, 10000);
  assert(!JSON.stringify(client).includes('Cash received and verified')); await setup();
});
test('isolated demo exposes only preview mode and cannot create a gateway order', async () => {
  const demoCompany = randomUUID();
  await pool.query("INSERT INTO companies (id,name,slug) VALUES (?,'ZenX Payment Demo - DUMMY DATA','payment-demo')", [demoCompany]);
  await account('demoClient', 'client', demoCompany);
  await pool.query('INSERT INTO company_payment_settings (company_id,settings_json) VALUES (?,?)', [demoCompany, JSON.stringify({ enabled: true, demo: true })]);
  const response = await request('demoClient', '/billing/me');
  assert.equal(response.data.companyPayments.mode, 'demo');
  assert.match(response.data.companyPayments.qr, /^data:image\/png;base64,/);
  assert.equal(response.data.companyPayments.upiUrl, undefined);
  assert.equal((await request('demoClient', '/billing/checkout/order', 'POST')).status, 400);
  assert.equal(response.data.payments.length, 0); assert.equal(response.data.remainingMinor, 50000);
});
test('custom amounts update UPI QR/options and settle only the chosen partial amount', async () => {
  await account('partialClient', 'client');
  for (const amountMinor of [0, -1, 50001, 1.5, '2500']) {
    assert.equal((await request('partialClient', '/billing/checkout/options', 'POST', { amountMinor })).status, 400);
    assert.equal((await request('partialClient', '/billing/checkout/order', 'POST', { amountMinor })).status, 400);
  }
  const options = await request('partialClient', '/billing/checkout/options', 'POST', { amountMinor: 2500, companyId: otherCompany });
  assert.equal(options.status, 200); assert.equal(options.data.amountMinor, 2500);
  assert.equal(options.data.gatewayOnly, true);
  assert.equal(options.data.upiUrl, undefined);
  assert.equal(options.data.qr, undefined);
  const order = await request('partialClient', '/billing/checkout/order', 'POST', { amountMinor: 2500 });
  assert.equal(order.status, 200); assert.equal(order.data.amount, 2500);
  remote.get(order.data.orderId).method = 'netbanking';
  assert.equal((await request('partialClient', '/billing/checkout/verify', 'POST', confirmation(order.data))).data.status, 'paid');
  const billing = (await request('partialClient', '/billing/me')).data;
  assert.equal(billing.paidMinor, 2500); assert.equal(billing.remainingMinor, 47500);
  assert.equal(billing.payments[0].method, 'Netbanking');
});
test('manual bank transfers require staff payment permission and dietitian assignment', async () => {
  await account('manualPermissionClient', 'client'); await account('unassignedManualClient', 'client');
  await pool.query('UPDATE users SET assigned_dietitian_id=? WHERE id=?', [accounts.dietitian.id, accounts.manualPermissionClient.id]);
  const receipt = { amountMinor: 1000, method: 'Bank transfer', paidOn: '2026-12-16', reference: 'BANK-FIXTURE-ONLY', note: 'Verified dummy transfer', rewardsMinor: 0 };
  const path = `/billing/clients/${accounts.manualPermissionClient.id}/receipts`;
  assert.equal((await request('manualPermissionClient', path, 'POST', receipt)).status, 403);
  await pool.query('INSERT INTO user_permissions (user_id,company_id,permissions_json,updated_by) VALUES (?,?,?,?)',
    [accounts.dietitian.id, company, JSON.stringify({ 'payments.view': true, 'payments.manage': false }), accounts.admin.id]);
  assert.equal((await request('dietitian', path, 'POST', receipt)).status, 403);
  await pool.query('UPDATE user_permissions SET permissions_json=? WHERE user_id=?', [JSON.stringify({ 'payments.view': true, 'payments.manage': true }), accounts.dietitian.id]);
  assert.equal((await request('dietitian', `/billing/clients/${accounts.unassignedManualClient.id}/receipts`, 'POST', receipt)).status, 403);
  const recorded = await request('dietitian', path, 'POST', receipt);
  assert.equal(recorded.status, 201, JSON.stringify(recorded.data)); assert.equal(recorded.data.payments[0].method, 'Bank transfer');
  assert.equal((await request('admin', `/billing/clients/${accounts.unassignedManualClient.id}/receipts`, 'POST', receipt)).status, 201);
});
async function captureInstrument(localId, method) {
  const [[row]] = await pool.query('SELECT * FROM online_payment_orders WHERE id=?', [localId]);
  const resource = instruments.get(row.provider_order_id), id = `pay_instrument${++orderSequence}`;
  const payment = { id, amount: Number(row.amount_minor), currency: row.currency, method, status: 'captured', captured: true, amount_refunded: 0, order_id: null };
  instrumentPayments.set(id, payment); resource.payments = [{ payment_id: id }]; resource.amount_paid = payment.amount; resource.status = row.instrument_kind === 'qr' ? 'closed' : 'paid';
  return { row, resource, payment };
}
test('generated single-use QR is tenant scoped, replay safe, and credited automatically by signed webhook', async () => {
  await account('autoQrClient', 'client');
  const input = { kind: 'qr', amountMinor: 7500 };
  const generated = await request('autoQrClient', '/billing/checkout/request', 'POST', input);
  assert.equal(generated.status, 200, JSON.stringify(generated.data)); assert.equal(generated.data.kind, 'qr');
  assert.equal((await request('autoQrClient', '/billing/checkout/request', 'POST', input)).data.id, generated.data.id);
  assert.equal((await request('otherClient', '/billing/checkout/status', 'POST', { id: generated.data.id })).status, 404);
  assert.equal((await request('autoQrClient', '/billing/checkout/status', 'POST', { id: generated.data.id })).data.status, 'pending');
  const paid = await captureInstrument(generated.data.id, 'upi');
  assert.equal(paid.resource.fixed_amount, true); assert.equal(paid.resource.usage, 'single_use');
  const body = JSON.stringify({ event: 'qr_code.credited', payload: { qr_code: { entity: paid.resource }, payment: { entity: paid.payment } } });
  const hook = (signature) => realFetch(`${base}/api/payments/razorpay/webhook/${company}`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-razorpay-signature': signature }, body });
  assert.equal((await hook('a'.repeat(64))).status, 400);
  const signature = createHmac('sha256', live.webhookSecret).update(body).digest('hex');
  assert.equal((await hook(signature)).status, 200); assert.equal((await hook(signature)).status, 200);
  assert.equal((await request('autoQrClient', '/billing/checkout/status', 'POST', { id: generated.data.id })).data.status, 'paid');
  const bill = (await request('autoQrClient', '/billing/me')).data;
  assert.equal(bill.payments.length, 1); assert.equal(bill.remainingMinor, 42500);
});
test('gateway payment link is fixed to the selected amount and polled confirmation verifies membership', async () => {
  await account('autoLinkClient', 'client');
  const generated = await request('autoLinkClient', '/billing/checkout/request', 'POST', { kind: 'link', amountMinor: 12500 });
  assert.equal(generated.status, 200, JSON.stringify(generated.data)); assert.match(generated.data.url, /^https:\/\/rzp.io\//);
  const paid = await captureInstrument(generated.data.id, 'card');
  assert.equal(paid.resource.accept_partial, false); assert.equal(paid.resource.reference_id, generated.data.id);
  instrumentPayments.set('pay_unrelated', { ...paid.payment, id: 'pay_unrelated', amount: 999 });
  paid.resource.payments = [{ payment_id: 'pay_unrelated' }];
  assert.equal((await request('autoLinkClient', '/billing/checkout/status', 'POST', { id: generated.data.id })).status, 400);
  paid.resource.payments = [{ payment_id: paid.payment.id }];
  const result = await request('autoLinkClient', '/billing/checkout/status', 'POST', { id: generated.data.id });
  assert.equal(result.status, 200, JSON.stringify(result.data)); assert.equal(result.data.status, 'paid');
  const body = JSON.stringify({ event: 'payment_link.paid', payload: { payment_link: { entity: paid.resource }, payment: { entity: paid.payment } } });
  const signature = createHmac('sha256', live.webhookSecret).update(body).digest('hex');
  const replay = await realFetch(`${base}/api/payments/razorpay/webhook/${company}`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-razorpay-signature': signature }, body });
  assert.equal(replay.status, 200);
  const bill = (await request('autoLinkClient', '/billing/me')).data; assert.equal(bill.payments.length, 1); assert.equal(bill.remainingMinor, 37500);
});
test('expired payment links report expiry and a fresh generation does not reuse them', async () => {
  await account('expiryClient', 'client');
  const body = { kind: 'link', amountMinor: 5000 };
  const generated = await request('expiryClient', '/billing/checkout/request', 'POST', body);
  const [[row]] = await pool.query('SELECT provider_order_id FROM online_payment_orders WHERE id=?', [generated.data.id]);
  instruments.get(row.provider_order_id).status = 'expired';
  assert.equal((await request('expiryClient', '/billing/checkout/status', 'POST', { id: generated.data.id })).data.status, 'expired');
  const fresh = await request('expiryClient', '/billing/checkout/request', 'POST', body);
  assert.equal(fresh.status, 200); assert.notEqual(fresh.data.id, generated.data.id);
  assert.equal((await request('expiryClient', '/billing/me')).data.payments.length, 0);
});
