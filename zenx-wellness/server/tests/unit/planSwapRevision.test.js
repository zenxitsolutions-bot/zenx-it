import test from 'node:test';
import assert from 'node:assert/strict';
import { pool } from '../../src/db/pool.js';
import { updatePlanById } from '../../src/models/Plan.js';

test('focused staff swap checks its reviewed revision again under the plan lock before any meal write', async (t) => {
  const reviewed = new Date('2026-12-18T12:00:00.000Z');
  const newer = new Date('2026-12-18T12:00:00.001Z');
  const lockOrder = [], writes = [];
  t.mock.method(pool, 'query', async (sql) => {
    if (sql.includes('FROM plans p')) return [[{
      id: 'plan', client_id: 'client', dietitian_id: 'dietitian', title: 'Reviewed plan',
      week: '2026-12-18', week_end: '2026-12-20', published: true, reusable: false, updated_at: reviewed,
    }]];
    if (sql.includes('FROM plan_meals pm')) return [[{
      day: 'Monday', time: '1:00 PM', meal_type: 'Lunch', recipe_id: null,
      custom_title: 'Rice and dal', completed: false, swap_requested: true, meal_servings: 1,
    }]];
    throw Error(`Unexpected read: ${sql}`);
  });
  t.mock.method(pool, 'getConnection', async () => ({
    beginTransaction: async () => { lockOrder.push('begin'); },
    query: async (sql) => {
      if (sql === 'SELECT id FROM users WHERE id=? FOR UPDATE') { lockOrder.push('client'); return [[{ id: 'client' }]]; }
      if (sql.startsWith('SELECT client_id,published,updated_at,')) {
        lockOrder.push('plan');
        return [[{ client_id: 'client', published: true, updated_at: newer, week: '2026-12-18', week_end: '2026-12-20' }]];
      }
      writes.push(sql); throw Error(`Unexpected mutation after stale review: ${sql}`);
    },
    commit: async () => { lockOrder.push('commit'); },
    rollback: async () => { lockOrder.push('rollback'); },
    release: () => { lockOrder.push('release'); },
  }));
  await assert.rejects(updatePlanById('plan', { meals: [{ day: 'Monday', time: '1:00 PM', mealType: 'Lunch', customTitle: 'Khichdi' }] },
    { expectedRevision: reviewed.toISOString(), returnChanges: true }), (error) => error.status === 409 || error.statusCode === 409);
  assert.deepEqual(lockOrder, ['begin', 'client', 'plan', 'rollback', 'release']);
  assert.deepEqual(writes, []);
});
