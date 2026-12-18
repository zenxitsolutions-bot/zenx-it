import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { assertIntegrationTestsEnabled } from '../integrationOptIn.js';
import { app } from '../../src/app.js';
import { pool } from '../../src/db/pool.js';
import { createSession } from '../../src/models/AuthSession.js';
import { signAccessToken } from '../../src/utils/jwt.js';

assertIntegrationTestsEnabled();
const company = process.env.MEMBERSHIP_TEST_COMPANY || randomUUID(), otherCompany = randomUUID();
const users = {};
let server, base;
async function sessionFor(key, id, role, companyId, passwordHash) {
  const sid = randomUUID();
  await createSession({ id: sid, kind: 'wellness', accountId: id, companyId, refreshToken: randomUUID(),
    passwordHash, expiresAt: new Date(Date.now() + 3600000) });
  users[key] = { id, token: signAccessToken({ id, role, companyId }, sid) };
}
async function fixtureUser(key, role, companyId = company) {
  const id = randomUUID(), passwordHash = 'membership-fixture-only';
  await pool.query('INSERT INTO users (id,name,email,password_hash,role,company_id) VALUES (?,?,?,?,?,?)',
    [id, key, `${id}@membership.test`, passwordHash, role, companyId]);
  await sessionFor(key, id, role, companyId, passwordHash);
}
async function request(actor, path, method = 'GET', body) {
  const response = await fetch(`${base}/api${path}`, { method,
    headers: { ...(actor ? { Authorization: `Bearer ${users[actor].token}` } : {}), 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: response.status, data: response.status === 204 ? null : await response.json() };
}
async function membership(patch = {}, actor = 'admin') {
  const result = await request(actor, '/program-plans', 'POST', { name: `Care ${randomUUID()}`, amount: 3000, duration: '3 months', ...patch });
  assert.equal(result.status, 201, JSON.stringify(result.data));
  return result.data;
}
async function createClient(patch = {}, actor = 'admin') {
  const result = await request(actor, '/users', 'POST', { name: 'Membership test client', email: `${randomUUID()}@membership.test`,
    password: 'Temporary123!', role: 'client', ...patch });
  assert.equal(result.status, 201, JSON.stringify(result.data));
  return result.data;
}
async function clientSession(client, key = client._id) {
  await pool.query('UPDATE users SET must_change_password=0 WHERE id=?', [client._id]);
  const [[row]] = await pool.query('SELECT password_hash,company_id FROM users WHERE id=?', [client._id]);
  await sessionFor(key, client._id, 'client', row.company_id, row.password_hash);
  return key;
}
const billPath = (client) => `/billing/clients/${client._id}`;
before(async () => {
  for (const id of [company, otherCompany]) await pool.query('INSERT INTO companies (id,name,slug) VALUES (?,?,?)', [id, 'Membership defaults test', id]);
  await fixtureUser('admin', 'admin'); await fixtureUser('foreignAdmin', 'admin', otherCompany);
  await fixtureUser('permittedDietitian', 'dietitian'); await fixtureUser('basicDietitian', 'dietitian');
  for (const [key, permissions] of [
    ['permittedDietitian', { 'clients.create': true, 'payments.view': true, 'payments.manage': true }],
    ['basicDietitian', { 'clients.create': true }],
  ]) await pool.query('INSERT INTO user_permissions (user_id,company_id,permissions_json,updated_by) VALUES (?,?,?,?)',
    [users[key].id, company, JSON.stringify(permissions), users.admin.id]);
  server = app.listen(0, '127.0.0.1'); await once(server, 'listening'); base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  server?.closeAllConnections(); if (server) await new Promise((resolve) => server.close(resolve));
  await pool.end();
});

test('migration preserves a legacy membership and stays safe when run twice', async () => {
  if (!process.env.MEMBERSHIP_TEST_LEGACY_PLAN) return;
  const [rows] = await pool.query('SELECT name,amount,duration FROM program_plans WHERE id=?', [process.env.MEMBERSHIP_TEST_LEGACY_PLAN]);
  assert.equal(rows.length, 1); assert.equal(rows[0].name, 'Legacy membership before defaults');
  assert.equal(rows[0].amount, null); assert.equal(rows[0].duration, null);
});

test('membership APIs persist defaults, preserve partial edits and restrict administration', async () => {
  const plan = await membership({ amount: 1999.95, duration: '6 months' });
  assert.equal(plan.amount, 1999.95); assert.equal(plan.duration, '6 months');
  const partial = await request('admin', `/program-plans/${plan._id}`, 'PATCH', { description: 'More details' });
  assert.equal(partial.status, 200); assert.equal(partial.data.amount, 1999.95); assert.equal(partial.data.duration, '6 months');
  const edited = await request('admin', `/program-plans/${plan._id}`, 'PATCH', { amount: 2500, duration: '12 months' });
  assert.equal(edited.status, 200); assert.equal(edited.data.amount, 2500); assert.equal(edited.data.duration, '12 months');
  const listed = await request('permittedDietitian', '/program-plans?activeOnly=true');
  assert.equal(listed.data.find((item) => item._id === plan._id).amount, 2500);
  assert.equal((await request('permittedDietitian', `/program-plans/${plan._id}`, 'PATCH', { amount: 1 })).status, 403);
  assert.equal((await request('foreignAdmin', `/program-plans/${plan._id}`, 'PATCH', { amount: 1 })).status, 404);
  assert.equal((await request('foreignAdmin', '/program-plans')).data.some((item) => item._id === plan._id), false);
  for (const patch of [{ amount: -1 }, { amount: 0.001 }, { duration: '2 months' }]) {
    assert.equal((await request('admin', `/program-plans/${plan._id}`, 'PATCH', patch)).status, 400);
  }
});

test('admin enrolment copies membership price and term to the same staff/client payment balance', async () => {
  const plan = await membership();
  const client = await createClient({ programPlan: plan._id, assignedDietitian: users.permittedDietitian.id });
  assert.equal(client.planDuration, '3 months'); assert.ok(client.planStartedOn);
  const staff = await request('admin', billPath(client));
  assert.equal(staff.status, 200); assert.equal(staff.data.totalMinor, 300000); assert.equal(staff.data.remainingMinor, 300000);
  assert.equal(staff.data.currency, 'INR'); assert.deepEqual(staff.data.pricing, { baseMinor: 300000, discountMinor: 0 });
  const own = await request(await clientSession(client), '/billing/me');
  assert.equal(own.status, 200); assert.equal(own.data.totalMinor, staff.data.totalMinor);
  assert.equal(own.data.remainingMinor, staff.data.remainingMinor); assert.deepEqual(own.data.pricing, staff.data.pricing);
  const overview = await request('admin', '/billing/overview');
  assert.equal(overview.data.clients.find((item) => item.id === client._id).totalMinor, 300000);
});

test('client-specific overrides and discount persist and catalog edits only affect future enrolments', async () => {
  const plan = await membership();
  const pricing = { baseMinor: 175000, discountMinor: 25000 };
  const client = await createClient({ programPlan: plan._id, planDuration: '6 months',
    billing: { config: { totalMinor: 150000, pricing } } });
  assert.equal(client.planDuration, '6 months');
  assert.equal((await request('admin', billPath(client))).data.totalMinor, 150000);
  assert.deepEqual((await request(await clientSession(client), '/billing/me')).data.pricing, pricing);
  assert.equal((await request('admin', `/program-plans/${plan._id}`, 'PATCH', { amount: 6500, duration: '12 months' })).status, 200);
  const unchanged = await request('admin', `/users/${client._id}`);
  assert.equal(unchanged.data.planDuration, '6 months');
  assert.equal((await request('admin', billPath(client))).data.totalMinor, 150000);
  const future = await createClient({ programPlan: plan._id });
  assert.equal(future.planDuration, '12 months'); assert.equal((await request('admin', billPath(future))).data.totalMinor, 650000);
  // Both fields remain editable after enrolment through their existing authorised endpoints.
  assert.equal((await request('admin', `/users/${client._id}`, 'PATCH', { planDuration: '1 month' })).data.planDuration, '1 month');
  const edited = await request('admin', billPath(client), 'PUT', { totalMinor: 125000, pricing: { baseMinor: 175000, discountMinor: 50000 } });
  assert.equal(edited.status, 200); assert.equal(edited.data.totalMinor, 125000);
});

test('explicitly empty enrolment fields opt out and free memberships configure a zero balance', async () => {
  const plan = await membership();
  const client = await createClient({ programPlan: plan._id, planDuration: null, billing: null });
  assert.equal(client.planDuration, null); assert.equal((await request('admin', billPath(client))).data.configured, false);
  const free = await membership({ amount: 0, duration: '1 month' });
  const enrolled = await createClient({ programPlan: free._id });
  assert.equal(enrolled.planDuration, '1 month');
  const billing = await request('admin', billPath(enrolled));
  assert.equal(billing.data.configured, true); assert.equal(billing.data.totalMinor, 0); assert.equal(billing.data.remainingMinor, 0);
});

test('legacy memberships leave unknown prices and durations unset', async () => {
  const plan = await membership({ amount: null, duration: null });
  const client = await createClient({ programPlan: plan._id });
  assert.equal(client.planDuration, null); assert.equal((await request('admin', billPath(client))).data.configured, false);
  const patched = await request('admin', `/program-plans/${plan._id}`, 'PATCH', { name: 'Renamed legacy membership' });
  assert.equal(patched.data.amount, null); assert.equal(patched.data.duration, null);
});

test('authorised dietitians inherit defaults; client-create permission alone cannot set fees', async () => {
  const plan = await membership({ amount: 1200.25 });
  const allowed = await createClient({ programPlan: plan._id }, 'permittedDietitian');
  assert.equal(allowed.assignedDietitian, users.permittedDietitian.id); assert.equal(allowed.planDuration, '3 months');
  assert.equal((await request('permittedDietitian', billPath(allowed))).data.totalMinor, 120025);
  const basic = await createClient({ programPlan: plan._id }, 'basicDietitian');
  assert.equal(basic.assignedDietitian, users.basicDietitian.id); assert.equal(basic.planDuration, '3 months');
  assert.equal((await request('admin', billPath(basic))).data.configured, false);
  const email = `${randomUUID()}@membership.test`;
  const denied = await request('basicDietitian', '/users', 'POST', { name: 'Denied fee setup', email, password: 'Temporary123!', role: 'client',
    programPlan: plan._id, billing: { config: { totalMinor: 1 } } });
  assert.equal(denied.status, 403);
  const [rows] = await pool.query('SELECT id FROM users WHERE email=?', [email]); assert.equal(rows.length, 0);
});

test('a membership from another company cannot supply client defaults', async () => {
  const foreign = await membership({ amount: 9000 }, 'foreignAdmin');
  const email = `${randomUUID()}@membership.test`;
  const denied = await request('admin', '/users', 'POST', { name: 'Foreign membership', email, password: 'Temporary123!', role: 'client', programPlan: foreign._id });
  assert.equal(denied.status, 400);
  const [rows] = await pool.query('SELECT id FROM users WHERE email=?', [email]); assert.equal(rows.length, 0);
});

test('new enquiry conversion uses the same membership defaults without repricing reconversion', async () => {
  const plan = await membership({ amount: 1800, duration: '6 months' });
  const lead = await request(null, '/enquiries', 'POST', { companySlug: company, goal: 'Feel healthier', name: 'Membership conversion test',
    email: `${randomUUID()}@membership.test`, phone: '+14155552671' });
  assert.equal(lead.status, 201, JSON.stringify(lead.data));
  const converted = await request('admin', `/enquiries/${lead.data._id}`, 'PATCH', { status: 'converted', planId: plan._id,
    password: 'Temporary123!', assignedDietitian: users.permittedDietitian.id });
  assert.equal(converted.status, 200, JSON.stringify(converted.data));
  const id = converted.data.convertedUserId;
  assert.ok(id);
  assert.equal((await request('admin', `/users/${id}`)).data.planDuration, '6 months');
  assert.equal((await request('admin', `/billing/clients/${id}`)).data.totalMinor, 180000);
  assert.equal((await request('admin', `/program-plans/${plan._id}`, 'PATCH', { amount: 9999, duration: '12 months' })).status, 200);
  assert.equal((await request('admin', `/enquiries/${lead.data._id}`, 'PATCH', { status: 'closed', note: 'Reconversion regression' })).status, 200);
  assert.equal((await request('admin', `/enquiries/${lead.data._id}`, 'PATCH', { status: 'converted' })).status, 200);
  assert.equal((await request('admin', `/users/${id}`)).data.planDuration, '6 months');
  assert.equal((await request('admin', `/billing/clients/${id}`)).data.totalMinor, 180000);
});
