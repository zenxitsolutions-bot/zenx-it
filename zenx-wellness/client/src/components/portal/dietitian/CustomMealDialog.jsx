import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { plannerDayLabel } from '@/lib/plannerDayLabels';
import { isPlannerTime } from '@/lib/wellnessPlanner';

const schema = z.object({
  date: z.string().min(1, 'Choose a date'),
  customMealType: z.string().trim().min(1, 'Name this meal or snack').max(50),
  customTitle: z.string().trim().min(1, 'Enter the food name').max(255),
  time: z.string().refine(isPlannerTime, 'Enter a time such as 10:30 AM'),
  notes: z.string(),
});

export function CustomMealDialog({ dates, initialDate, initialTime = '10:30 AM', disabled, onCreate, onClose, relativeDays = false }) {
  const { register, handleSubmit, formState: { errors } } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { date: initialDate, customMealType: 'Custom', customTitle: '', time: initialTime, notes: '' },
  });
  return <Dialog open onOpenChange={(open) => !open && onClose()}>
    <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-lg">
      <DialogHeader><DialogTitle>Add a custom meal</DialogTitle><DialogDescription>Enter food without creating a recipe. It is added only when you confirm.</DialogDescription></DialogHeader>
      <form className="space-y-4" onSubmit={handleSubmit((values) => onCreate(values))}>
        <label className="block text-sm">{relativeDays ? 'Day' : 'Date'}<select {...register('date')} className="mt-1 h-11 w-full rounded-lg border border-line bg-card px-3">{dates.map((date) => <option key={date} value={date}>{plannerDayLabel(date,dates,relativeDays,{weekday:'short',month:'short',day:'numeric'})}</option>)}</select></label>
        <label className="block text-sm">Meal or snack name<Input className="mt-1" placeholder="e.g. Pre-workout snack" {...register('customMealType')} aria-invalid={Boolean(errors.customMealType)} />{errors.customMealType && <span role="alert" className="text-xs text-destructive">{errors.customMealType.message}</span>}</label>
        <label className="block text-sm">Food name<Input className="mt-1" placeholder="e.g. One banana and a glass of milk" {...register('customTitle')} aria-invalid={Boolean(errors.customTitle)} />{errors.customTitle && <span role="alert" className="text-xs text-destructive">{errors.customTitle.message}</span>}</label>
        <label className="block text-sm">Time<Input className="mt-1" placeholder="10:30 AM" {...register('time')} aria-invalid={Boolean(errors.time)} />{errors.time && <span role="alert" className="text-xs text-destructive">{errors.time.message}</span>}</label>
        <label className="block text-sm">Notes<span className="text-muted-foreground"> (optional)</span><textarea {...register('notes')} className="mt-1 min-h-20 w-full rounded-lg border border-line bg-card p-3" /></label>
        <div className="creation-footer flex justify-end gap-2"><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" disabled={disabled}>Add custom meal</Button></div>
      </form>
    </DialogContent>
  </Dialog>;
}
