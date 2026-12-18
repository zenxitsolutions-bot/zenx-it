import { AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { formatCalendarDate } from '@/lib/calendarDate';

export function SavedActivityConflictNotice({ conflict, disabled, onKeepExisting }) {
  if (!conflict) return null;
  return <section role="alert" className="space-y-3 rounded-card border border-line bg-calories-tint/50 p-4">
    <div className="flex items-start gap-2"><AlertCircle className="mt-0.5 size-4 shrink-0 text-forest" /><div><h3 className="text-sm font-semibold text-forest">Review this existing activity</h3><p className="mt-1 text-sm text-muted-foreground">{conflict.activityName || 'This activity'} · {formatCalendarDate(conflict.date)} · {conflict.time}</p></div></div>
    <dl className="grid gap-2 text-sm sm:grid-cols-2"><div className="rounded-xl border border-line bg-card p-3"><dt className="text-xs text-muted-foreground">Client’s existing assignment</dt><dd className="mt-1 font-semibold text-forest">Target: {conflict.existing?.target} · Sets: {conflict.existing?.sets}</dd><dd className="mt-1 text-xs capitalize text-muted-foreground">{conflict.existing?.status || 'planned'}</dd></div><div className="rounded-xl border border-line bg-card p-3"><dt className="text-xs text-muted-foreground">This plan’s activity</dt><dd className="mt-1 font-semibold text-forest">Target: {conflict.incoming?.target} · Sets: {conflict.incoming?.sets}</dd></div></dl>
    <p className="text-xs leading-relaxed text-muted-foreground">Keep the client’s current target, notes and progress, or edit this activity’s time in the calendar below. Your saved plan stays unchanged.</p>
    <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={onKeepExisting}>Keep client’s existing activity</Button>
  </section>;
}
