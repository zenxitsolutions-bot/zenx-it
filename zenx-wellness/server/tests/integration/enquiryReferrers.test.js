import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { assertIntegrationTestsEnabled } from '../integrationOptIn.js';
import { app } from '../../src/app.js';
import { pool } from '../../src/db/pool.js';
import { createSession } from '../../src/models/AuthSession.js';
import { signAccessToken } from '../../src/utils/jwt.js';
import { createEnquiry, withEnquiryReferrerNames } from '../../src/models/Enquiry.js';

assertIntegrationTestsEnabled();
const company = randomUUID(), foreignCompany = randomUUID(), users = {}, leads = {};
const code = 'ENQUIRYREFERRERTEST';
let server, base;

async function user(key, role, companyId = company, permissions, assigned = null) {
  const id = randomUUID(), sid = randomUUID(), passwordHash = 'referrer-test-only';
  const email = `${id}@referrer.test`, phone = '+14155552670';
  await pool.query('INSERT INTO users (id,name,email,phone,password_hash,role,company_id,assigned_dietitian_id) VALUES (?,?,?,?,?,?,?,?)',
    [id, key, email, phone, passwordHash, role, companyId, assigned]);
  if (permissions) await pool.query('INSERT INTO user_permissions (user_id,company_id,permissions_json,updated_by) VALUES (?,?,?,?)',
    [id, companyId, JSON.stringify(permissions), id]);
  await createSession({ id: sid, kind: 'wellness', accountId: id, companyId, refreshToken: randomUUID(), passwordHash, expiresAt: new Date(Date.now() + 3600000) });
  users[key] = { id, email, phone, token: signAccessToken({ id, role, companyId }, sid) };
}

async function lead(key, companyId = company, referrer, referralCompany = companyId) {
  const created = await createEnquiry({ companyId, name: key, goal: 'General wellness', email: `${randomUUID()}@referrer.test`, phone: '+14155552671' });
  leads[key] = created;
  if (referrer) await pool.query(`INSERT INTO client_referrals
    (id,company_id,referrer_id,enquiry_id,friend_email,currency,referrer_minor,friend_minor,minimum_minor)
    VALUES (?,?,?,?,?,'INR',20000,10000,10000)`, [randomUUID(), referralCompany, users[referrer].id, created.id, created.email]);
  return created;
}

async function request(actor, path, method = 'GET', body) {
  const response = await fetch(`${base}/api${path}`, { method, headers: {
    ...(actor ? { Authorization: `Bearer ${users[actor].token}` } : {}), 'Content-Type': 'application/json',
  }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: response.status, data: await response.json() };
}

function assertNameOnly(row, expected) {
  assert.equal(row.referrerName, expected);
  assert.deepEqual(Object.keys(row).filter((key) => /^(referrer|referral|referred)/i.test(key)), ['referrerName']);
  assert.equal(JSON.stringify(row).includes(users.assignedReferrer.email), false);
  assert.equal(JSON.stringify(row).includes(users.assignedReferrer.phone), false);
}

before(async () => {
  for (const id of [company, foreignCompany]) await pool.query('INSERT INTO companies (id,name,slug) VALUES (?,?,?)', [id, 'Enquiry referrer test', id]);
  await user('admin', 'admin');
  await user('readOnly', 'admin', company, { 'referrals.view': false, 'referrals.manage': false, 'enquiries.manage': false, 'contact.view_email': false, 'contact.view_phone': false });
  await user('blocked', 'admin', company, { 'enquiries.view': false, 'referrals.view': true });
  await user('dietitian', 'dietitian', company, { 'enquiries.view': true, 'referrals.view': true });
  await user('assignedReferrer', 'client', company, undefined, users.dietitian.id);
  await user('unassignedReferrer', 'client');
  await user('foreignAdmin', 'admin', foreignCompany);
  await user('foreignReferrer', 'client', foreignCompany);
  await lead('Referred lead', company, 'assignedReferrer');
  await lead('Unassigned referrer lead', company, 'unassignedReferrer');
  await lead('Plain lead');
  await lead('Foreign lead', foreignCompany, 'foreignReferrer');
  await lead('Mismatched referral company', company, 'foreignReferrer', foreignCompany);
  await lead('Mismatched referrer company', company, 'foreignReferrer');
  await lead('Non-client referrer', company, 'admin');
  await pool.query(`INSERT INTO referral_settings (company_id,enabled,currency,referrer_minor,friend_minor,minimum_minor,updated_by)
    VALUES (?,TRUE,'INR',20000,10000,10000,?)`, [company, users.admin.id]);
  await pool.query('INSERT INTO referral_codes (client_id,company_id,code) VALUES (?,?,?)', [users.assignedReferrer.id, company, code]);
  server = app.listen(0, '127.0.0.1'); await once(server, 'listening'); base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => { server?.closeAllConnections(); if (server) await new Promise((resolve) => server.close(resolve)); await pool.end(); });

test('enquiry readers see the referrer name without rewards or contact-detail access', async () => {
  assert.equal((await request('readOnly', '/referrals')).status, 403);
  const list = await request('readOnly', '/enquiries?limit=100');
  assert.equal(list.status, 200, JSON.stringify(list.data));
  assert.equal(list.data.total, 6); assert.equal(list.data.enquiries.length, 6);
  const row = list.data.enquiries.find((entry) => entry._id === leads['Referred lead'].id);
  assertNameOnly(row, 'assignedReferrer');
  assert.equal(Object.hasOwn(row, 'email'), false); assert.equal(Object.hasOwn(row, 'phone'), false);
  const detail = await request('readOnly', `/enquiries/${row._id}`);
  assert.equal(detail.status, 200); assertNameOnly(detail.data, 'assignedReferrer');
  assert.equal(Object.hasOwn(detail.data, 'email'), false); assert.equal(Object.hasOwn(detail.data, 'phone'), false);
  assert.equal(list.data.enquiries.find((entry) => entry._id === leads['Unassigned referrer lead'].id).referrerName, 'unassignedReferrer');
});

test('unreferred and invalid cross-company referral links return null without exposing foreign names', async () => {
  const list = await request('admin', '/enquiries?limit=100');
  assert.equal(list.status, 200); assert.equal(list.data.enquiries.some((entry) => entry._id === leads['Foreign lead'].id), false);
  for (const key of ['Plain lead', 'Mismatched referral company', 'Mismatched referrer company', 'Non-client referrer']) {
    assert.equal(list.data.enquiries.find((entry) => entry._id === leads[key].id).referrerName, null, key);
    const detail = await request('admin', `/enquiries/${leads[key].id}`);
    assert.equal(detail.status, 200); assert.equal(detail.data.referrerName, null, key);
  }
  assert.equal(JSON.stringify(list.data).includes('foreignReferrer'), false);
  assert.equal((await request('admin', `/enquiries/${leads['Foreign lead'].id}`)).status, 404);
  assert.equal((await request('admin', `/enquiries/${leads['Foreign lead'].id}`, 'PATCH', { status: 'contacted', note: 'Must not change' })).status, 404);
  assert.equal((await request('foreignAdmin', `/enquiries/${leads['Referred lead'].id}`)).status, 404);
  const foreign = await request('foreignAdmin', '/enquiries');
  assert.equal(foreign.data.total, 1); assertNameOnly(foreign.data.enquiries[0], 'foreignReferrer');
});

test('existing permission and role restrictions still protect referred enquiries, including assigned clients', async () => {
  for (const actor of [null, 'blocked', 'dietitian', 'assignedReferrer']) {
    const expected = actor ? 403 : 401;
    assert.equal((await request(actor, '/enquiries')).status, expected, `${actor}: list`);
    for (const key of ['Referred lead', 'Unassigned referrer lead']) {
      assert.equal((await request(actor, `/enquiries/${leads[key].id}`)).status, expected, `${actor}: ${key}`);
      assert.equal((await request(actor, `/enquiries/${leads[key].id}`, 'PATCH', { status: 'contacted', note: 'Denied' })).status, expected);
    }
  }
  assert.equal((await request('readOnly', `/enquiries/${leads['Referred lead'].id}`, 'PATCH', { status: 'contacted', note: 'Denied write' })).status, 403);
});

test('public submission keeps attribution private, while all authorised update branches retain it', async () => {
  const payload = { companySlug: company, referralCode: code, goal: 'General wellness', name: 'New referred lead',
    email: `${randomUUID()}@referrer.test`, phone: '+14155552671' };
  const created = await request(null, '/enquiries', 'POST', payload);
  assert.equal(created.status, 201, JSON.stringify(created.data));
  assert.equal(Object.hasOwn(created.data, 'referrerName'), false);
  assert.equal(JSON.stringify(created.data).includes('assignedReferrer'), false);
  const path = `/enquiries/${created.data._id}`;
  assertNameOnly((await request('readOnly', path)).data, 'assignedReferrer');
  for (const body of [
    { status: 'contacted', note: 'Discussed the referral' },
    { status: 'follow-up', assignedTo: users.admin.id, scheduledAt: '2028-01-10T16:00:00.000Z', note: 'Booked a consultation' },
    { status: 'converted', password: 'Temporary123!', assignedDietitian: users.dietitian.id, billing: null },
  ]) {
    const updated = await request('admin', path, 'PATCH', body);
    assert.equal(updated.status, 200, JSON.stringify(updated.data)); assertNameOnly(updated.data, 'assignedReferrer');
  }
  const [[referral]] = await pool.query('SELECT friend_id,approved_at,referrer_minor,friend_minor FROM client_referrals WHERE enquiry_id=?', [created.data._id]);
  assert.ok(referral.friend_id); assert.equal(referral.approved_at, null);
  assert.equal(Number(referral.referrer_minor), 20000); assert.equal(Number(referral.friend_minor), 10000);
  const [[credits]] = await pool.query('SELECT COUNT(*) AS count FROM referral_credits WHERE company_id=?', [company]);
  assert.equal(Number(credits.count), 0, 'reading attribution must not issue rewards');
});

test('batch attribution uses one lookup for a whole page and no lookup for an empty page', async () => {
  let queries = 0;
  const conn = { query: (...args) => { queries += 1; return pool.query(...args); } };
  const records = Object.values(leads).filter((record) => record.companyId === company);
  const rows = await withEnquiryReferrerNames(records, company, conn);
  assert.equal(queries, 1); assert.equal(rows.length, records.length);
  assert.equal(rows.find((row) => row.id === leads['Referred lead'].id).referrerName, 'assignedReferrer');
  assert.equal(rows.find((row) => row.id === leads['Plain lead'].id).referrerName, null);
  assert.deepEqual(await withEnquiryReferrerNames([], company, conn), []); assert.equal(queries, 1);
  await assert.rejects(withEnquiryReferrerNames(records, null, conn), /companyId is required/);
});
