import { test } from 'node:test';
import assert from 'node:assert/strict';
import { editSavedDietMeal } from './savedDietChart.js';

const week = '2026-12-18';
const meal = (localId, recipeId, time, more = {}) => ({ localId, day: 'Monday', mealType: 'Breakfast', foodSource: 'recipe', recipeId, time, ...more });

test('choosing another recipe clears only that meal override and preserves other rows', () => {
  const original = [meal('a', 'rice', '8:00 AM', { recipeOverride: { title: 'My rice' } }), meal('b', 'idli', '8:30 AM')];
  const result = editSavedDietMeal(original, 'a', { recipeId: 'dosa' }, week);
  assert.equal(result.meals[0].recipeId, 'dosa'); assert.equal(result.meals[0].recipeOverride, null);
  assert.equal(result.meals[1], original[1]); assert.equal(original[0].recipeId, 'rice');
});

test('different foods at separate times remain valid but duplicate same food/category/day is blocked', () => {
  const original = [meal('a', 'rice', '8:00 AM'), meal('b', 'idli', '8:30 AM')];
  assert.equal(editSavedDietMeal(original, 'b', { recipeId: 'dosa' }, week).meals[1].recipeId, 'dosa');
  assert.match(editSavedDietMeal(original, 'b', { recipeId: 'rice' }, week).error, /already/);
  assert.ok(editSavedDietMeal(original, 'b', { recipeId: 'rice', mealType: 'Lunch' }, week).meals);
});

test('manual foods and equivalent clock times cannot duplicate existing rows', () => {
  const original = [meal('a', null, '8:00 AM', { customTitle: 'Curd Rice', foodSource: 'manual' }), meal('b', 'idli', '8:30 AM')];
  assert.match(editSavedDietMeal(original, 'b', { customTitle: ' curd rice ', foodSource: 'manual' }, week).error, /already/);
  assert.match(editSavedDietMeal(original, 'b', { time: '08:00' }, week).error, /time/);
  assert.equal(editSavedDietMeal(original, 'b', { notes: 'Have warm' }, week).meals[1].notes, 'Have warm');
});
