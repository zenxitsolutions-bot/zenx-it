import { addCalendarDays, dateForMealDay } from './calendarDate.js';
import { remapMealDay, toApiMeal, toLocalMeal } from './planBuilder.js';

export function savedDietDays(plan) {
  if (plan.dayCount) return plan.dayCount;
  const span = (Date.parse(`${plan.weekEnd || plan.week}T00:00:00Z`) - Date.parse(`${plan.week}T00:00:00Z`)) / 86400000 + 1;
  return Number.isInteger(span) && span > 0 ? span : 7;
}

export function copySavedDiet(plan, week) {
  return (plan.meals ?? []).map((meal) => toLocalMeal({ ...meal,
    day: remapMealDay(meal.day, plan.week, week), completed: false, swapRequested: false, swapResolvedAt: null,
  }));
}

export function rebaseSavedDiet(meals, oldWeek, newWeek) {
  return meals.map((meal) => ({ ...meal, day: remapMealDay(meal.day, oldWeek, newWeek) }));
}

export function savedDietPayload(title, week, days, meals) {
  return { title: title.trim(), week, weekEnd: addCalendarDays(week, days - 1),
    meals: meals.map((meal) => ({ ...toApiMeal(meal), completed: false, swapRequested: false })),
  };
}

export function dietOutsideRange(meals, week, weekEnd) {
  return meals.filter((meal) => { const date = dateForMealDay(week, meal.day); return !date || date < week || date > weekEnd; });
}

export function overlappingDiets(plans = [], week, weekEnd) {
  return plans.filter((plan) => plan.week <= weekEnd && (plan.weekEnd || plan.week) >= week);
}

// Recognize our own completed publication after the client-plan query refreshes.
// A different range, overlapping plan or server revision still needs review.
export function savedDietIsAssigned({ publishedPlan, isDirty, clientId, week, weekEnd, conflicts = [] }) {
  if (!publishedPlan?._id || isDirty || conflicts.length !== 1) return false;
  const current = conflicts[0];
  const clientOf = (plan) => plan.client?._id ?? plan.client;
  const revision = Date.parse(publishedPlan.updatedAt);
  return current._id === publishedPlan._id && current.published === true && publishedPlan.published === true
    && clientOf(current) === clientId && clientOf(publishedPlan) === clientId
    && current.week === week && publishedPlan.week === week
    && current.weekEnd === weekEnd && publishedPlan.weekEnd === weekEnd
    && Number.isFinite(revision) && Date.parse(current.updatedAt) === revision;
}
