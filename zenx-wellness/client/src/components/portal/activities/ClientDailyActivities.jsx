import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useActivityAssignments, useActivityAction } from '@/hooks/useActivities';
import { useCalls } from '@/hooks/useCalls';
import { useViewerTimezone } from '@/hooks/useViewerTimezone';
import { zonedCalendarDate } from '@/lib/timezone';
import { formatTime } from '@/lib/format';
import { JoinMeetingButton } from '@/components/portal/shared/JoinMeetingButton';
import { ActivityDetails } from './ActivityDetails';

function AssignedActivity({item,onDetails}) {
  const [feedback,setFeedback]=useState(item.feedback || '');
  const save=useActivityAction('setActivityStatus');
  return <article className="rounded-xl border border-line bg-white p-4">
    <div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="font-semibold text-forest">{item.time} · {item.activity.name}</h3><p className="mt-1 text-sm">{item.sets} × {item.target} {item.activity.targetType}</p></div><Button variant="outline" size="sm" onClick={onDetails}>Instructions</Button></div>
    {item.notes && <p className="mt-2 text-sm">{item.notes}</p>}
    <label className="mt-3 grid gap-1 text-sm">How did it go?<Textarea rows={2} maxLength={1000} placeholder="Optional feedback for your dietitian" value={feedback} onChange={(event)=>setFeedback(event.target.value)} /></label>
    <div className="mt-3 flex flex-wrap gap-2">{[['completed','Done'],['skipped','Skipped'],['uncomfortable','Uncomfortable'],['planned','Reset']].map(([status,label])=><Button key={status} size="sm" variant={item.status===status?'default':'outline'} disabled={save.isPending} onClick={()=>save.mutate({id:item._id,status,feedback},{onSuccess:()=>toast.success('Activity updated.'),onError:()=>toast.error('Could not save your update.')})}>{label}</Button>)}</div>
    <p className="mt-2 text-xs text-muted-foreground">Feedback saves when you choose a status.</p>
    {item.status==='uncomfortable' && <p className="mt-2 text-sm text-muted-foreground">Pause this activity and contact your care team for an alternative.</p>}
  </article>;
}
export function ClientDailyActivities({date,onDateChange}) {
  const query=useActivityAssignments({from:date,to:date});
  const calls=useCalls();
  const {timezone}=useViewerTimezone();
  const [details,setDetails]=useState(null);
  const todayCalls=(calls.data??[]).filter((call)=>call.status==='scheduled' && zonedCalendarDate(call.scheduledAt,timezone)===date);
  return <section className="mb-6 rounded-card border border-line bg-mist/30 p-4">
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-semibold text-forest">Your daily activities</h2><p className="mt-1 text-sm text-muted-foreground">Exercise, yoga and appointments alongside your meals.</p></div><label className="grid gap-1 text-xs">Selected day<Input type="date" value={date} onChange={(event)=>event.target.value && onDateChange(event.target.value)} /></label></div>
    {query.isLoading?<p>Loading activities…</p>:query.isError?<p role="alert">Could not load activities. <Button variant="outline" onClick={()=>query.refetch()}>Retry</Button></p>:query.data?.length?<div className="grid gap-3 md:grid-cols-2">{query.data.map((item)=><AssignedActivity key={item._id} item={item} onDetails={()=>setDetails({...item.activity,target:item.target,sets:item.sets})} />)}</div>:<p className="text-sm text-muted-foreground">No activities assigned for this day.</p>}
    {todayCalls.length>0 && <div className="mt-4 grid gap-2">{todayCalls.map((call)=><div key={call._id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white p-3"><span className="text-sm">{formatTime(call.scheduledAt,timezone)} · Appointment with {call.dietitian?.name || 'your dietitian'}</span><JoinMeetingButton call={call} label="Attend call" /></div>)}</div>}
    {details && <ActivityDetails activity={details} onClose={()=>setDetails(null)} />}
  </section>;
}
