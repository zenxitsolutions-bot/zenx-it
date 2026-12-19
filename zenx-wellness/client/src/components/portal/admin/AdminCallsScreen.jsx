import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { DietitianScheduler } from '../dietitian/DietitianScheduler';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/portal/shared/EmptyState';
import { CallListFilters } from '@/components/portal/shared/CallListFilters';
import { useAuth } from '@/hooks/useAuth';
import { useCalls } from '@/hooks/useCalls';
import { useDietitians } from '@/hooks/useClients';
import { useUsers } from '@/hooks/useUsers';
import { filterCalls, groupCallsByTab } from '@/lib/clientPortal';
import { cn } from '@/lib/utils';
import { AdminCallRescheduleDialog } from './AdminCallRescheduleDialog';
import { DietitianCallFormDialog } from '../dietitian/DietitianCallFormDialog';
import { hasPermission } from '@/lib/permissions';
import { AdminCallList } from './AdminCallList';

const FILTERS = [
  { id: 'enquiry', label: 'Enquiry leads' },
  { id: 'client', label: 'Client check-ins' },
  { id: 'all', label: 'All calls' },
];

function matchesKind(call, kind) {
  if (kind === 'enquiry') return Boolean(call.enquiry);
  if (kind === 'client') return Boolean(call.client);
  return true;
}

function mergePeople(...lists) {
  const byId = new Map();
  for (const list of lists) {
    for (const person of list ?? []) {
      if (person?._id && !byId.has(person._id)) byId.set(person._id, person);
    }
  }
  return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export function AdminCallsScreen() {
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const { data, isLoading, isError, refetch } = useCalls();
  const { data: dietitians } = useDietitians();
  const { data: admins } = useUsers({ role: 'admin' }, hasPermission(user, 'staff.view'));
  const [tab, setTab] = useState(() => ['all', 'upcoming', 'finished', 'cancelled'].includes(searchParams.get('tab')) ? searchParams.get('tab') : 'upcoming');
  const [kind, setKind] = useState('all');
  const [view, setView] = useState(() => searchParams.get('view') === 'list' ? 'list' : 'calendar');
  const canManage = hasPermission(user, 'calls.manage');
  const [dietitianId, setDietitianId] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [rescheduleCall, setRescheduleCall] = useState(null);
  const [booking, setBooking] = useState(null);

  const assignees = useMemo(() => mergePeople(dietitians, admins), [dietitians, admins]);
  const scoped = useMemo(() => {
    const byKind = (data ?? []).filter((call) => matchesKind(call, kind));
    return filterCalls(byKind, { personId: dietitianId, personKey: 'dietitian', from, to });
  }, [data, kind, dietitianId, from, to]);
  const groups = groupCallsByTab(scoped);
  const calls = groups[tab] ?? [];
  const filtersActive = Boolean(dietitianId || from || to);

  return (
    <div className="portal-page">
      <div className="portal-page-heading mb-6">
        <p className="text-xs font-semibold tracking-wide text-brand-strong uppercase">Organisation calls</p>
        <h1 className="mt-1.5 text-3xl font-semibold text-forest">Calendar</h1>
        <p className="mt-1.5 text-muted-foreground">
          Scheduled follow-ups for enquiries, plus client check-ins across your team.{' '}
          {hasPermission(user, 'enquiries.manage') && hasPermission(user, 'calls.manage') && <Link to={`/${user.companySlug}/app/enquiries`} className="font-semibold text-forest hover:underline">
            Book a new enquiry call from the pipeline
          </Link>}
          .
        </p>
      </div>

      <div className="mb-4 flex flex-wrap gap-1.5" role="group" aria-label="Call type">
        {FILTERS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setKind(item.id)}
            className={cn(
              'rounded-full border px-3 py-1.5 text-sm font-medium transition-colors',
              kind === item.id
                ? 'border-coral bg-coral text-white'
                : 'border-line bg-white text-forest hover:bg-cream'
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex w-fit gap-1 rounded-lg border border-line bg-card p-1" role="group" aria-label="Calls view">{['calendar', 'list'].map((value) => <Button key={value} variant={view === value ? 'default' : 'ghost'} aria-pressed={view === value} onClick={() => setView(value)} className="capitalize">{value}</Button>)}</div>
        {canManage && <Button onClick={() => setBooking({})}>+ Schedule a client call</Button>}
      </div>
      <CallListFilters
        personLabel="Assigned to"
        allLabel="Everyone"
        personValue={dietitianId}
        onPersonChange={setDietitianId}
        people={assignees}
        from={from}
        to={to}
        onFromChange={setFrom}
        onToChange={setTo}
        onClear={() => {
          setDietitianId('');
          setFrom('');
          setTo('');
        }}
      />

      {isLoading ? (
        <div className="grid gap-3">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : isError ? (
        <EmptyState
          title="Couldn't load calls"
          description="Something went wrong on our end."
          action={
            <button type="button" onClick={() => refetch()} className="text-sm font-semibold text-coral hover:underline">
              Try again
            </button>
          }
        />
      ) : (
        <>
          {view === 'calendar' ? <DietitianScheduler calls={scoped} showAssignee showAvailability={false} canManage={canManage}
            onCreate={(scheduledAt) => setBooking({ scheduledAt })} onReschedule={canManage ? setRescheduleCall : undefined} />
            : <AdminCallList tab={tab} onTabChange={setTab} groups={groups} calls={calls} filtersActive={filtersActive} canManage={canManage} onReschedule={setRescheduleCall} />}
        </>
      )}

      <AdminCallRescheduleDialog
        open={Boolean(rescheduleCall)}
        onOpenChange={(open) => !open && setRescheduleCall(null)}
        call={rescheduleCall}
      />
      <DietitianCallFormDialog open={Boolean(booking)} onOpenChange={(open) => !open && setBooking(null)} mode="schedule"
        initialScheduledAt={booking?.scheduledAt} initialDietitianId={(dietitians ?? []).some((person) => person._id === dietitianId) ? dietitianId : ''} />
    </div>
  );
}
