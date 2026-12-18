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
const company = randomUUID(), users = {}, originalRecipe = randomUUID(), replacementRecipe = randomUUID();
let server, base;
const mealState = (plan) => plan.meals.map(({ day, time, completed, swapRequested }) => ({ day, time, completed, swapRequested }));
const apiMeals = (plan) => plan.meals.map((meal) => ({ ...meal, recipe: meal.recipe?._id ?? null }));
async function makeUser(key, role, assigned = null) {
  const id = randomUUID(), sid = randomUUID(), passwordHash = 'swap-isolation-fixture-only';
  await pool.query('INSERT INTO users (id,name,email,password_hash,role,company_id,assigned_dietitian_id) VALUES (?,?,?,?,?,?,?)',
    [id, key, `${id}@swap-isolation.test`, passwordHash, role, company, assigned]);
  await createSession({ id: sid, kind: 'wellness', accountId: id, companyId: company, refreshToken: randomUUID(), passwordHash, expiresAt: new Date(Date.now() + 3600000) });
  users[key] = { id, token: signAccessToken({ id, role, companyId: company }, sid) };
}
async function request(actor, path, method = 'GET', body) {
  const response = await fetch(`${base}/api${path}`, { method,
    headers: { Authorization: `Bearer ${users[actor].token}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined });
  return { status: response.status, data: response.status === 204 ? null : await response.json() };
}
async function loadPlan(id, actor = 'dietitian') {
  const response = await request(actor, `/plans/${id}`);
  assert.equal(response.status, 200, JSON.stringify(response.data));
  return response.data;
}
async function status(actor, plan, index, patch) {
  const response = await request(actor, `/plans/${plan._id}/meals/${index}`, 'PATCH', patch);
  assert.equal(response.status, 200, JSON.stringify(response.data));
  return response.data;
}
async function templates() {
  const response = await request('dietitian', '/plan-templates');
  assert.equal(response.status, 200, JSON.stringify(response.data));
  return response.data.sort((a, b) => a._id.localeCompare(b._id));
}
before(async () => {
  await pool.query('INSERT INTO companies (id,name,slug) VALUES (?,?,?)', [company, 'Swap isolation regression', company]);
  await makeUser('dietitian', 'dietitian');
  await makeUser('otherDietitian', 'dietitian');
  await makeUser('clientA', 'client', users.dietitian.id);
  await makeUser('clientB', 'client', users.dietitian.id);
  for (const [id, title] of [[originalRecipe, 'Rice and dal'], [replacementRecipe, 'Vegetable khichdi']]) {
    await pool.query('INSERT INTO recipes (id,title,meal_type,prep_time,ingredients,instructions,created_by) VALUES (?,?,?,?,?,?,?)',
      [id, title, 'Lunch', '10 min', `${title} ingredients`, 'Cook and serve warm', users.dietitian.id]);
  }
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  server?.closeAllConnections();
  if (server) await new Promise((resolve) => server.close(resolve));
  await pool.end();
});

test('reviewing a client swap changes only that assigned meal, leaving reusable templates, recipes and other clients untouched', async () => {
  const schedule = { title: 'Reusable three-day care plan', week: '2028-06-12', weekEnd: '2028-06-14', meals: [
    { day: 'Monday', time: '8:00 AM', mealType: 'Breakfast', customTitle: 'Idli', notes: 'Keep this breakfast note' },
    { day: 'Monday', time: '1:00 PM', mealType: 'Lunch', recipe: originalRecipe, servings: 1 },
    { day: 'Monday', time: '7:00 PM', mealType: 'Dinner', customTitle: 'Vegetable soup' },
  ] };
  const saved = await request('dietitian', '/plan-templates', 'POST', schedule);
  assert.equal(saved.status, 201, JSON.stringify(saved.data));
  async function assign(actor) {
    const response = await request('dietitian', '/plan-templates/assign', 'POST', { ...schedule, client: users[actor].id, expectedPlanId: null });
    assert.equal(response.status, 200, JSON.stringify(response.data));
    return response.data;
  }
  let clientA = await assign('clientA'), clientB = await assign('clientB');
  // Materialize a legacy reusable snapshot too: a swap must not rewrite either saved-plan form.
  assert.equal((await request('dietitian', `/plans/${clientA._id}`, 'PATCH', { reusable: true })).status, 200);
  clientA = await status('clientA', clientA, 0, { completed: true });
  clientA = await status('clientA', clientA, 1, { swapRequested: true });
  clientA = await status('clientA', clientA, 2, { swapRequested: true });
  clientB = await status('clientB', clientB, 1, { swapRequested: true });
  const beforeTemplates = await templates();
  const beforeRecipes = (await request('dietitian', '/recipes')).data;
  const beforeOtherClient = await loadPlan(clientB._id, 'clientB');
  const body = { expectedUpdatedAt: clientA.updatedAt, recipe: replacementRecipe, servings: 1 };
  const resolved = await request('dietitian', `/plans/${clientA._id}/meals/1/swap`, 'POST', body);
  assert.equal(resolved.status, 200, JSON.stringify(resolved.data));
  const visible = await loadPlan(clientA._id, 'clientA');
  assert.equal(visible.meals[1].recipe._id, replacementRecipe);
  assert.equal(visible.meals[1].swapRequested, false);
  assert.ok(Number.isFinite(Date.parse(visible.meals[1].swapResolvedAt)));
  assert.deepEqual(visible.meals[0], clientA.meals[0], 'unrelated completion and notes are retained');
  assert.deepEqual(visible.meals[2], clientA.meals[2], 'another pending request is retained');
  assert.deepEqual(await loadPlan(clientB._id, 'clientB'), beforeOtherClient);
  assert.deepEqual(await templates(), beforeTemplates, 'both detached and legacy reusable template versions remain identical');
  assert.deepEqual((await request('dietitian', '/recipes')).data, beforeRecipes, 'catalog food is not edited by a client swap');
  const [notices] = await pool.query("SELECT body FROM notifications WHERE user_id=? AND type='meal-swap'", [users.clientA.id]);
  const [[emails]] = await pool.query("SELECT COUNT(*) AS count FROM email_log WHERE related_entity_id=? AND template_key='meal-swap-fulfilled'", [users.clientA.id]);
  assert.equal(notices.length, 1); assert.equal(Number(emails.count), 1);
  assert.match(notices[0].body, /Rice and dal.*Vegetable khichdi/);
  const [[otherNotices]] = await pool.query("SELECT COUNT(*) AS count FROM notifications WHERE user_id=? AND type='meal-swap'", [users.clientB.id]);
  assert.equal(Number(otherNotices.count), 0);
  const retry = await request('dietitian', `/plans/${clientA._id}/meals/1/swap`, 'POST', body);
  assert.ok([400, 409].includes(retry.status), JSON.stringify(retry.data));
  const [[afterCount]] = await pool.query("SELECT COUNT(*) AS count FROM notifications WHERE user_id=? AND type='meal-swap'", [users.clientA.id]);
  assert.equal(Number(afterCount.count), 1, 'retry does not notify twice');
});

async function pendingPlan(month) {
  const result = await request('dietitian', '/plan-templates/assign', 'POST', {
    title: 'Pending client lunch', client: users.clientA.id, expectedPlanId: null,
    week: `2028-${month}-03`, weekEnd: `2028-${month}-05`,
    meals: [{ day: 'Monday', time: '1:00 PM', mealType: 'Lunch', recipe: originalRecipe, servings: 1 }],
  });
  assert.equal(result.status, 200, JSON.stringify(result.data));
  return status('clientA', result.data, 0, { swapRequested: true });
}

test('focused swap review rejects unrelated fields, unchanged food and missing staff permissions without losing the request', async () => {
  const plan = await pendingPlan('07'), path = `/plans/${plan._id}/meals/0/swap`;
  const original = await loadPlan(plan._id, 'clientA'), originalTemplates = await templates();
  const body = { expectedUpdatedAt: plan.updatedAt, recipe: replacementRecipe, servings: 1 };
  assert.deepEqual(await loadPlan(plan._id, 'clientA'), original, 'review-only reads do not save or resolve');
  for (const invalid of [{ day: 'Tuesday' }, { client: users.clientB.id }, { meals: [] }, { completed: true },
    { customTitle: 'Both sources are forbidden' }, { servings: 0 }, { recipe: null }]) {
    const result = await request('dietitian', path, 'POST', { ...body, ...invalid });
    assert.equal(result.status, 400, JSON.stringify(result.data));
  }
  assert.equal((await request('dietitian', path, 'POST', { ...body, recipe: originalRecipe })).status, 400);
  assert.equal((await request('dietitian', path, 'POST', { ...body, recipe: randomUUID() })).status, 403);
  assert.equal((await request('clientA', path, 'POST', body)).status, 403);
  assert.equal((await request('otherDietitian', path, 'POST', body)).status, 403);
  await pool.query('INSERT INTO user_permissions (user_id,company_id,permissions_json,updated_by) VALUES (?,?,?,?)',
    [users.dietitian.id, company, JSON.stringify({ 'diet_plans.publish': false }), users.dietitian.id]);
  try { assert.equal((await request('dietitian', path, 'POST', body)).status, 403); }
  finally { await pool.query('DELETE FROM user_permissions WHERE user_id=?', [users.dietitian.id]); }
  assert.deepEqual(await loadPlan(plan._id, 'clientA'), original);
  assert.deepEqual(await templates(), originalTemplates);
});

test('focused swap rejects a stale staff review even when meal completion and request flags are unchanged', async () => {
  const plan = await pendingPlan('08');
  const reviewed = { expectedUpdatedAt: plan.updatedAt, customTitle: 'Manual replacement lunch', servings: 1 };
  const edit = await request('dietitian', `/plans/${plan._id}`, 'PATCH', {
    meals: apiMeals(plan).map((meal) => ({ ...meal, notes: 'A newer staff note' })), expectedMealState: mealState(plan),
  });
  assert.equal(edit.status, 200, JSON.stringify(edit.data));
  assert.notEqual(edit.data.updatedAt, plan.updatedAt);
  const stale = await request('dietitian', `/plans/${plan._id}/meals/0/swap`, 'POST', reviewed);
  assert.equal(stale.status, 409, JSON.stringify(stale.data));
  const fresh = await loadPlan(plan._id, 'clientA');
  assert.equal(fresh.meals[0].notes, 'A newer staff note');
  assert.equal(fresh.meals[0].recipe._id, originalRecipe); assert.equal(fresh.meals[0].swapRequested, true);
  const resolved = await request('dietitian', `/plans/${plan._id}/meals/0/swap`, 'POST', { ...reviewed, expectedUpdatedAt: fresh.updatedAt });
  assert.equal(resolved.status, 200, JSON.stringify(resolved.data));
  assert.equal(resolved.data.meals[0].customTitle, 'Manual replacement lunch');
  assert.equal(resolved.data.meals[0].notes, 'A newer staff note');
});

test('a client-only swap freezes an unsnapshotted legacy saved plan before changing the assigned food', async () => {
  let plan = await pendingPlan('09');
  // Simulate a saved plan created before independent templates were introduced.
  await pool.query('UPDATE plans SET reusable=1 WHERE id=?', [plan._id]);
  plan = await loadPlan(plan._id);
  const before = (await templates()).find((item) => item.sourcePlanId === plan._id);
  assert.equal(before.legacy, true); assert.equal(before.meals[0].recipe, originalRecipe);
  const swapped = await request('dietitian', `/plans/${plan._id}/meals/0/swap`, 'POST', {
    expectedUpdatedAt: plan.updatedAt, recipe: replacementRecipe, servings: 1,
  });
  assert.equal(swapped.status, 200, JSON.stringify(swapped.data));
  assert.equal(swapped.data.meals[0].recipe._id, replacementRecipe);
  const saved = (await templates()).find((item) => item.sourcePlanId === plan._id);
  assert.equal(saved.legacy, false); assert.equal(saved.version, 1);
  assert.equal(saved.meals[0].recipe, originalRecipe, 'reusable saved food remains the original');
  assert.equal(saved.meals[0].swapRequested, false, 'saved templates have no client request history');
});
