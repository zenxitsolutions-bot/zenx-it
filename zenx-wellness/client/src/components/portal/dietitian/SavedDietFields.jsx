import { useId } from 'react';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { formatCalendarDate } from '@/lib/calendarDate';

export function SavedDietFields({ editor, isTemplate }) {
  const id = useId();
  const { register, formState: { errors }, watch, setValue } = editor.form;
  return <div className="rounded-card border border-line bg-card p-4 sm:p-5">
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <div className="min-w-0 sm:col-span-2"><label htmlFor={`${id}-title`} className="text-xs font-semibold text-muted-foreground">Weekly plan name</label><Input id={`${id}-title`} className="mt-2" disabled={editor.busy || !editor.canEdit} {...register('title')} aria-invalid={Boolean(errors.title)} />{errors.title && <p role="alert" className="mt-1 text-xs text-destructive">{errors.title.message}</p>}</div>
      <div><label htmlFor={`${id}-days`} className="text-xs font-semibold text-muted-foreground">Number of days</label><Input id={`${id}-days`} type="number" min="1" max="90" step="1" className="mt-2" disabled={editor.busy || !editor.canEdit} {...register('days')} aria-invalid={Boolean(errors.days)} />{errors.days && <p role="alert" className="mt-1 text-xs text-destructive">{errors.days.message}</p>}</div>
      {!isTemplate && <div><label htmlFor={`${id}-start`} className="text-xs font-semibold text-muted-foreground">Diet start date</label><Input id={`${id}-start`} type="date" className="mt-2" min={editor.publicationDate.editingPublished ? undefined : editor.publicationDate.earliestDate} value={watch('start')} onChange={(event) => editor.changeStartDate(event.target.value)} disabled={editor.busy || !editor.canEdit} aria-invalid={Boolean(errors.start) || (!editor.clientPlansQuery.isLoading && editor.publicationDate.ready && editor.publicationDate.blocked)} />{errors.start && <p role="alert" className="mt-1 text-xs text-destructive">{errors.start.message}</p>}</div>}
      {editor.needsDietitian && <div className="sm:col-span-2"><label className="block text-xs font-semibold text-muted-foreground">Dietitian
        <Select value={watch('dietitian') || ''} onValueChange={(value) => { if (value) setValue('dietitian',value,{shouldDirty:true,shouldValidate:true}); }} disabled={editor.busy || editor.dietitiansQuery.isLoading || editor.dietitiansQuery.isError}>
          <SelectTrigger className="mt-2 w-full"><SelectValue placeholder="Choose the dietitian for this client diet" /></SelectTrigger>
          <SelectContent>{(editor.dietitiansQuery.data ?? []).map((dietitian) => <SelectItem key={dietitian._id} value={dietitian._id}>{dietitian.name}</SelectItem>)}</SelectContent>
        </Select>
      </label>{errors.dietitian && <p role="alert" className="mt-1 text-xs text-destructive">{errors.dietitian.message}</p>}{editor.dietitiansQuery.isError && <p role="alert" className="mt-2 text-xs text-destructive">Dietitians could not load. <button type="button" className="underline" onClick={() => editor.dietitiansQuery.refetch()}>Try again</button></p>}</div>}
    </div>
    <p className="mt-4 text-xs text-muted-foreground">{isTemplate ? `${editor.days} days in this saved plan. Add meals and movement to each day below.` : `${formatCalendarDate(editor.week)} – ${formatCalendarDate(editor.weekEnd)} · ${editor.days} days`}</p>
  </div>;
}
