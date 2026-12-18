import { useDndContext, useDroppable } from '@dnd-kit/core';
import { Dumbbell, Plus, X } from 'lucide-react';
export function PlannerMovementSlot({ date, assignments, canAssign, loading, error, onAdd, onDetails, onRemove, removing }) {
  const { active } = useDndContext();
  const { setNodeRef, isOver } = useDroppable({ id: `planner-activity-${date}`, disabled: !canAssign || active?.data.current?.kind !== 'activity', data: { kind: 'planner-activity', date } });
  return <div ref={setNodeRef} className={`min-h-32 p-2.5 ${isOver ? 'bg-sage/30 ring-2 ring-inset ring-brand/40' : ''}`}><h4 className="mb-2 text-xs font-medium text-muted-foreground">Movement</h4>
    {loading ? <p className="text-xs text-muted-foreground">Loading...</p> : error ? <p className="text-xs text-destructive">Could not load activities.</p> : assignments.map((item) => <div key={item._id} className="mb-2 flex gap-1 rounded-lg border border-brand/15 bg-sky/70 p-2 text-xs"><button type="button" className="flex min-w-0 flex-1 items-start gap-1.5 text-left" onClick={() => onDetails(item)}><Dumbbell className="mt-0.5 size-3.5 shrink-0 text-brand" /><span><strong className="block break-words text-forest">{item.activity.name}</strong><span className="mt-1 block text-muted-foreground">{item.time} · {item.sets} × {item.target}</span></span></button>{canAssign && <button type="button" disabled={removing} aria-label={`Remove ${item.activity.name} on ${date}`} onClick={() => onRemove(item._id)} className="h-fit rounded p-1 text-muted-foreground hover:bg-white"><X className="size-3" /></button>}</div>)}
    <button type="button" disabled={!canAssign} onClick={() => onAdd({ date })} className={`flex min-h-10 w-full items-center justify-center gap-1 rounded-lg border border-dashed p-2 text-xs text-brand-strong disabled:opacity-40 ${isOver ? 'border-brand bg-sage ring-2 ring-brand/20' : 'border-brand/30 hover:bg-sage/40'}`}><Plus className="size-3.5" />Add activity</button>
  </div>;
}
