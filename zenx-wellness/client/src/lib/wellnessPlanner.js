import { dateForMealDay, dayValueForDate } from './calendarDate.js';
export const PLANNER_SLOTS = [
  { label: 'Breakfast', time: '8:00 AM' }, { label: 'Lunch', time: '1:00 PM' },
  { label: 'Snack', time: '4:00 PM' }, { label: 'Dinner', time: '7:00 PM' },
];
export function plannerTime(type) { return PLANNER_SLOTS.find((slot) => slot.label === type)?.time ?? '8:00 AM'; }
export function isPlannerTime(time) {
  return /^(?:[01]?\d|2[0-3]):[0-5]\d$/.test(time.trim()) || /^(?:0?[1-9]|1[0-2]):[0-5]\d\s*(AM|PM)$/i.test(time.trim());
}
function minutes(value) {
  const match = String(value).trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
  if (!match) return String(value);
  let hour = Number(match[1]);
  if (match[3]) hour = hour % 12 + (match[3].toUpperCase() === 'PM' ? 12 : 0);
  return hour * 60 + Number(match[2]);
}
export function plannerFoodExists(meals, week, date, mealType, recipeId, customTitle = '') {
  return meals.some((meal) => dateForMealDay(week, meal.day) === date
    && (meal.mealType === 'Custom' ? meal.customMealType || 'Custom' : meal.mealType).trim().toLowerCase() === mealType.trim().toLowerCase()
    && (recipeId ? meal.foodSource !== 'manual' && meal.recipeId === recipeId
      : meal.foodSource !== 'recipe' && meal.customTitle?.trim().toLowerCase() === customTitle.trim().toLowerCase()));
}
export function nextPlannerTime(meals, week, date, mealType, initialTime = plannerTime(mealType)) {
  const used = new Set(meals.filter((meal) => dateForMealDay(week,meal.day) === date).map((meal) => minutes(meal.time)));
  const start = minutes(initialTime);
  for (let offset = 0; offset < 1440; offset += 15) {
    const value = (start + offset) % 1440;
    if (!used.has(value)) return `${Math.floor(value/60)%12 || 12}:${String(value%60).padStart(2,'0')} ${value < 720 ? 'AM' : 'PM'}`;
  }
  return initialTime;
}
export function plannerTimeOccupied(meals, week, date, time) {
  return meals.some((meal) => dateForMealDay(week,meal.day) === date && minutes(meal.time) === minutes(time));
}
export function assignPlannerFood({ meals, dates, allowedDates, week, weekEnd, recipeId, mealType, time, createMeal }) {
  const next = [...meals]; let added = 0, skipped = 0;
  for (const date of new Set(dates)) {
    if (!allowedDates.includes(date)) continue;
    if (plannerFoodExists(next, week, date, mealType, recipeId)) { skipped++; continue; }
    const index = next.findIndex((meal) => dateForMealDay(week, meal.day) === date && minutes(meal.time) === minutes(time));
    const existing = next[index];
    if (existing && (existing.recipeId || existing.customTitle?.trim() || existing.recipeOverride || existing.completed || existing.swapRequested)) { skipped++; continue; }
    const category = PLANNER_SLOTS.some((slot) => slot.label === mealType) ? {mealType} : {mealType:'Custom',customMealType:mealType};
    const meal = existing ?? { ...createMeal(dayValueForDate(week, weekEnd, date)), time, ...category };
    const assigned = { ...meal, recipeId, foodSource: 'recipe', servings: 1, recipeOverride: null };
    if (index >= 0) next[index] = assigned; else next.push(assigned);
    added++;
  }
  return { meals: next, added, skipped };
}
export function initialAssignmentDates(dates, visibleDates, activeDay) {
  const visible = visibleDates.filter((date) => dates.includes(date));
  const date = visible.includes(activeDay) ? activeDay : visible[0] ?? dates[0];
  return date ? [date] : [];
}
export function plannerDays(dates, page, weekends) {
  const days = dates.slice(page * 7, page * 7 + 7);
  const weekdays = days.filter((day) => ![0,6].includes(new Date(`${day}T00:00:00Z`).getUTCDay()));
  return weekends || !weekdays.length ? days : weekdays;
}
