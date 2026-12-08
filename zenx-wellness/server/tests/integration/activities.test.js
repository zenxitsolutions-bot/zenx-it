import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { assertIntegrationTestsEnabled } from '../integrationOptIn.js';
import { app } from '../../src/app.js';
import { pool } from '../../src/db/pool.js';
import { createSession } from '../../src/models/AuthSession.js';
import { signAccessToken } from '../../src/utils/jwt.js';
import { STARTER_ACTIVITIES } from '../../src/data/starterActivities.js';
assertIntegrationTestsEnabled();
const companies=[randomUUID(),randomUUID()];
const users={};
let server,base,activityId,otherAssignment;
async function makeUser(key,role,companyId,assignedDietitian=null) {
  const id=randomUUID(),sid=randomUUID(),passwordHash='integration-only';
  await pool.query('INSERT INTO users (id,name,email,password_hash,role,company_id,assigned_dietitian_id) VALUES (?,?,?,?,?,?,?)',[id,key,`${id}@activity.test`,passwordHash,role,companyId,assignedDietitian]);
  await createSession({id:sid,kind:'wellness',accountId:id,companyId,refreshToken:randomUUID(),passwordHash,expiresAt:new Date(Date.now()+3600000)});
  users[key]={id,token:signAccessToken({id,role,companyId},sid)};
}
async function request(key,path,method='GET',body) {
  const response=await fetch(base+'/api/activities'+path,{method,headers:{...(key?{Authorization:`Bearer ${users[key].token}`} : {}),'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});
  return {status:response.status,data:response.status===204?null:await response.json()};
}
before(async()=>{
  for(let i=0;i<companies.length;i++) await pool.query('INSERT INTO companies (id,name,slug) VALUES (?,?,?)',[companies[i],'Activity Test',companies[i]]);
  await makeUser('staff','dietitian',companies[0]);
  await makeUser('otherStaff','dietitian',companies[0]);
  await makeUser('foreignStaff','dietitian',companies[1]);
  await makeUser('client','client',companies[0],users.staff.id);
  await makeUser('otherClient','client',companies[0],users.otherStaff.id);
  server=app.listen(0,'127.0.0.1');await once(server,'listening');base=`http://127.0.0.1:${server.address().port}`;
});
after(async()=>{
  server?.closeAllConnections();if(server)await new Promise((resolve)=>server.close(resolve));
  for(const company of companies){
    await pool.query('DELETE FROM wellness_activity_assignments WHERE company_id=?',[company]);
    await pool.query('DELETE FROM wellness_activities WHERE company_id=?',[company]);
    await pool.query('DELETE FROM auth_sessions WHERE company_id=?',[company]);
    await pool.query('DELETE FROM user_permissions WHERE company_id=?',[company]);
    await pool.query('DELETE FROM users WHERE company_id=?',[company]);
    await pool.query('DELETE FROM companies WHERE id=?',[company]);
  }
  await pool.end();
});
test('library access, create and cross-company isolation',async()=>{
  assert.equal((await request(null,'')).status,401);
  assert.equal((await request('client','')).status,403);
  const result=await request('staff','','POST',{...STARTER_ACTIVITIES[0],name:'Integration walk'});
  assert.equal(result.status,201);activityId=result.data._id;
  assert.equal((await request('foreignStaff',`/${activityId}`,'PUT',STARTER_ACTIVITIES[0])).status,404);
  const foreign=await request('foreignStaff','');
  assert.ok(!foreign.data.some((row)=>row._id===activityId));
  assert.equal((await request('staff','/starter-activity-walk','PUT',STARTER_ACTIVITIES[0])).status,404);
});
test('multi-date assignment, duplicate protection and client-specific snapshots',async()=>{
  const payload={client:users.client.id,activityId,dates:['2027-01-04','2027-01-05'],time:'09:00',target:7,sets:2,notes:'Test target'};
  const result=await request('staff','/assignments','POST',payload);
  assert.equal(result.status,201);assert.equal(result.data.added,2);
  assert.equal((await request('staff','/assignments','POST',payload)).data.added,0);
  assert.equal((await request('staff','/assignments','POST',{...payload,client:users.otherClient.id})).status,403);
  assert.equal((await request('foreignStaff','/assignments','POST',payload)).status,404);
  assert.equal((await request('client','/assignments','POST',payload)).status,403);
  await request('staff',`/${activityId}`,'PUT',{...STARTER_ACTIVITIES[0],name:'Edited library activity',target:20});
  const assigned=await request('client','/assignments?from=2027-01-04&to=2027-01-05');
  assert.equal(assigned.status,200);assert.equal(assigned.data.length,2);
  assert.equal(assigned.data[0].activity.name,'Integration walk');
  assert.equal(assigned.data[0].target,7);assert.equal(assigned.data[0].sets,2);
  otherAssignment=assigned.data[0]._id;
});
test('client completion and feedback are private to the assigned client',async()=>{
  assert.equal((await request('otherClient',`/assignments/${otherAssignment}/status`,'PATCH',{status:'completed'})).status,404);
  assert.equal((await request('staff',`/assignments/${otherAssignment}/status`,'PATCH',{status:'completed'})).status,403);
  assert.equal((await request('client',`/assignments/${otherAssignment}/status`,'PATCH',{status:'uncomfortable',feedback:'Please adjust'})).status,200);
  const rows=(await request('staff',`/assignments?client=${users.client.id}&from=2027-01-04&to=2027-01-05`)).data;
  assert.equal(rows[0].status,'uncomfortable');assert.equal(rows[0].feedback,'Please adjust');
  const spoof=await request('otherClient',`/assignments?client=${users.client.id}&from=2027-01-04&to=2027-01-05`);
  assert.deepEqual(spoof.data,[]);
  assert.equal((await request('otherStaff',`/assignments/${otherAssignment}`,'DELETE')).status,403);
  assert.equal((await request('staff',`/assignments/${otherAssignment}`,'DELETE')).status,204);
});
