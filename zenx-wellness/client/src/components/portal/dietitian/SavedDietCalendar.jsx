import { DndContext, DragOverlay, KeyboardSensor, MeasuringStrategy, PointerSensor, useSensor, useSensors } from '@dnd-kit/core';
import { plannerCollisionDetection } from '@/lib/plannerCollision';
import { nextPlannerTime } from '@/lib/wellnessPlanner';
import { useSavedDietCalendar } from '@/hooks/useSavedDietCalendar';
import { useSavedActivityDraft } from '@/hooks/useSavedActivityDraft';
import { WellnessPlanner } from '../planner/WellnessPlanner';
import { RecipeDragPreview } from './RecipeRailCard';
import { MultiDateMealDialog } from './MultiDateMealDialog';
import { CustomMealDialog } from './CustomMealDialog';
import { PlanMealRecipeDialog } from './PlanMealRecipeDialog';
import { SavedCalendarMealDialog } from './SavedCalendarMealDialog';
import { SavedActivityAssignDialog } from './SavedActivityAssignDialog';

function centerPreview({ activatorEvent, draggingNodeRect, transform }) {
  const point = activatorEvent?.touches?.[0] ?? activatorEvent;
  if (!draggingNodeRect || point?.clientX == null || point?.clientY == null) return transform;
  return { ...transform, x: transform.x + point.clientX - draggingNodeRect.left - draggingNodeRect.width / 2,
    y: transform.y + point.clientY - draggingNodeRect.top - draggingNodeRect.height / 2 };
}

export function SavedDietCalendar({ meals, activities = [], recipes, week, weekEnd, onChange, onActivitiesChange, activitiesEditable = false, disabled = false, recipesLoading = false, recipesError = false, onRetryRecipes, relativeDays = false }) {
  const calendar = useSavedDietCalendar({ meals, recipes, week, weekEnd, onChange, disabled });
  const movement = useSavedActivityDraft({ activities, onChange: onActivitiesChange, week, weekEnd,
    relativeDays, disabled: disabled || !activitiesEditable });
  // Only the library's dedicated grip activates dragging. Starting on pointer-down
  // keeps a short, quick drag from ending before a later move can register its target.
  const sensors = useSensors(useSensor(PointerSensor), useSensor(KeyboardSensor));
  const recipeMeal = calendar.recipeEditingMeal;
  const editingRecipe = recipes.find((recipe) => recipe._id === recipeMeal?.recipeId);
  function dragEnd(event) {
    calendar.setPreview(null);
    const source = event.active.data.current;
    const target = event.over?.data.current;
    if (source?.kind === 'activity') {
      if (target?.kind === 'planner-activity') movement.openAssignment({ activity: source.activity, date: target.date });
    } else calendar.dragEnd(event);
  }
  return <DndContext sensors={sensors} collisionDetection={plannerCollisionDetection} modifiers={[centerPreview]}
    measuring={{ droppable: { strategy: MeasuringStrategy.Always } }} autoScroll={{ threshold: {x:0.15,y:0.15}, acceleration:5 }}
    onDragStart={({ active }) => !disabled && calendar.setPreview(active.data.current?.preview ?? null)}
    onDragEnd={dragEnd} onDragCancel={() => calendar.setPreview(null)}>
    <section aria-label="Editable meal and activity calendar">
      <WellnessPlanner showAllDays relativeDays={relativeDays} client={null} dates={calendar.dates} week={week} meals={meals} recipes={recipes}
        activityDraft={{ assignments: movement.assignments, editable: activitiesEditable, onEdit: movement.editAssignment, onRemove: movement.removeAssignment }}
        ready={calendar.dates.length > 0} busy={disabled} recipesLoading={recipesLoading} recipesError={recipesError} onRetryRecipes={onRetryRecipes}
        canAssignFood={!disabled} allowSwaps={false} activeDay={calendar.dates[0]}
        onAssignFood={calendar.assignFood} onAssignFoodDates={calendar.assignFoodDates}
        onAssignActivity={(values) => movement.openAssignment({ ...values, initialDates: values.dates })}
        onEditMeal={calendar.setEditingId} onAddMeal={(date) => !disabled && calendar.setCustomDate(date)} />
    </section>
    <DragOverlay modifiers={[centerPreview]} dropAnimation={null} zIndex={80}>{calendar.preview && <RecipeDragPreview recipe={calendar.preview} />}</DragOverlay>
    {calendar.assignment && <MultiDateMealDialog relativeDays={relativeDays} key={`${calendar.assignment.recipeId}|${calendar.assignment.date}`} dates={calendar.dates}
      initialDate={calendar.assignment.date} recipeTitle={recipes.find((recipe) => recipe._id === calendar.assignment.recipeId)?.title}
      mealType={calendar.assignment.mealType} time={calendar.assignment.time} disabled={disabled}
      onClose={() => calendar.setAssignment(null)} onApply={calendar.applyAssignment} />}
    {movement.dialog && <SavedActivityAssignDialog {...movement.dialog} onApply={movement.applyAssignment} onClose={movement.closeDialog} />}
    {calendar.customDate && <CustomMealDialog relativeDays={relativeDays} key={calendar.customDate} dates={calendar.dates} initialDate={calendar.customDate}
      initialTime={nextPlannerTime(meals, week, calendar.customDate, 'Custom', '10:30 AM')} disabled={disabled}
      onCreate={calendar.createCustomMeal} onClose={() => calendar.setCustomDate(null)} />}
    <SavedCalendarMealDialog relativeDays={relativeDays} meal={calendar.editingMeal} recipes={recipes} week={week} weekEnd={weekEnd} disabled={disabled}
      onClose={() => calendar.setEditingId(null)} onChange={(patch) => calendar.editingMeal && calendar.updateMeal(calendar.editingMeal.localId, patch)}
      onRemove={() => calendar.editingMeal && calendar.removeMeal(calendar.editingMeal.localId)}
      onEditRecipe={() => !disabled && calendar.editingMeal && calendar.setRecipeEditingId(calendar.editingMeal.localId)} />
    {recipeMeal && editingRecipe && <PlanMealRecipeDialog open recipe={editingRecipe} override={recipeMeal.recipeOverride} contextLabel="this diet chart"
      onOpenChange={(open) => !open && calendar.setRecipeEditingId(null)}
      onSave={(recipeOverride) => calendar.updateMeal(recipeMeal.localId, { recipeOverride })} />}
  </DndContext>;
}
