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
    { day:'2026-12-19',time:'9:00 AM',mealType:'Breakfast',customTitle:'India upcoming breakfast' },
    { day:'2026-12-20',time:'8:00 AM',mealType:'Breakfast',customTitle:'Later future breakfast' },
    { day:'2026-12-18',time:'9:17 PM',mealType:'Snack',customTitle:'Exact cutoff snack' },
    { day:'2026-12-18',time:'21:18',mealType:'Snack',customTitle:'Next minute snack' },
  ];
  const result = await request('dietitian','','POST',{ client:users[key].id,title:'Timezone boundary diet',week:'2026-12-17',weekEnd:'2026-12-25',meals });
  assert.equal(result.status,201,JSON.stringify(result.data));
  // This suite tests existing meals across a passed-day boundary. Seed the legacy
  // live state directly; newly publishing this historical start is now forbidden.
  await pool.query('UPDATE plans SET published=1 WHERE id=?', [result.data._id]);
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

test('actual swap endpoint rejects passed local meal times while retaining future requests and existing pending state',async(t)=>{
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
    else assert.equal(result.data.error,"Swap requests are only available before the meal's scheduled time");
  }
  await swap('chicago',0,400);
  await swap('chicago',1,400); // Today breakfast has passed even though the local date is still Dec 18.
  for (const index of [2,3,4,8,10]) await swap('chicago',index,200);
  await swap('chicago',5,400); // Legacy Monday slot is Thursday Dec 17 for this midweek start.
  await swap('chicago',6,400); // Legacy Tuesday is Friday Dec 18, but its 11 AM slot has passed.
  await swap('chicago',9,400); // Equal to the scheduled instant is already closed.
  await swap('india',1,400);
  await swap('india',3,400); // Dec 19, 8 AM is past in India at the same instant.
  await swap('india',7,200);
  await swap('india',8,200);
  await swap('fallback',1,400);
  await swap('fallback',3,200);
  // A request created before its cutoff remains pending afterwards; reads/completion do not erase it.
  await pool.query('UPDATE plan_meals SET swap_requested=1 WHERE plan_id=? AND idx=6',[plans.chicago]);
  const pending = await request('chicago',`/${plans.chicago}`);
  assert.equal(pending.status,200);assert.equal(pending.data.meals[6].swapRequested,true);
  const completion = await request('chicago',`/${plans.chicago}/meals/6`,'PATCH',{completed:true});
  assert.equal(completion.status,200);assert.equal(completion.data.meals[6].completed,true);
  assert.equal(completion.data.meals[6].swapRequested,true);
  const cancellation = await request('chicago',`/${plans.chicago}/meals/6`,'PATCH',{swapRequested:false});
  assert.equal(cancellation.status,200);
  assert.equal(cancellation.data.meals[6].swapRequested,false);
  await swap('chicago',6,400);
});
