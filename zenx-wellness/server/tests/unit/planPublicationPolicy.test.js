import test from 'node:test';
import assert from 'node:assert/strict';
import { planPublicationDateViolation, assertPlanPublicationDate } from '../../src/services/planPublicationPolicy.js';

const now = new Date('2026-12-19T03:17:00.000Z');
const plan = (patch = {}) => ({ client: 'client-a', week: '2026-12-18', weekEnd: '2026-12-24', published: true, ...patch });
const violation = (next, client, previous) => planPublicationDateViolation({ previous, next, client, now });

test('new publication uses the client civil day, including today after UTC midnight', () => {
  assert.equal(violation(plan(), { timezone: 'America/Chicago' }), null);
  assert.deepEqual(violation(plan(), { timezone: 'Asia/Kolkata' }), {
    code: 'PLAN_START_IN_PAST', field: 'week', earliestDate: '2026-12-19', timezone: 'Asia/Kolkata',
  });
  assert.equal(violation(plan({ week: '2026-12-19' }), { timezone: 'Asia/Kolkata' }), null);
  assert.equal(violation(plan({ week: '2026-12-20' }), { timezone: 'Asia/Kolkata' }), null);
});

test('detected zone wins, invalid detected zone falls back to saved zone and then UTC', () => {
  assert.equal(violation(plan(), { timezone: 'Asia/Kolkata', detectedTimezone: 'America/Chicago' }), null);
  assert.equal(violation(plan(), { timezone: 'America/Chicago', detectedTimezone: 'Asia/Kolkata' }).timezone, 'Asia/Kolkata');
  assert.equal(violation(plan(), { timezone: 'America/Chicago', detectedTimezone: 'Invalid/Zone' }), null);
  for (const client of [undefined, {}, { timezone: 'Invalid/Zone' }, { timezone: null, detectedTimezone: 'Invalid/Zone' }]) {
    assert.equal(violation(plan(), client).timezone, 'UTC');
    assert.equal(violation(plan(), client).earliestDate, '2026-12-19');
  }
});

test('unchanged live assignments stay editable, but draft publication and client/date changes are checked', () => {
  const previous = plan();
  assert.equal(violation(plan(), { timezone: 'UTC' }, previous), null);
  for (const next of [plan({ client: 'client-b' }), plan({ week: '2026-12-17' }), plan({ weekEnd: '2026-12-25' })]) {
    assert.equal(violation(next, { timezone: 'UTC' }, previous).code, 'PLAN_START_IN_PAST');
  }
  assert.equal(violation(plan(), { timezone: 'UTC' }, plan({ published: false })).code, 'PLAN_START_IN_PAST');
  assert.equal(violation(plan({ week: '2026-12-19' }), { timezone: 'UTC' }, previous), null);
});

test('drafts and withdrawing publication are unrestricted regardless of their original dates', () => {
  const draft = plan({ week: '2020-01-01', weekEnd: '2020-01-07', published: false });
  assert.equal(violation(draft, { timezone: 'UTC' }), null);
  assert.equal(violation(draft, { timezone: 'UTC' }, plan()), null);
});

test('API date rejection identifies the start field and usable client-local minimum', () => {
  assert.throws(() => assertPlanPublicationDate({ next: plan(), client: { timezone: 'UTC' }, now }), (error) => {
    assert.equal(error.status, 400); assert.equal(error.details.code, 'PLAN_START_IN_PAST');
    assert.equal(error.details.field, 'week'); assert.equal(error.details.earliestDate, '2026-12-19');
    assert.match(error.message, /2026-12-19/); return true;
  });
});
