import { test } from 'node:test';
import assert from 'node:assert/strict';
import { savedActivityConflictFromError, keepExistingSavedActivity, savedActivityReuseMessage } from './savedActivityConflicts.js';

const conflict = { code: 'ACTIVITY_ASSIGNMENT_CONFLICT', assignmentId: 'manual-record', activityId: 'walk',
  activityName: 'Comfortable walking', date: '2026-12-14', time: '09:00',
  existing: { target: 20, sets: 2, notes: 'Client-specific note', status: 'completed' },
  incoming: { target: 10, sets: 1, notes: 'Template note' } };
const apiError = (details, status = 409) => ({ response: { status, data: { details } } });

test('only a structured activity conflict is handled separately from stale meal plans', () => {
  assert.equal(savedActivityConflictFromError(apiError(conflict)), conflict);
  assert.equal(savedActivityConflictFromError(apiError({ code: 'PLAN_CHANGED' })), null);
  assert.equal(savedActivityConflictFromError(apiError(conflict, 403)), null);
  assert.equal(savedActivityConflictFromError({ response: { status: 409, data: { error: 'Plan changed' } } }), null);
  assert.equal(savedActivityConflictFromError(apiError({ ...conflict, existing: { target: 0, sets: 1 } })), null);
  assert.equal(savedActivityConflictFromError(apiError({ ...conflict, existing: { target: 10, sets: 1, notes: 55 } })), null);
});

test('keep existing patches only the matching client draft date, activity and time without mutating its source', () => {
  const source = Object.freeze({ localId: 'first', day: 'Monday', activityId: 'walk', time: '09:00', target: 10, sets: 1, notes: 'Template note', activity: Object.freeze({ _id: 'walk', name: 'Walking' }) });
  const second = Object.freeze({ ...source, localId: 'second', day: 'Tuesday' });
  const later = Object.freeze({ ...source, localId: 'later', day: '2026-12-21' });
  const different = Object.freeze({ ...source, localId: 'stretch', activityId: 'stretch' });
  const otherTime = Object.freeze({ ...source, localId: 'afternoon', time: '15:00' });
  const activities = Object.freeze([source, second, later, different, otherTime]);
  const result = keepExistingSavedActivity(activities, conflict, '2026-12-14');
  assert.equal(result.matched, true);
  assert.deepEqual(result.activities[0], { ...source, target: 20, sets: 2, notes: 'Client-specific note' });
  assert.equal(result.activities[0].localId, source.localId);
  assert.equal(result.activities[0].activity, source.activity);
  assert.deepEqual(activities[0], source); assert.equal(source.target, 10); assert.equal(source.notes, 'Template note');
  assert.ok(result.activities.slice(1).every((item, index) => item === activities[index + 1]));
  assert.equal(conflict.existing.status, 'completed', 'server progress is not part of this local target change');
});

test('a stale conflict cannot change another draft entry and equivalent stored clock precision still matches', () => {
  const activities = [{ day: 'Monday', activityId: { _id: 'walk' }, time: '9:00', target: 10, sets: 1 }];
  assert.equal(keepExistingSavedActivity(activities, { ...conflict, time: '09:00:00' }, '2026-12-14').matched, true);
  for (const patch of [{ date: '2026-12-15' }, { activityId: 'other' }, { time: '10:00' }]) {
    const result = keepExistingSavedActivity(activities, { ...conflict, ...patch }, '2026-12-14');
    assert.equal(result.matched, false); assert.equal(result.activities, activities);
  }
});

test('publication feedback distinguishes reused activities from newly created assignments', () => {
  assert.equal(savedActivityReuseMessage(), null);
  assert.equal(savedActivityReuseMessage({ created: 4, reused: 0 }), null);
  assert.equal(savedActivityReuseMessage({ created: 1, reused: 1, retainedNotes: 1 }), '1 existing activity was kept with recorded progress unchanged.');
  assert.equal(savedActivityReuseMessage({ reused: 2 }), '2 existing activities were kept with recorded progress unchanged.');
});
