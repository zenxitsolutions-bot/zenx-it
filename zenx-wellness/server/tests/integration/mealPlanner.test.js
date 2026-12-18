import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {app} from '../../src/app.js';
import {pool} from '../../src/db/pool.js';
import {createSession} from '../../src/models/AuthSession.js';
import {signAccessToken} from '../../src/utils/jwt.js';
import {assertIntegrationTestsEnabled} from '../integrationOptIn.js';
import {toApiMeal,toLocalMeal} from '../../../client/src/lib/planBuilder.js';
import {assignPlannerFood} from '../../../client/src/lib/wellnessPlanner.js';
import {mealSwapResolutions} from '../../../client/src/lib/mealFood.js';
assertIntegrationTestsEnabled();
const company=randomUUID(),users={},recipe=randomUUID();
let server,base,planId;
async function user(key,role,assigned=null){
  const id=randomUUID(),sid=randomUUID(),passwordHash='planner-test-only';
  await pool.query('INSERT INTO users (id,name,email,password_hash,role,company_id,assigned_dietitian_id) VALUES (?,?,?,?,?,?,?)',[id,key,`${id}@planner.test`,passwordHash,role,company,assigned]);
  await createSession({id:sid,kind:'wellness',accountId:id,companyId:company,refreshToken:randomUUID(),passwordHash,expiresAt:new Date(Date.now()+3600000)});
  users[key]={id,token:signAccessToken({id,role,companyId:company},sid)};
}
async function request(actor,path,method='GET',body){
  const response=await fetch(base+'/api/plans'+path,{method,headers:{Authorization:`Bearer ${users[actor].token}`,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});
  return {status:response.status,data:response.status===204?null:await response.json()};
}
before(async()=>{
  await pool.query('INSERT INTO companies (id,name,slug) VALUES (?,?,?)',[company,'Planner regression test',company]);
  await user('dietitian','dietitian');await user('client','client',users.dietitian.id);await user('otherClient','client',users.dietitian.id);
  await pool.query('INSERT INTO recipes (id,title,meal_type,prep_time,ingredients,instructions,created_by) VALUES (?,?,?,?,?,?,?)',[recipe,'Test curd snack','Snack','2 minutes','Curd','Serve plain',users.dietitian.id]);
  server=app.listen(0,'127.0.0.1');await once(server,'listening');base=`http://127.0.0.1:${server.address().port}`;
});
after(async()=>{server?.closeAllConnections();if(server)await new Promise(resolve=>server.close(resolve));await pool.end();});

test('multi-date assignments and custom meals persist through API readback',async()=>{
  const dates=['2027-01-04','2027-01-05'];
  const assigned=assignPlannerFood({meals:[],dates,allowedDates:dates,week:dates[0],weekEnd:dates[1],recipeId:recipe,mealType:'Lunch',time:'1:00 PM',createMeal:day=>({day,recipeId:null})});
  const custom={day:'Monday',time:'10:30 AM',mealType:'Custom',customMealType:'Before training',customTitle:'Banana and milk',foodSource:'manual',servings:1};
  const result=await request('dietitian','','POST',{client:users.client.id,title:'Regression plan',week:dates[0],weekEnd:dates[1],meals:[...assigned.meals,custom].map(toApiMeal)});
  assert.equal(result.status,201,JSON.stringify(result.data));planId=result.data._id;
  const loaded=(await request('dietitian',`/${planId}`)).data;
  assert.equal(loaded.meals.length,3);assert.equal(loaded.meals.filter(m=>m.recipe?._id===recipe).length,2);
  assert.equal(loaded.meals[2].customTitle,'Banana and milk');assert.equal(loaded.meals[2].mealType,'Before training');
});

test('client-requested custom meal swap resolves to a catalog food and remains visible after reload',async()=>{
  assert.equal((await request('dietitian',`/${planId}`,'PATCH',{published:true})).status,200);
  assert.equal((await request('client',`/${planId}/meals/2`,'PATCH',{swapRequested:true})).status,200);
  const existing=(await request('dietitian',`/${planId}`)).data;
  const meals=existing.meals.map(toLocalMeal);
  meals[2]={...meals[2],recipeId:recipe,foodSource:'recipe',swapRequested:false};
  const result=await request('dietitian',`/${planId}`,'PATCH',{meals:meals.map(toApiMeal),published:true,notifySwaps:true,swapResolutions:[{day:meals[2].day,time:meals[2].time,previousMeal:'Banana and milk'}]});
  assert.equal(result.status,200,JSON.stringify(result.data));
  const loaded=(await request('client',`/${planId}`)).data;
  assert.equal(loaded.meals[2].recipe._id,recipe);assert.equal(loaded.meals[2].customTitle,null);
  assert.equal(loaded.meals[2].mealType,'Before training');assert.equal(loaded.meals[2].swapRequested,false);
});

test('manual food can replace a recipe without violating recipe and custom name exclusivity',async()=>{
  const existing=(await request('dietitian',`/${planId}`)).data;
  const meals=existing.meals.map(toLocalMeal);
  meals[0]={...meals[0],foodSource:'manual',customTitle:'Rice and dal'};
  const result=await request('dietitian',`/${planId}`,'PATCH',{meals:meals.map(toApiMeal)});
  assert.equal(result.status,200,JSON.stringify(result.data));
  assert.equal(result.data.meals[0].recipe,null);assert.equal(result.data.meals[0].customTitle,'Rice and dal');
});

test('saving a published edit resolves the replaced request and queues the client update',async()=>{
  assert.equal((await request('client',`/${planId}/meals/0`,'PATCH',{swapRequested:true})).status,200);
  const existing=(await request('dietitian',`/${planId}`)).data;
  const meals=existing.meals.map(toLocalMeal);
  meals[0]={...meals[0],foodSource:'recipe',recipeId:recipe};
  const result=await request('dietitian',`/${planId}`,'PATCH',{
    published:true,meals:meals.map(toApiMeal),notifySwaps:true,swapResolutions:mealSwapResolutions(meals,[]),
    expectedMealState:existing.meals.map(({day,time,completed,swapRequested})=>({day,time,completed:!!completed,swapRequested:!!swapRequested})),
  });
  assert.equal(result.status,200,JSON.stringify(result.data));
  assert.equal(result.data.meals[0].recipe._id,recipe);assert.equal(result.data.meals[0].swapRequested,false);
  const [notifications]=await pool.query("SELECT id FROM notifications WHERE user_id=? AND type='meal-swap'",[users.client.id]);
  assert.ok(notifications.length>=2,'both resolved swaps have in-app client notifications');
  const [emails]=await pool.query("SELECT status FROM email_log WHERE related_entity_id=? AND template_key='meal-swap-fulfilled'",[users.client.id]);
  assert.equal(emails.length,2);assert.ok(emails.every(email=>email.status==='queued'),'delivery is queued without sending real emails during tests');
});

test('selected client plan preview lists their assigned plans and does not retain another client data',async()=>{
  const own=await request('dietitian',`?client=${users.client.id}`);
  assert.equal(own.status,200);assert.equal(own.data.length,1);assert.equal(own.data[0]._id,planId);
  assert.ok(own.data[0].meals.length>0);
  const other=await request('dietitian',`?client=${users.otherClient.id}`);
  assert.equal(other.status,200);assert.deepEqual(other.data,[]);
});

test('another client cannot see or swap these meals',async()=>{
  assert.equal((await request('otherClient',`/${planId}`)).status,403);
  assert.equal((await request('otherClient',`/${planId}/meals/0`,'PATCH',{swapRequested:true})).status,403);
});
