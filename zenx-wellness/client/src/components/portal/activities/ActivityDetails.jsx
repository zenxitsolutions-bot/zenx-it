import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { categoryLabel } from '@/lib/activityTaxonomy';
export function ActivityDetails({activity,onClose}) {
  return <Dialog open onOpenChange={(open)=>!open && onClose()}><DialogContent className="max-h-[85vh] overflow-y-auto">
    <DialogHeader><DialogTitle>{activity.name}</DialogTitle><DialogDescription>{categoryLabel(activity.category)} · {activity.difficulty}</DialogDescription></DialogHeader>
    {!!activity.muscleGroups?.length && <p className="text-sm text-muted-foreground">Muscle area: {activity.muscleGroups.join(', ')}</p>}
    {!!activity.focus?.length && <p className="text-sm text-muted-foreground">Purpose: {activity.focus.join(' · ')}</p>}
    {activity.imageUrl && <img src={activity.imageUrl} alt={activity.name} loading="lazy" decoding="async" className="max-h-52 w-full rounded-lg object-contain" />}
    <p className="text-sm font-medium">{activity.sets} set(s) × {activity.target} {activity.targetType}</p>
    <div><h3 className="mb-2 text-sm font-semibold">How to do it</h3>
      <ol className="list-decimal space-y-2 pl-5 text-sm leading-relaxed">{activity.instructions.split('\n').filter((step)=>step.trim()).map((step,index)=><li key={index}>{step.replace(/^\s*\d+[.)]\s*/,'')}</li>)}</ol>
    </div>
    {['equipment','precautions','alternatives'].map((key)=>activity[key] && <div key={key}><h3 className="text-sm font-semibold capitalize">{key}</h3><p className="mt-1 whitespace-pre-line text-sm text-muted-foreground">{activity[key]}</p></div>)}
    {activity.videoUrl && <a href={activity.videoUrl} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold text-forest underline">{activity.videoLabel || 'Watch demonstration video'}</a>}
  </DialogContent></Dialog>;
}
