import { useState } from 'react';
import { PhoneOff, Clock3 } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/portal/shared/EmptyState';
import { useCalls } from '@/hooks/useCalls';
import { CALL_HISTORY_SECTIONS, groupCallHistory } from '@/lib/clientProfile';
import { ClientCallHistoryCard } from './ClientCallHistoryCard';

// Spec §6 item 4: call history — upcoming, previous, completed, cancelled (rescheduled is shown
// as a badge on whichever of those a rescheduled call currently sits in, since a reschedule moves
// the same call rather than creating a separate record).
export function ClientCallsTab({ clientId }) {
  const [filter, setFilter] = useState('all');
  const { data, isLoading, isError, refetch } = useCalls(clientId);
  const groups = groupCallHistory(data);
  const hasAny = (data?.length ?? 0) > 0;

  if (isLoading) return <Skeleton className="h-72 w-full" />;
  if (isError) {
    return (
      <EmptyState
        title="Couldn't load calls"
        description="Something went wrong on our end."
        action={
          <button type="button" onClick={() => refetch()} className="text-sm font-semibold text-coral hover:underline">
            Try again
          </button>
        }
      />
    );
  }
  if (!hasAny) {
    return <EmptyState icon={PhoneOff} title="No calls yet" description="Calls booked with this client will show up here." />;
  }

  return (
    <div className="client-call-workspace">
      <div className="client-call-toolbar">
        <div><Clock3 size={18} aria-hidden="true" /><strong>Appointment history</strong><span>{data.length} {data.length === 1 ? 'call' : 'calls'}</span></div>
        <p>Open a note to review or update the conversation.</p>
      </div>
      <div className="client-call-filters" role="group" aria-label="Filter appointment history">
        {[{ bucket: 'all', title: 'All calls' }, ...CALL_HISTORY_SECTIONS].map(({ bucket, title }) => <button type="button" key={bucket} aria-pressed={filter === bucket} onClick={() => setFilter(bucket)}>
          {title}<span>{bucket === 'all' ? data.length : groups[bucket].length}</span>
        </button>)}
      </div>
      <div className="client-call-timeline">
      {CALL_HISTORY_SECTIONS.map(({ bucket, title }) =>
        groups[bucket].length === 0 || (filter !== 'all' && filter !== bucket) ? null : (
          <section key={bucket}>
            <h2 className="client-call-group-title">{title}<span>{groups[bucket].length}</span></h2>
            <div className="grid gap-3">
              {groups[bucket].map((call) => (
                <ClientCallHistoryCard key={call._id} call={call} />
              ))}
            </div>
          </section>
        )
      )}
      {filter !== 'all' && !groups[filter].length && <EmptyState icon={PhoneOff} title={`No ${filter} calls`} description="Choose another filter to see the rest of the appointment history." />}
      </div>
    </div>
  );
}
