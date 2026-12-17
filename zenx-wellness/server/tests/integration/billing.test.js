import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { assertIntegrationTestsEnabled } from '../integrationOptIn.js';
import { app } from '../../src/app.js';
import { pool } from '../../src/db/pool.js';
import { createSession } from '../../src/models/AuthSession.js';
import { signAccessToken } from '../../src/utils/jwt.js';
import { hashPassword } from '../../src/utils/password.js';
assertIntegrationTestsEnabled();
const companies = [randomUUID(), randomUUID()], users = {};
let server, base;
const config = { totalMinor: 10000, currency: 'INR', dueDate: '2020-01-01', timezone: 'Asia/Kolkata', paymentLink: 'https://example.com/pay', staffNote: 'PRIVATE STAFF', clientNote: 'Please confirm with care team' };
const receipt = { amountMinor: 2500, method: 'UPI', paidOn: '2026-12-08', reference: 'PRIVATE REFERENCE', note: 'PRIVATE PAYMENT' };
async function user(key, role, companyId, assigned = null) {
  const id = randomUUID(), sid = randomUUID(), passwordHash = key === 'client' ? await hashPassword('Integration123!') : 'integration-only';
  await pool.query('INSERT INTO users (id,name,email,password_hash,role,company_id,assigned_dietitian_id) VALUES (?,?,?,?,?,?,?)', [id, key, `${id}@billing.test`, passwordHash, role, companyId, assigned]);
  await createSession({ id: sid, kind: 'wellness', accountId: id, companyId, refreshToken: randomUUID(), passwordHash, expiresAt: new Date(Date.now()+3600000) });
  users[key] = { id, token: signAccessToken({ id, role, companyId }, sid) };
}
async function request(key, path, method = 'GET', body) {
  const response = await fetch(base + '/api' + path, { method, headers: { Authorization: `Bearer ${users[key].token}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  return { status: response.status, data: response.status === 204 ? null : await response.json() };
}
const path = () => `/billing/clients/${users.client.id}`;
before(async () => {
  for (const id of companies) await pool.query('INSERT INTO companies (id,name,slug) VALUES (?,?,?)', [id, 'Billing test', id]);
  await user('admin', 'admin', companies[0]); await user('dietitian', 'dietitian', companies[0]);
  await user('foreignAdmin', 'admin', companies[1]); await user('otherDietitian', 'dietitian', companies[0]);
  await user('client', 'client', companies[0], users.dietitian.id); await user('otherClient', 'client', companies[0]);
  server = app.listen(0, '127.0.0.1'); await once(server, 'listening'); base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  server?.closeAllConnections(); if (server) await new Promise((resolve) => server.close(resolve));
  // All records belong to disposable companies, inside a disposable test database.
  for (const company of companies) {
    for (const table of ['billing_audit', 'client_payments']) await pool.query(`DELETE t FROM ${table} t JOIN users u ON u.id=t.client_id WHERE u.company_id=?`, [company]);
    await pool.query('DELETE FROM client_billing WHERE company_id=?', [company]);
    for (const table of ['auth_sessions','user_permissions']) await pool.query(`DELETE FROM ${table} WHERE company_id=?`, [company]);
    await pool.query('DELETE FROM users WHERE company_id=?', [company]); await pool.query('DELETE FROM companies WHERE id=?', [company]);
  }
  await pool.end();
});
test('tenant isolation, explicit dietitian grants and separate write permissions', async () => {
  assert.equal((await request('dietitian','/billing/overview')).status,403);
  assert.equal((await request('client','/billing/overview')).status,403);
  assert.equal((await request('dietitian',path())).status,403);
  assert.equal((await request('foreignAdmin',path())).status,404);
  assert.equal((await request('client',path(),'PUT',config)).status,403);
  const setup = await request('admin',path(),'PUT',config); assert.equal(setup.status,200); assert.equal(setup.data.status,'Pending');
  await pool.query('INSERT INTO user_permissions (user_id,company_id,permissions_json,updated_by) VALUES (?,?,?,?)', [users.dietitian.id,companies[0],JSON.stringify({ 'payments.view': true }),users.admin.id]);
  assert.equal((await request('dietitian',path())).status,200);
  const overview = await request('dietitian','/billing/overview');
  assert.equal(overview.status,200);
  assert.deepEqual(overview.data.clients.map((c)=>c.id),[users.client.id]);
  assert.deepEqual((await request('foreignAdmin','/billing/overview')).data.clients,[]);
  for (const [suffix,method,body] of [['','PUT',config],['/automation','PATCH',{autoDeactivate:true,graceDays:0}],['/access','PATCH',{override:'active',reason:'Test'}],['/receipts','POST',receipt]]) assert.equal((await request('dietitian',path()+suffix,method,body)).status,403);
  await pool.query('UPDATE user_permissions SET permissions_json=? WHERE user_id=?',[JSON.stringify({'payments.view':true,'payments.manage':true}),users.dietitian.id]);
  assert.equal((await request('dietitian',`/billing/clients/${users.otherClient.id}`)).status,403);
  assert.equal((await request('dietitian',path()+'/receipts','POST',receipt)).status,201);
  assert.equal((await request('dietitian',path()+'/automation','PATCH',{autoDeactivate:true,graceDays:0})).status,403);
});
test('partial payments, private fields and simultaneous overpayments', async () => {
  const overview = (await request('admin','/billing/overview')).data;
  assert.equal(overview.clients.find((c)=>c.id===users.client.id).pastDue,true);
  assert.equal(overview.history.length,1);
  assert.equal(JSON.stringify(overview).includes('PRIVATE'),false);
  const self = await request('client','/billing/me'); assert.equal(self.data.status,'Partially paid'); assert.equal(self.data.paidMinor,2500);
  assert.equal(JSON.stringify(self.data).includes('PRIVATE'),false);
  assert.equal((await request('otherClient','/billing/me')).data.configured,false);
  const results = await Promise.all([1,2].map(() => request('admin',path()+'/receipts','POST',{...receipt,amountMinor:5000})));
  assert.deepEqual(results.map((r)=>r.status).sort(),[201,400]);
  assert.equal((await request('admin',path())).data.paidMinor,7500);
  assert.equal((await request('admin',path(),'PUT',{...config,totalMinor:5000})).status,400);
  assert.equal((await request('admin',path(),'PUT',{...config,currency:'USD'})).status,400);
});
test('automatic restriction covers existing sessions, self payments remain reachable, manual active override wins', async () => {
  assert.equal((await request('admin',path()+'/automation','PATCH',{autoDeactivate:true,graceDays:0})).status,200);
  const blocked = await request('client','/users'); assert.equal(blocked.status,403); assert.equal(blocked.data.details.code,'PAYMENT_REQUIRED');
  assert.equal((await request('client','/auth/me')).data.user.billingRestricted,true);
  const login = await request('client','/auth/login','POST',{email:`${users.client.id}@billing.test`,password:'Integration123!'});
  assert.equal(login.status,200); assert.equal(login.data.user.billingRestricted,true);
  assert.equal((await request('client','/billing/me')).status,200);
  assert.equal((await request('admin',path()+'/access','PATCH',{override:'active',until:null,reason:'Keep active unpaid'})).data.restricted,false);
  assert.equal((await request('client','/auth/me')).data.user.billingRestricted,false);
  assert.equal((await request('client','/users')).status,200);
  for (const status of ['inactive','suspended']) {
    await pool.query('UPDATE users SET account_status=? WHERE id=?',[status,users.client.id]);
    assert.equal((await request('client','/auth/me')).status,403,'Billing overrides never bypass suspension or program inactivity');
  }
  await pool.query("UPDATE users SET account_status='active' WHERE id=?",[users.client.id]);
  assert.equal((await request('admin',path()+'/access','PATCH',{override:null,reason:'Follow automatic rule'})).data.restricted,true);
  assert.equal((await request('admin',path()+'/receipts','POST',{...receipt,amountMinor:2500})).data.restricted,false);
  const data = (await request('admin',path())).data; assert.equal(data.status,'Paid');
  const id = data.payments.find((p)=>p.amountMinor===5000).id;
  const voided = await request('admin',path()+`/receipts/${id}/void`,'POST',{reason:'Incorrect receipt'});
  assert.equal(voided.data.restricted,true); assert.equal(voided.data.paidMinor,5000);
  assert.equal((await request('admin',path()+`/receipts/${id}/void`,'POST',{reason:'Again'})).status,409);
});
test('client creation saves billing and initial receipt atomically; unauthorized setup rolls back', async () => {
  const email = `${randomUUID()}@billing.test`;
  await pool.query('UPDATE user_permissions SET permissions_json=? WHERE user_id=?',[JSON.stringify({'clients.create':true,'payments.view':true}),users.dietitian.id]);
  const denied = await request('dietitian','/users','POST',{name:'Denied setup',email,password:'Temporary123!',role:'client',billing:{config}});
  assert.equal(denied.status,403);
  const [rows] = await pool.query('SELECT id FROM users WHERE email=?',[email]); assert.equal(rows.length,0);
  const created = await request('admin','/users','POST',{name:'Billing setup',email,password:'Temporary123!',role:'client',billing:{config,initialPayment:receipt,automation:{autoDeactivate:false,graceDays:0}}});
  assert.equal(created.status,201);
  const billing = await request('admin',`/billing/clients/${created.data._id}`);
  assert.equal(billing.data.paidMinor,2500); assert.equal(billing.data.remainingMinor,7500); assert.equal(billing.data.autoDeactivate,false);
  await request('admin',`/billing/clients/${created.data._id}`,'PUT',{...config,dueDate:'2099-01-01'});
  const overview = (await request('admin','/billing/overview')).data;
  const upcoming = overview.clients.find((c)=>c.id===created.data._id);
  assert.equal(upcoming.pastDue,false); assert.equal(upcoming.dueDate,'2099-01-01'); assert.equal(upcoming.remainingMinor,7500);
});

test('client creation persists discount breakdown and uses the final fee for balances', async () => {
  const pricing = { baseMinor: 120000, discountMinor: 20000 };
  const setup = { ...config, totalMinor: 100000, pricing, dueDate: '2099-01-01' };
  const created = await request('admin', '/users', 'POST', { name: 'Discount billing test', email: randomUUID() + '@billing.test', password: 'Temporary123!', role: 'client', billing: { config: setup, initialPayment: { ...receipt, amountMinor: 25000 } } });
  assert.equal(created.status, 201);
  const url = '/billing/clients/' + created.data._id;
  const stored = await request('admin', url);
  assert.deepEqual(stored.data.pricing, pricing);
  assert.equal(stored.data.totalMinor, 100000);
  assert.equal(stored.data.remainingMinor, 75000);
  const sessionId = randomUUID();
  // Test the billing view after the new client's mandatory first-password setup.
  await pool.query('UPDATE users SET must_change_password=0 WHERE id=?', [created.data._id]);
  const [[account]] = await pool.query('SELECT password_hash FROM users WHERE id=?', [created.data._id]);
  await createSession({ id: sessionId, kind: 'wellness', accountId: created.data._id, companyId: companies[0], refreshToken: randomUUID(), passwordHash: account.password_hash, expiresAt: new Date(Date.now() + 3600000) });
  users.discountClient = { id: created.data._id, token: signAccessToken({ id: created.data._id, role: 'client', companyId: companies[0] }, sessionId) };
  const clientView = await request('discountClient', '/billing/me');
  assert.equal(clientView.status, 200);
  assert.deepEqual(clientView.data.pricing, pricing);
  assert.equal(clientView.data.totalMinor, 100000);
  assert.equal(clientView.data.remainingMinor, 75000);
  const overview = await request('admin', '/billing/overview');
  assert.equal(overview.data.clients.find((client) => client.id === created.data._id).totalMinor, 100000);
  assert.equal((await request('admin', url, 'PUT', { ...setup, totalMinor: 110000 })).status, 400);
  const updated = await request('admin', url, 'PUT', { ...setup, totalMinor: 90000, pricing: { baseMinor: 120000, discountMinor: 30000 } });
  assert.equal(updated.status, 200);
  assert.equal(updated.data.remainingMinor, 65000);
  assert.deepEqual((await request('otherClient', '/billing/me')).data.configured, false);
});
