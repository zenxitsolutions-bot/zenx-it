import { useState } from 'react';
import { Dumbbell } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/hooks/useAuth';
import { hasPermission } from '@/lib/permissions';
import { useActivities } from '@/hooks/useActivities';
import { ActivityEditor } from './ActivityEditor';
import { ActivityDetails } from './ActivityDetails';
import { ACTIVITY_FILTERS, ACTIVITY_MUSCLES, categoryLabel, matchesActivityGroup, groupActivities } from '@/lib/activityTaxonomy';

export function ActivityLibrary({onAssign,compact=false}) {
  const {user}=useAuth();
  const query=useActivities(hasPermission(user,'activities.view'));
  const [search,setSearch]=useState('');
  const [category,setCategory]=useState('All');
  const [muscle,setMuscle]=useState('All');
  const [editor,setEditor]=useState(null);
  const [details,setDetails]=useState(null);
  const items=(query.data ?? []).filter((activity)=>matchesActivityGroup(activity,category) && (muscle==='All'||activity.muscleGroups?.includes(muscle)) && `${activity.name} ${activity.equipment} ${(activity.muscleGroups??[]).join(' ')}`.toLowerCase().includes(search.toLowerCase()));
  return <section className="min-w-0">
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><h2 className="text-xl font-semibold text-forest">Activity library</h2>{hasPermission(user,'activities.manage') && <Button size="sm" onClick={()=>setEditor({})}>+ Create activity</Button>}</div>
    <div className={`mb-4 grid gap-3 rounded-xl border border-line bg-card p-3 ${compact ? '' : 'md:grid-cols-[minmax(0,1fr)_minmax(10rem,0.45fr)_minmax(10rem,0.45fr)]'}`}><Input aria-label="Search activities" placeholder="Search exercises, equipment or muscles…" value={search} onChange={(e)=>setSearch(e.target.value)} /><select aria-label="Activity group" className="h-10 rounded-md border border-input bg-background px-3 text-sm" value={category} onChange={(e)=>setCategory(e.target.value)}>{ACTIVITY_FILTERS.map((value)=><option key={value}>{value}</option>)}</select><select aria-label="Muscle area" className="h-10 rounded-md border border-input bg-background px-3 text-sm" value={muscle} onChange={(e)=>setMuscle(e.target.value)}><option value="All">All muscle areas</option>{ACTIVITY_MUSCLES.map((value)=><option key={value}>{value}</option>)}</select></div>
    {query.isLoading?<p>Loading activities…</p>:query.isError?<div role="alert">Could not load activities. <Button variant="outline" onClick={()=>query.refetch()}>Retry</Button></div>:<div className="grid gap-6">
      {groupActivities(items).map((group)=><section key={group.category}><h3 className="mb-3 border-b border-line pb-2 text-base font-semibold text-forest">{group.label} <span className="text-xs font-normal text-muted-foreground">({group.items.length})</span></h3><div className={compact?'grid gap-3':'grid gap-4 sm:grid-cols-2 xl:grid-cols-3'}>{group.items.map((activity)=><article key={activity._id} draggable={Boolean(onAssign)} onDragStart={(event)=>{event.dataTransfer.setData('application/x-zenx-activity',activity._id);event.dataTransfer.effectAllowed='copy';}} className="rounded-xl border border-line bg-white p-4 shadow-soft">
        {activity.imageUrl?<img src={activity.imageUrl} alt="" loading="lazy" decoding="async" className="mb-3 h-28 w-full rounded-lg object-cover" />:<Dumbbell className="mb-3 size-6 text-forest" />}
        <h4 className="font-semibold text-forest">{activity.name}</h4><p className="mt-1 text-xs text-muted-foreground">{categoryLabel(activity.category)} · {activity.difficulty}{activity.shared?' · Starter':''}</p>
        {!!activity.muscleGroups?.length && <p className="mt-1 text-xs text-muted-foreground">{activity.muscleGroups.join(' · ')}</p>}
        <p className="mt-2 text-sm">{activity.sets} × {activity.target} {activity.targetType}</p>
        <div className="mt-3 flex flex-wrap gap-2"><Button size="sm" variant="outline" onClick={()=>setDetails(activity)}>Details</Button>{onAssign && <Button size="sm" onClick={()=>onAssign(activity)}>Assign</Button>}{hasPermission(user,'activities.manage') && <Button size="sm" variant="ghost" onClick={()=>setEditor(activity)}>{activity.shared?'Make a copy':'Edit'}</Button>}</div>
      </article>)}</div></section>)}
      {!items.length && <p className="p-4 text-sm text-muted-foreground">No activities match. Try another search or create an activity.</p>}
    </div>}
    {editor && <ActivityEditor activity={editor} onClose={()=>setEditor(null)} />}{details && <ActivityDetails activity={details} onClose={()=>setDetails(null)} />}
  </section>;
}
