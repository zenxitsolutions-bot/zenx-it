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
const company = randomUUID(), users = {};
const originalTimezone = process.env.TZ;
let server, base;
async function actor(key, role, timezone = 'UTC', detectedTimezone = null) {
  const id = randomUUID(), sid = randomUUID(), passwordHash = 'timezone-swap-fixture-only';
  await pool.query('INSERT INTO users (id,name,email,password_hash,role,company_id,assigned_dietitian_id,timezone,detected_timezone) VALUES (?,?,?,?,?,?,?,?,?)',
    [id,key,`${id}@swap-timezone.test`,passwordHash,role,company,role === 'client' ? users.dietitian.id : null,timezone,detectedTimezone]);
  await createSession({ id:sid,kind:'wellness',accountId:id,companyId:company,refreshToken:randomUUID(),passwordHash,expiresAt:new Date(Date.now()+3600000) });
  users[key] = { id, token:signAccessToken({ id,role,companyId:company },sid) };
}
async function request(key, path, method = 'GET', body) {
  const response = await fetch(`${base}/api/plans${path}`, { method,
    headers: { Authorization:`Bearer ${users[key].token}`, 'Content-Type':'application/json' },
    body:body ? JSON.stringify(body) : undefined });
  return { status:response.status, data:await response.json() };
}
async function planFor(key) {
  const meals = [
    { day:'2026-12-17',time:'8:00 AM',mealType:'Breakfast',customTitle:'Yesterday breakfast' },
    { day:'2026-12-18',time:'8:00 AM',mealType:'Breakfast',customTitle:'Today breakfast' },
    { day:'2026-12-18',time:'10:00 PM',mealType:'Dinner',customTitle:'Later today dinner' },
    { day:'2026-12-19',time:'8:00 AM',mealType:'Breakfast',customTitle:'Tomorrow breakfast' },
    { day:'2026-12-24',time:'1:00 PM',mealType:'Lunch',customTitle:'Next week lunch' },
    { day:'Monday',time:'11:00 AM',mealType:'Snack',customTitle:'First positional day snack' },
    { day:'Tuesday',time:'11:00 AM',mealType:'Snack',customTitle:'Second positional day snack' },
  ];
  const result = await request('dietitian','','POST',{ client:users[key].id,title:'Timezone boundary diet',week:'2026-12-17',weekEnd:'2026-12-25',meals });
  assert.equal(result.status,201,JSON.stringify(result.data));
  const published = await request('dietitian',`/${result.data._id}`,'PATCH',{published:true});
  assert.equal(published.status,200,JSON.stringify(published.data));
  return result.data._id;
}
before(async()=>{
  process.env.TZ = 'UTC';
  await pool.query('INSERT INTO companies (id,name,slug) VALUES (?,?,?)',[company,'Meal swap timezone regression',company]);
  await actor('dietitian','dietitian');
  await actor('chicago','client','Asia/Kolkata','America/Chicago');
  await actor('india','client','America/Chicago','Asia/Kolkata');
  await actor('fallback','client');
  server = app.listen(0,'127.0.0.1'); await once(server,'listening');
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async()=>{
  server?.closeAllConnections();if(server)await new Promise(done=>server.close(done));await pool.end();
  if (originalTimezone === undefined) delete process.env.TZ; else process.env.TZ = originalTimezone;
});

test('actual swap endpoint uses client civil day across UTC midnight and retains past-day protection',async(t)=>{
  // The production server crossed UTC midnight while this Chicago client was still on Dec 18.
  // Create authentication first using the real clock; mocking Date affects only request policy.
  const plans = {};
  for (const key of ['chicago','india','fallback']) plans[key] = await planFor(key);
  t.mock.timers.enable({apis:['Date'],now:new Date('2026-12-19T03:17:00.000Z')});
  assert.equal(new Date().toISOString().slice(0,10),'2026-12-19');
  assert.equal(new Date().getDate(),19); // The controller's process day is explicitly UTC.
  async function swap(key,index,expected) {
    const result = await request(key,`/${plans[key]}/meals/${index}`,'PATCH',{swapRequested:true});
    assert.equal(result.status,expected,JSON.stringify(result.data));
    if(expected===200) assert.equal(result.data.meals[index].swapRequested,true);
    else assert.equal(result.data.error,'Swap requests are only available for today and upcoming meals');
  }
  await swap('chicago',0,400);
  for (const index of [1,2,3,4]) await swap('chicago',index,200);
  await swap('chicago',5,400); // Legacy Monday slot is Thursday Dec 17 for this midweek start.
  await swap('chicago',6,200); // Legacy Tuesday slot is Friday Dec 18, still the client's today.
  await swap('india',1,400);
  await swap('india',3,200);
  await swap('fallback',1,400);
  await swap('fallback',3,200);
  const completion = await request('chicago',`/${plans.chicago}/meals/0`,'PATCH',{completed:true});
  assert.equal(completion.status,200);assert.equal(completion.data.meals[0].completed,true);
  const cancellation = await request('chicago',`/${plans.chicago}/meals/0`,'PATCH',{swapRequested:false});
  assert.equal(cancellation.status,200);
});
