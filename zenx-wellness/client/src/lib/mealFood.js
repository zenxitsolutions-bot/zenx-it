import { mealDisplayTitle } from './planMealRecipe.js';

// A meal category (Breakfast, Pre-workout, etc.) is independent of where its food comes from.
// Keep unused editor buffers locally, but send only the active food to the API.
export function mealFoodSource(meal) {
  return meal.foodSource ?? (meal.customTitle?.trim() ? 'manual' : meal.recipeId ? 'recipe' : meal.mealType === 'Custom' ? 'manual' : 'recipe');
}

export function mealFoodPayload(meal) {
  const manual = mealFoodSource(meal) === 'manual';
  return {
    recipe: manual ? null : meal.recipeId || null,
    customTitle: manual ? meal.customTitle?.trim() || null : null,
    recipeOverride: manual ? null : meal.recipeOverride || null,
  };
}

export function hasMealReplacement(meal) {
  if (!meal) return false;
  const food = mealFoodPayload(meal);
  return Boolean(food.recipe || food.customTitle) && (
    String(food.recipe ?? '') !== String(meal.swapOriginalRecipeId ?? '') ||
    (food.customTitle ?? '') !== (meal.swapOriginalCustomTitle ?? '') ||
    JSON.stringify(food.recipeOverride) !== JSON.stringify(meal.swapOriginalOverride ?? null)
  );
}

export function mealSwapResolutions(meals, recipes) {
  return meals.filter((meal) => meal.swapRequested && hasMealReplacement(meal)).map((meal) => ({
    day: meal.day, time: meal.time, previousMeal: meal.swapOriginalTitle || mealDisplayTitle(meal, recipes),
  }));
}
