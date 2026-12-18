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
const company = randomUUID(), otherCompany = randomUUID(), users = {}, foreignRecipe = randomUUID();
let server, base, sourceId, template;
const manual = (day = 'Monday', time = '8:00 AM', customTitle = 'Idli') => ({ day, time, mealType: 'Breakfast', customTitle });
const content = (title = 'Seven day saved diet', week = '2027-02-01', weekEnd = '2027-02-07') => ({ title, week, weekEnd, meals: [manual()] });
async function makeUser(key, role, companyId = company, assigned = null) {
  const id = randomUUID(), sid = randomUUID(), passwordHash = 'template-test-only';
  await pool.query('INSERT INTO users (id,name,email,password_hash,role,company_id,assigned_dietitian_id) VALUES (?,?,?,?,?,?,?)', [id,key,`${id}@templates.test`,passwordHash,role,companyId,assigned]);
  await createSession({ id: sid, kind: 'wellness', accountId: id, companyId, refreshToken: randomUUID(), passwordHash, expiresAt: new Date(Date.now() + 3600000) });
  users[key] = { id, token: signAccessToken({ id, role, companyId }, sid) };
}
async function request(actor, path, method = 'GET', body) {
  const response = await fetch(`${base}/api${path}`, { method, headers: { Authorization: `Bearer ${users[actor].token}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  return { status: response.status, data: response.status === 204 ? null : await response.json() };
}
before(async () => {
  for (const id of [company, otherCompany]) await pool.query('INSERT INTO companies (id,name,slug) VALUES (?,?,?)', [id,'Template regression',id]);
  await makeUser('admin','admin'); await makeUser('dietitian','dietitian'); await makeUser('otherDietitian','dietitian');
  await makeUser('client','client',company,users.dietitian.id); await makeUser('anotherClient','client',company,users.dietitian.id);
  await makeUser('foreignDietitian','dietitian',otherCompany); await makeUser('foreignClient','client',otherCompany,users.foreignDietitian.id);
  await pool.query('INSERT INTO recipes (id,title,meal_type,prep_time,ingredients,instructions,created_by) VALUES (?,?,?,?,?,?,?)', [foreignRecipe,'Foreign diet','Breakfast','2 min','Food','Serve',users.foreignDietitian.id]);
  sourceId = randomUUID();
  await pool.query('INSERT INTO plans (id,client_id,dietitian_id,title,week,week_end,published,reusable) VALUES (?,?,?,?,?,?,1,1)', [sourceId,users.client.id,users.dietitian.id,'Legacy saved diet','2027-02-01','2027-02-07']);
  await pool.query('INSERT INTO plan_meals (plan_id,idx,day,time,meal_type,custom_title,completed,swap_requested) VALUES (?,0,?,?,?,?,1,1)', [sourceId,'Monday','8:00 AM','Breakfast','Original diet']);
  server = app.listen(0,'127.0.0.1'); await once(server,'listening'); base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => { server?.closeAllConnections(); if (server) await new Promise(resolve => server.close(resolve)); await pool.end(); });

test('legacy saved plans import into detached snapshots without changing the original published diet', async () => {
  const listed = await request('dietitian','/plan-templates');
  const legacy = listed.data.find(plan => plan._id === sourceId);
  assert.equal(legacy.legacy,true); assert.equal(legacy.dayCount,7); assert.equal(legacy.version,0);
  assert.equal(legacy.meals[0].completed,false); assert.equal(legacy.meals[0].swapRequested,false);
  const saved = await request('dietitian','/plan-templates','POST',{ ...content('Edited library diet'), sourcePlanId: sourceId });
  assert.equal(saved.status,201,JSON.stringify(saved.data)); template = saved.data;
  assert.equal(template.version,1); assert.equal(template.createdBy,users.dietitian.id); assert.equal(template.legacy,false);
  const source = (await request('dietitian',`/plans/${sourceId}`)).data;
  assert.equal(source.title,'Legacy saved diet'); assert.equal(source.published,true); assert.equal(source.meals[0].customTitle,'Original diet');
  assert.equal(source.meals[0].completed,true); assert.equal(source.meals[0].swapRequested,true);
  assert.equal((await request('dietitian','/plan-templates')).data.filter(plan => plan.sourcePlanId === sourceId).length,1);
});
test('template edits use optimistic versions and are limited to author or admin inside the company', async () => {
  assert.equal((await request('otherDietitian',`/plan-templates/${template._id}`,'PATCH',{ ...content(), expectedVersion:1 })).status,403);
  assert.equal((await request('foreignDietitian',`/plan-templates/${template._id}`,'PATCH',{ ...content(), expectedVersion:1 })).status,404);
  assert.equal((await request('foreignDietitian','/plan-templates')).data.length,0);
  const updated = await request('admin',`/plan-templates/${template._id}`,'PATCH',{ ...content('Updated reusable diet'), expectedVersion:1 });
  assert.equal(updated.status,200); assert.equal(updated.data.version,2);
  assert.equal((await request('dietitian',`/plan-templates/${template._id}`,'PATCH',{ ...content(), expectedVersion:1 })).status,409);
  assert.equal((await request('client','/plan-templates')).status,403);
});
test('published reusable plans capture a snapshot once, independent from subsequent live edits', async () => {
  const created = await request('dietitian','/plans','POST',{ ...content('Original saved snapshot','2027-03-01','2027-03-07'), client:users.client.id });
  assert.equal(created.status,201);
  assert.equal((await request('dietitian',`/plans/${created.data._id}`,'PATCH',{published:true,reusable:true})).status,200);
  assert.equal((await request('dietitian',`/plans/${created.data._id}`,'PATCH',{title:'Changed only for client'})).status,200);
  const snapshot = (await request('dietitian','/plan-templates')).data.find(plan => plan.sourcePlanId === created.data._id);
  assert.equal(snapshot.title,'Original saved snapshot');
  assert.equal((await request('dietitian',`/plans/${created.data._id}`,'DELETE')).status,204);
  const retained = (await request('dietitian','/plan-templates')).data.find(plan => plan._id === snapshot._id);
  assert.ok(retained); assert.equal(retained.sourcePlanId,null);
});
test('invalid times, duplicate clock aliases, outside dates and foreign/deleted recipes are rejected', async () => {
  for (const meals of [[manual('2027-03-01')], [manual('Monday','25:30')], [manual(),manual('Monday','08:00','Dosa')],
    [manual(),manual('Monday','10:00 AM',' idli ')], [manual('Monday','8:00 AM','   ')]]) {
    assert.equal((await request('dietitian','/plan-templates','POST',{ ...content(), meals })).status,400);
  }
  assert.equal((await request('dietitian','/plan-templates','POST',{ ...content(), week:'2027-02-30' })).status,400);
  for (const recipe of [foreignRecipe,randomUUID()]) assert.equal((await request('dietitian','/plan-templates','POST',{...content(),meals:[{day:'Monday',time:'8:00 AM',mealType:'Breakfast',recipe}]})).status,403);
});
test('assigning a saved diet creates a published client copy only on explicit publish and rejects stale retries', async () => {
  const payload = { ...content('Client copy','2027-04-01','2027-04-07'), client:users.anotherClient.id, expectedPlanId:null,
    meals:[{...manual(),completed:true,swapRequested:true}] };
  const result = await request('dietitian','/plan-templates/assign','POST',payload);
  assert.equal(result.status,200,JSON.stringify(result.data)); assert.equal(result.data.published,true); assert.equal(result.data.reusable,false);
  assert.equal(result.data.meals[0].completed,false); assert.equal(result.data.meals[0].swapRequested,false);
  assert.equal((await request('dietitian','/plan-templates/assign','POST',payload)).status,409);
  const source = (await request('dietitian',`/plans/${sourceId}`)).data; assert.equal(source.title,'Legacy saved diet');
  const row = result.data;
  const replacement = { ...payload, title:'Revised client copy', expectedPlanId:row._id, expectedUpdatedAt:row.updatedAt,
    expectedMealState:row.meals.map(({day,time,completed,swapRequested}) => ({day,time,completed,swapRequested})) };
  assert.equal((await request('anotherClient',`/plans/${row._id}/meals/0`,'PATCH',{completed:true})).status,200);
  assert.equal((await request('dietitian','/plan-templates/assign','POST',replacement)).status,409);
  const fresh = (await request('dietitian',`/plans/${row._id}`)).data;
  replacement.expectedUpdatedAt = fresh.updatedAt;
  replacement.expectedMealState = fresh.meals.map(({day,time,completed,swapRequested}) => ({day,time,completed,swapRequested}));
  const replaced = await request('dietitian','/plan-templates/assign','POST',replacement);
  assert.equal(replaced.status,200);
  const [[emailCount]] = await pool.query("SELECT COUNT(*) AS count FROM email_log WHERE related_entity_id=? AND template_key='plan-published'", [users.anotherClient.id]);
  const [[notificationCount]] = await pool.query("SELECT COUNT(*) AS count FROM notifications WHERE user_id=? AND type='plan-published'", [users.anotherClient.id]);
  assert.equal(Number(emailCount.count),2); assert.equal(Number(notificationCount.count),2);
  const beforeFoodEdit = replaced.data;
  const recipeChange = {...beforeFoodEdit.meals[0], recipe:null, customTitle:'Changed food at the same time'};
  const edited = await request('dietitian',`/plans/${row._id}`,'PATCH',{meals:[recipeChange]});
  assert.equal(edited.status,200); assert.notEqual(edited.data.updatedAt,beforeFoodEdit.updatedAt);
  const staleReplacement = {...replacement,expectedUpdatedAt:beforeFoodEdit.updatedAt,
    expectedMealState:beforeFoodEdit.meals.map(({day,time,completed,swapRequested}) => ({day,time,completed,swapRequested}))};
  assert.equal((await request('dietitian','/plan-templates/assign','POST',staleReplacement)).status,409);
});
test('replacing the original client assignment freezes an unsnapshotted legacy saved plan first', async () => {
  const legacyId = randomUUID();
  await pool.query('INSERT INTO plans (id,client_id,dietitian_id,title,week,week_end,published,reusable) VALUES (?,?,?,?,?,?,1,1)',
    [legacyId,users.client.id,users.dietitian.id,'Unchanged master schedule','2027-08-01','2027-08-07']);
  await pool.query('INSERT INTO plan_meals (plan_id,idx,day,time,meal_type,custom_title,completed,swap_requested,servings,recipe_override) VALUES (?,0,?,?,?,?,1,1,2,?)',
    [legacyId,'Monday','8:00 AM','Breakfast','Original master food',JSON.stringify({title:'Original instructions',instructions:'Serve warm'})]);
  const prior = (await request('dietitian',`/plans/${legacyId}`)).data;
  const result = await request('dietitian','/plan-templates/assign','POST',{
    ...content('Diet customized for this client','2027-08-01','2027-08-07'), client:users.client.id,
    expectedPlanId:legacyId,expectedUpdatedAt:prior.updatedAt,
    expectedMealState:prior.meals.map(({day,time,completed,swapRequested})=>({day,time,completed,swapRequested})),
  });
  assert.equal(result.status,200,JSON.stringify(result.data));
  assert.equal(result.data.title,'Diet customized for this client');
  assert.equal(result.data.meals[0].customTitle,'Idli');
  const saved = (await request('dietitian','/plan-templates')).data.find(plan=>plan.sourcePlanId===legacyId);
  assert.ok(saved); assert.equal(saved.legacy,false); assert.equal(saved.title,'Unchanged master schedule');
  assert.equal(saved.meals[0].customTitle,'Original master food'); assert.equal(saved.meals[0].servings,2);
  assert.equal(saved.meals[0].recipeOverride.instructions,'Serve warm');
  assert.equal(saved.meals[0].completed,false); assert.equal(saved.meals[0].swapRequested,false);
});

test('assignment preserves company, current assignment, author and publish permission boundaries', async () => {
  const payload = {...content('Scope guard','2027-05-01','2027-05-07'),client:users.client.id,expectedPlanId:null};
  assert.equal((await request('otherDietitian','/plan-templates/assign','POST',payload)).status,403);
  assert.equal((await request('dietitian','/plan-templates/assign','POST',{...payload,client:users.foreignClient.id})).status,403);
  assert.equal((await request('admin','/plan-templates/assign','POST',{...payload,dietitian:users.admin.id})).status,400);
  assert.equal((await request('admin','/plan-templates/assign','POST',{...payload,dietitian:users.foreignDietitian.id})).status,400);
  const date = {...payload,week:'2027-06-01',weekEnd:'2027-06-07'};
  const races = await Promise.all([request('dietitian','/plan-templates/assign','POST',date),request('dietitian','/plan-templates/assign','POST',date)]);
  assert.deepEqual(races.map(result => result.status).sort(),[200,409]);
  await pool.query('INSERT INTO user_permissions (user_id,company_id,permissions_json,updated_by) VALUES (?,?,?,?)', [users.dietitian.id,company,JSON.stringify({'diet_plans.publish':false}),users.admin.id]);
  assert.equal((await request('dietitian','/plan-templates/assign','POST',{...payload,week:'2027-07-01',weekEnd:'2027-07-07'})).status,403);
  assert.equal((await request('dietitian','/plan-templates','POST',content('Can still save library'))).status,201);
});
