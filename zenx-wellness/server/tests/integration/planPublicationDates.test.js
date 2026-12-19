import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { app } from '../../src/app.js';
import { pool } from '../../src/db/pool.js';
import { createSession } from '../../src/models/AuthSession.js';
import { signAccessToken } from '../../src/utils/jwt.js';
import { assertIntegrationTestsEnabled } from '../integrationOptIn.js';
import { createPlan, updatePlanById } from '../../src/models/Plan.js';

assertIntegrationTestsEnabled();
const company = randomUUID(), foreignCompany = randomUUID(), users = {};
const now = new Date('2026-12-19T03:17:00.000Z');
let server, base;

async function user(key, role, companyId = company, timezone = 'UTC', detectedTimezone = null, permissions) {
  const id = randomUUID(), sid = randomUUID(), passwordHash = 'publication-date-test-only';
  await pool.query('INSERT INTO users (id,name,email,password_hash,role,company_id,assigned_dietitian_id,timezone,detected_timezone) VALUES (?,?,?,?,?,?,?,?,?)',
    [id, key, `${id}@publication.test`, passwordHash, role, companyId, role === 'client' ? users.dietitian.id : null, timezone, detectedTimezone]);
  if (permissions) await pool.query('INSERT INTO user_permissions (user_id,company_id,permissions_json,updated_by) VALUES (?,?,?,?)', [id, companyId, JSON.stringify(permissions), id]);
  await createSession({ id: sid, kind: 'wellness', accountId: id, companyId, refreshToken: randomUUID(), passwordHash, expiresAt: new Date(Date.now() + 3600000) });
  users[key] = { id, sid, role, companyId };
}

async function request(actor, path, method = 'GET', body) {
  const user = users[actor];
  const token = signAccessToken({ id: user.id, role: user.role, companyId: user.companyId }, user.sid);
  const response = await fetch(`${base}/api${path}`, { method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: response.status, data: await response.json() };
}

const content = (patch = {}) => ({ title: 'Date policy diet', week: '2026-12-18', weekEnd: '2026-12-24',
  meals: [{ day: 'Monday', time: '8:00 AM', mealType: 'Breakfast', customTitle: 'Idli', servings: 1 }], ...patch });
async function draft(client = 'india', patch = {}) {
  const result = await request('dietitian', '/plans', 'POST', { client: users[client].id, ...content(patch) });
  assert.equal(result.status, 201, JSON.stringify(result.data)); return result.data;
}
function denied(result, earliestDate = '2026-12-19', timezone = 'Asia/Kolkata') {
  assert.equal(result.status, 400, JSON.stringify(result.data));
  assert.deepEqual(result.data.details, { code: 'PLAN_START_IN_PAST', field: 'week', earliestDate, timezone });
}
const replacement = (row, patch = {}) => ({ ...content({ title: row.title, week: row.week, weekEnd: row.weekEnd }),
  client: row.client, expectedPlanId: row._id, expectedUpdatedAt: row.updatedAt,
  expectedMealState: row.meals.map(({ day, time, completed, swapRequested }) => ({ day, time, completed, swapRequested })), ...patch });

before(async () => {
  for (const id of [company, foreignCompany]) await pool.query('INSERT INTO companies (id,name,slug) VALUES (?,?,?)', [id, 'Publication date regression', id]);
  await user('admin', 'admin'); await user('dietitian', 'dietitian'); await user('otherDietitian', 'dietitian');
  await user('restricted', 'dietitian', company, 'UTC', null, { 'diet_plans.publish': false });
  await user('chicago', 'client', company, 'Asia/Kolkata', 'America/Chicago');
  await user('india', 'client', company, 'America/Chicago', 'Asia/Kolkata');
  await user('utc', 'client', company, 'UTC', 'Invalid/Zone');
  await user('anotherIndia', 'client', company, 'Asia/Kolkata');
  await user('foreign', 'client', foreignCompany);
  server = app.listen(0, '127.0.0.1'); await once(server, 'listening'); base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => { server?.closeAllConnections(); if (server) await new Promise((resolve) => server.close(resolve)); await pool.end(); });

test('draft publication and direct published creation respect client-local today and rollback rejected writes', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now });
  const row = await draft();
  denied(await request('dietitian', `/plans/${row._id}`, 'PATCH', { published: true }));
  const stored = await request('dietitian', `/plans/${row._id}`);
  assert.equal(stored.status, 200); assert.equal(stored.data.published, false); assert.deepEqual(stored.data.meals, row.meals);
  denied(await request('admin', '/plans', 'POST', { ...content(), client: users.india.id, dietitian: users.dietitian.id, published: true }));
  const chicago = await request('dietitian', '/plans', 'POST', { ...content(), client: users.chicago.id, published: true });
  assert.equal(chicago.status, 201, JSON.stringify(chicago.data)); assert.equal(chicago.data.published, true);
  const today = await draft('india', { week: '2026-12-19', weekEnd: '2026-12-25' });
  assert.equal((await request('dietitian', `/plans/${today._id}`, 'PATCH', { published: true })).status, 200);
  const utc = await draft('utc'); denied(await request('dietitian', `/plans/${utc._id}`, 'PATCH', { published: true }), '2026-12-19', 'UTC');
  const [[count]] = await pool.query('SELECT COUNT(*) AS count FROM plans WHERE client_id=?', [users.india.id]);
  assert.equal(Number(count.count), 2, 'failed create must not insert a hidden draft or live plan');
  await assert.rejects(createPlan({ ...content(), client: users.india.id, dietitian: users.dietitian.id, published: true }), (error) => error.details?.code === 'PLAN_START_IN_PAST');
  await assert.rejects(updatePlanById(row._id, { published: true }), (error) => error.details?.code === 'PLAN_START_IN_PAST');
});

test('published ongoing plans retain content edits, swaps, history reads and withdrawal while changed clients/dates are checked', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now });
  const row = await draft('india', { week: '2026-12-17', weekEnd: '2026-12-23' });
  // Existing historical data is a fixture, not a newly backdated publication.
  await pool.query('UPDATE plans SET published=1 WHERE id=?', [row._id]);
  await pool.query('UPDATE plan_meals SET swap_requested=1 WHERE plan_id=?', [row._id]);
  const live = (await request('dietitian', `/plans/${row._id}`)).data;
  const swap = await request('dietitian', `/plans/${row._id}/meals/0/swap`, 'POST', {
    expectedUpdatedAt: live.updatedAt, customTitle: 'Vegetable dosa', servings: 1,
  });
  assert.equal(swap.status, 200, JSON.stringify(swap.data)); assert.equal(swap.data.meals[0].swapRequested, false);
  assert.equal((await request('dietitian', `/plans/${row._id}`, 'PATCH', { title: 'Updated care plan', published: true })).status, 200);
  denied(await request('dietitian', `/plans/${row._id}`, 'PATCH', { week: '2026-12-16', weekEnd: '2026-12-22' }));
  denied(await request('dietitian', `/plans/${row._id}`, 'PATCH', { week: '2026-12-17', weekEnd: '2026-12-24' }));
  denied(await request('dietitian', `/plans/${row._id}`, 'PATCH', { client: users.anotherIndia.id }));
  const withdrawn = await request('dietitian', `/plans/${row._id}`, 'PATCH', { published: false });
  assert.equal(withdrawn.status, 200); assert.equal(withdrawn.data.published, false);
  denied(await request('dietitian', `/plans/${row._id}`, 'PATCH', { published: true }));
  const future = await request('dietitian', `/plans/${row._id}`, 'PATCH', { week: '2026-12-20', weekEnd: '2026-12-26', published: true });
  assert.equal(future.status, 200, JSON.stringify(future.data)); assert.equal(future.data.published, true);
});

test('saved-template publication checks new assignments and date changes but preserves same-date ongoing edits', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now });
  const payload = { ...content(), client: users.anotherIndia.id, expectedPlanId: null };
  denied(await request('dietitian', '/plan-templates/assign', 'POST', payload));
  const [[empty]] = await pool.query('SELECT COUNT(*) AS count FROM plans WHERE client_id=?', [users.anotherIndia.id]); assert.equal(Number(empty.count), 0);
  const row = await draft('anotherIndia', { week: '2026-12-01', weekEnd: '2026-12-07' });
  denied(await request('dietitian', '/plan-templates/assign', 'POST', replacement(row)));
  await pool.query('UPDATE plans SET published=1 WHERE id=?', [row._id]);
  const current = (await request('dietitian', `/plans/${row._id}`)).data;
  const edited = await request('dietitian', '/plan-templates/assign', 'POST', replacement(current, { title: 'Live client diet revised' }));
  assert.equal(edited.status, 200, JSON.stringify(edited.data));
  denied(await request('dietitian', '/plan-templates/assign', 'POST', replacement(edited.data, { weekEnd: '2026-12-08' })));
  const today = await request('dietitian', '/plan-templates/assign', 'POST', { ...content({ week: '2026-12-19', weekEnd: '2026-12-25' }), client: users.anotherIndia.id, expectedPlanId: null });
  assert.equal(today.status, 200, JSON.stringify(today.data));
});

test('template library edits and draft edits remain unrestricted and overview provides client timezone fields', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now });
  const saved = await request('dietitian', '/plan-templates', 'POST', content({ week: '2020-01-01', weekEnd: '2020-01-07' }));
  assert.equal(saved.status, 201, JSON.stringify(saved.data));
  const edited = await request('dietitian', `/plan-templates/${saved.data._id}`, 'PATCH', { ...content({ week: '2019-01-01', weekEnd: '2019-01-07' }), expectedVersion: saved.data.version });
  assert.equal(edited.status, 200, JSON.stringify(edited.data));
  const row = await draft('india', { week: '2020-01-01', weekEnd: '2020-01-07' });
  assert.equal((await request('dietitian', `/plans/${row._id}`, 'PATCH', { week: '2019-01-01', weekEnd: '2019-01-07', title: 'Old draft edited' })).status, 200);
  const roster = await request('dietitian', '/plans/overview');
  const client = roster.data.find((entry) => entry._id === users.chicago.id);
  assert.equal(client.timezone, 'Asia/Kolkata'); assert.equal(client.detectedTimezone, 'America/Chicago');
});

test('date validation does not bypass company, assigned-client or publish permissions', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now });
  assert.equal((await request('dietitian', '/plans', 'POST', { ...content(), client: users.foreign.id, published: true })).status, 404);
  assert.equal((await request('otherDietitian', '/plans', 'POST', { ...content(), client: users.india.id, published: true })).status, 403);
  assert.equal((await request('restricted', '/plans', 'POST', { ...content(), client: users.india.id, published: true })).status, 403);
  assert.equal((await request('india', '/plan-templates/assign', 'POST', { ...content(), client: users.india.id, expectedPlanId: null })).status, 403);
});
