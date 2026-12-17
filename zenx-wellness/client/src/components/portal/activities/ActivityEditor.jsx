import { CreationSection } from '../shared/CreationSection';
import { useState } from 'react';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useActivityAction } from '@/hooks/useActivities';
import { ACTIVITY_CATEGORIES, ACTIVITY_FOCUS, ACTIVITY_MUSCLES, categoryLabel } from '@/lib/activityTaxonomy';

const blank = {name:'',category:'Exercise',focus:[],muscleGroups:[],difficulty:'Beginner',instructions:'',equipment:'None',precautions:'',alternatives:'',imageUrl:'',videoUrl:'',targetType:'minutes',target:10,sets:1};
const selectClass='h-10 w-full rounded-md border border-input bg-background px-3 text-sm';
export function ActivityEditor({activity,onClose}) {
  const [values,setValues]=useState({...blank,...activity,_id:activity?.shared ? undefined : activity?._id});
  const save=useActivityAction('saveActivity');
  const set=(key,value)=>setValues((current)=>({...current,[key]:value}));
  function submit(event) {
    event.preventDefault();
    const {shared: _shared,...data}=values;
    save.mutate(data,{onSuccess:()=>{toast.success('Activity saved.');onClose();},onError:(error)=>toast.error(error.response?.data?.error || 'Could not save activity. Check the fields.')});
  }
  return <Dialog open onOpenChange={(open)=>!open && onClose()}><DialogContent className="creation-dialog activity-creation-dialog">
    <DialogHeader><DialogTitle>{values._id?'Edit activity':'Create activity'}</DialogTitle><DialogDescription>Save reusable instructions and default targets. Client assignments keep their own copy.</DialogDescription></DialogHeader>
    <form onSubmit={submit} className="creation-form">
      <CreationSection number="01" title="Activity basics" description="Give the movement a clear name and choose its level.">
      <label className="grid gap-1 text-sm">Activity name<Input required minLength={2} maxLength={160} value={values.name} onChange={(e)=>set('name',e.target.value)} /></label>
      <div className="grid grid-cols-2 gap-3">{[['category',ACTIVITY_CATEGORIES],['difficulty',['Beginner','Intermediate','Advanced']]].map(([key,options])=><label key={key} className="grid gap-1 text-sm capitalize">{key}<select className={selectClass} value={values[key]} onChange={(e)=>set(key,e.target.value)}>{options.map((option)=><option key={option} value={option}>{key==='category'?categoryLabel(option):option}</option>)}</select></label>)}</div>
      </CreationSection>
      <CreationSection number="02" title="Focus & muscle groups" description="Help the care team find the right activity.">
      {[['focus','Purpose',ACTIVITY_FOCUS],['muscleGroups','Muscle area',ACTIVITY_MUSCLES]].map(([key,label,options])=><fieldset key={key}><legend className="mb-2 text-sm font-medium">{label}</legend><div className="flex flex-wrap gap-2">{options.map((option)=><label key={option} className="flex items-center gap-2 rounded-md border p-2 text-xs"><input type="checkbox" checked={(values[key]??[]).includes(option)} onChange={(event)=>set(key,event.target.checked?[...(values[key]??[]),option]:(values[key]??[]).filter((value)=>value!==option))} />{option}</label>)}</div></fieldset>)}
      </CreationSection>
      <CreationSection number="03" title="Instructions & targets" description="Keep each step simple and set a comfortable starting target.">
      <label className="grid gap-1 text-sm">Step-by-step instructions<Textarea required minLength={10} maxLength={8000} rows={4} value={values.instructions} onChange={(e)=>set('instructions',e.target.value)} /></label>
      <div className="grid grid-cols-3 gap-3">
        <label className="grid gap-1 text-sm">Target type<select className={selectClass} value={values.targetType} onChange={(e)=>set('targetType',e.target.value)}>{['minutes','repetitions','seconds'].map((type)=><option key={type}>{type}</option>)}</select></label>
        <label className="grid gap-1 text-sm">Default target<Input required type="number" min={1} max={1440} value={values.target} onChange={(e)=>set('target',e.target.value)} /></label>
        <label className="grid gap-1 text-sm">Sets<Input required type="number" min={1} max={20} value={values.sets} onChange={(e)=>set('sets',e.target.value)} /></label>
      </div>
      </CreationSection>
      <CreationSection number="04" title="Safety & equipment" description="Explain what is needed and when to adapt the movement.">
      {['equipment','precautions','alternatives'].map((key)=><label key={key} className="grid gap-1 text-sm capitalize">{key}<Textarea maxLength={key==='equipment'?500:2000} rows={2} value={values[key]} onChange={(e)=>set(key,e.target.value)} /></label>)}
      </CreationSection>
      <CreationSection number="05" title="Image & video" description="Optional links to demonstrate correct technique.">
      {['imageUrl','videoUrl'].map((key)=><label key={key} className="grid gap-1 text-sm">{key==='imageUrl'?'Image URL (optional)':'Video URL (optional)'}<Input type="url" pattern="https://.*" maxLength={1000} placeholder="https://" value={values[key]} onChange={(e)=>set(key,e.target.value)} /></label>)}
      </CreationSection>
      <div className="creation-footer"><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button disabled={save.isPending}>{save.isPending?'Saving…':'Save activity'}</Button></div>
    </form>
  </DialogContent></Dialog>;
}
