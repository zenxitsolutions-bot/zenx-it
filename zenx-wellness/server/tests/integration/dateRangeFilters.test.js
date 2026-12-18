import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {app} from '../../src/app.js';
import {pool} from '../../src/db/pool.js';
import {createSession} from '../../src/models/AuthSession.js';
import {signAccessToken} from '../../src/utils/jwt.js';
import {assertIntegrationTestsEnabled} from '../integrationOptIn.js';
assertIntegrationTestsEnabled();
const company=randomUUID(),foreignCompany=randomUUID(),users={};
let server,base;
async function makeUser(key,role,companyId=company,assigned=null){
  const id=randomUUID(),sid=randomUUID(),passwordHash='range-test-only';
  await pool.query('INSERT INTO users (id,name,email,password_hash,role,company_id,assigned_dietitian_id) VALUES (?,?,?,?,?,?,?)',[id,key,`${id}@range.test`,passwordHash,role,companyId,assigned]);
  await createSession({id:sid,kind:'wellness',accountId:id,companyId,refreshToken:randomUUID(),passwordHash,expiresAt:new Date(Date.now()+3600000)});
  users[key]={id,token:signAccessToken({id,role,companyId},sid)};
}
async function request(key,path){
  const response=await fetch(base+'/api'+path,{headers:{Authorization:`Bearer ${users[key].token}`}});
  return {status:response.status,data:await response.json()};
}
before(async()=>{
  for(const id of [company,foreignCompany]) await pool.query('INSERT INTO companies (id,name,slug) VALUES (?,?,?)',[id,'Range regression',id]);
  await makeUser('admin','admin');await makeUser('dietitian','dietitian');await makeUser('otherDietitian','dietitian');
  await makeUser('client','client',company,users.dietitian.id);await makeUser('otherClient','client',company,users.otherDietitian.id);
  await pool.query('INSERT INTO user_permissions (user_id,company_id,permissions_json,updated_by) VALUES (?,?,?,?)',[users.dietitian.id,company,JSON.stringify({'payments.view':true}),users.admin.id]);
  const program=randomUUID();
  await pool.query('INSERT INTO program_plans (id,company_id,name) VALUES (?,?,?)',[program,company,'Three month wellness']);
  await pool.query("UPDATE users SET program_plan_id=?,plan_duration='3 months',plan_started_on='2027-01-01' WHERE id=?",[program,users.client.id]);
  for(const [index,date] of ['2027-01-04 00:00:00','2027-01-05 23:59:59.999','2027-01-06 00:00:00'].entries()){
    await pool.query('INSERT INTO enquiries (id,company_id,goal,name,email,phone,created_at) VALUES (?,?,?,?,?,?,?)',[randomUUID(),company,'Nutrition',`Boundary ${index}`,'range@example.test','',date]);
  }
  await pool.query('INSERT INTO enquiries (id,company_id,goal,name,email,phone,created_at) VALUES (?,?,?,?,?,?,?)',[randomUUID(),foreignCompany,'Nutrition','Foreign enquiry','foreign@example.test','','2027-01-05 12:00:00']);
  for(const [key,due] of [['client','2027-01-05'],['otherClient','2027-01-06']]){
    await pool.query('INSERT INTO client_billing (client_id,company_id,total_minor,currency,due_date,staff_note,client_note) VALUES (?,?,?,?,?,?,?)',[users[key].id,company,100000,'INR',due,'','']);
  }
  const payments=[['2027-01-04',100,null],['2027-01-05',200,null],['2027-01-06',300,null],['2027-01-05',900,'2027-01-05 12:00:00'],...Array.from({length:501},()=>['2027-01-05',1,null])];
  const values=payments.map(([date,amount,voided])=>[randomUUID(),users.client.id,amount,'upi',date,'','',users.admin.id,voided]);
  values.push([randomUUID(),users.otherClient.id,700,'card','2027-01-05','','',users.admin.id,null]);
  await pool.query('INSERT INTO client_payments (id,client_id,amount_minor,method,paid_on,reference,note,recorded_by,voided_at) VALUES ?', [values]);
  server=app.listen(0,'127.0.0.1');await once(server,'listening');base=`http://127.0.0.1:${server.address().port}`;
});
after(async()=>{server?.closeAllConnections();if(server)await new Promise(resolve=>server.close(resolve));await pool.end();});

test('enquiry dates include full boundary days and keep count and tenant scope consistent',async()=>{
  const result=await request('admin','/enquiries?from=2027-01-04&to=2027-01-05&limit=100');
  assert.equal(result.status,200);assert.equal(result.data.total,2);assert.equal(result.data.enquiries.length,2);
  assert.ok(result.data.enquiries.every(row=>!row.name.includes('Foreign')));
  const one=await request('admin','/enquiries?from=2027-01-05&to=2027-01-05');
  assert.equal(one.data.total,1);assert.equal(one.data.enquiries[0].name,'Boundary 1');
  assert.equal((await request('admin','/enquiries?from=2027-02-30')).status,400);
  assert.equal((await request('admin','/enquiries?from=2027-01-06&to=2027-01-04')).status,400);
});

test('payment range uses due dates for clients and payment dates for receipts and complete totals',async()=>{
  const result=await request('admin','/billing/overview?from=2027-01-04&to=2027-01-05');
  assert.equal(result.status,200,JSON.stringify(result.data));
  assert.deepEqual(result.data.clients.map(client=>client.id),[users.client.id]);
  assert.equal(result.data.history.length,500);
  assert.ok(result.data.history.every(payment=>payment.paidOn>='2027-01-04' && payment.paidOn<='2027-01-05'));
  assert.equal(result.data.collectionTotals.find(row=>row.clientId===users.client.id).paidMinor,801,'all 503 non-voided matching receipts count despite the history cap');
  assert.equal(result.data.collectionTotals.find(row=>row.clientId===users.otherClient.id).paidMinor,700,'a receipt can match even when its client due date does not');
  assert.equal((await request('admin','/billing/overview?from=2027-01-06&to=2027-01-04')).status,400);
});

test('date-filtered payments preserve dietitian assignment and client access restrictions',async()=>{
  const result=await request('dietitian','/billing/overview?from=2027-01-04&to=2027-01-05');
  assert.equal(result.status,200);assert.equal(result.data.collectionTotals.length,1);
  assert.equal(result.data.collectionTotals[0].clientId,users.client.id);
  assert.ok(result.data.history.every(receipt=>receipt.clientId===users.client.id));
  assert.equal((await request('client','/billing/overview?from=2027-01-04')).status,403);
});

test('selected client records expose the membership name and duration for the planner summary',async()=>{
  const result=await request('dietitian','/users?role=client');
  assert.equal(result.status,200);assert.equal(result.data.length,1);
  assert.equal(result.data[0].programPlan.name,'Three month wellness');
  assert.equal(result.data[0].planDuration,'3 months');assert.equal(result.data[0].planStartedOn,'2027-01-01');
});
