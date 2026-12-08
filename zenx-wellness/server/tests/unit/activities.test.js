import { matchesActivityGroup, groupActivities } from '../../../shared/activityTaxonomy.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { activitySchema, assignActivitySchema, activityRangeSchema, activityStatusSchema } from '../../src/schemas/activity.schema.js';
import { STARTER_ACTIVITIES } from '../../src/data/starterActivities.js';
import { getDefaultPermissions, hasPermission } from '../../../shared/permissions.js';

test('starter activities have valid reusable fields and distinct identifiers', () => {
  assert.equal(STARTER_ACTIVITIES.length,55);
  assert.equal(new Set(STARTER_ACTIVITIES.map((item)=>item.id)).size,55);
  for (const activity of STARTER_ACTIVITIES) {
    assert.ok(activitySchema.safeParse(activity).success,activity.name);
    const steps=activity.instructions.split('\n');
    assert.equal(steps.length,3,activity.name);
    for(const step of steps) assert.ok(step.split(/\s+/).length<=16,activity.name+' should have short steps');
  }
});
test('library schema rejects dangerous links, invalid targets and missing instructions', () => {
  const base=STARTER_ACTIVITIES[0];
  for (const patch of [{imageUrl:'javascript:alert(1)'},{videoUrl:'http://example.com'},{target:0},{sets:21},{instructions:'x'},{category:'Other'}]) {
    assert.equal(activitySchema.safeParse({...base,...patch}).success,false);
  }
});
test('assignments validate dates, limits and client-specific targets', () => {
  const base={client:'client-id',activityId:'activity-id',dates:['2027-01-04','2027-01-05'],time:'09:15',target:12,sets:2};
  assert.ok(assignActivitySchema.safeParse(base).success);
  for (const patch of [{dates:[]},{dates:['2027-02-30']},{time:'24:00'},{target:-1},{sets:1.5}]) assert.equal(assignActivitySchema.safeParse({...base,...patch}).success,false);
  assert.equal(activityRangeSchema.safeParse({from:'2027-01-04',to:'2027-01-03'}).success,false);
  assert.equal(activityRangeSchema.safeParse({from:'2027-02-30',to:'2027-03-01'}).success,false);
});
test('client completion states are limited to the supported workflow', () => {
  for(const status of ['planned','completed','skipped','uncomfortable']) assert.ok(activityStatusSchema.safeParse({status}).success);
  assert.equal(activityStatusSchema.safeParse({status:'approved'}).success,false);
});
test('activity permissions remain dependent on client and library access', () => {
  const user={role:'dietitian',permissions:getDefaultPermissions('dietitian')};
  assert.equal(hasPermission(user,'activity_plans.manage'),true);
  assert.equal(hasPermission({...user,permissionOverrides:{'clients.view':false}},'activity_plans.manage'),false);
  assert.equal(hasPermission({role:'client'},'activities.manage'),false);
});


test('activity groups distinguish weights, gym machines, stretches and relaxation', () => {
  const groups=groupActivities(STARTER_ACTIVITIES);
  for(const category of ['Weights','Gym Training','Stretching','Breathing','Yoga','Stress Relief']) assert.ok(groups.some(g=>g.category===category));
  assert.equal(STARTER_ACTIVITIES.filter(a=>a.category==='Gym Training').length,6);
  const weights=STARTER_ACTIVITIES.filter(a=>matchesActivityGroup(a,'Weights'));
  assert.equal(weights.length,7);
  for(const activity of weights) assert.ok(matchesActivityGroup(activity,'Muscle building'));
  assert.ok(matchesActivityGroup(STARTER_ACTIVITIES.find(a=>a.id==='starter-activity-body-scan'),'Stress relief'));
  assert.equal(matchesActivityGroup(STARTER_ACTIVITIES.find(a=>a.id==='starter-activity-body-scan'),'Muscle building'),false);
  for(const activity of STARTER_ACTIVITIES.filter(a=>['Weights','Gym Training'].includes(a.category))) {
    assert.ok(activity.videoUrl?.startsWith('https://www.youtube.com/watch?'));
    assert.ok(activity.muscleGroups.length);
  }
});
