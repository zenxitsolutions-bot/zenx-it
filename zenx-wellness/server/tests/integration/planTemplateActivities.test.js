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
const company = randomUUID(), foreignCompany = randomUUID(), activityId = randomUUID(), secondActivityId = randomUUID(), foreignId = randomUUID(), actors = {};
let server, base, saved, assigned;
const meal = {day:'Monday',time:'8:00 AM',mealType:'Breakfast',customTitle:'Idli'};
const movement = (day='Monday',time='09:00') => ({day,activityId,time,target:10,sets:2,notes:'Move gently'});
const content = (week='2027-09-01',weekEnd='2027-09-03') => ({title:'Three day wellness',week,weekEnd,meals:[meal],activities:[movement(),movement('Wednesday','17:00')]});
const replacement = (plan, extra={}) => ({...content(plan.week,plan.weekEnd),client:actors.client.id,expectedPlanId:plan._id,expectedUpdatedAt:plan.updatedAt,
  expectedMealState:plan.meals.map(({day,time,completed,swapRequested})=>({day,time,completed,swapRequested})),...extra});
async function request(who,path,method='GET',body) {
  const result = await fetch(`${base}/api${path}`,{method,headers:{Authorization:`Bearer ${actors[who].token}`,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});
  return {status:result.status,data:result.status===204?null:await result.json()};
}
async function makeActor(name,role,assignedDietitian=null) {
  const id=randomUUID(), sid=randomUUID(), passwordHash='activity-template-test';
  await pool.query('INSERT INTO users (id,name,email,password_hash,role,company_id,assigned_dietitian_id) VALUES (?,?,?,?,?,?,?)',[id,name,`${id}@activity-templates.test`,passwordHash,role,company,assignedDietitian]);
  await createSession({id:sid,kind:'wellness',accountId:id,companyId:company,refreshToken:randomUUID(),passwordHash,expiresAt:new Date(Date.now()+3600000)});
  actors[name]={id,token:signAccessToken({id,role,companyId:company},sid)};
}
async function permissions(value) {
  await pool.query('INSERT INTO user_permissions (user_id,company_id,permissions_json,updated_by) VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE permissions_json=VALUES(permissions_json)',[actors.dietitian.id,company,JSON.stringify(value),actors.admin.id]);
}
async function assignments(from='2027-09-01',to='2027-09-03') {
  return (await request('client',`/activities/assignments?from=${from}&to=${to}`)).data;
}
before(async()=>{
  for(const id of [company,foreignCompany]) await pool.query('INSERT INTO companies (id,name,slug) VALUES (?,?,?)',[id,'Activity templates',id]);
  await makeActor('admin','admin');await makeActor('dietitian','dietitian');await makeActor('client','client',actors.dietitian.id);
  const details={name:'Gentle stretch',category:'Stretching',instructions:'Stand tall. Stretch gently.',targetType:'minutes',defaultTarget:10,defaultSets:2};
  for(const [id,scope] of [[activityId,company],[secondActivityId,company],[foreignId,foreignCompany]]) await pool.query('INSERT INTO wellness_activities (id,company_id,name,details) VALUES (?,?,?,?)',[id,scope,details.name,JSON.stringify(details)]);
  server=app.listen(0,'127.0.0.1');await once(server,'listening');base=`http://127.0.0.1:${server.address().port}`;
});
after(async()=>{server?.closeAllConnections();if(server)await new Promise(resolve=>server.close(resolve));await pool.end();});

test('saved wellness templates are detached, retain activity snapshots and support activity-only plans',async()=>{
  const result=await request('dietitian','/plan-templates','POST',content());
  assert.equal(result.status,201,JSON.stringify(result.data));saved=result.data;
  assert.equal(saved.activities.length,2);assert.equal(saved.activities[0].activity.name,'Gentle stretch');
  assert.equal((await assignments()).length,0);
  const only=await request('dietitian','/plan-templates','POST',{...content(),meals:[]});assert.equal(only.status,201);
  const old=await request('dietitian','/plan-templates','POST',{title:'Meal only',week:'2027-09-01',weekEnd:'2027-09-03',meals:[meal]});
  assert.equal(old.status,201);assert.deepEqual(old.data.activities,[]);
  const edit=await request('dietitian',`/plan-templates/${saved._id}`,'PATCH',{...content(),title:'Revised saved movement',activities:[movement('Tuesday')],expectedVersion:saved.version});
  assert.equal(edit.status,200);saved=edit.data;assert.equal(saved.activities[0].day,'Tuesday');assert.equal((await assignments()).length,0);
});

test('invalid activity dates, duplicate slots, time, targets, deleted and foreign activities are rejected',async()=>{
  for(const activity of [movement('Sunday'),movement('2027-02-30'),{...movement(),time:'25:00'},{...movement(),target:0},{...movement(),sets:21}]) {
    assert.equal((await request('dietitian','/plan-templates','POST',{...content(),activities:[activity]})).status,400);
  }
  assert.equal((await request('dietitian','/plan-templates','POST',{...content(),activities:[movement(),movement('2027-09-01')]})).status,400);
  for(const id of [foreignId,randomUUID()]) assert.equal((await request('dietitian','/plan-templates','POST',{...content(),activities:[{...movement(),activityId:id}]})).status,403);
  assert.equal((await request('dietitian','/plan-templates','POST',{...content(),activities:[],meals:[]})).status,400);
});

test('publication maps relative and absolute days, stores snapshots and preserves independent activities',async()=>{
  assert.equal((await request('dietitian','/activities/assignments','POST',{client:actors.client.id,activityId,dates:['2027-09-02'],time:'12:00',target:5,sets:1,notes:'Independent'})).status,201);
  const result=await request('dietitian','/plan-templates/assign','POST',{...content(),activities:[movement(),movement('2027-09-03','17:00')],client:actors.client.id,expectedPlanId:null});
  assert.equal(result.status,200,JSON.stringify(result.data));assigned=result.data;
  const rows=await assignments(), linked=rows.filter(row=>row.planId===assigned._id);
  assert.equal(rows.length,3);assert.deepEqual(linked.map(row=>row.date),['2027-09-01','2027-09-03']);
  assert.equal(linked[0].status,'planned');assert.equal(linked[0].activity.name,'Gentle stretch');assert.equal(rows.filter(row=>row.planId===null).length,1);
  assert.equal((await request('dietitian','/plan-templates')).data.find(row=>row._id===saved._id).title,'Revised saved movement');
});

test('client completion bumps linked plan revision and rejects stale republishing',async()=>{
  const before=assigned, linked=(await assignments()).find(row=>row.planId===before._id);
  assert.equal((await request('client',`/activities/assignments/${linked._id}/status`,'PATCH',{status:'completed',feedback:'Felt good'})).status,200);
  const current=(await request('dietitian',`/plans/${before._id}`)).data;assert.notEqual(current.updatedAt,before.updatedAt);
  assert.equal((await request('dietitian','/plan-templates/assign','POST',replacement(before))).status,409);
  assert.equal((await assignments()).find(row=>row._id===linked._id).status,'completed');assigned=current;
  const omitted=replacement(current);delete omitted.activities;
  const result=await request('dietitian','/plan-templates/assign','POST',omitted);assert.equal(result.status,200);assigned=result.data;
  assert.equal((await assignments()).find(row=>row._id===linked._id).status,'completed');
});

test('activity permissions protect saving, replacing, removing and cascade deletion while meal-only edits preserve activities',async()=>{
  await permissions({'activity_plans.manage':false});
  assert.equal((await request('dietitian','/plan-templates','POST',content())).status,403);
  assert.equal((await request('dietitian',`/plan-templates/${saved._id}`,'PATCH',{...content(),activities:[],expectedVersion:saved.version})).status,403);
  const omitted={...content(),expectedVersion:saved.version};delete omitted.activities;
  const updated=await request('dietitian',`/plan-templates/${saved._id}`,'PATCH',omitted);assert.equal(updated.status,200);saved=updated.data;assert.equal(saved.activities.length,1);
  assert.equal((await request('dietitian','/plan-templates/assign','POST',replacement(assigned,{activities:[]}))).status,403);
  assert.equal((await request('dietitian',`/plans/${assigned._id}`,'DELETE')).status,403);
  assert.equal((await assignments()).length,3);await permissions({});
});

test('collision rolls back both meals and activities; explicit removal deletes only linked activities',async()=>{
  const before=assigned;
  const collision=await request('dietitian','/plan-templates/assign','POST',replacement(before,{title:'Must roll back',activities:[movement('Tuesday','12:00')]}));
  assert.equal(collision.status,409,JSON.stringify(collision.data));
  const fresh=(await request('dietitian',`/plans/${before._id}`)).data;assert.equal(fresh.title,before.title);assert.equal(fresh.updatedAt,before.updatedAt);assert.equal((await assignments()).length,3);
  const removed=await request('dietitian','/plan-templates/assign','POST',replacement(fresh,{activities:[]}));assert.equal(removed.status,200);
  const rows=await assignments();assert.equal(rows.length,1);assert.equal(rows[0].notes,'Independent');assert.equal(rows[0].planId,null);
});

test('activity-only publication and reusable snapshots include linked activities only',async()=>{
  const result=await request('dietitian','/plan-templates/assign','POST',{...content('2027-10-01','2027-10-03'),meals:[],client:actors.client.id,expectedPlanId:null});
  assert.equal(result.status,200,JSON.stringify(result.data));
  assert.equal((await request('dietitian',`/plans/${result.data._id}`,'PATCH',{week:'2027-10-02',weekEnd:'2027-10-03'})).status,409);
  await request('dietitian','/activities/assignments','POST',{client:actors.client.id,activityId,dates:['2027-10-02'],time:'12:00',target:5,sets:1,notes:'Do not capture'});
  assert.equal((await request('dietitian',`/plans/${result.data._id}`,'PATCH',{reusable:true})).status,200);
  const snapshot=(await request('dietitian','/plan-templates')).data.find(row=>row.sourcePlanId===result.data._id);
  assert.equal(snapshot.activities.length,2);assert.ok(snapshot.activities.every(row=>row.notes!=='Do not capture'));
});

test('concurrent client completion and replacement serialize without lost updates or duplicate assignments',async()=>{
  const created=await request('dietitian','/plan-templates/assign','POST',{...content('2027-11-01','2027-11-03'),client:actors.client.id,expectedPlanId:null});
  assert.equal(created.status,200);const plan=created.data;
  const linked=(await assignments(plan.week,plan.weekEnd)).find(row=>row.planId===plan._id);
  const [completion,publish]=await Promise.all([
    request('client',`/activities/assignments/${linked._id}/status`,'PATCH',{status:'completed',feedback:'Race feedback'}),
    request('dietitian','/plan-templates/assign','POST',replacement(plan,{title:'Concurrent revision'})),
  ]);
  assert.ok((completion.status===200&&publish.status===409)||(publish.status===200&&[404,409].includes(completion.status)),JSON.stringify({completion,publish}));
  const rows=(await assignments(plan.week,plan.weekEnd)).filter(row=>row.planId===plan._id);
  assert.equal(rows.length,2);assert.equal(new Set(rows.map(row=>`${row.date}|${row.time}|${row.activityId}`)).size,2);
  if(completion.status===200) assert.equal(rows.find(row=>row._id===linked._id).status,'completed');
  else assert.ok(rows.every(row=>row.status==='planned'));
});

test('matching independently assigned activity is retained, including completion and original snapshot, while meals publish and repeat safely',async()=>{
  const week='2027-12-01',end='2027-12-03';
  const manual=await request('dietitian','/activities/assignments','POST',{client:actors.client.id,activityId,dates:[week],time:'09:00',target:10,sets:2,notes:'Move gently'});
  assert.equal(manual.status,201,JSON.stringify(manual.data));
  const original=(await assignments(week,end))[0];
  assert.equal((await request('client',`/activities/assignments/${original._id}/status`,'PATCH',{status:'completed',feedback:'Already done, keep this feedback'})).status,200);
  // Legacy notes can retain surrounding whitespace, and catalog instructions can change after
  // assignment. Neither should overwrite an existing client's identical prescription/history.
  await pool.query('UPDATE wellness_activity_assignments SET notes=? WHERE id=?',['  Move gently  ',original._id]);
  const [[before]]=await pool.query('SELECT * FROM wellness_activity_assignments WHERE id=?',[original._id]);
  const [[catalog]]=await pool.query('SELECT details FROM wellness_activities WHERE id=?',[activityId]);
  const details=typeof catalog.details==='string'?JSON.parse(catalog.details):catalog.details;
  await pool.query('UPDATE wellness_activities SET details=? WHERE id=?',[JSON.stringify({...details,instructions:'Updated library instructions'}),activityId]);
  try {
    const result=await request('dietitian','/plan-templates/assign','POST',{...content(week,end),client:actors.client.id,expectedPlanId:null});
    assert.equal(result.status,200,JSON.stringify(result.data));assert.equal(result.data.meals[0].customTitle,'Idli');
    assert.deepEqual(result.data.activityAssignmentSummary,{created:1,reused:1,retainedNotes:0});
    let rows=await assignments(week,end);
    assert.equal(rows.length,2);assert.equal(rows.filter(row=>row.planId===result.data._id).length,1);
    assert.equal(rows.find(row=>row._id===original._id).status,'completed');
    const [[after]]=await pool.query('SELECT * FROM wellness_activity_assignments WHERE id=?',[original._id]);
    assert.deepEqual(after,before,'manual identity, provenance, snapshot, timestamps and client feedback must be untouched');
    const repeated=await request('dietitian','/plan-templates/assign','POST',replacement(result.data,{activities:[{...movement(),notes:'A new template note must not overwrite the client note'},movement('Wednesday','17:00')]}));
    assert.equal(repeated.status,200,JSON.stringify(repeated.data));
    assert.deepEqual(repeated.data.activityAssignmentSummary,{created:1,reused:1,retainedNotes:1});
    rows=await assignments(week,end);assert.equal(rows.length,2);assert.equal(rows.filter(row=>row.planId===result.data._id).length,1);
    const [[repeatedManual]]=await pool.query('SELECT * FROM wellness_activity_assignments WHERE id=?',[original._id]);
    assert.deepEqual(repeatedManual,before);
    const removed=await request('dietitian','/plan-templates/assign','POST',replacement(repeated.data,{activities:[]}));
    assert.equal(removed.status,200,JSON.stringify(removed.data));
    rows=await assignments(week,end);assert.equal(rows.length,1);assert.equal(rows[0]._id,original._id);assert.equal(rows[0].planId,null);assert.equal(rows[0].status,'completed');
  } finally { await pool.query('UPDATE wellness_activities SET details=? WHERE id=?',[JSON.stringify(details),activityId]); }
});

test('different manual targets or sets keep the conflict and roll back the complete publication',async()=>{
  const variants=[{target:5},{sets:1}];
  for(let index=0;index<variants.length;index++) {
    const week=`2028-01-0${index+1}`,end=`2028-01-0${index+3}`;
    const manual={client:actors.client.id,activityId,dates:[week],time:'09:00',target:10,sets:2,notes:'Move gently',...variants[index]};
    assert.equal((await request('dietitian','/activities/assignments','POST',manual)).status,201);
    const existing=(await assignments(week,week)).find(row=>row.activityId===activityId);
    const [[before]]=await pool.query('SELECT * FROM wellness_activity_assignments WHERE id=?',[existing._id]);
    const result=await request('dietitian','/plan-templates/assign','POST',{...content(week,end),title:'Must not partially publish',activities:[movement()],client:actors.client.id,expectedPlanId:null});
    assert.equal(result.status,409,JSON.stringify(result.data));
    assert.equal(result.data.details.code,'ACTIVITY_ASSIGNMENT_CONFLICT');
    assert.equal(result.data.details.assignmentId,existing._id);
    assert.equal(result.data.details.existing.status,'planned');
    assert.equal(result.data.details.incoming.target,10);assert.equal(result.data.details.incoming.sets,2);
    const [plans]=await pool.query('SELECT id FROM plans WHERE client_id=? AND week=?',[actors.client.id,week]);assert.equal(plans.length,0);
    const [[after]]=await pool.query('SELECT * FROM wellness_activity_assignments WHERE id=?',[existing._id]);assert.deepEqual(after,before);
  }
});

test('another activity can share the same clock time without being treated as a duplicate',async()=>{
  const week='2028-02-01',end='2028-02-03';
  assert.equal((await request('dietitian','/activities/assignments','POST',{client:actors.client.id,activityId,dates:[week],time:'09:00',target:10,sets:2,notes:'Move gently'})).status,201);
  const result=await request('dietitian','/plan-templates/assign','POST',{...content(week,end),activities:[{...movement(),activityId:secondActivityId}],client:actors.client.id,expectedPlanId:null});
  assert.equal(result.status,200,JSON.stringify(result.data));
  const rows=await assignments(week,end);assert.equal(rows.length,2);
  assert.deepEqual(result.data.activityAssignmentSummary,{created:1,reused:0,retainedNotes:0});
  assert.deepEqual(new Set(rows.map(row=>row.activityId)),new Set([activityId,secondActivityId]));
  assert.equal(rows.find(row=>row.activityId===activityId).planId,null);
  assert.equal(rows.find(row=>row.activityId===secondActivityId).planId,result.data._id);
});

test('an identical legacy assignment linked to another plan retains its existing provenance',async()=>{
  const week='2028-03-01',end='2028-03-03',sourceId=randomUUID(),assignmentId=randomUUID();
  // Older data can have linked activities outside the source plan's meal dates. Publishing
  // another range must never claim or later delete that other plan's activity row.
  await pool.query('INSERT INTO plans (id,client_id,dietitian_id,title,week,week_end,published,reusable) VALUES (?,?,?,?,?,?,1,0)',[sourceId,actors.client.id,actors.dietitian.id,'Legacy source','2028-03-10','2028-03-12']);
  await pool.query('INSERT INTO wellness_activity_assignments (id,company_id,client_id,assigned_by,plan_id,activity_id,activity_date,activity_time,snapshot,target,sets,notes,status,feedback) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)',[assignmentId,company,actors.client.id,actors.dietitian.id,sourceId,activityId,week,'09:00',JSON.stringify({_id:activityId,name:'Original source snapshot'}),10,2,'Move gently','completed','Keep source feedback']);
  const [[before]]=await pool.query('SELECT * FROM wellness_activity_assignments WHERE id=?',[assignmentId]);
  const result=await request('dietitian','/plan-templates/assign','POST',{...content(week,end),activities:[movement()],client:actors.client.id,expectedPlanId:null});
  assert.equal(result.status,200,JSON.stringify(result.data));
  assert.deepEqual(result.data.activityAssignmentSummary,{created:0,reused:1,retainedNotes:0});
  const rows=await assignments(week,end);assert.equal(rows.length,1);assert.equal(rows[0].planId,sourceId);
  const [[after]]=await pool.query('SELECT * FROM wellness_activity_assignments WHERE id=?',[assignmentId]);assert.deepEqual(after,before);
  assert.equal((await request('dietitian',`/plans/${result.data._id}`,'DELETE')).status,204);
  assert.ok((await assignments(week,end)).some(row=>row._id===assignmentId),'deleting the new diet must not delete another plan’s existing activity');
});
