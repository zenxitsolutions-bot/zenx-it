import { Button } from '@/components/ui/button';
import { formatCalendarDate } from '@/lib/calendarDate';

export function SavedDietConflict({ editor }) {
  const query = editor.clientPlansQuery;
  if (query.isLoading) return <p role="status" className="rounded-xl border border-line bg-card p-4 text-sm text-muted-foreground">Checking the client's existing diets…</p>;
  if (query.isError) return <div role="alert" className="rounded-xl border border-line bg-card p-4 text-sm">Could not check existing diets. <Button type="button" variant="outline" size="sm" onClick={() => query.refetch()}>Try again</Button></div>;
  if (editor.conflicts.length > 1) return <div role="alert" className="rounded-xl border border-line bg-card p-4 text-sm"><strong>Several diets overlap these dates.</strong><p className="mt-1 text-muted-foreground">Choose another start date or manage these diets in Client plans first.</p><ul className="mt-2 list-inside list-disc text-xs text-muted-foreground">{editor.conflicts.map((plan) => <li key={plan._id}>{plan.title} · {formatCalendarDate(plan.week)} – {formatCalendarDate(plan.weekEnd)}</li>)}</ul></div>;
  if (!editor.conflict) return <p className="rounded-xl border border-line bg-card p-4 text-xs text-muted-foreground">No diet overlaps these dates. Publishing creates a new client diet.</p>;
  return <div className="rounded-xl border border-line bg-card p-4 text-sm">
    <p className="font-semibold text-forest">Existing diet: {editor.conflict.title}</p><p className="mt-1 text-xs text-muted-foreground">{formatCalendarDate(editor.conflict.week)} – {formatCalendarDate(editor.conflict.weekEnd)} · {editor.conflict.published ? 'Published' : 'Draft'}</p>
    <label className="mt-3 flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1 size-4 shrink-0" checked={editor.replaceConfirmed} onChange={(event) => editor.setReplaceConfirmed(event.target.checked)} disabled={editor.busy} /><span>Update this client's existing diet with the calendar below.</span></label>
    <p className="mt-2 text-xs leading-relaxed text-muted-foreground">Unchanged meals keep their completion ticks and pending swap requests. Replacing a requested meal resolves the swap and notifies the client.</p>
    {editor.canEditActivities && <p className="mt-2 text-xs leading-relaxed text-muted-foreground">If the existing diet has linked activities, publishing replaces them and resets their progress. Separately assigned activities keep their notes and progress.</p>}
  </div>;
}
