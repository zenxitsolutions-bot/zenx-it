import test from 'node:test';
import assert from 'node:assert/strict';
import { canRequestMealSwap } from '../../src/services/mealSwapPolicy.js';

const allowed = (day, user, instant) => canRequestMealSwap({ week: '2026-12-18', day, user, now: new Date(instant) });

test('Chicago can request today after UTC midnight but cannot request its own yesterday', () => {
  const user = { timezone: 'America/Chicago' }, now = '2026-12-19T03:17:00.000Z';
  assert.equal(allowed('2026-12-18', user, now), true);
  assert.equal(allowed('2026-12-17', user, now), false);
  assert.equal(allowed('2026-12-19', user, now), true);
  assert.equal(allowed('2026-12-18', user, '2026-12-19T05:59:59.999Z'), true);
  assert.equal(allowed('2026-12-18', user, '2026-12-19T06:00:00.000Z'), false);
});

test('India advances to its next civil day before UTC midnight', () => {
  const user = { timezone: 'Asia/Kolkata' };
  assert.equal(allowed('2026-12-18', user, '2026-12-18T18:29:59.999Z'), true);
  assert.equal(allowed('2026-12-18', user, '2026-12-18T18:30:00.000Z'), false);
  assert.equal(allowed('2026-12-19', user, '2026-12-18T18:30:00.000Z'), true);
});

test('detected timezone follows the client device rather than the saved scheduling timezone', () => {
  const now = '2026-12-19T03:17:00.000Z';
  assert.equal(allowed('2026-12-18', { detectedTimezone: 'America/Chicago', timezone: 'Asia/Kolkata' }, now), true);
  assert.equal(allowed('2026-12-18', { detectedTimezone: 'Asia/Kolkata', timezone: 'America/Chicago' }, now), false);
});

test('invalid detected zone falls back to saved zone and missing/invalid zones fall back to UTC', () => {
  const now = '2026-12-19T03:17:00.000Z';
  assert.equal(allowed('2026-12-18', { detectedTimezone: 'Bad/Zone', timezone: 'America/Chicago' }, now), true);
  for (const user of [undefined, {}, { timezone: 'Bad/Zone' }, { detectedTimezone: 'Bad/Zone', timezone: null }]) {
    assert.equal(allowed('2026-12-18', user, now), false);
    assert.equal(allowed('2026-12-19', user, now), true);
  }
});

test('relative weekday slots retain their position in a midweek plan', () => {
  const user = { timezone: 'America/Chicago' }, now = '2026-12-19T03:17:00.000Z';
  assert.equal(allowed('Monday', user, now), true); // Day 1, Friday Dec 18.
  assert.equal(allowed('Tuesday', user, now), true); // Day 2, Saturday Dec 19.
  assert.equal(allowed('Monday', user, '2026-12-19T06:00:00.000Z'), false);
});

test('day boundaries follow DST rather than a fixed Chicago offset', () => {
  const canSwap = (now) => canRequestMealSwap({ week: '2026-07-17', day: '2026-07-17', user: { timezone: 'America/Chicago' }, now: new Date(now) });
  assert.equal(canSwap('2026-07-18T04:59:59.999Z'), true);
  assert.equal(canSwap('2026-07-18T05:00:00.000Z'), false);
});
