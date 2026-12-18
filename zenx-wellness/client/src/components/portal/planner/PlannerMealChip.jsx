import { useDroppable } from '@dnd-kit/core';
import { Utensils, Repeat } from 'lucide-react';
import { mealDisplayTitle } from '@/lib/planMealRecipe';
export function PlannerMealChip({ meal, date, type, recipes, disabled, swapTarget, onEdit }) {
  const { setNodeRef, isOver } = useDroppable({ id: `planner-meal-${meal.localId}`, disabled, data: { kind: 'planner-food', date, mealType: type, ...(swapTarget ? {localId:meal.localId} : {}) } });
  return <button type="button" ref={setNodeRef} onClick={onEdit} className={`flex min-w-0 items-start gap-1.5 rounded-lg border p-2 text-left text-xs ${meal.swapRequested ? 'border-calories bg-calories-tint' : 'border-sage bg-sage/65'} ${isOver ? 'ring-2 ring-brand' : ''}`}>
    {meal.swapRequested ? <Repeat className="mt-0.5 size-3.5 shrink-0" /> : <Utensils className="mt-0.5 size-3.5 shrink-0 text-brand" />}
    <span className="min-w-0"><strong className="block break-words text-forest">{mealDisplayTitle(meal,recipes) || 'Choose a food'}</strong><span className="mt-1 block text-muted-foreground">{meal.time}{meal.swapRequested ? ' · Swap requested' : meal.swapResolvedAt ? ' · Swap resolved' : ''}</span></span>
  </button>;
}
