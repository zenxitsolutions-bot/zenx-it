import { dateForMealDay } from './calendarDate.js';
import { mealFoodSource } from './mealFood.js';
import { plannerFoodExists, plannerTimeOccupied } from './wellnessPlanner.js';

// Validate the edited row against the other meals, rather than overwriting an occupied row.
export function editSavedDietMeal(meals, localId, patch, week) {
  const current = meals.find((meal) => meal.localId === localId);
  if (!current) return { meals };
  const next = { ...current, ...patch };
  if (patch.recipeId !== undefined && patch.recipeId !== current.recipeId && patch.recipeOverride === undefined) next.recipeOverride = null;
  const otherMeals = meals.filter((meal) => meal.localId !== localId);
  const date = dateForMealDay(week, next.day);
  if ((patch.time !== undefined || patch.day !== undefined) && plannerTimeOccupied(otherMeals, week, date, next.time)) {
    return { error: 'Another meal uses that time. Choose a different time.' };
  }
  const foodChanged = ['recipeId', 'customTitle', 'foodSource', 'mealType', 'customMealType', 'day'].some((key) => patch[key] !== undefined);
  const manual = mealFoodSource(next) === 'manual';
  const category = next.mealType === 'Custom' ? next.customMealType || 'Custom' : next.mealType;
  if (foodChanged && (manual ? next.customTitle?.trim() : next.recipeId)
    && plannerFoodExists(otherMeals, week, date, category, manual ? null : next.recipeId, manual ? next.customTitle : '')) {
    return { error: 'This food is already in that meal category for this day.' };
  }
  return { meals: meals.map((meal) => meal.localId === localId ? next : meal) };
}
