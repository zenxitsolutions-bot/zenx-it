import { calendarDaySpan, dateForWeekdaySlot, toCalendarDate } from '../utils/calendarDate.js';

export function templateMeals(meals = []) {
  return meals.map((meal) => ({
    day: meal.day, time: meal.time, mealType: meal.mealType,
    recipe: meal.recipe?._id ?? meal.recipe?.id ?? meal.recipe ?? null,
    customTitle: meal.customTitle || null, notes: meal.notes || null,
    servings: Number(meal.servings) > 0 ? Number(meal.servings) : 1,
    recipeOverride: meal.recipeOverride ?? null, completed: false, swapRequested: false,
  }));
}

export function validTemplateDate(value) {
  const date = toCalendarDate(value);
  return date && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${date}T00:00:00Z`))
    && new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) === date;
}

export function templateDayCount(week, weekEnd) { return calendarDaySpan(week, weekEnd); }

export function templateTimeMinutes(value) {
  const text = String(value).trim();
  if (!/^(?:[01]?\d|2[0-3]):[0-5]\d$/.test(text) && !/^(?:0?[1-9]|1[0-2]):[0-5]\d\s*(AM|PM)$/i.test(text)) return null;
  const [, hours, minutes, period] = text.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
  return (period ? Number(hours) % 12 + (period.toUpperCase() === 'PM' ? 12 : 0) : Number(hours)) * 60 + Number(minutes);
}

export function validateTemplateMeals(data, context) {
  const seen = new Set(), foods = new Set();
  data.meals.forEach((meal, index) => {
    const day = dateForWeekdaySlot(data.week, meal.day), time = templateTimeMinutes(meal.time);
    if (!day || day < data.week || day > data.weekEnd) context.addIssue({ code: 'custom', path: ['meals', index, 'day'], message: 'Meal date must be inside the plan dates' });
    if (time == null) context.addIssue({ code: 'custom', path: ['meals', index, 'time'], message: 'Use a valid 12-hour or 24-hour time' });
    const food = meal.recipe ? `recipe:${meal.recipe}` : meal.customTitle?.trim() ? `manual:${meal.customTitle.trim().toLowerCase()}` : null;
    if (!food) context.addIssue({ code: 'custom', path: ['meals', index, 'customTitle'], message: 'Choose a recipe or enter a food name' });
    const foodKey = `${day}|${meal.mealType.trim().toLowerCase()}|${food}`;
    if (food && foods.has(foodKey)) context.addIssue({ code: 'custom', path: ['meals', index, 'customTitle'], message: 'The same food is already assigned to this meal category and date' });
    foods.add(foodKey);
    const key = `${day}|${time}`;
    if (seen.has(key)) context.addIssue({ code: 'custom', path: ['meals', index, 'time'], message: 'Two foods cannot occupy the same date and time' });
    seen.add(key);
  });
}
