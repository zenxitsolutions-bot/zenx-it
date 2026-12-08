import { useState } from 'react';
import { Dumbbell, CalendarDays, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Progress } from '@/components/ui/progress';
import { EmptyState } from '@/components/portal/shared/EmptyState';
import { useActivityAssignments } from '@/hooks/useActivities';
import { useCalls } from '@/hooks/useCalls';
import { useViewerTimezone } from '@/hooks/useViewerTimezone';
import { zonedCalendarDate } from '@/lib/timezone';
import { formatTime } from '@/lib/format';
import { JoinMeetingButton } from '@/components/portal/shared/JoinMeetingButton';
import { ActivityDetails } from './ActivityDetails';
import { ClientActivityCard } from './ClientActivityCard';
import { ActivityDayPicker } from './ActivityDayPicker';

export function ClientDailyActivities({ date, onDateChange }) {
  const query = useActivityAssignments({ from: date, to: date });
  const calls = useCalls();
  const { timezone } = useViewerTimezone();
  const [details, setDetails] = useState(null);
  const activities = query.data ?? [];
  const completed = activities.filter((item) => item.status === 'completed').length;
  const todayCalls = (calls.data ?? []).filter((call) => call.status === 'scheduled' && zonedCalendarDate(call.scheduledAt,timezone) === date);
  return <section className="space-y-5" aria-label="Your activity plan">
    <div className="grid gap-5 rounded-card border border-line bg-card p-5 lg:grid-cols-[minmax(0,1fr)_280px]">
      <div><div className="mb-4 flex items-center gap-2"><Dumbbell className="size-5 text-brand" aria-hidden="true" /><h2 className="text-xl font-semibold text-forest">Move at your own pace</h2></div><ActivityDayPicker date={date} today={zonedCalendarDate(new Date(),timezone)} onChange={onDateChange} /></div>
      <aside className="flex flex-col justify-center rounded-2xl bg-forest p-5 text-white"><Sparkles className="mb-3 size-5 text-sage" aria-hidden="true" /><p className="text-sm text-white/75">Your daily progress</p>{query.isLoading || query.isError ? <p className="mt-2 text-sm">{query.isLoading ? 'Loading your plan...' : 'Progress unavailable'}</p> : <><p className="mt-2 text-3xl font-semibold">{completed}<span className="text-lg font-normal text-white/60"> / {activities.length}</span></p><p className="mt-1 text-xs text-white/75">Activities completed</p><Progress aria-label="Activity completion" className="mt-4 bg-white/20 [&>div]:bg-sage" value={activities.length ? completed / activities.length * 100 : 0} /></>}<p className="mt-3 text-xs leading-relaxed text-white/75">Small steps count. Follow the targets your dietitian has set for you.</p></aside>
    </div>
    {query.isLoading ? <div className="grid gap-4 md:grid-cols-2"><Skeleton className="h-72 rounded-card" /><Skeleton className="h-72 rounded-card" /></div> : query.isError ? <EmptyState title="Could not load your activities" description="Please try again in a moment." action={<Button variant="outline" onClick={() => query.refetch()}>Try again</Button>} /> : activities.length ? <div className="grid items-start gap-4 md:grid-cols-2 2xl:grid-cols-3">{activities.map((item) => <ClientActivityCard key={item._id} item={item} onDetails={() => setDetails({ ...item.activity, target: item.target, sets: item.sets })} />)}</div> : <EmptyState icon={Dumbbell} title="A little room to recharge" description="No activities are assigned for this date. Choose another day to explore your plan." />}
    {todayCalls.length > 0 && <div className="rounded-card border border-line bg-card p-5"><h3 className="mb-3 flex items-center gap-2 font-semibold text-forest"><CalendarDays className="size-4" aria-hidden="true" />Your check-ins</h3><div className="grid gap-3">{todayCalls.map((call) => <div key={call._id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-mist p-4"><div><strong className="text-sm text-forest">{formatTime(call.scheduledAt,timezone)}</strong><p className="text-sm text-muted-foreground">With {call.dietitian?.name || 'your dietitian'}</p></div><JoinMeetingButton call={call} label="Attend call" /></div>)}</div></div>}
    {details && <ActivityDetails activity={details} onClose={() => setDetails(null)} />}
  </section>;
}
