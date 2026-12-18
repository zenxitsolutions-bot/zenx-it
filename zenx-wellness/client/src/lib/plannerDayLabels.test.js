import { test } from 'node:test';
import assert from 'node:assert/strict';
import { plannerDayLabel, plannerDayRange } from './plannerDayLabels.js';
import { addCalendarDays, dateForMealDay, planRangeDates } from './calendarDate.js';
import { copySavedDiet, rebaseSavedDiet, savedDietPayload } from './savedDiet.js';

test('a three-day reusable plan shows Day 1 through Day 3 including its weekend slots', () => {
  const dates = planRangeDates('2026-12-18','2026-12-20');
  assert.deepEqual(dates.map(date=>plannerDayLabel(date,dates,true)),['Day 1','Day 2','Day 3']);
  assert.equal(plannerDayRange(dates,dates,true),'Day 1 – Day 3');
});
test('client assignment maps template day offsets to the selected diet start date', () => {
  const dates=planRangeDates('2026-12-18','2026-12-20');
  assert.deepEqual(dates.map(date=>plannerDayLabel(date,dates)),['18 Fri','19 Sat','20 Sun']);
  const template={week:'2026-12-01',meals:[{day:'Monday',time:'8:00 AM',mealType:'Breakfast',customTitle:'Idli'},{day:'Wednesday',time:'1:00 PM',mealType:'Lunch',customTitle:'Dal'}]};
  const meals=copySavedDiet(template,dates[0]);
  assert.deepEqual(meals.map(meal=>dateForMealDay(dates[0],meal.day)),['2026-12-18','2026-12-20']);
  const moved=rebaseSavedDiet(meals,dates[0],'2027-01-01');
  const payload=savedDietPayload('Starter','2027-01-01',3,moved);
  assert.equal(payload.weekEnd,'2027-01-03');
  assert.equal(dateForMealDay(payload.week,payload.meals[1].day),'2027-01-03');
  assert.equal(template.meals[1].day,'Wednesday');
});
test('relative labels continue across calendar pages and year boundaries',()=>{
  const dates=Array.from({length:10},(_,i)=>addCalendarDays('2026-12-28',i));
  assert.equal(plannerDayRange(dates,dates.slice(7),true),'Day 8 – Day 10');
  assert.equal(plannerDayLabel(dates[9],dates,true),'Day 10');
});
