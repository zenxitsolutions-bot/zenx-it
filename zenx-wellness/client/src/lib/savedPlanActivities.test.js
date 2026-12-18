import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dateForMealDay, planRangeDates } from './calendarDate.js';
import { plannerDayLabel } from './plannerDayLabels.js';
import { applySavedActivityDraft, copySavedActivities, rebaseSavedActivities, savedActivitiesOutsideRange,
  savedActivitiesPayload, savedActivityAssignments, validateSavedActivities, validateSavedActivityValues } from './savedPlanActivities.js';

const activity = { _id: 'walk', name: 'Brisk walking', targetType: 'minutes', target: 20, sets: 1,
  instructions: 'Walk at a comfortable pace.', muscleGroups: ['Legs'] };
const values = { activity, dates: ['2026-12-18'], time: '09:00', target: 20, sets: 1, notes: ' Stay comfortable. ' };

test('copy and rebase retain relative Day 1 and Day 10 with independent display snapshots', () => {
  const template = { week: '2026-12-18', activities: [
    { day: 'Monday', activityId: 'walk', activity, time: '09:00', target: 20, sets: 1 },
    { day: '2026-12-27', activityId: 'walk', activity, time: '18:00', target: 30, sets: 2 },
  ] };
  const draft = copySavedActivities(template, '2027-01-01');
  assert.equal(dateForMealDay('2027-01-01', draft[0].day), '2027-01-01');
  assert.equal(dateForMealDay('2027-01-01', draft[1].day), '2027-01-10');
  draft[0].activity.muscleGroups.push('Core');
  assert.deepEqual(activity.muscleGroups, ['Legs']);
  const moved = rebaseSavedActivities(draft, '2027-01-01', '2027-02-18');
  assert.equal(dateForMealDay('2027-02-18', moved[1].day), '2027-02-27');
  assert.equal(moved[0].localId, draft[0].localId);
  assert.equal(savedActivitiesOutsideRange(moved, '2027-02-18', '2027-02-20').length, 1);
});

test('a three-day reusable plan uses Day 1/2/3 labels then actual dates after assignment', () => {
  const dates = planRangeDates('2026-12-18', '2026-12-20');
  assert.deepEqual(dates.map((date) => plannerDayLabel(date, dates, true)), ['Day 1', 'Day 2', 'Day 3']);
  assert.deepEqual(dates.map((date) => plannerDayLabel(date, dates)), ['18 Fri', '19 Sat', '20 Sun']);
  const result = applySavedActivityDraft([], { ...values, dates }, dates[0], dates[2]);
  assert.equal(result.added, 3);
  assert.deepEqual(savedActivityAssignments(result.activities, [], dates[0]).map((item) => item.date), dates);
  assert.equal(validateSavedActivities(result.activities, dates[0], dates[2]), null);
});

test('multiple dates deduplicate the same activity/time and allow other times or activities', () => {
  const first = applySavedActivityDraft([], values, '2026-12-18', '2026-12-20');
  const second = applySavedActivityDraft(first.activities, { ...values, dates: ['2026-12-18', '2026-12-19'] }, '2026-12-18', '2026-12-20');
  assert.equal(second.added, 1); assert.equal(second.skipped, 1);
  const later = applySavedActivityDraft(second.activities, { ...values, time: '10:00' }, '2026-12-18', '2026-12-20');
  const other = applySavedActivityDraft(later.activities, { ...values, activity: { ...activity, _id: 'yoga' } }, '2026-12-18', '2026-12-20');
  assert.equal(other.activities.length, 4);
});

test('editing updates the original stable local ID while extra selected dates create new entries', () => {
  const first = applySavedActivityDraft([], values, '2026-12-18', '2026-12-20');
  const localId = first.activities[0].localId;
  const edited = applySavedActivityDraft(first.activities, { ...values, localId,
    dates: ['2026-12-19', '2026-12-20'], target: 30, time: '18:00' }, '2026-12-18', '2026-12-20');
  assert.equal(edited.updated, 1); assert.equal(edited.added, 1); assert.equal(edited.activities.length, 2);
  assert.equal(edited.activities[0].localId, localId); assert.equal(edited.activities[0].target, 30);
  assert.equal(dateForMealDay('2026-12-18', edited.activities[0].day), '2026-12-19');
  assert.equal(first.activities[0].target, 20);
});

test('an edit that only collides with another row preserves the original assignment', () => {
  const first = applySavedActivityDraft([], { ...values, dates: ['2026-12-18', '2026-12-19'] }, '2026-12-18', '2026-12-20');
  const edited = applySavedActivityDraft(first.activities, { ...values, localId: first.activities[0].localId,
    dates: ['2026-12-19'] }, '2026-12-18', '2026-12-20');
  assert.equal(edited.updated, 0); assert.equal(edited.skipped, 1); assert.equal(edited.activities.length, 2);
  assert.ok(edited.activities.some((item) => item.localId === first.activities[0].localId));
});

test('API payload excludes snapshots, local IDs and completion state; display can fall back to catalog', () => {
  const copied = copySavedActivities({ week: '2026-12-18', activities: [
    { day: 'Monday', activityId: 'walk', time: '09:00', target: '20', sets: '1', notes: ' Note ', status: 'completed', completedAt: 'today' },
  ] }, '2026-12-18');
  assert.deepEqual(savedActivitiesPayload(copied), [{ day: 'Monday', activityId: 'walk', time: '09:00', target: 20, sets: 1, notes: 'Note' }]);
  const display = savedActivityAssignments(copied, [activity], '2026-12-18')[0];
  assert.equal(display._id, copied[0].localId); assert.equal(display.activity.name, 'Brisk walking');
  assert.equal(display.status, 'planned');
});

test('limits reject invalid times, dates, targets, sets, notes, duplicate rows and oversized plans', () => {
  const dates = planRangeDates('2026-12-18', '2026-12-20');
  for (const override of [{ dates: [] }, { dates: ['2026-12-21'] }, { time: '25:00' }, { target: 0 }, { target: 1441 },
    { target: 1.5 }, { sets: 0 }, { sets: 21 }, { notes: 'a'.repeat(2001) }]) {
    assert.ok(validateSavedActivityValues({ ...values, ...override }, dates));
  }
  const first = applySavedActivityDraft([], values, dates[0], dates[2]).activities;
  assert.ok(validateSavedActivities([...first, ...first], dates[0], dates[2]));
  assert.ok(validateSavedActivities(Array(2001).fill(first[0]), dates[0], dates[2]));
  assert.equal(validateSavedActivities([], dates[0], dates[2]), null);
  assert.throws(() => applySavedActivityDraft(first, { ...values, sets: 21 }, dates[0], dates[2]), /1 and 20/);
});
