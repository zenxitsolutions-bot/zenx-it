import test from 'node:test';
import assert from 'node:assert/strict';
import { pool } from '../../src/db/pool.js';
import { linkedActivitiesByPlan } from '../../src/models/PlanTemplateActivity.js';

test('legacy saved-plan activity summaries batch all source plans into one scoped query', async (t) => {
  const queries = [];
  t.mock.method(pool, 'query', async (sql, params) => {
    queries.push({ sql, params });
    return [[{ plan_id: 'plan-b', activity_id: 'walk', day: '2027-04-02', time: '09:00', target: 10, sets: 1,
      notes: 'Easy pace', snapshot: JSON.stringify({ _id: 'walk', name: 'Walking' }) }]];
  });
  const result = await linkedActivitiesByPlan(['plan-a', 'plan-b'], 'company');
  assert.equal(queries.length, 1);
  assert.deepEqual(queries[0].params, ['plan-a', 'plan-b', 'company']);
  assert.match(queries[0].sql, /company_id=\?/);
  assert.equal(result.get('plan-b')[0].activity.name, 'Walking');
  assert.equal(result.get('plan-b')[0].day, '2027-04-02');
  assert.equal(result.has('plan-a'), false);
  assert.equal((await linkedActivitiesByPlan([], 'company')).size, 0);
  assert.equal(queries.length, 1, 'no activity query is needed when no legacy source remains');
});
