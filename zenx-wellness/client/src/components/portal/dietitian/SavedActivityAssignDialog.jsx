import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { CreationSection } from '../shared/CreationSection';
import { plannerDayLabel } from '@/lib/plannerDayLabels';

const schema = z.object({
  dates: z.array(z.string()).min(1, 'Choose at least one day.').max(90),
  time: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, 'Choose a valid time.'),
  target: z.coerce.number().int().min(1).max(1440), sets: z.coerce.number().int().min(1).max(20),
  notes: z.string().max(2000),
});

export function SavedActivityAssignDialog({ activity, dates, relativeDays = false, initialDate, initialDates,
  initialAssignment, disabled, onApply, onClose }) {
  const form = useForm({ resolver: zodResolver(schema), defaultValues: {
    dates: (initialDates ?? [initialDate ?? dates[0]]).filter((date) => dates.includes(date)),
    time: initialAssignment?.time ?? '09:00', target: initialAssignment?.target ?? activity.target,
    sets: initialAssignment?.sets ?? activity.sets ?? 1, notes: initialAssignment?.notes ?? '',
  } });
  const selected = form.watch('dates');
  const error = Object.values(form.formState.errors)[0]?.message;
  return <Dialog open onOpenChange={(open) => !open && onClose()}><DialogContent className="creation-dialog compact-creation-dialog">
    <DialogHeader><DialogTitle>{initialAssignment ? 'Edit' : 'Add'} {activity.name}</DialogTitle>
      <DialogDescription>Choose days and adjust the target. Save this weekly plan or publish the client diet to keep these changes.</DialogDescription></DialogHeader>
    <form className="creation-form creation-single-column" onSubmit={form.handleSubmit(onApply)}>
      <CreationSection number="01" title="Movement details">
        <div className="grid grid-cols-3 gap-3">
          <label className="grid gap-1 text-sm">Local time<Input type="time" required {...form.register('time')} disabled={disabled} /></label>
          <label className="grid gap-1 text-sm">{activity.targetType ?? 'Target'}<Input type="number" min={1} max={1440} required {...form.register('target')} disabled={disabled} /></label>
          <label className="grid gap-1 text-sm">Sets<Input type="number" min={1} max={20} required {...form.register('sets')} disabled={disabled} /></label>
        </div>
        <div className="flex gap-2"><Button type="button" variant="outline" size="sm" disabled={disabled} onClick={() => form.setValue('dates', dates.slice(0, 90), { shouldValidate: true })}>Select all days</Button>
          <Button type="button" variant="ghost" size="sm" disabled={disabled} onClick={() => form.setValue('dates', [], { shouldValidate: true })}>Clear</Button></div>
        <div className="grid max-h-48 grid-cols-2 gap-2 overflow-y-auto">{dates.map((date) => <label key={date} className="flex items-center gap-2 rounded-lg border p-2 text-sm">
          <input type="checkbox" value={date} {...form.register('dates')} disabled={disabled} />
          {plannerDayLabel(date, dates, relativeDays, { weekday: 'short', month: 'short', day: 'numeric' })}
        </label>)}</div>
        <label className="grid gap-1 text-sm">{['Weights', 'Gym Training'].includes(activity.category) ? 'Load, rest and client notes' : 'Client notes'}
          <Textarea rows={2} maxLength={2000} {...form.register('notes')} disabled={disabled} /></label>
        {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
      </CreationSection>
      <div className="creation-footer"><Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
        <Button disabled={disabled || !selected.length}>{initialAssignment ? 'Update activity' : `Add to ${selected.length} day(s)`}</Button></div>
    </form>
  </DialogContent></Dialog>;
}
