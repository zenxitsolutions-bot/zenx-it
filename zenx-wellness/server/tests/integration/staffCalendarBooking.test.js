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
const company = randomUUID(), foreignCompany = randomUUID(), people = {};
const day = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
const at = (time) => `${day}T${time}:00.000Z`;
const idOf = (person) => person?._id ?? person;
let server, base;

async function actor(key, role, assigned = null, companyId = company) {
  const id = randomUUID(), sid = randomUUID(), passwordHash = 'calendar-booking-fixture-only';
  await pool.query('INSERT INTO users (id,name,email,password_hash,role,company_id,assigned_dietitian_id,timezone) VALUES (?,?,?,?,?,?,?,?)',
    [id,key,`${id}@calendar-booking.test`,passwordHash,role,companyId,assigned,'UTC']);
  await createSession({ id:sid,kind:'wellness',accountId:id,companyId,refreshToken:randomUUID(),passwordHash,expiresAt:new Date(Date.now()+3600000) });
  people[key] = { id,token:signAccessToken({ id,role,companyId },sid) };
}
async function api(key, path = '', method = 'GET', body) {
  const response = await fetch(`${base}/api/calls${path}`, { method,
    headers:{ Authorization:`Bearer ${people[key].token}`,'Content-Type':'application/json' },
    body:body ? JSON.stringify(body) : undefined });
  return { status:response.status,data:await response.json() };
}
const booking = (time, extra = {}) => ({ client:people.client.id,dietitian:people.dietitian.id,scheduledAt:at(time),durationMinutes:30,...extra });

before(async()=>{
  for (const id of [company,foreignCompany]) await pool.query('INSERT INTO companies (id,name,slug) VALUES (?,?,?)',[id,'Calendar booking regression',id]);
  await actor('admin','admin'); await actor('viewer','admin');
  await actor('dietitian','dietitian'); await actor('otherDietitian','dietitian');
  await actor('client','client',people.dietitian.id); await actor('otherClient','client',people.otherDietitian.id);
  await actor('foreignHost','dietitian',null,foreignCompany); await actor('foreignClient','client',people.foreignHost.id,foreignCompany);
  await pool.query('INSERT INTO user_permissions (user_id,company_id,permissions_json,updated_by) VALUES (?,?,?,?)',
    [people.viewer.id,company,JSON.stringify({'calls.manage':false}),people.admin.id]);
  for (const weekday of [0,1,2,3,4,5,6]) await pool.query('INSERT INTO dietitian_weekly_hours (id,dietitian_id,weekday,start_time,end_time) VALUES (?,?,?,?,?)',
    [randomUUID(),people.dietitian.id,weekday,'09:00:00','17:00:00']);
  await pool.query('INSERT INTO dietitian_availability_exceptions (id,dietitian_id,start_at,end_at,kind,note) VALUES (?,?,?,?,?,?)',
    [randomUUID(),people.dietitian.id,new Date(at('12:00')),new Date(at('13:00')),'closed','Lunch block']);
  server=app.listen(0,'127.0.0.1'); await once(server,'listening'); base=`http://127.0.0.1:${server.address().port}`;
});
after(async()=>{
  server?.closeAllConnections(); if(server) await new Promise(done=>server.close(done));
  await pool.end();
});

test('admin calendar booking uses the explicitly selected host and persists appointment details',async()=>{
  const created=await api('admin','','POST',booking('09:00',{durationMinutes:45,notes:'Calendar selected check-in',reminderMinutesBefore:30}));
  assert.equal(created.status,201,JSON.stringify(created.data));
  assert.equal(idOf(created.data.client),people.client.id); assert.equal(idOf(created.data.dietitian),people.dietitian.id);
  assert.equal(created.data.scheduledAt,at('09:00')); assert.equal(created.data.durationMinutes,45);
  assert.equal(created.data.reminderMinutesBefore,30); assert.equal(created.data.notes,'Calendar selected check-in');
  const clientList=await api('client');
  assert.equal(clientList.status,200); assert.ok(clientList.data.some(call=>call._id===created.data._id));
  const missingHost=await api('admin','','POST',{client:people.client.id,scheduledAt:at('14:00')});
  assert.equal(missingHost.status,400);
});

test('dietitian calendar booking derives the host and availability remains authoritative for both staff roles',async()=>{
  const created=await api('dietitian','','POST',booking('10:00',{dietitian:people.otherDietitian.id}));
  assert.equal(created.status,201,JSON.stringify(created.data)); assert.equal(idOf(created.data.dietitian),people.dietitian.id);
  for(const key of ['admin','dietitian']) {
    for(const [time,durationMinutes] of [['09:15',30],['12:15',15],['16:45',30]]) {
      const rejected=await api(key,'','POST',booking(time,{durationMinutes}));
      assert.equal(rejected.status,409,JSON.stringify(rejected.data));
    }
  }
  const slots=await api('admin',`/available-slots?dietitian=${people.dietitian.id}&date=${day}&timezone=UTC&durationMinutes=30`);
  assert.equal(slots.status,200); assert.equal(slots.data.slots.includes(at('12:15')),false);
  assert.equal(slots.data.slots.includes(at('09:15')),false); assert.equal(slots.data.slots.includes(at('10:30')),true);
  const adjacent=await api('admin','','POST',booking('10:30',{durationMinutes:15}));
  assert.equal(adjacent.status,201,JSON.stringify(adjacent.data));
});

test('calendar booking retains write permission, company and assigned-client boundaries',async()=>{
  assert.equal((await api('viewer','','POST',booking('14:00'))).status,403);
  assert.equal((await api('dietitian','','POST',booking('14:00',{client:people.otherClient.id}))).status,403);
  for(const extra of [{client:people.foreignClient.id},{dietitian:people.foreignHost.id}]) {
    const rejected=await api('admin','','POST',booking('14:00',extra));
    assert.equal(rejected.status,404,JSON.stringify(rejected.data));
  }
  const visible=await api('admin'); assert.equal(visible.status,200); assert.equal(visible.data.length,3);
});
