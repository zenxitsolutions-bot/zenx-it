import { useMemo, useState } from 'react';
import { PhoneOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/portal/shared/EmptyState';
import { CallTabs } from '@/components/portal/shared/CallTabs';
import { CallListFilters } from '@/components/portal/shared/CallListFilters';
import { useCalls } from '@/hooks/useCalls';
import { useClients } from '@/hooks/useClients';
import { filterCalls, groupCallsByTab } from '@/lib/clientPortal';
import { DietitianCallCard } from './DietitianCallCard';
import { DietitianCallFormDialog } from './DietitianCallFormDialog';
import { useAuth } from '@/hooks/useAuth';
import { hasPermission } from '@/lib/permissions';
import { DietitianScheduler } from './DietitianScheduler';

const EMPTY = {
  all: { title: 'No calls yet', description: 'Schedule a check-in with a client to get started.' },
  upcoming: { title: 'No upcoming calls', description: 'Schedule a check-in with a client.' },
  finished: { title: 'No finished calls', description: 'Completed and past calls will collect here.' },
  cancelled: { title: 'No cancelled calls', description: 'Nothing has been called off.' },
};

export function DietitianCallsTab() {
  const { user } = useAuth();
  const canManage = hasPermission(user, 'calls.manage');
  const { data, isLoading, isError, refetch } = useCalls();
  const { data: clients } = useClients();
  const [dialog, setDialog] = useState(null);
  const [tab, setTab] = useState('upcoming');
  const [clientId, setClientId] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [view, setView] = useState('calendar');

  const scoped = useMemo(
    () => filterCalls(data, { personId: clientId, personKey: 'client', from, to }),
    [data, clientId, from, to]
  );
  const groups = groupCallsByTab(scoped);
  const calls = groups[tab] ?? [];
  const filtersActive = Boolean(clientId || from || to);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-start justify-end gap-4">
        <div className="mr-auto flex gap-1 rounded-lg border bg-white p-1">
          {['calendar', 'list'].map((value) => <Button key={value} variant={view === value ? 'default' : 'ghost'} onClick={() => setView(value)} className="capitalize">{value}</Button>)}
        </div>
        {canManage && <Button onClick={() => setDialog({ mode: 'schedule' })} className="rounded-full bg-coral text-white hover:bg-coral/90">
          + Schedule a call
        </Button>}
      </div>

      <CallListFilters
        personLabel="Client"
        personValue={clientId}
        onPersonChange={setClientId}
        people={clients}
        from={from}
        to={to}
        onFromChange={setFrom}
        onToChange={setTo}
        onClear={() => {
          setClientId('');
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
          {view === 'calendar' ? <DietitianScheduler calls={scoped} canManage={canManage} onCreate={(scheduledAt) => setDialog({ mode: 'schedule', initialScheduledAt: scheduledAt })} onReschedule={(call) => setDialog({ mode: 'reschedule', call })} /> : <>
          <CallTabs value={tab} onChange={setTab} groups={groups} />

          <div className="mt-5 grid gap-3">
            {calls.length === 0 ? (
              <EmptyState
                icon={PhoneOff}
                title={filtersActive ? 'No calls match these filters' : EMPTY[tab].title}
                description={
                  filtersActive ? 'Try another client or a wider date range.' : EMPTY[tab].description
                }
              />
            ) : (
              calls.map((call) => (
                <DietitianCallCard
                  key={call._id}
                  call={call}
                  onReschedule={
                    call.status === 'scheduled' && new Date(call.scheduledAt).getTime() >= Date.now()
                      ? () => setDialog({ mode: 'reschedule', call })
                      : undefined
                  }
                />
              ))
            )}
          </div>
          </>}
        </>
      )}

      <DietitianCallFormDialog
        open={Boolean(dialog)}
        onOpenChange={(open) => !open && setDialog(null)}
        mode={dialog?.mode}
        call={dialog?.call}
        initialScheduledAt={dialog?.initialScheduledAt}
        initialClientId={clientId}
      />
    </div>
  );
}
