import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { Search, Users, CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { useClientPlanOverview, useSavedPlans } from '@/hooks/usePlans';
import { useAuth } from '@/hooks/useAuth';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { calendarWeekStart, assignedPlansForWeek } from '@/lib/clientPlanOverview';
import { addCalendarDays, formatCalendarDate, toLocalCalendarDate } from '@/lib/calendarDate';
import { ClientPlanOverviewCard } from './ClientPlanOverviewCard';
import { ClientSavedPlanAssignment } from './ClientSavedPlanAssignment';

const PAGE_SIZE = 12;
const GRID_STYLE = { gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 300px), 1fr))' };

export function ClientPlansTab({ onEditingChange, onBusyChange }) {
  const { companySlug } = useParams();
  const { user } = useAuth();
  const query = useClientPlanOverview();
  const savedPlansQuery = useSavedPlans();
  const [assignment, setAssignment] = useState(null);
  const [search, setSearch] = useState('');
  const [week, setWeek] = useState(() => calendarWeekStart());
  const [assignmentFilter, setAssignmentFilter] = useState('all');
  const [page, setPage] = useState(1);
  const today = toLocalCalendarDate();
  const clients = query.data ?? [];
  const term = search.trim().toLocaleLowerCase();
  const matchingClients = clients.filter((client) => [client.name, client.programPlan?.name, ...(client.plans ?? []).map((plan) => plan.title)].some((value) => value?.toLocaleLowerCase().includes(term)));
  const planned = matchingClients.filter((client) => assignedPlansForWeek(client.plans, week).length > 0).length;
  const visibleClients = matchingClients.filter((client) => assignmentFilter === 'all'
    || (assignedPlansForWeek(client.plans, week).length > 0) === (assignmentFilter === 'assigned'));
  const totalPages = Math.max(1, Math.ceil(visibleClients.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageClients = visibleClients.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  function changeWeek(next) { setWeek(next); setPage(1); }
  function clearFilters() { setSearch(''); setAssignmentFilter('all'); changeWeek(calendarWeekStart()); }
  function assignSavedPlan(template, clientId, selectedWeek) {
    if (!clients.some((client) => client._id === clientId)) return;
    setAssignment({ template, clientId, initialStartDate: selectedWeek || today });
  }
  function closeAssignment() {
    onEditingChange?.(false); onBusyChange?.(false); setAssignment(null);
  }
  if (assignment) return <ClientSavedPlanAssignment key={`${assignment.template._id}|${assignment.clientId}|${assignment.initialStartDate}`}
    assignment={assignment} clients={clients} onClose={closeAssignment} onEditingChange={onEditingChange} onBusyChange={onBusyChange}
    onPublished={(plan) => { setSearch(clients.find((client) => client._id === assignment.clientId)?.name || ''); setAssignmentFilter('all'); changeWeek(calendarWeekStart(plan.week)); closeAssignment(); }} />;

  return <div className="space-y-4">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><h2 className="text-xl font-semibold text-forest">Client plans at a glance</h2><p className="mt-1 text-sm text-muted-foreground">A compact view of memberships, weight and assigned weeks.</p></div>
      {!query.isLoading && !query.isError && <span className="rounded-full border border-line bg-card px-3 py-1.5 text-xs text-muted-foreground">{clients.length} {clients.length === 1 ? 'client' : 'clients'}</span>}
    </div>
    <section aria-label="Filter client plans" className="rounded-card border border-line bg-card p-3.5 shadow-soft">
      <div className="flex flex-wrap items-end gap-3">
        <label className="min-w-0 flex-1 basis-64 text-xs font-semibold text-muted-foreground">Search clients or plans<div className="relative mt-1.5"><Search aria-hidden="true" className="pointer-events-none absolute left-3.5 top-3 size-4 text-muted-foreground" /><Input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Client, membership or weekly plan" className="pl-10" /></div></label>
        <label className="min-w-0 flex-1 basis-40 text-xs font-semibold text-muted-foreground sm:max-w-44">Week of<Input type="date" value={week} onChange={(event) => changeWeek(event.target.value ? calendarWeekStart(event.target.value) : '')} className="mt-1.5" /></label>
        <div className="flex gap-2"><Button variant={week === calendarWeekStart(today) ? 'default' : 'outline'} aria-pressed={week === calendarWeekStart(today)} onClick={() => changeWeek(calendarWeekStart(today))}>This week</Button><Button variant={week ? 'outline' : 'default'} aria-pressed={!week} onClick={() => changeWeek('')}>All weeks</Button></div>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3"><div className="flex flex-wrap gap-1.5" role="group" aria-label="Client assignment status">{[['all', 'All clients', matchingClients.length], ['assigned', 'Has plan', planned], ['unassigned', 'Needs plan', matchingClients.length - planned]].map(([value, label, count]) => <Button key={value} size="sm" variant={assignmentFilter === value ? 'secondary' : 'ghost'} aria-pressed={assignmentFilter === value} onClick={() => { setAssignmentFilter(value); setPage(1); }}>{label}<span className="ml-1 rounded-full bg-mist px-1.5 py-0.5 text-[11px] text-muted-foreground">{count}</span></Button>)}</div>
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><CalendarDays className="size-3.5 shrink-0" />{week ? `${formatCalendarDate(week)} – ${formatCalendarDate(addCalendarDays(week, 6))}` : 'All assigned weeks'}</p></div>
    </section>
    {query.isLoading ? <div role="status" aria-label="Loading client plans" className="grid gap-3" style={GRID_STYLE}>{[0,1,2,3].map((key) => <Skeleton key={key} className="h-64 w-full" />)}</div>
      : query.isError ? <div role="alert" className="rounded-card border border-line bg-card p-6"><p className="font-semibold text-forest">We couldn’t load the client plans.</p><p className="mt-1 text-sm text-muted-foreground">Try again to get their latest memberships and assignments.</p><Button variant="outline" className="mt-4" onClick={() => query.refetch()}>Try again</Button></div>
        : visibleClients.length === 0 ? <div className="rounded-card border border-dashed border-line bg-card p-8 text-center"><Users aria-hidden="true" className="mx-auto mb-3 size-7 text-brand" /><h3 className="font-semibold text-forest">{clients.length ? 'No matching clients' : 'No clients available yet'}</h3><p className="mt-1 text-sm text-muted-foreground">{clients.length ? 'Try a different search or assignment filter.' : 'Assigned clients will appear here with their membership and weekly plans.'}</p>{clients.length > 0 && <Button variant="outline" className="mt-4" onClick={clearFilters}>Clear filters</Button>}</div>
          : <div className="grid items-stretch gap-3" style={GRID_STYLE}>{pageClients.map((client) => <ClientPlanOverviewCard key={client._id} client={client} week={week} today={today} companySlug={companySlug} user={user}
            savedPlans={savedPlansQuery.data ?? []} savedPlansLoading={savedPlansQuery.isLoading} savedPlansError={savedPlansQuery.isError}
            onRetrySavedPlans={() => savedPlansQuery.refetch()} onAssignSavedPlan={assignSavedPlan} />)}</div>}
    {!query.isLoading && !query.isError && <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-xs text-muted-foreground" role="status" aria-live="polite">{visibleClients.length ? `Showing ${(currentPage - 1) * PAGE_SIZE + 1}–${Math.min(currentPage * PAGE_SIZE, visibleClients.length)} of ${visibleClients.length} ${visibleClients.length === 1 ? 'client' : 'clients'}` : '0 clients shown'}</p>{totalPages > 1 && <nav aria-label="Client plan pages" className="flex items-center gap-2"><Button variant="outline" size="sm" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}><ChevronLeft className="size-4" />Previous</Button><span className="text-xs text-muted-foreground">{currentPage} / {totalPages}</span><Button variant="outline" size="sm" disabled={currentPage === totalPages} onClick={() => setPage(currentPage + 1)}>Next<ChevronRight className="size-4" /></Button></nav>}</div>}
    <p className="text-xs text-muted-foreground">Published plans stay live while you edit. Choose Save changes in the planner to update the client’s version.</p>
  </div>;
}
