import { PhoneOff } from 'lucide-react';
import { CallTabs } from '@/components/portal/shared/CallTabs';
import { EmptyState } from '@/components/portal/shared/EmptyState';
import { DietitianCallCard } from '@/components/portal/dietitian/DietitianCallCard';

const EMPTY = {
  all: { title: 'No calls yet', description: 'Schedule a client check-in or book an enquiry follow-up to get started.' },
  upcoming: { title: 'No upcoming calls', description: 'Use Schedule a client call, or book an enquiry follow-up from the pipeline.' },
  finished: { title: 'No finished calls', description: 'Completed and past calls will collect here.' },
  cancelled: { title: 'No cancelled calls', description: 'Nothing has been called off.' },
};

export function AdminCallList({ tab, onTabChange, groups, calls, filtersActive, canManage, onReschedule }) {
  return <>
    <CallTabs value={tab} onChange={onTabChange} groups={groups} />
    <div className="mt-5 grid gap-3">
      {calls.length === 0 ? <EmptyState icon={PhoneOff} title={filtersActive ? 'No calls match these filters' : EMPTY[tab].title}
        description={filtersActive ? 'Try another person or a wider date range.' : EMPTY[tab].description} />
        : calls.map((call) => <DietitianCallCard key={call._id} call={call} showAssignee
          onReschedule={canManage && call.status === 'scheduled' && new Date(call.scheduledAt).getTime() >= Date.now() ? () => onReschedule(call) : undefined} />)}
    </div>
  </>;
}
