import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createProgramPlanSchema, updateProgramPlanSchema } from '../../src/schemas/programPlan.schema.js';

test('membership defaults accept free or decimal prices and the existing supported terms', () => {
  for (const duration of ['1 month', '3 months', '6 months', '12 months']) {
    for (const amount of [0, 0.29, 1999.95, 10000000]) {
      const value = { name: 'Care membership', amount, duration };
      assert.equal(createProgramPlanSchema.safeParse(value).success, true);
      assert.equal(updateProgramPlanSchema.safeParse(value).success, true);
    }
  }
});

test('membership prices cannot bypass billing limits or round fractional minor units silently', () => {
  for (const amount of [-1, 10000000.01, 10.001, Infinity, NaN, '1000', '']) {
    assert.equal(createProgramPlanSchema.safeParse({ name: 'Care membership', amount }).success, false);
    assert.equal(updateProgramPlanSchema.safeParse({ amount }).success, false);
  }
  for (const duration of ['', '2 months', 'forever', 3]) {
    assert.equal(createProgramPlanSchema.safeParse({ name: 'Care membership', duration }).success, false);
    assert.equal(updateProgramPlanSchema.safeParse({ duration }).success, false);
  }
});

test('legacy memberships stay unpriced and partial edits do not synthesize defaults', () => {
  assert.deepEqual(createProgramPlanSchema.parse({ name: 'Existing membership' }), { name: 'Existing membership' });
  assert.deepEqual(updateProgramPlanSchema.parse({ description: 'Updated care details' }), { description: 'Updated care details' });
  assert.deepEqual(updateProgramPlanSchema.parse({ amount: null, duration: null }), { amount: null, duration: null });
  assert.deepEqual(updateProgramPlanSchema.parse({ amount: 0 }), { amount: 0 });
});
