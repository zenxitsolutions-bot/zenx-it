import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { assertIntegrationTestsEnabled } from '../integrationOptIn.js';
import { app } from '../../src/app.js';
import { pool } from '../../src/db/pool.js';
import { createSession } from '../../src/models/AuthSession.js';
import { signAccessToken } from '../../src/utils/jwt.js';
import { createEnquiry } from '../../src/models/Enquiry.js';
import { createHistoryEntry } from '../../src/models/EnquiryHistory.js';
import { createCall } from '../../src/models/Call.js';
import { createProgramPlan } from '../../src/models/ProgramPlan.js';

assertIntegrationTestsEnabled();
const company = randomUUID(), otherCompany = randomUUID(), users = {};
let server, base;
const newEmail = () => `${randomUUID()}@conversion.test`;
async function fixtureUser(key, role = 'admin', companyId = company, permissions) {
  const id = randomUUID(), sid = randomUUID(), email = newEmail(), passwordHash = 'conversion-fixture-only';
  await pool.query('INSERT INTO users (id,name,email,password_hash,role,company_id) VALUES (?,?,?,?,?,?)', [id, key, email, passwordHash, role, companyId]);
  if (permissions) await pool.query('INSERT INTO user_permissions (user_id,company_id,permissions_json,updated_by) VALUES (?,?,?,?)', [id, companyId, JSON.stringify(permissions), id]);
  await createSession({ id: sid, kind: 'wellness', accountId: id, companyId, refreshToken: randomUUID(), passwordHash, expiresAt: new Date(Date.now() + 3600000) });
  users[key] = { id, email, token: signAccessToken({ id, role, companyId }, sid) };
}
async function request(actor, path, method = 'GET', body) {
  const response = await fetch(`${base}/api${path}`, { method, headers: { Authorization: `Bearer ${users[actor].token}`, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: response.status, data: await response.json() };
}
const lead = (patch = {}) => createEnquiry({ companyId: company, name: 'Original enquiry name', email: newEmail(), phone: '+14155552671', goal: 'General wellness', ...patch });
const convert = (record, patch = {}, actor = 'admin') => request(actor, `/enquiries/${record.id}`, 'PATCH', {
  status: 'converted', password: 'Temporary123!', billing: null, ...patch,
});
async function getClient(id) {
  const result = await request('admin', `/users/${id}`);
  assert.equal(result.status, 200, JSON.stringify(result.data)); return result.data;
}
async function assertUnconverted(record, email) {
  const [[current]] = await pool.query('SELECT status,converted_user_id FROM enquiries WHERE id=?', [record.id]);
  assert.equal(current.status, 'new'); assert.equal(current.converted_user_id, null);
  const [history] = await pool.query('SELECT id FROM enquiry_history WHERE enquiry_id=?', [record.id]); assert.equal(history.length, 0);
  if (email) { const [rows] = await pool.query('SELECT id FROM users WHERE email=?', [email]); assert.equal(rows.length, 0); }
}
before(async () => {
  for (const id of [company, otherCompany]) await pool.query('INSERT INTO companies (id,name,slug) VALUES (?,?,?)', [id, 'Conversion fields test', id]);
  await fixtureUser('admin'); await fixtureUser('dietitian', 'dietitian'); await fixtureUser('foreign', 'admin', otherCompany);
  await fixtureUser('restricted', 'admin', company, { 'program_plans.view': false, 'contact.view_email': false, 'contact.view_phone': false, 'payments.view': false, 'payments.manage': false });
  server = app.listen(0, '127.0.0.1'); await once(server, 'listening'); base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => { server?.closeAllConnections(); if (server) await new Promise((resolve) => server.close(resolve)); await pool.end(); });

test('conversion saves edited account, care, membership and payment fields while keeping lead history intact', async () => {
  const record = await lead(), editedEmail = newEmail();
  const note = await createHistoryEntry({ enquiryId: record.id, status: 'contacted', note: 'Prefers an evening consultation.' });
  const call = await createCall({ enquiry: record.id, dietitian: users.admin.id, scheduledAt: new Date('2027-03-08T18:00:00Z'), notes: 'Existing follow-up' });
  const plan = await createProgramPlan({ companyId: company, name: 'Conversion care plan', amount: 3000, duration: '3 months' });
  const result = await convert(record, { client: { name: 'Edited client name', email: ` ${editedEmail.toUpperCase()} `, phone: '+919876543210', address: '12 Main Road, Chennai', timezone: 'Asia/Kolkata' },
    planId: plan.id, planDuration: '6 months', assignedDietitian: users.dietitian.id, dietPreference: 'vegetarian', allergies: 'Peanuts',
    billing: { config: { totalMinor: 200000, pricing: { baseMinor: 250000, discountMinor: 50000 }, currency: 'INR' },
      initialPayment: { amountMinor: 50000, method: 'UPI', paidOn: '2026-12-18', reference: 'conversion-receipt', note: 'Deposit' } } });
  assert.equal(result.status, 200, JSON.stringify(result.data));
  const client = await getClient(result.data.convertedUserId);
  assert.equal(client.name, 'Edited client name'); assert.equal(client.email, editedEmail); assert.equal(client.phone, '+919876543210');
  assert.equal(client.address, '12 Main Road, Chennai'); assert.equal(client.timezone, 'Asia/Kolkata'); assert.equal(client.role, 'client'); assert.equal(client.companyId, company);
  assert.equal(client.mustChangePassword, true); assert.equal(client.assignedDietitian, users.dietitian.id); assert.equal(client.programPlan._id, plan.id);
  assert.equal(client.planDuration, '6 months'); assert.ok(client.planStartedOn); assert.equal(client.dietPreference, 'vegetarian'); assert.equal(client.allergies, 'Peanuts');
  const billing = await request('admin', `/billing/clients/${client._id}`);
  assert.equal(billing.data.totalMinor, 200000); assert.equal(billing.data.paidMinor, 50000); assert.equal(billing.data.remainingMinor, 150000);
  assert.deepEqual(billing.data.pricing, { baseMinor: 250000, discountMinor: 50000 }); assert.equal(billing.data.payments[0].reference, 'conversion-receipt');
  const [[oldLead]] = await pool.query('SELECT name,email,phone,converted_user_id FROM enquiries WHERE id=?', [record.id]);
  assert.equal(oldLead.name, record.name); assert.equal(oldLead.email, record.email); assert.equal(oldLead.phone, record.phone); assert.equal(oldLead.converted_user_id, client._id);
  const [[oldCall]] = await pool.query('SELECT client_id,enquiry_id,notes FROM calls WHERE id=?', [call.id]);
  assert.equal(oldCall.client_id, client._id); assert.equal(oldCall.enquiry_id, null); assert.equal(oldCall.notes, 'Existing follow-up');
  const [notes] = await pool.query('SELECT body FROM client_notes WHERE client_id=?', [client._id]); assert.ok(notes.some((entry) => entry.body.includes('Prefers an evening consultation.')));
  const [history] = await pool.query('SELECT id,status FROM enquiry_history WHERE enquiry_id=?', [record.id]);
  assert.ok(history.some((entry) => entry.id === note.id)); assert.equal(history.filter((entry) => entry.status === 'converted').length, 1);
});

test('membership is optional and blank optional contacts clear without removing the password requirement', async () => {
  const record = await lead();
  const result = await convert(record, { client: { name: 'No membership client', email: newEmail(), phone: '', address: '' }, planId: null, planDuration: null });
  assert.equal(result.status, 200, JSON.stringify(result.data));
  const client = await getClient(result.data.convertedUserId);
  assert.equal(client.programPlan, null); assert.equal(client.planDuration, null); assert.equal(client.planStartedOn, null);
  assert.equal(client.phone, null); assert.equal(client.address, null); assert.equal((await request('admin', `/billing/clients/${client._id}`)).data.configured, false);
  const missingPassword = await lead();
  const denied = await request('admin', `/enquiries/${missingPassword.id}`, 'PATCH', { status: 'converted', client: { name: 'Needs password', email: newEmail() }, billing: null });
  assert.equal(denied.status, 400, JSON.stringify(denied.data)); await assertUnconverted(missingPassword);
});

test('omitted legacy and redacted contacts use server lead values without exposing them or requiring membership permission', async () => {
  const record = await lead();
  const hidden = await request('restricted', `/enquiries/${record.id}`);
  assert.equal(hidden.status, 200); assert.equal(Object.hasOwn(hidden.data, 'email'), false); assert.equal(Object.hasOwn(hidden.data, 'phone'), false);
  const result = await convert(record, {}, 'restricted'); assert.equal(result.status, 200, JSON.stringify(result.data));
  assert.equal(Object.hasOwn(result.data, 'email'), false); assert.equal(Object.hasOwn(result.data, 'phone'), false);
  const client = await getClient(result.data.convertedUserId);
  assert.equal(client.name, record.name); assert.equal(client.email, record.email); assert.equal(client.phone, record.phone);
  assert.equal(client.programPlan, null); assert.equal(client.planDuration, null);
});

test('edited normalized email, not original lead email, controls duplicate detection and rollback', async () => {
  const record = await lead(), duplicate = users.admin.email;
  const denied = await convert(record, { client: { email: ` ${duplicate.toUpperCase()} ` } });
  assert.equal(denied.status, 409, JSON.stringify(denied.data)); assert.equal(denied.data.details.code, 'CLIENT_EMAIL_EXISTS'); await assertUnconverted(record);
  const originalExisting = await lead({ email: users.dietitian.email }), editedEmail = newEmail();
  const success = await convert(originalExisting, { client: { email: editedEmail } });
  assert.equal(success.status, 200, JSON.stringify(success.data)); assert.equal((await getClient(success.data.convertedUserId)).email, editedEmail);
  const [[unchanged]] = await pool.query('SELECT email FROM enquiries WHERE id=?', [originalExisting.id]); assert.equal(unchanged.email, users.dietitian.email);
});

test('untrusted nested account controls and invalid contacts fail before any conversion writes', async () => {
  const record = await lead();
  for (const client of [
    { role: 'admin' }, { companyId: otherCompany }, { companySlug: otherCompany }, { isMainAdmin: true }, { permissions: { 'permissions.manage': true } },
    { name: '' }, { email: 'invalid-email' }, { phone: '12345' }, { address: 'x'.repeat(256) }, { timezone: 'Mars/Olympus' },
  ]) {
    const result = await convert(record, { client }); assert.equal(result.status, 400, JSON.stringify({ client, response: result.data }));
    await assertUnconverted(record);
  }
  assert.equal((await convert(await lead({ companyId: otherCompany }))).status, 404);
});

test('payment permission and foreign care-team failures roll back newly edited client details', async () => {
  const record = await lead(), editedEmail = newEmail();
  const denied = await convert(record, { client: { email: editedEmail }, billing: { config: { totalMinor: 10000 } } }, 'restricted');
  assert.equal(denied.status, 403, JSON.stringify(denied.data)); await assertUnconverted(record, editedEmail);
  const foreignDietitian = randomUUID();
  await pool.query('INSERT INTO users (id,name,email,password_hash,role,company_id) VALUES (?,?,?,?,?,?)', [foreignDietitian, 'Foreign dietitian', newEmail(), 'fixture-only', 'dietitian', otherCompany]);
  const badAssignment = await convert(record, { client: { email: editedEmail }, assignedDietitian: foreignDietitian });
  assert.equal(badAssignment.status, 400, JSON.stringify(badAssignment.data)); await assertUnconverted(record, editedEmail);
});

test('reactivating a converted enquiry preserves the client profile and rejects stale full forms', async () => {
  const record = await lead(), email = newEmail();
  const first = await convert(record, { client: { name: 'Agreed client profile', email, address: 'Original address' }, billing: { config: { totalMinor: 125000 } } });
  assert.equal(first.status, 200, JSON.stringify(first.data)); const id = first.data.convertedUserId;
  assert.equal((await request('admin', `/enquiries/${record.id}`, 'PATCH', { status: 'closed', note: 'Reactivation test' })).status, 200);
  const replay = await convert(record, { client: { name: 'Must not overwrite', email: newEmail(), address: 'Replacement address' }, billing: { config: { totalMinor: 1 } } });
  assert.equal(replay.status, 409, JSON.stringify(replay.data)); assert.equal(replay.data.details.code, 'ENQUIRY_ALREADY_CONVERTED');
  const reactivated = await request('admin', `/enquiries/${record.id}`, 'PATCH', { status: 'converted' }); assert.equal(reactivated.status, 200, JSON.stringify(reactivated.data));
  const current = await getClient(id); assert.equal(current.name, 'Agreed client profile'); assert.equal(current.email, email); assert.equal(current.address, 'Original address');
  assert.equal(current.accountStatus, 'active'); assert.equal((await request('admin', `/billing/clients/${id}`)).data.totalMinor, 125000);
  const [[linked]] = await pool.query('SELECT converted_user_id FROM enquiries WHERE id=?', [record.id]); assert.equal(linked.converted_user_id, id);
});

test('parallel conversions with different edited emails create one linked client and one bill', async () => {
  const record = await lead(), emails = [newEmail(), newEmail()];
  const results = await Promise.all(emails.map((email, index) => convert(record, { client: { name: `Concurrent client ${index}`, email }, billing: { config: { totalMinor: 10000 } } })));
  assert.deepEqual(results.map((result) => result.status).sort(), [200, 409], JSON.stringify(results));
  assert.equal(results.find((result) => result.status === 409).data.details.code, 'ENQUIRY_ALREADY_CONVERTED');
  const [created] = await pool.query('SELECT id FROM users WHERE email IN (?,?)', emails); assert.equal(created.length, 1, 'one edited profile may become a client');
  const [[linked]] = await pool.query('SELECT converted_user_id FROM enquiries WHERE id=?', [record.id]); assert.equal(linked.converted_user_id, created[0].id);
  assert.equal(results.find((result) => result.status === 200).data.convertedUserId, created[0].id);
  const [bills] = await pool.query('SELECT client_id FROM client_billing WHERE client_id IN (SELECT id FROM users WHERE email IN (?,?))', emails); assert.equal(bills.length, 1);
});

test('parallel conversions of different leads using one edited email return a friendly duplicate conflict', async () => {
  const records = await Promise.all([lead(), lead()]), email = newEmail();
  const results = await Promise.all(records.map((record) => convert(record, { client: { email }, billing: { config: { totalMinor: 10000 } } })));
  assert.deepEqual(results.map((result) => result.status).sort(), [200, 409], JSON.stringify(results));
  assert.equal(results.find((result) => result.status === 409).data.details.code, 'CLIENT_EMAIL_EXISTS');
  const successful = results.find((result) => result.status === 200), rejectedIndex = results.findIndex((result) => result.status === 409);
  const [clients] = await pool.query('SELECT id FROM users WHERE email=?', [email]); assert.equal(clients.length, 1); assert.equal(clients[0].id, successful.data.convertedUserId);
  await assertUnconverted(records[rejectedIndex]);
  const [bills] = await pool.query('SELECT client_id FROM client_billing WHERE client_id=?', [clients[0].id]); assert.equal(bills.length, 1);
});
