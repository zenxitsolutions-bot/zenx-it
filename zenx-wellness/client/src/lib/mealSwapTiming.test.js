import test from 'node:test';
import assert from 'node:assert/strict';
import { mealTimeMinutes } from '../../../shared/mealTime.js';
import { mealSwapAvailability, mealSwapDeadline } from './mealSwapTiming.js';

const deadline = (day, time, timezone = 'America/Chicago', week = '2026-12-18') => mealSwapDeadline(week, { day, time }, timezone);

test('stored clock parser supports the same 12-hour and 24-hour meal times', () => {
  for (const [text, expected] of [['12:00 AM',0],['12:00 PM',720],['8:05 am',485],['08:05',485],['23:59',1439]]) assert.equal(mealTimeMinutes(text), expected);
  for (const text of ['',undefined,'24:00','13:00 PM','8:60 AM','12:30 nonsense']) assert.equal(mealTimeMinutes(text), null);
});

test('swap closes at the scheduled meal instant, not at the end of the calendar day', () => {
  const cutoff = deadline('Monday','8:00 AM'); // First day of Friday-start plan.
  assert.equal(cutoff, Date.parse('2026-12-18T14:00:00Z'));
  assert.equal(mealSwapAvailability(cutoff, cutoff - 1).allowed, true);
  assert.equal(mealSwapAvailability(cutoff, cutoff).allowed, false);
  assert.equal(mealSwapAvailability(cutoff, cutoff + 1).allowed, false);
  assert.match(mealSwapAvailability(cutoff, cutoff).reason, /scheduled meal time/);
});

test('Chicago evening still allows later-today and future-date meals after UTC midnight', () => {
  const now = Date.parse('2026-12-19T03:17:00Z');
  assert.equal(mealSwapAvailability(deadline('Monday','8:00 AM'), now).allowed, false);
  assert.equal(mealSwapAvailability(deadline('Monday','10:00 PM'), now).allowed, true);
  assert.equal(mealSwapAvailability(deadline('Tuesday','8:00 AM'), now).allowed, true);
  assert.equal(mealSwapAvailability(deadline('2026-12-24','8:00 AM'), now).allowed, true);
});

test('India applies its own meal clock rather than the browser/server host clock', () => {
  const cutoff = deadline('2026-12-19','8:00 AM','Asia/Kolkata');
  assert.equal(cutoff, Date.parse('2026-12-19T02:30:00Z'));
  assert.equal(mealSwapAvailability(cutoff, Date.parse('2026-12-19T03:17:00Z')).allowed, false);
  assert.equal(mealSwapAvailability(deadline('2026-12-19','10:00 AM','Asia/Kolkata'), Date.parse('2026-12-19T03:17:00Z')).allowed, true);
});

test('a repeated daylight-saving clock hour does not re-enable a meal after its cutoff', () => {
  const cutoff = deadline('2026-11-01','1:30 AM','America/Chicago','2026-11-01');
  assert.equal(cutoff, Date.parse('2026-11-01T06:30:00Z'));
  assert.equal(mealSwapAvailability(cutoff, Date.parse('2026-11-01T06:29:59Z')).allowed, true);
  assert.equal(mealSwapAvailability(cutoff, Date.parse('2026-11-01T07:10:00Z')).allowed, false);
});

test('missing or invalid meal schedules cannot send a new swap request', () => {
  for (const value of [deadline('Monday',''), deadline('Monday','25:00'), deadline('2026-02-30','8:00 AM'), deadline('Monday','8:00 AM','Bad/Zone'), deadline('2026-03-08','2:30 AM','America/Chicago','2026-03-08')]) {
    assert.equal(value, null);
    assert.equal(mealSwapAvailability(value).allowed, false);
    assert.match(mealSwapAvailability(value).reason, /valid scheduled meal time/);
  }
});
