import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assignPlannerFood, plannerDays, plannerTime, isPlannerTime } from './wellnessPlanner.js';
import { planRangeDates, dateForMealDay } from './calendarDate.js';
let nextId=0;
const createMeal=(day)=>({localId:`test-${++nextId}`,day,mealType:'Breakfast',time:'8:00 AM',recipeId:null,servings:1});
const base={week:'2026-12-14',weekEnd:'2026-12-27',allowedDates:planRangeDates('2026-12-14','2026-12-27'),recipeId:'poha',mealType:'Lunch',time:'1:00 PM',createMeal};
test('bulk food assignment maps the first week and later civil dates without duplicating dates',()=>{
  const result=assignPlannerFood({...base,meals:[],dates:['2026-12-14','2026-12-16','2026-12-22','2026-12-22','2027-01-01']});
  assert.equal(result.added,3);assert.equal(result.skipped,0);
  assert.deepEqual(result.meals.map((m)=>dateForMealDay(base.week,m.day)),['2026-12-14','2026-12-16','2026-12-22']);
  assert.ok(result.meals.every((m)=>m.recipeId==='poha'&&m.mealType==='Lunch'));
});
test('assignment protects occupied, completed, swap-requested and customized meals across equivalent time formats',()=>{
  for(const patch of [{recipeId:'existing'},{customTitle:'Custom meal'},{recipeOverride:{title:'Edited'}},{completed:true},{swapRequested:true}]){
    const meal={...createMeal('Monday'),time:'13:00',...patch};
    const result=assignPlannerFood({...base,meals:[meal],dates:['2026-12-14']});
    assert.equal(result.added,0);assert.equal(result.skipped,1);assert.equal(result.meals[0],meal);
  }
});
test('an empty existing slot retains its type, timing, notes and identity while receiving food',()=>{
  const meal={...createMeal('Monday'),time:'13:00',mealType:'Custom',customMealType:'After training',notes:'Keep these notes'};
  const result=assignPlannerFood({...base,meals:[meal],dates:['2026-12-14']});
  assert.equal(result.added,1);assert.equal(result.meals.length,1);
  assert.equal(result.meals[0].localId,meal.localId);assert.equal(result.meals[0].notes,meal.notes);assert.equal(result.meals[0].mealType,'Custom');
  assert.equal(meal.recipeId,null,'does not mutate the source array');
});
test('week paging and weekend toggles keep all dates accessible, including weekend-only ranges',()=>{
  const dates=base.allowedDates;
  assert.equal(plannerDays(dates,0,false).length,5);assert.equal(plannerDays(dates,0,true).length,7);
  assert.equal(plannerDays(dates,1,true)[0],'2026-12-21');
  assert.deepEqual(plannerDays(['2026-12-19','2026-12-20'],0,false),['2026-12-19','2026-12-20']);
  assert.equal(plannerTime('Dinner'),'7:00 PM');
});
test('multi-date time input accepts valid clock formats and rejects malformed or mixed clock hours',()=>{
  for(const value of ['8:00 AM','1:00 pm','12:00 PM','13:00','00:30']) assert.equal(isPlannerTime(value),true,value);
  for(const value of ['13:00 PM','0:00 AM','25:00','8:99 AM','noon','']) assert.equal(isPlannerTime(value),false,value);
});
