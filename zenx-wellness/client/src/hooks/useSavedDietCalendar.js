import { useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { createBlankMeal } from '@/lib/planBuilder';
import { dayValueForDate, planRangeDates } from '@/lib/calendarDate';
import { assignPlannerFood, nextPlannerTime, plannerFoodExists, plannerTimeOccupied } from '@/lib/wellnessPlanner';
import { editSavedDietMeal } from '@/lib/savedDietChart';

// Calendar changes stay local. The surrounding editor alone saves a template or publishes a diet.
export function useSavedDietCalendar({ meals, recipes, week, weekEnd, onChange, disabled }) {
  const dates = useMemo(() => planRangeDates(week, weekEnd), [week, weekEnd]);
  const mealsRef = useRef(meals);
  mealsRef.current = meals;
  const [assignment, setAssignment] = useState(null);
  const [customDate, setCustomDate] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [recipeEditingId, setRecipeEditingId] = useState(null);
  const [preview, setPreview] = useState(null);
  const editingMeal = meals.find((meal) => meal.localId === editingId);
  const recipeEditingMeal = meals.find((meal) => meal.localId === recipeEditingId);
  function commit(next) { mealsRef.current = next; onChange(next); }
  function updateMeal(localId, patch) {
    if (disabled) return;
    const result = editSavedDietMeal(mealsRef.current, localId, patch, week);
    if (result.error) toast.info(result.error);
    else commit(result.meals);
  }
  function removeMeal(localId) {
    if (disabled) return;
    commit(mealsRef.current.filter((meal) => meal.localId !== localId));
    setEditingId(null); setRecipeEditingId(null);
  }
  function assignFood(values) {
    if (disabled || !dates.includes(values.date) || !recipes.some((recipe) => recipe._id === values.recipeId)) return;
    setAssignment({ ...values, time: nextPlannerTime(mealsRef.current, week, values.date, values.mealType) });
  }
  function assignFoodDates({ recipeId, dates: selectedDates, mealType, time }) {
    if (disabled || !recipes.some((recipe) => recipe._id === recipeId)) return;
    const result = assignPlannerFood({ meals: mealsRef.current, dates: selectedDates, allowedDates: dates,
      week, weekEnd, recipeId, mealType, time, createMeal: createBlankMeal });
    if (result.added) commit(result.meals);
    toast[result.added ? 'success' : 'info'](`Assigned to ${result.added} ${result.added === 1 ? 'date' : 'dates'}.${result.skipped ? ' Duplicate foods or occupied times were kept.' : ''}`);
    return result;
  }
  function applyAssignment(selectedDates, time) {
    if (!assignment) return;
    const result = assignFoodDates({ ...assignment, dates: selectedDates, time });
    if (result?.added) { assignment.onAssigned?.(); setAssignment(null); }
  }
  function createCustomMeal({ date, ...values }) {
    if (disabled || !dates.includes(date)) return;
    if (plannerFoodExists(mealsRef.current, week, date, values.customMealType, null, values.customTitle)) {
      toast.info('This food is already assigned to that category and date.'); return;
    }
    if (plannerTimeOccupied(mealsRef.current, week, date, values.time)) {
      toast.info('Another meal uses that time. Choose a different time.'); return;
    }
    commit([...mealsRef.current, { ...createBlankMeal(dayValueForDate(week, weekEnd, date)),
      ...values, mealType: 'Custom', foodSource: 'manual' }]);
    setCustomDate(null);
  }
  function dragEnd(event) {
    setPreview(null);
    if (disabled || !event.over || !event.active.data.current?.recipeId) return;
    const recipeId = event.active.data.current.recipeId;
    const target = event.over.data.current;
    if (target?.kind === 'planner-food') assignFood({ ...target, recipeId });
    else if (String(event.over.id).startsWith('row-')) updateMeal(String(event.over.id).slice(4), { recipeId, foodSource: 'recipe', recipeOverride: null });
  }
  return { dates, assignment, setAssignment, customDate, setCustomDate, editingMeal, setEditingId,
    recipeEditingMeal, setRecipeEditingId, preview, setPreview, updateMeal, removeMeal,
    assignFood, assignFoodDates, applyAssignment, createCustomMeal, dragEnd };
}
