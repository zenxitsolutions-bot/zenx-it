import test from 'node:test';
import assert from 'node:assert/strict';
import { canRequestMealSwap } from '../../src/services/mealSwapPolicy.js';

const allowed = (day, time, user, instant, week = '2026-12-18') => canRequestMealSwap({ week, day, time, user, now: new Date(instant) });

test('Chicago blocks passed meals but accepts later today and future days after UTC midnight', () => {
  const user = { timezone: 'America/Chicago' }, now = '2026-12-19T03:17:00.000Z';
  assert.equal(allowed('2026-12-18', '8:00 AM', user, now), false);
  assert.equal(allowed('2026-12-18', '10:00 PM', user, now), true);
  assert.equal(allowed('2026-12-17', '11:59 PM', user, now), false);
  assert.equal(allowed('2026-12-19', '8:00 AM', user, now), true);
  assert.equal(allowed('2026-12-24', '1:00 PM', user, now), true);
});

test('cutoff is the exact scheduled instant with correct AM/PM and 24-hour parsing', () => {
  const user = { timezone: 'America/Chicago' };
  for (const time of ['8:00 AM', '08:00', '8:00am']) {
    assert.equal(allowed('2026-12-18', time, user, '2026-12-18T13:59:59.999Z'), true);
    assert.equal(allowed('2026-12-18', time, user, '2026-12-18T14:00:00.000Z'), false);
  }
  assert.equal(allowed('2026-12-18', '12:00 AM', user, '2026-12-18T05:59:59.999Z'), true);
  assert.equal(allowed('2026-12-18', '12:00 AM', user, '2026-12-18T06:00:00.000Z'), false);
  assert.equal(allowed('2026-12-18', '12:00 PM', user, '2026-12-18T17:59:59.999Z'), true);
  assert.equal(allowed('2026-12-18', '12:00 PM', user, '2026-12-18T18:00:00.000Z'), false);
});

test('India and detected device timezone use their own meal instant', () => {
  const now = '2026-12-19T03:17:00.000Z';
  assert.equal(allowed('2026-12-19', '9:00 AM', { timezone: 'Asia/Kolkata' }, now), true);
  assert.equal(allowed('2026-12-19', '8:00 AM', { timezone: 'Asia/Kolkata' }, now), false);
  assert.equal(allowed('2026-12-18', '10:00 PM', { detectedTimezone: 'America/Chicago', timezone: 'Asia/Kolkata' }, now), true);
  assert.equal(allowed('2026-12-18', '10:00 PM', { detectedTimezone: 'Asia/Kolkata', timezone: 'America/Chicago' }, now), false);
});

test('invalid detected zone falls back to saved zone, otherwise UTC', () => {
  const now = '2026-12-19T03:17:00.000Z';
  assert.equal(allowed('2026-12-18', '10:00 PM', { detectedTimezone: 'Bad/Zone', timezone: 'America/Chicago' }, now), true);
  for (const user of [undefined, {}, { timezone: 'Bad/Zone' }, { detectedTimezone: 'Bad/Zone', timezone: null }]) {
    assert.equal(allowed('2026-12-18', '11:59 PM', user, now), false);
    assert.equal(allowed('2026-12-19', '04:00', user, now), true);
  }
});

test('relative weekday slots preserve their position in a midweek plan', () => {
  const user = { timezone: 'America/Chicago' }, now = '2026-12-19T03:17:00.000Z';
  assert.equal(allowed('Monday', '8:00 AM', user, now), false);
  assert.equal(allowed('Monday', '10:00 PM', user, now), true);
  assert.equal(allowed('Tuesday', '8:00 AM', user, now), true);
});

test('DST summer offset and repeated fall hour retain one deterministic cutoff', () => {
  const user = { timezone: 'America/Chicago' };
  assert.equal(allowed('2026-07-17', '8:00 AM', user, '2026-07-17T12:59:59.999Z'), true);
  assert.equal(allowed('2026-07-17', '8:00 AM', user, '2026-07-17T13:00:00.000Z'), false);
  assert.equal(allowed('2026-11-01', '1:30 AM', user, '2026-11-01T06:29:59.999Z'), true);
  assert.equal(allowed('2026-11-01', '1:30 AM', user, '2026-11-01T06:30:00.000Z'), false);
  assert.equal(allowed('2026-11-01', '1:30 AM', user, '2026-11-01T07:00:00.000Z'), false);
});

test('missing, invalid and nonexistent local meal times fail closed for new requests', () => {
  const user = { timezone: 'America/Chicago' }, now = '2026-12-18T00:00:00.000Z';
  for (const time of [undefined, '', 'Morning', '25:00', '12:90 PM']) assert.equal(allowed('2026-12-19', time, user, now), false);
  assert.equal(allowed('2026-03-08', '2:30 AM', user, '2026-03-07T00:00:00.000Z'), false);
  assert.equal(allowed('2026-03-08', '3:00 AM', user, '2026-03-07T00:00:00.000Z'), true);
  assert.equal(allowed('invalid', '8:00 AM', user, now), false);
});
