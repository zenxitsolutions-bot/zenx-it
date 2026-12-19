import { CalendarDays } from 'lucide-react';

export function PlanPublicationDateNotice({ status }) {
  if (!status?.ready || !status.blocked) return null;
  return <div role="alert" className="flex items-start gap-3 rounded-xl border border-line bg-mist p-3 text-sm text-forest">
    <CalendarDays className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden="true" />
    <div><p className="font-semibold">Choose today or a future start date</p><p className="mt-1 text-xs leading-relaxed text-muted-foreground">{status.reason}</p></div>
  </div>;
}
