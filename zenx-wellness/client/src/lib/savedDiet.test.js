import { test } from 'node:test';
import assert from 'node:assert/strict';
import { savedDietDays, copySavedDiet, rebaseSavedDiet, savedDietPayload, dietOutsideRange, overlappingDiets, savedDietIsAssigned } from './savedDiet.js';
import { dateForMealDay } from './calendarDate.js';

test('saved plan duration counts all calendar days across a year boundary', () => {
  assert.equal(savedDietDays({week:'2026-12-28',weekEnd:'2027-01-06'}),10);
});
test('copy and rebase preserve relative dates and custom food, but never client completion or swap flags', () => {
  const template={week:'2026-12-28',meals:[{day:'Monday',time:'8:00 AM',mealType:'Breakfast',recipe:'recipe-1',completed:true,swapRequested:true,swapResolvedAt:'2026-12-28T10:00:00.000Z'}, {day:'2027-01-05',time:'1:00 PM',mealType:'Lunch',customTitle:'Homemade dal',completed:true}]};
  const meals=copySavedDiet(template,'2027-02-01');
  assert.ok(meals.every(meal=>meal.swapResolvedAt===null));
  assert.equal(dateForMealDay('2027-02-01',meals[1].day),'2027-02-09');
  const moved=rebaseSavedDiet(meals,'2027-02-01','2027-03-03');
  const result=savedDietPayload(' Ten day diet ','2027-03-03',10,moved);
  assert.equal(result.title,'Ten day diet'); assert.equal(result.weekEnd,'2027-03-12');
  assert.equal(result.meals[0].recipe,'recipe-1'); assert.equal(result.meals[1].customTitle,'Homemade dal');
  assert.ok(result.meals.every(meal=>!meal.completed&&!meal.swapRequested));
  assert.ok(result.meals.every(meal=>!Object.hasOwn(meal,'swapResolvedAt')));
  assert.equal(dietOutsideRange(moved,'2027-03-03','2027-03-09').length,1);
});
test('assignment conflict detection includes partially overlapping published and draft ranges',()=>{
  const plans=[{_id:'a',week:'2026-12-01',weekEnd:'2026-12-07'}, {_id:'b',week:'2026-12-06',weekEnd:'2026-12-12'}, {_id:'c',week:'2026-12-13',weekEnd:'2026-12-19'}];
  assert.deepEqual(overlappingDiets(plans,'2026-12-07','2026-12-13').map(plan=>plan._id),['a','b','c']);
});

function completedAssignment() {
  const publishedPlan = {
    _id: 'client-diet-1', client: 'client-1', published: true,
    week: '2026-12-14', weekEnd: '2026-12-16', updatedAt: '2026-12-18T15:30:00.123Z',
  };
  return {
    publishedPlan, isDirty: false, clientId: 'client-1',
    week: publishedPlan.week, weekEnd: publishedPlan.weekEnd,
    conflicts: [{ ...publishedPlan, client: { _id: 'client-1', name: 'Client One' } }],
  };
}

test('a clean publication remains assigned when its own plan returns as the current overlap', () => {
  const state = completedAssignment();
  assert.equal(savedDietIsAssigned(state), true);
  assert.equal(savedDietIsAssigned({ ...state, isDirty: true }), false,
    'new client edits must require publication again');
  assert.equal(savedDietIsAssigned({ ...state, publishedPlan: null }), false,
    'an existing diet alone is not evidence that this editor published it');
});

test('assigned status cannot carry over to another plan, client or date range', () => {
  for (const patch of [
    { _id: 'another-diet' }, { client: 'another-client' },
    { week: '2026-12-13' }, { weekEnd: '2026-12-17' },
  ]) {
    const state = completedAssignment();
    assert.equal(savedDietIsAssigned({ ...state, conflicts: [{ ...state.conflicts[0], ...patch }] }), false,
      `a changed current plan must require review: ${JSON.stringify(patch)}`);
    assert.equal(savedDietIsAssigned({ ...state, publishedPlan: { ...state.publishedPlan, ...patch } }), false,
      `a stale publication marker must not match: ${JSON.stringify(patch)}`);
  }
  const state = completedAssignment();
  assert.equal(savedDietIsAssigned({ ...state, clientId: 'another-client' }), false);
  assert.equal(savedDietIsAssigned({ ...state, week: '2026-12-15' }), false);
  assert.equal(savedDietIsAssigned({ ...state, weekEnd: '2026-12-18' }), false);
});

test('assigned status requires exactly one overlapping client diet', () => {
  const state = completedAssignment();
  assert.equal(savedDietIsAssigned({ ...state, conflicts: [] }), false);
  assert.equal(savedDietIsAssigned({ ...state, conflicts: undefined }), false);
  assert.equal(savedDietIsAssigned({ ...state, conflicts: [state.conflicts[0], { ...state.conflicts[0], _id: 'overlapping-diet' }] }), false);
});

test('unpublished or concurrently revised diets restore the replacement review', () => {
  const state = completedAssignment();
  assert.equal(savedDietIsAssigned({ ...state, publishedPlan: { ...state.publishedPlan, published: false } }), false);
  assert.equal(savedDietIsAssigned({ ...state, conflicts: [{ ...state.conflicts[0], published: false }] }), false);
  assert.equal(savedDietIsAssigned({ ...state, conflicts: [{ ...state.conflicts[0], updatedAt: '2026-12-18T15:30:00.124Z' }] }), false,
    'even a newer revision within the same second must require review');
});

test('missing or invalid publication revisions cannot suppress the replacement warning', () => {
  for (const updatedAt of [undefined, null, '', 'invalid-date']) {
    const state = completedAssignment();
    assert.equal(savedDietIsAssigned({ ...state, publishedPlan: { ...state.publishedPlan, updatedAt } }), false);
    assert.equal(savedDietIsAssigned({ ...state, conflicts: [{ ...state.conflicts[0], updatedAt }] }), false);
    assert.equal(savedDietIsAssigned({ ...state,
      publishedPlan: { ...state.publishedPlan, updatedAt }, conflicts: [{ ...state.conflicts[0], updatedAt }],
    }), false, 'two unavailable revisions must not count as matching');
  }
});

test('equivalent server revision timestamps preserve assigned status', () => {
  const state = completedAssignment();
  assert.equal(savedDietIsAssigned({ ...state,
    publishedPlan: { ...state.publishedPlan, client: { _id: 'client-1' }, updatedAt: '2026-12-18T09:30:00.123-06:00' },
    conflicts: [{ ...state.conflicts[0], client: 'client-1' }],
  }), true);
});
