import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMealSwapReview, reviewedSwapPayload, hasReviewedSwapReplacement } from './mealSwapReview.js';

const meal = { day: 'Tuesday', time: '8:00 AM', mealType: 'Breakfast', recipe: { _id: 'adai', title: 'Adai' }, servings: 1, swapRequested: true };
const plan = { _id: 'client-plan', published: true, week: '2026-12-18', updatedAt: '2026-12-18T12:00:00.000Z', meals: [{ ...meal, day: 'Monday', swapRequested: false }, meal] };
const values = { foodSource: 'recipe', recipeId: 'idli', servings: 1, notes: '  Serve warm  ' };

test('review freezes exactly the requested client meal, calendar date and reviewed revision', () => {
  const source = structuredClone(plan);
  const review = createMealSwapReview(source, meal, { clientName: 'Sample Ananya' });
  assert.equal(review.mealIndex, 1); assert.equal(review.planId, 'client-plan');
  assert.equal(review.date, '2026-12-19'); assert.equal(review.expectedUpdatedAt, plan.updatedAt);
  source.meals[1].recipe.title = 'Later change';
  assert.equal(review.meal.recipe.title, 'Adai');
  assert.equal(createMealSwapReview({ ...plan, published: false }, meal), null);
  assert.equal(createMealSwapReview(plan, { ...meal, swapRequested: false }), null);
});

test('swap payload cannot save another planner meal, a reusable template or client status flags', () => {
  const review = createMealSwapReview(plan, meal);
  const payload = reviewedSwapPayload(review, { ...values, meals: [{ recipe: 'other-draft' }], templateId: 'master', client: 'another-client', week: '2027-01-01', swapRequested: true });
  assert.deepEqual(payload, { planId: 'client-plan', mealIndex: 1, expectedUpdatedAt: plan.updatedAt,
    recipe: 'idli', customTitle: null, recipeOverride: null, servings: 1, notes: 'Serve warm' });
  assert.equal(plan.meals[1].swapRequested, true);
});

test('a real replacement is required; notes and unchanged food cannot notify the client', () => {
  assert.equal(hasReviewedSwapReplacement(meal, { ...values, recipeId: 'adai', notes: 'Only a new note' }), false);
  assert.throws(() => reviewedSwapPayload(createMealSwapReview(plan, meal), { ...values, recipeId: 'adai' }), /different food or portion/);
  assert.equal(hasReviewedSwapReplacement(meal, { ...values, recipeId: 'adai', servings: 2 }), true);
  const manual = { ...meal, recipe: null, customTitle: 'Rice and dal' };
  assert.equal(hasReviewedSwapReplacement(manual, { foodSource: 'manual', customTitle: ' rice   AND dal ', servings: 1 }), false);
});

test('manual replacement submits only the active food and validates portions and notes', () => {
  const review = createMealSwapReview(plan, meal);
  const payload = reviewedSwapPayload(review, { ...values, foodSource: 'manual', customTitle: 'Vegetable dal', recipeId: 'unused' });
  assert.equal(payload.recipe, null); assert.equal(payload.customTitle, 'Vegetable dal');
  for (const invalid of [{ ...values, recipeId: '' }, { ...values, servings: 0 }, { ...values, servings: 51 }, { ...values, notes: 'x'.repeat(4001) }]) assert.throws(() => reviewedSwapPayload(review, invalid));
});
