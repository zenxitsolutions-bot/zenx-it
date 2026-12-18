import { Link } from 'react-router-dom';
import { Plus, Scale, BadgeCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { formatCalendarDate } from '@/lib/calendarDate';
import { assignedPlansForWeek, membershipWeek, plannerAssignmentHref } from '@/lib/clientPlanOverview';
import { hasPermission } from '@/lib/permissions';
import { ClientPlanAssignmentRow } from './ClientPlanAssignmentRow';
import { ClientSavedPlanPicker } from './ClientSavedPlanPicker';

export function ClientPlanOverviewCard({ client, week, today, companySlug, user, savedPlans,
  savedPlansLoading, savedPlansError, onRetrySavedPlans, onAssignSavedPlan }) {
  const membership = membershipWeek(client, today);
  const selected = assignedPlansForWeek(client.plans, week);
  const primary = selected.find((plan) => plan.week <= today && (plan.weekEnd || plan.week) >= today) ?? selected[0];
  const remaining = selected.filter((plan) => plan._id !== primary?._id);
  const selectedIds = new Set(selected.map((plan) => plan._id));
  const others = (client.plans ?? []).filter((plan) => !selectedIds.has(plan._id));
  const row = (plan) => <ClientPlanAssignmentRow key={plan._id} plan={plan} clientId={client._id} companySlug={companySlug} user={user} />;
  return <article className="flex h-full min-w-0 flex-col overflow-hidden rounded-card border border-line bg-card shadow-soft">
    <header className="flex items-start justify-between gap-2 border-b border-line p-4">
      <div className="flex min-w-0 items-center gap-2.5"><span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-sage text-sm font-semibold text-brand-strong">{client.name?.slice(0, 1).toUpperCase()}</span><div className="min-w-0"><h3 className="line-clamp-2 min-h-10 break-words text-sm font-semibold leading-5 text-forest" title={client.name}>{client.name}</h3><p className="mt-0.5 text-[11px] text-muted-foreground">{client.plans?.length || 0} assigned {client.plans?.length === 1 ? 'plan' : 'plans'}</p></div></div>
      {hasPermission(user, 'diet_plans.edit') && <Button asChild variant="outline" size="sm" className="min-h-10 px-2 min-[650px]:min-h-8"><Link aria-label={`Build a plan for ${client.name}`} to={plannerAssignmentHref(companySlug, client._id, null, false, week)}><Plus aria-hidden="true" />Build</Link></Button>}
    </header>
    <div className="flex flex-1 flex-col gap-3 p-4">
      <dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 rounded-xl bg-mist p-3">
        <div className="min-w-0"><dt className="flex items-center gap-1 text-[11px] text-muted-foreground"><BadgeCheck aria-hidden="true" className="size-3.5" />Membership</dt><dd className="mt-1 line-clamp-2 min-h-10 break-words text-xs font-semibold leading-5 text-forest" title={client.programPlan?.name || 'Not assigned'}>{client.programPlan?.name || 'Not assigned'}</dd><dd className="mt-1 text-[11px] font-semibold text-brand-strong">{membership.label}</dd></div>
        <div className="text-right"><dt className="flex items-center justify-end gap-1 text-[11px] text-muted-foreground"><Scale aria-hidden="true" className="size-3.5" />Weight</dt><dd className="mt-1 text-lg font-semibold leading-snug text-forest">{client.latestWeight?.weight != null ? <>{client.latestWeight.weight}<span className="ml-1 text-xs font-normal text-muted-foreground">kg</span></> : '—'}</dd><dd className="mt-1 text-[10px] text-muted-foreground" title={client.latestWeight?.date ? formatCalendarDate(client.latestWeight.date) : undefined}>{client.latestWeight?.date ? formatCalendarDate(client.latestWeight.date, { month: 'short', day: 'numeric' }) : 'No check-in'}</dd></div>
      </dl>
      <div className="min-h-6">{client.programPlan && <details className="text-xs"><summary className="cursor-pointer py-1 font-medium text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring">Membership details</summary><dl className="mt-2 grid grid-cols-2 gap-2 rounded-xl border border-line p-3 text-[11px]"><div><dt className="text-muted-foreground">Duration</dt><dd className="mt-1 font-medium text-forest">{client.planDuration || 'Not set'}</dd></div><div><dt className="text-muted-foreground">Status</dt><dd className="mt-1 font-medium text-forest">{membership.status}</dd></div><div><dt className="text-muted-foreground">Starts</dt><dd className="mt-1 text-forest">{client.planStartedOn ? formatCalendarDate(client.planStartedOn) : 'Not set'}</dd></div><div><dt className="text-muted-foreground">Ends</dt><dd className="mt-1 text-forest">{client.planEndDate ? formatCalendarDate(client.planEndDate) : 'Not set'}</dd></div></dl></details>}</div>
      <section aria-label={`${client.name}'s weekly assignments`}>
        <h4 className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{week ? 'Selected week' : 'Assigned plan'}</h4>
        {primary ? <ul>{row(primary)}</ul> : <p className="rounded-xl border border-dashed border-line bg-mist p-3 text-xs leading-relaxed text-muted-foreground">{week ? 'No plan assigned for this week.' : 'No weekly plan assigned yet.'}</p>}
        {remaining.length > 0 && <details className="mt-2"><summary className="cursor-pointer py-1 text-xs font-semibold text-brand-strong focus-visible:outline-2 focus-visible:outline-ring">{remaining.length} more {remaining.length === 1 ? 'plan' : 'plans'}</summary><ul className="mt-2 space-y-2">{remaining.map(row)}</ul></details>}
        {!primary && <ClientSavedPlanPicker client={client} week={week} user={user} savedPlans={savedPlans}
          savedPlansLoading={savedPlansLoading} savedPlansError={savedPlansError}
          onRetrySavedPlans={onRetrySavedPlans} onAssignSavedPlan={onAssignSavedPlan} />}
      </section>
      {others.length > 0 && <details className="mt-auto border-t border-line pt-2"><summary className="cursor-pointer py-1 text-xs font-semibold text-brand-strong focus-visible:outline-2 focus-visible:outline-ring">Other weeks ({others.length})</summary><ul className="mt-2 space-y-2">{others.map(row)}</ul></details>}
    </div>
  </article>;
}
