import { formatCalendarDate, toLocalCalendarDate } from '@/lib/calendarDate';
import { planEndDate } from '@/lib/planDurations';

export function ClientMembershipSummary({ client }) {
  if (!client) return null;
  const end = planEndDate(client.planStartedOn,client.planDuration);
  const today = toLocalCalendarDate();
  const status = !client.programPlan ? 'Not assigned' : !end ? 'Dates not set' : end < today ? 'Expired' : end === today ? 'Ends today' : client.planStartedOn > today ? 'Upcoming' : 'Active';
  return <section className="rounded-xl border border-line bg-sage/30 p-4" aria-label="Selected client's membership">
    <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-semibold text-forest">{client.name}'s membership plan</h3><span className="rounded-full border border-line bg-card px-2 py-1 text-xs">{status}</span></div>
    <strong className="mt-2 block text-base text-forest">{client.programPlan?.name || 'No membership plan assigned'}</strong>
    <dl className="mt-3 grid grid-cols-3 gap-3 text-xs"><div><dt className="text-muted-foreground">Duration</dt><dd className="mt-1 font-medium">{client.planDuration || 'Not set'}</dd></div><div><dt className="text-muted-foreground">Starts</dt><dd className="mt-1 font-medium">{formatCalendarDate(client.planStartedOn) || 'Not set'}</dd></div><div><dt className="text-muted-foreground">Ends</dt><dd className="mt-1 font-medium">{formatCalendarDate(end) || 'Not set'}</dd></div></dl>
  </section>;
}
