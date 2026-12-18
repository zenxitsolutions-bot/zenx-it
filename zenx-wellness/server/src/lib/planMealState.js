import { dateForWeekdaySlot } from '../utils/calendarDate.js';
import { parseRecipeOverride } from './planMealRecipe.js';
import { templateTimeMinutes } from './planTemplate.js';
import { ApiError } from '../utils/ApiError.js';

const text = (value) => String(value ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
const recipeId = (meal) => meal.recipe?._id ?? meal.recipe?.id ?? meal.recipe ?? null;
const FOOD_FIELDS = ['title', 'ingredients', 'instructions', 'portionSize', 'servings', 'kcal', 'protein', 'carbs', 'fat', 'fiber', 'sugar', 'allergens'];
function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().filter((key) => value[key] !== undefined).map((key) => [key, canonical(value[key])]));
  return value;
}
function foodKey(meal, recipes) {
  const override = { ...(parseRecipeOverride(recipes.get(recipeId(meal))) ?? {}), ...(parseRecipeOverride(meal.recipeOverride) ?? {}) };
  // Presentation, preparation timing and care notes do not fulfil a request for different food.
  // The recipe editor also round-trips missing text as empty/null; those are equivalent.
  const food = Object.fromEntries(FOOD_FIELDS.map((key) => [key, typeof override[key] === 'string'
    ? override[key].trim().replace(/\s+/g, ' ') || null : override[key] ?? null]));
  return JSON.stringify([recipeId(meal) ? `recipe:${recipeId(meal)}` : `manual:${text(meal.customTitle)}`,
    Number(meal.servings) > 0 ? Number(meal.servings) : 1, canonical(food)]);
}
function notificationMeal(meal, recipes) {
  const recipe = recipes.get(recipeId(meal));
  return { ...meal, recipe: recipeId(meal) ? { _id: recipeId(meal), title: meal.recipeOverride?.title ?? recipe?.title ?? meal.recipe?.title ?? 'Meal' } : null };
}
const categoryKey = (week, meal) => `${dateForWeekdaySlot(week, meal.day)}|${text(meal.mealType)}`;
const timeKey = (meal) => templateTimeMinutes(meal.time) ?? text(meal.time);

export function storedPlanMeal(row, hydrated) {
  const override = parseRecipeOverride(row.recipe_override);
  const hydratedRecipe = hydrated?.recipe;
  return { day: row.day, time: row.time, mealType: row.meal_type,
    recipe: row.recipe_id ? { _id: row.recipe_id, title: override?.title ?? row.recipe_title ?? hydratedRecipe?.title ?? 'Previous meal' } : null,
    customTitle: row.custom_title, notes: row.notes, servings: Number(row.servings ?? row.meal_servings ?? 1),
    recipeOverride: override, completed: !!row.completed, swapRequested: !!row.swap_requested,
    swapResolvedAt: row.swap_resolved_at ?? null };
}

// Client-owned history follows the same food on the same calendar day/category, including a
// harmless retiming. Only a real food/portion replacement can fulfil a pending food swap.
export function reconcilePlanMealState({ previous = [], previousWeek, meals = [], week, resolveSwaps = true, now = new Date(), recipes = new Map() }) {
  const next = meals.map((meal) => ({ ...meal, completed: false, swapRequested: false, swapResolvedAt: null }));
  const usedOld = new Set(), usedNext = new Set(), resolutions = [];
  function pair(oldIndex, nextIndex, unchanged) {
    const old = previous[oldIndex], meal = next[nextIndex];
    usedOld.add(oldIndex); usedNext.add(nextIndex);
    if (unchanged) {
      Object.assign(meal, { completed: !!old.completed, swapRequested: !!old.swapRequested,
        swapResolvedAt: old.swapRequested ? null : old.swapResolvedAt ?? null });
    } else if (old.swapRequested) {
      if (!resolveSwaps) throw ApiError.conflict('Publish this meal replacement to resolve the client\'s swap request. Draft changes cannot replace a requested meal.');
      meal.swapResolvedAt = now;
      resolutions.push({ previous: notificationMeal(old, recipes), next: notificationMeal(meal, recipes), nextIndex });
    }
  }
  const sameCategory = (old, meal) => categoryKey(previousWeek, old) === categoryKey(week, meal);
  // Prefer exact positions, then preserve an unchanged food whose time was adjusted.
  for (const exactTime of [true, false]) previous.forEach((old, oldIndex) => {
    if (usedOld.has(oldIndex)) return;
    const nextIndex = next.findIndex((meal, index) => !usedNext.has(index) && sameCategory(old, meal)
      && foodKey(old, recipes) === foodKey(meal, recipes) && (!exactTime || timeKey(old) === timeKey(meal)));
    if (nextIndex >= 0) pair(oldIndex, nextIndex, true);
  });
  // Resolve requested replacements only within their original calendar day and meal category.
  for (const exactTime of [true, false]) previous.forEach((old, oldIndex) => {
    if (usedOld.has(oldIndex) || !old.swapRequested) return;
    const candidates = next.map((meal, index) => ({ meal, index })).filter(({ meal, index }) => !usedNext.has(index)
      && sameCategory(old, meal) && (!exactTime || timeKey(old) === timeKey(meal)));
    if (candidates.length !== 1) return;
    if (!exactTime) {
      const outstanding = previous.filter((item, index) => !usedOld.has(index) && item.swapRequested && sameCategory(item, candidates[0].meal));
      if (outstanding.length !== 1) return;
    }
    pair(oldIndex, candidates[0].index, false);
  });
  if (previous.some((meal, index) => meal.swapRequested && !usedOld.has(index))) {
    throw ApiError.conflict('A pending meal swap would be removed by this plan. Keep that meal or replace its food on the same date and meal category before publishing.');
  }
  return { meals: next, resolutions };
}
