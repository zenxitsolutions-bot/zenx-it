import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { app } from '../../src/app.js';
import { pool } from '../../src/db/pool.js';
import { createSession } from '../../src/models/AuthSession.js';
import { signAccessToken } from '../../src/utils/jwt.js';
import { assertIntegrationTestsEnabled } from '../integrationOptIn.js';
import { parseRecipeOverride } from '../../src/lib/planMealRecipe.js';
assertIntegrationTestsEnabled();
const company = randomUUID(), users = {}, recipeId = randomUUID();
let server, base, nextMonth = 1;
const food = (time, mealType, customTitle, extra = {}) => ({ day: 'Monday', time, mealType, customTitle, ...extra });
const mealState = (plan) => plan.meals.map(({ day, time, completed, swapRequested }) => ({ day, time, completed, swapRequested }));
const apiMeals = (plan) => plan.meals.map((meal) => ({ ...meal, recipe: meal.recipe?._id ?? meal.recipe ?? null }));
async function makeUser(key, role, assigned = null) {
  const id = randomUUID(), sid = randomUUID(), passwordHash = 'meal-state-test-only';
  await pool.query('INSERT INTO users (id,name,email,password_hash,role,company_id,assigned_dietitian_id) VALUES (?,?,?,?,?,?,?)', [id,key,`${id}@meal-state.test`,passwordHash,role,company,assigned]);
  await createSession({ id:sid,kind:'wellness',accountId:id,companyId:company,refreshToken:randomUUID(),passwordHash,expiresAt:new Date(Date.now()+3600000) });
  users[key] = { id, token:signAccessToken({ id,role,companyId:company },sid) };
}
async function request(actor,path,method='GET',body) {
  const response = await fetch(`${base}/api${path}`, { method,headers:{Authorization:`Bearer ${users[actor].token}`,'Content-Type':'application/json'},body:body ? JSON.stringify(body) : undefined });
  return { status:response.status,data:response.status===204 ? null : await response.json() };
}
async function create(meals) {
  const month = String(nextMonth++).padStart(2,'0');
  const result = await request('dietitian','/plan-templates/assign','POST',{ title:'Meal-state regression',week:`2028-${month}-03`,weekEnd:`2028-${month}-05`,client:users.client.id,expectedPlanId:null,meals });
  assert.equal(result.status,200,JSON.stringify(result.data));
  return result.data;
}
const load = async (id,actor='dietitian') => (await request(actor,`/plans/${id}`)).data;
async function status(plan,index,patch) {
  const result = await request('client',`/plans/${plan._id}/meals/${index}`,'PATCH',patch);
  assert.equal(result.status,200,JSON.stringify(result.data));
  return load(plan._id);
}
function replacement(plan,meals=apiMeals(plan),extra={}) {
  return { title:plan.title,week:plan.week,weekEnd:plan.weekEnd,client:users.client.id,meals,expectedPlanId:plan._id,expectedUpdatedAt:plan.updatedAt,expectedMealState:mealState(plan),...extra };
}
async function swapEvents() {
  const [notices] = await pool.query("SELECT body FROM notifications WHERE user_id=? AND type='meal-swap' ORDER BY created_at,id",[users.client.id]);
  const [emails] = await pool.query("SELECT status FROM email_log WHERE related_entity_id=? AND template_key='meal-swap-fulfilled'",[users.client.id]);
  return { notices,emails };
}
async function staffRequests() {
  const [rows]=await pool.query("SELECT id,read_at FROM notifications WHERE user_id=? AND type='meal-swap-requested'",[users.dietitian.id]);return rows;
}
before(async()=>{
  await pool.query('INSERT INTO companies (id,name,slug) VALUES (?,?,?)',[company,'Meal-state regression',company]);
  await makeUser('dietitian','dietitian'); await makeUser('client','client',users.dietitian.id);
  await pool.query('INSERT INTO recipes (id,title,meal_type,prep_time,ingredients,instructions,created_by) VALUES (?,?,?,?,?,?,?)',[recipeId,'Test dal','Lunch','2 min','Dal','Serve',users.dietitian.id]);
  server=app.listen(0,'127.0.0.1');await once(server,'listening');base=`http://127.0.0.1:${server.address().port}`;
});
after(async()=>{server?.closeAllConnections();if(server)await new Promise(resolve=>server.close(resolve));await pool.end();});

test('saved-plan republishing preserves completed meals and unchanged pending swaps across reordered and equivalent slots',async()=>{
  let plan=await create([food('8:00 AM','Breakfast','Idli'),food('1:00 PM','Lunch','Rice and dal')]);
  plan=await status(plan,0,{completed:true});plan=await status(plan,1,{swapRequested:true});
  const before=await swapEvents();
  const meals=apiMeals(plan).reverse().map(meal=>({...meal,day:plan.week,time:meal.mealType==='Lunch'?'13:00':'08:00',notes:'Serve warm',completed:false,swapRequested:false}));
  const result=await request('dietitian','/plan-templates/assign','POST',replacement(plan,meals,{title:'Title and notes changed'}));
  assert.equal(result.status,200,JSON.stringify(result.data));
  const client=await load(plan._id,'client');
  assert.equal(client.meals.find(meal=>meal.mealType==='Breakfast').completed,true);
  assert.equal(client.meals.find(meal=>meal.mealType==='Lunch').swapRequested,true);
  assert.equal(client.meals.find(meal=>meal.mealType==='Lunch').swapResolvedAt,null);
  assert.equal((await swapEvents()).notices.length,before.notices.length);
});

test('retiming the same food keeps the pending request and completion rather than fulfilling a swap',async()=>{
  let plan=await create([food('1:00 PM','Lunch','Rice and dal')]);
  plan=await status(plan,0,{completed:true,swapRequested:true});
  const before=await swapEvents();
  const result=await request('dietitian','/plan-templates/assign','POST',replacement(plan,[{...apiMeals(plan)[0],time:'2:00 PM',completed:false,swapRequested:false}]));
  assert.equal(result.status,200,JSON.stringify(result.data));
  assert.equal(result.data.meals[0].time,'2:00 PM');assert.equal(result.data.meals[0].completed,true);assert.equal(result.data.meals[0].swapRequested,true);
  assert.equal((await swapEvents()).notices.length,before.notices.length);
});

test('replacing a requested lunch resolves it, exposes its resolved timestamp and queues exactly one client swap notice',async()=>{
  let plan=await create([food('1:00 PM','Lunch','Rice and dal')]);plan=await status(plan,0,{completed:true,swapRequested:true});
  const before=await swapEvents(),payload=replacement(plan,[food('13:00','Lunch','Vegetable khichdi')]);
  const result=await request('dietitian','/plan-templates/assign','POST',payload);
  assert.equal(result.status,200,JSON.stringify(result.data));
  const client=await load(plan._id,'client'),meal=client.meals[0];
  assert.equal(meal.swapRequested,false);assert.equal(meal.completed,false);assert.ok(Number.isFinite(Date.parse(meal.swapResolvedAt)));
  const events=await swapEvents();assert.equal(events.notices.length,before.notices.length+1);assert.equal(events.emails.length,before.emails.length+1);
  assert.ok(events.notices.some(notice=>notice.body.includes('Rice and dal')&&notice.body.includes('Vegetable khichdi')));
  assert.ok(events.emails.every(email=>email.status==='queued'));
  assert.equal((await request('dietitian','/plan-templates/assign','POST',payload)).status,409);
  const repeated=await request('dietitian','/plan-templates/assign','POST',replacement(client));
  assert.equal(repeated.status,200,JSON.stringify(repeated.data));assert.equal(repeated.data.meals[0].swapResolvedAt,meal.swapResolvedAt);
  assert.equal((await swapEvents()).notices.length,events.notices.length);assert.equal((await swapEvents()).emails.length,events.emails.length);
  const reusable=await request('dietitian','/plan-templates','POST',{title:'Reusable food without client history',week:client.week,weekEnd:client.weekEnd,meals:apiMeals(client)});
  assert.equal(reusable.status,201,JSON.stringify(reusable.data));assert.ok(reusable.data.meals.every(entry=>!entry.completed&&!entry.swapRequested&&!entry.swapResolvedAt));
  const requestedAgain=await status(repeated.data,0,{swapRequested:true});
  assert.equal(requestedAgain.meals[0].swapRequested,true);assert.equal(requestedAgain.meals[0].swapResolvedAt,null);
});

test('unchanged recipe overrides and portions preserve a request while a real portion change resolves it',async()=>{
  const initial={day:'Monday',time:'1:00 PM',mealType:'Lunch',recipe:recipeId,servings:1};
  let plan=await create([initial]);plan=await status(plan,0,{swapRequested:true});
  const defaults=Object.fromEntries(Object.entries(parseRecipeOverride(plan.meals[0].recipe)).reverse());
  const unchanged=await request('dietitian','/plan-templates/assign','POST',replacement(plan,[{...initial,recipeOverride:defaults,notes:'Enjoy slowly'}]));
  assert.equal(unchanged.status,200,JSON.stringify(unchanged.data));assert.equal(unchanged.data.meals[0].swapRequested,true);
  const changed=await request('dietitian','/plan-templates/assign','POST',replacement(unchanged.data,[{...initial,servings:2}]));
  assert.equal(changed.status,200,JSON.stringify(changed.data));assert.equal(changed.data.meals[0].swapRequested,false);assert.ok(changed.data.meals[0].swapResolvedAt);
});

test('removing a pending request or moving it to another date rejects publishing without losing the request',async()=>{
  let plan=await create([food('8:00 AM','Breakfast','Idli'),food('1:00 PM','Lunch','Rice and dal')]);plan=await status(plan,1,{swapRequested:true});
  const before=await swapEvents();
  for(const meals of [[apiMeals(plan)[0]],[apiMeals(plan)[0],{...apiMeals(plan)[1],day:'Tuesday',customTitle:'New lunch on another date'}]]) {
    const result=await request('dietitian','/plan-templates/assign','POST',replacement(plan,meals));
    assert.ok([400,409].includes(result.status),JSON.stringify(result));
    const current=await load(plan._id);assert.equal(current.updatedAt,plan.updatedAt);assert.equal(current.meals.length,2);assert.equal(current.meals[1].swapRequested,true);
  }
  assert.equal((await swapEvents()).notices.length,before.notices.length);
});

test('a request created after preview rejects the stale publication and client-supplied resolution timestamps are ignored',async()=>{
  const plan=await create([food('1:00 PM','Lunch','Rice and dal',{swapResolvedAt:'2020-01-01T00:00:00.000Z'})]);
  assert.equal(plan.meals[0].swapResolvedAt,null);
  await status(plan,0,{swapRequested:true,swapResolvedAt:'2020-01-01T00:00:00.000Z'});
  const result=await request('dietitian','/plan-templates/assign','POST',replacement(plan,[food('1:00 PM','Lunch','Vegetable khichdi')]));
  assert.equal(result.status,409,JSON.stringify(result.data));
  const client=await load(plan._id,'client');assert.equal(client.meals[0].customTitle,'Rice and dal');assert.equal(client.meals[0].swapRequested,true);assert.equal(client.meals[0].swapResolvedAt,null);
});

test('ordinary published-plan edits resolve only the changed request and preserve other meals and weeks',async()=>{
  let plan=await create([food('8:00 AM','Breakfast','Idli'),food('1:00 PM','Lunch','Rice and dal'),food('7:00 PM','Dinner','Vegetable soup')]);
  plan=await status(plan,0,{completed:true});plan=await status(plan,1,{swapRequested:true});plan=await status(plan,2,{swapRequested:true});
  const previousNoticeIds=new Set((await staffRequests()).map(row=>row.id));
  let other=await create([food('1:00 PM','Lunch','Rice and dal'),food('7:00 PM','Dinner','Vegetable soup')]);other=await status(other,0,{swapRequested:true});other=await status(other,1,{swapRequested:true});
  const otherNoticeIds=(await staffRequests()).filter(row=>!previousNoticeIds.has(row.id)).map(row=>row.id);assert.equal(otherNoticeIds.length,2);
  const meals=apiMeals(plan).map(meal=>({...meal,completed:false,swapRequested:false,...(meal.mealType==='Lunch'?{customTitle:'Vegetable khichdi'}:{})}));
  const events=await swapEvents();
  const changed=await request('dietitian',`/plans/${plan._id}`,'PATCH',{published:true,meals,expectedMealState:mealState(plan)});
  assert.equal(changed.status,200,JSON.stringify(changed.data));
  assert.equal(changed.data.meals[0].completed,true);assert.equal(changed.data.meals[1].swapRequested,false);assert.ok(changed.data.meals[1].swapResolvedAt);assert.equal(changed.data.meals[2].swapRequested,true);
  assert.equal((await load(other._id,'client')).meals[0].swapRequested,true,'a request at the same weekday/time in another week stays pending');
  assert.equal((await swapEvents()).notices.length,events.notices.length+1);
  const explicit=await request('dietitian',`/plans/${plan._id}`,'PATCH',{published:true,
    meals:apiMeals(changed.data).map(meal=>meal.mealType==='Dinner'?{...meal,customTitle:'Millet upma',swapRequested:false}:meal),
    expectedMealState:mealState(changed.data),notifySwaps:true,swapResolutions:[{day:'Monday',time:'7:00 PM',previousMeal:'Vegetable soup'}]});
  assert.equal(explicit.status,200,JSON.stringify(explicit.data));assert.ok(explicit.data.meals[2].swapResolvedAt);
  assert.ok((await load(other._id,'client')).meals.every(meal=>meal.swapRequested),'explicit swap resolution must not clear requests in another week');
  assert.ok((await staffRequests()).filter(row=>otherNoticeIds.includes(row.id)).every(row=>row.read_at===null),'pending other-week request notifications must stay unread');
  assert.equal((await swapEvents()).notices.length,events.notices.length+2,'explicit notification does not duplicate automatic fulfillment');
});
