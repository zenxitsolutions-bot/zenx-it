import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';
import { hasPermission } from '@/lib/permissions';
import { formatCalendarDate } from '@/lib/calendarDate';
import { useActivities, useActivityAssignments, useActivityAction } from '@/hooks/useActivities';
import { ActivityLibrary } from './ActivityLibrary';
import { AssignActivityDialog } from './AssignActivityDialog';
import { ActivityDetails } from './ActivityDetails';

export function ActivityPlanner({client,dates}) {
  const {user}=useAuth();
  const canView=hasPermission(user,'activity_plans.view');
  const canAssign=hasPermission(user,'activity_plans.manage');
  const library=useActivities(hasPermission(user,'activities.view'));
  const query=useActivityAssignments({client,from:dates[0],to:dates.at(-1),enabled:Boolean(client) && canView});
  const remove=useActivityAction('removeActivityAssignment');
  const [assign,setAssign]=useState(null);
  const [details,setDetails]=useState(null);
  if(!canView) return <p className="p-6 text-sm text-muted-foreground">You do not have access to activity plans.</p>;
  if(!client || !dates.length) return <p className="p-6 text-sm text-muted-foreground">Choose a client, start date and end date above to plan activities.</p>;
  return <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
    <section><h2 className="mb-2 text-xl font-semibold text-forest">Exercise &amp; Yoga plan</h2><p className="mb-4 text-sm text-muted-foreground">Drag an activity onto a date, or choose Assign. You can select multiple dates and adjust targets. Times follow the client’s local daily routine.</p>
      {query.isLoading?<p>Loading activity plan…</p>:query.isError?<p role="alert">Could not load the activity plan. <Button variant="outline" onClick={()=>query.refetch()}>Retry</Button></p>:<div className="grid gap-3 sm:grid-cols-2">
        {dates.map((date)=><section key={date} onDragOver={(event)=>{if(canAssign && event.dataTransfer.types.includes('application/x-zenx-activity'))event.preventDefault();}} onDrop={(event)=>{event.preventDefault();if(!canAssign)return;const activity=library.data?.find((item)=>item._id===event.dataTransfer.getData('application/x-zenx-activity'));if(activity)setAssign({activity,date});}} className="min-h-36 rounded-xl border border-dashed border-line bg-mist/30 p-3">
          <h3 className="mb-2 text-sm font-semibold text-forest">{formatCalendarDate(date,{weekday:'short',day:'numeric',month:'short'})}</h3>
          {(query.data??[]).filter((item)=>item.date===date).map((item)=><article key={item._id} className="mb-2 rounded-lg border border-line bg-white p-3 text-sm"><strong>{item.time} · {item.activity.name}</strong><p className="mt-1">{item.sets} × {item.target} {item.activity.targetType}</p><p className="mt-1 capitalize text-muted-foreground">{item.status}</p>{item.notes && <p className="mt-1">{item.notes}</p>}{item.feedback && <p className="mt-1 text-muted-foreground">Client feedback: {item.feedback}</p>}<div className="mt-2 flex gap-2"><Button size="sm" variant="outline" onClick={()=>setDetails({...item.activity,target:item.target,sets:item.sets})}>Details</Button>{canAssign && <Button size="sm" variant="ghost" disabled={remove.isPending} onClick={()=>remove.mutate(item._id,{onError:()=>toast.error('Could not remove activity.')})}>Remove</Button>}</div></article>)}
          {!(query.data??[]).some((item)=>item.date===date) && <p className="py-3 text-xs text-muted-foreground">No activities yet{canAssign?' · drop an activity here':''}</p>}
        </section>)}
      </div>}
    </section>
    {hasPermission(user,'activities.view') && <aside className="max-h-[850px] overflow-y-auto rounded-xl border border-line p-3"><ActivityLibrary compact onAssign={canAssign?(activity)=>setAssign({activity,date:dates[0]}):undefined} /></aside>}
    {assign && <AssignActivityDialog activity={assign.activity} initialDate={assign.date} client={client} dates={dates} onClose={()=>setAssign(null)} />}
    {details && <ActivityDetails activity={details} onClose={()=>setDetails(null)} />}
  </div>;
}
