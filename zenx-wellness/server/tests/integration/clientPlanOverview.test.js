import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { app } from '../../src/app.js';
import { pool } from '../../src/db/pool.js';
import { createSession } from '../../src/models/AuthSession.js';
import { signAccessToken } from '../../src/utils/jwt.js';
import { assertIntegrationTestsEnabled } from '../integrationOptIn.js';

assertIntegrationTestsEnabled();
const company = randomUUID(), foreignCompany = randomUUID(), users = {}, plans = {};
let server, base;

async function makeUser(key, role, companyId = company, assigned = null) {
  const id = randomUUID(), sid = randomUUID(), passwordHash = 'overview-test-only';
  await pool.query('INSERT INTO users (id,name,email,password_hash,role,company_id,assigned_dietitian_id) VALUES (?,?,?,?,?,?,?)',
    [id, key, `${id}@overview.test`, passwordHash, role, companyId, assigned]);
  await createSession({ id: sid, kind: 'wellness', accountId: id, companyId, refreshToken: randomUUID(), passwordHash, expiresAt: new Date(Date.now() + 3600000) });
  users[key] = { id, token: signAccessToken({ id, role, companyId }, sid) };
}

async function makePlan(key, client, dietitian, week, published = false) {
  const id = randomUUID();
  await pool.query('INSERT INTO plans (id,client_id,dietitian_id,title,week,week_end,published,reusable) VALUES (?,?,?,?,?,?,?,?)',
    [id, users[client].id, users[dietitian].id, key, week, week, published, true]);
  plans[key] = id;
}

async function request(key) {
  const response = await fetch(`${base}/api/plans/overview`, { headers: { Authorization: `Bearer ${users[key].token}` } });
  return { status: response.status, data: await response.json() };
}

before(async () => {
  for (const id of [company, foreignCompany]) await pool.query('INSERT INTO companies (id,name,slug) VALUES (?,?,?)', [id, 'Overview regression', id]);
  await makeUser('admin', 'admin'); await makeUser('dietitian', 'dietitian'); await makeUser('otherDietitian', 'dietitian');
  await makeUser('client', 'client', company, users.dietitian.id);
  await makeUser('noPlanClient', 'client', company, users.dietitian.id);
  await makeUser('otherClient', 'client', company, users.otherDietitian.id);
  await makeUser('foreignDietitian', 'dietitian', foreignCompany);
  await makeUser('foreignClient', 'client', foreignCompany, users.foreignDietitian.id);
  const program = randomUUID();
  await pool.query('INSERT INTO program_plans (id,company_id,name) VALUES (?,?,?)', [program, company, 'Wellness membership']);
  await pool.query("UPDATE users SET program_plan_id=?,plan_duration='3 months',plan_started_on='2027-01-01' WHERE id=?", [program, users.client.id]);
  for (const [client, date, weight] of [['client', '2027-01-03', 80], ['client', '2027-01-10', 78.5], ['otherClient', '2027-01-12', 50]]) {
    await pool.query('INSERT INTO progress (id,client_id,date,weight) VALUES (?,?,?,?)', [randomUUID(), users[client].id, date, weight]);
  }
  await makePlan('Published week', 'client', 'dietitian', '2027-01-04', true);
  await makePlan('Future draft', 'client', 'dietitian', '2027-01-11');
  await makePlan('Another author', 'client', 'otherDietitian', '2027-01-18');
  await makePlan('Other client week', 'otherClient', 'otherDietitian', '2027-01-11');
  await makePlan('Foreign week', 'foreignClient', 'foreignDietitian', '2027-01-11');
  server = app.listen(0, '127.0.0.1'); await once(server, 'listening'); base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => { server?.closeAllConnections(); if (server) await new Promise(resolve => server.close(resolve)); await pool.end(); });

test('admin roster contains current membership, latest weight and summary-only assigned weeks within company', async () => {
  const result = await request('admin');
  assert.equal(result.status, 200, JSON.stringify(result.data));
  assert.equal(result.data.length, 3);
  assert.ok(!result.data.some(row => row._id === users.foreignClient.id));
  const row = result.data.find(client => client._id === users.client.id);
  assert.equal(row.programPlan.name, 'Wellness membership');
  assert.equal(row.planDuration, '3 months'); assert.equal(row.planStartedOn, '2027-01-01'); assert.equal(row.planEndDate, '2027-04-01');
  assert.deepEqual(row.latestWeight, { weight: 78.5, date: '2027-01-10' });
  assert.equal(row.plans.length, 3); assert.equal(row.plans[0].title, 'Another author');
  assert.equal(row.plans.find(plan => plan._id === plans['Published week']).published, true);
  for (const client of result.data) {
    assert.ok(!('passwordHash' in client)); assert.ok(!('email' in client));
    assert.ok(client.plans.every(plan => !('meals' in plan)));
  }
});

test('dietitian roster preserves assigned-client and plan-author boundaries, including clients without plans', async () => {
  const result = await request('dietitian');
  assert.equal(result.status, 200); assert.equal(result.data.length, 2);
  assert.ok(result.data.every(row => row.assignedDietitian === users.dietitian.id));
  const row = result.data.find(client => client._id === users.client.id);
  assert.deepEqual(row.plans.map(plan => plan.title), ['Future draft', 'Published week']);
  const empty = result.data.find(client => client._id === users.noPlanClient.id);
  assert.deepEqual(empty.plans, []); assert.equal(empty.latestWeight, null); assert.equal(empty.programPlan, null);
});

test('overview rejects client self-service roles and staff without plan-view permission', async () => {
  assert.equal((await request('client')).status, 403);
  await pool.query('INSERT INTO user_permissions (user_id,company_id,permissions_json,updated_by) VALUES (?,?,?,?)',
    [users.otherDietitian.id, company, JSON.stringify({ 'diet_plans.view': false }), users.admin.id]);
  assert.equal((await request('otherDietitian')).status, 403);
});
