import { z } from 'zod';
import { dateForMealDay } from './calendarDate.js';
import { hasSwapReplacement, toLocalMeal } from './planBuilder.js';

export const mealSwapReviewSchema = z.object({
  foodSource: z.enum(['recipe', 'manual']), recipeId: z.string().default(''),
  customTitle: z.string().trim().max(255).default(''),
  servings: z.coerce.number().positive().max(50), notes: z.string().max(4000).default(''),
}).superRefine((values, context) => {
  if (values.foodSource === 'recipe' ? !values.recipeId : !values.customTitle) {
    context.addIssue({ code: 'custom', path: [values.foodSource === 'recipe' ? 'recipeId' : 'customTitle'], message: 'Choose a replacement food.' });
  }
});

export function createMealSwapReview(plan, localMeal, options = {}) {
  if (!plan?.published || !localMeal?.swapRequested) return null;
  const date = dateForMealDay(plan.week, localMeal.day);
  const mealIndex = plan.meals.findIndex((meal) => dateForMealDay(plan.week, meal.day) === date && meal.time === localMeal.time);
  const meal = plan.meals[mealIndex];
  if (!meal?.swapRequested) return null;
  return { planId: plan._id, expectedUpdatedAt: plan.updatedAt, mealIndex, meal: structuredClone(meal),
    date, ...options };
}

export function hasReviewedSwapReplacement(meal, values) {
  const original = toLocalMeal(meal);
  const next = { ...original, ...values, recipeOverride: null };
  const normalize = (value) => String(value || '').trim().replace(/\s+/g, ' ').toLowerCase();
  if (original.foodSource === 'manual' && values.foodSource === 'manual'
    && normalize(original.customTitle) === normalize(values.customTitle)
    && Number(values.servings) === Number(original.servings)) return false;
  return Boolean(values.foodSource === 'recipe' ? values.recipeId : values.customTitle?.trim())
    && (hasSwapReplacement(next) || Number(values.servings) !== Number(original.servings));
}

// A review submits only the chosen client's single meal. No plan dates, template, flags or
// unrelated planner rows can be included in this payload.
export function reviewedSwapPayload(review, values) {
  const valid = mealSwapReviewSchema.parse(values);
  if (!hasReviewedSwapReplacement(review.meal, valid)) throw new Error('Choose a different food or portion before notifying the client.');
  return { planId: review.planId, mealIndex: review.mealIndex, expectedUpdatedAt: review.expectedUpdatedAt,
    recipe: valid.foodSource === 'recipe' ? valid.recipeId : null,
    customTitle: valid.foodSource === 'manual' ? valid.customTitle : null, recipeOverride: null,
    servings: valid.servings, notes: valid.notes.trim() || null };
}
