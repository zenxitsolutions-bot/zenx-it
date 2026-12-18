import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { ScheduleRow } from './ScheduleRow';
import { planRangeDates } from '@/lib/calendarDate';
import { plannerDayLabel } from '@/lib/plannerDayLabels';

export function SavedCalendarMealDialog({ meal, recipes, week, weekEnd, disabled, onClose, onChange, onRemove, onEditRecipe, relativeDays = false }) {
  const dates = planRangeDates(week, weekEnd);
  return <Dialog open={Boolean(meal)} onOpenChange={(open) => !open && onClose()}>
    <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-4xl">
      <DialogHeader><DialogTitle>Edit this meal</DialogTitle><DialogDescription>Adjust the food, {relativeDays ? 'day' : 'date'}, time, portions or notes. Changes stay in this chart until you save the plan or publish the diet.</DialogDescription></DialogHeader>
      {meal && <ScheduleRow meal={meal} recipes={recipes} weekStart={week} weekEnd={weekEnd} readOnly={disabled}
        recipeEditLabel="Customize food" recipeCustomizationLabel="Customized in this diet chart" formatDayLabel={relativeDays ? (date) => plannerDayLabel(date, dates, true) : undefined}
        onChange={onChange} onRemove={onRemove} onEditRecipe={onEditRecipe} />}
      <div className="flex justify-end"><Button type="button" variant="outline" onClick={onClose}>Done</Button></div>
    </DialogContent>
  </Dialog>;
}
