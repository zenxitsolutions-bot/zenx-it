import { z } from 'zod';
import { dateForMealDay } from './calendarDate.js';
import { normalizeMealTime } from './planBuilder.js';
import { mealFoodPayload } from './mealFood.js';
import { isPlannerTime } from './wellnessPlanner.js';

function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export const savedDietEditorSchema = z.object({
  title: z.string().trim().min(1, 'Enter a plan name.').max(255, 'Keep the plan name under 256 characters.'),
  start: z.string().refine(validDate, 'Choose a valid start date.'),
  days: z.coerce.number().int('Enter a whole number of days.').min(1, 'Choose at least one day.').max(90, 'Choose up to 90 days.'),
  dietitian: z.string().optional(),
});

export function validateSavedDietMeals(meals, week) {
  if (!meals.length) return 'Add at least one meal before saving this diet.';
  const slots = new Set();
  for (const meal of meals) {
    const food = mealFoodPayload(meal);
    if (!food.recipe && !food.customTitle) return 'Choose a recipe or enter food for every meal, or remove empty rows.';
    if (!isPlannerTime(String(meal.time ?? ''))) return 'Choose a valid time for every meal.';
    if (meal.mealType === 'Custom' && !meal.customMealType?.trim()) return 'Enter a category for each custom meal.';
    const key = `${dateForMealDay(week, meal.day)}|${normalizeMealTime(meal.time)}`;
    if (slots.has(key)) return 'Two meals use the same date and time. Choose a different time for one of them.';
    slots.add(key);
  }
  return null;
}
