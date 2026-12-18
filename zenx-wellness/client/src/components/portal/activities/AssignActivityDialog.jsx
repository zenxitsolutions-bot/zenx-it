import { CreationSection } from '../shared/CreationSection';
import { useState } from 'react';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { formatCalendarDate } from '@/lib/calendarDate';
import { useActivityAction } from '@/hooks/useActivities';

export function AssignActivityDialog({activity,client,dates,initialDate,initialDates,onClose,onAssigned}) {
  const [selected,setSelected]=useState(initialDates?.filter((date)=>dates.includes(date)) ?? [initialDate || dates[0]]);
  const [time,setTime]=useState('09:00');
  const [target,setTarget]=useState(activity.target);
  const [sets,setSets]=useState(activity.sets);
  const [notes,setNotes]=useState('');
  const save=useActivityAction('assignActivity');
  return <Dialog open onOpenChange={(open)=>!open && onClose()}><DialogContent className="creation-dialog compact-creation-dialog">
    <DialogHeader><DialogTitle>Assign {activity.name}</DialogTitle><DialogDescription>Adjust the target for this client. Library defaults stay unchanged. Saved assignments are visible to the client immediately.</DialogDescription></DialogHeader>
    <form className="creation-form creation-single-column" onSubmit={(event)=>{event.preventDefault();save.mutate({activityId:activity._id,client,dates:selected,time,target,sets,notes},{onSuccess:({added,skipped})=>{if(added>0)onAssigned?.({added,skipped});toast.success(`${added} assignment(s) added.${skipped?` ${skipped} duplicate(s) skipped.`:''}`);onClose();},onError:(error)=>toast.error(error.response?.data?.error || 'Could not assign activity.')});}}>
      <CreationSection number="01" title="Assignment details">
      <div className="grid grid-cols-3 gap-3"><label className="grid gap-1 text-sm">Local time<Input type="time" required value={time} onChange={(e)=>setTime(e.target.value)} /></label><label className="grid gap-1 text-sm">{activity.targetType}<Input type="number" required min={1} max={1440} value={target} onChange={(e)=>setTarget(e.target.value)} /></label><label className="grid gap-1 text-sm">Sets<Input type="number" required min={1} max={20} value={sets} onChange={(e)=>setSets(e.target.value)} /></label></div>
      <div className="flex gap-2"><Button type="button" variant="outline" size="sm" onClick={()=>setSelected(dates.slice(0,90))}>Select all dates</Button><Button type="button" variant="ghost" size="sm" onClick={()=>setSelected([])}>Clear</Button></div>
      <div className="grid max-h-48 grid-cols-2 gap-2 overflow-y-auto">{dates.map((date)=><label key={date} className="flex items-center gap-2 rounded-lg border p-2 text-sm"><input type="checkbox" checked={selected.includes(date)} onChange={(event)=>setSelected((current)=>event.target.checked?[...current,date]:current.filter((value)=>value!==date))} />{formatCalendarDate(date,{weekday:'short',month:'short',day:'numeric'})}</label>)}</div>
      <label className="grid gap-1 text-sm">{['Weights','Gym Training'].includes(activity.category)?'Load, rest and client notes':'Client-specific notes'}<Textarea rows={2} maxLength={2000} placeholder={['Weights','Gym Training'].includes(activity.category)?'Record the trainer-approved weight, rest between sets and any changes.':''} value={notes} onChange={(e)=>setNotes(e.target.value)} /></label>
      </CreationSection>
      <div className="creation-footer"><Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
      <Button disabled={save.isPending || !selected.length || selected.length>90}>{save.isPending?'Assigning…':`Assign to ${selected.length} date(s)`}</Button>
      </div>
    </form>
  </DialogContent></Dialog>;
}
