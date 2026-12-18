import { useDndContext, useDroppable } from '@dnd-kit/core';
import { Plus } from 'lucide-react';
import { PlannerMealChip } from './PlannerMealChip';
export function PlannerMealSlot({ date, type, meals, recipes, canAssign, allowSwaps, busy, onAdd, onEdit }) {
  const { active } = useDndContext();
  const canAdd = canAssign;
  const { setNodeRef, isOver } = useDroppable({ id: `planner-food-${date}-${type}`, disabled: busy || !canAdd || active?.data.current?.kind === 'activity', data: { kind: 'planner-food', date, mealType: type } });
  return <div ref={setNodeRef} className={`border-b border-line p-2.5 ${isOver ? 'bg-sage/30 ring-2 ring-inset ring-brand/40' : ''}`}>
    <h4 className="mb-2 text-xs font-medium text-muted-foreground">{type}</h4>
    <div className="grid gap-2">{meals.map((meal) => <PlannerMealChip key={meal.localId} meal={meal} date={date} type={type} recipes={recipes} swapTarget={allowSwaps && meal.swapRequested} disabled={busy || (!canAssign && !(allowSwaps && meal.swapRequested)) || active?.data.current?.kind === 'activity'} onEdit={() => onEdit(meal.localId)} />)}</div>
    <button type="button" disabled={!canAdd || busy} onClick={() => onAdd({ date, mealType: type })} aria-label={`Add ${type} for ${date}`} className={`mt-1.5 flex min-h-10 w-full items-center justify-center gap-1 rounded-lg border border-dashed p-2 text-xs transition-colors disabled:opacity-40 ${isOver ? 'border-brand bg-sage ring-2 ring-brand/20' : 'border-brand/30 text-brand-strong hover:bg-sage/40'}`}><Plus className="size-3.5" />Add food</button>
  </div>;
}
