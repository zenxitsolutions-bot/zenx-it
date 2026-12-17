import { useState } from 'react';
import { Check, Clock3, Dumbbell, Leaf, Play, Wind, MoveUpRight, MessageSquare } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useActivityAction } from '@/hooks/useActivities';
import { categoryLabel } from '@/lib/activityTaxonomy';
import { ActivityMedia } from './ActivityMedia';
const STATUS = { planned: 'To do', completed: 'Completed', skipped: 'Skipped', uncomfortable: 'Needs adjustment' };
export function ClientActivityCard({ item, onDetails }) {
  const [feedback, setFeedback] = useState(item.feedback || '');
  const save = useActivityAction('setActivityStatus');
  const Icon = ['Breathing','Stress Relief'].includes(item.activity.category) ? Wind : item.activity.category === 'Yoga' ? Leaf : item.activity.category === 'Stretching' ? MoveUpRight : Dumbbell;
  function update(status) {
    save.mutate({ id: item._id, status, feedback }, {
      onSuccess: () => toast.success(status === 'completed' ? 'Activity completed. Well done!' : 'Activity updated.'),
      onError: () => toast.error('Could not save. Please try again.'),
    });
  }
  const done = item.status === 'completed';
  return <article className={`workspace-plan-card flex h-full min-w-0 flex-col overflow-hidden rounded-card border bg-card shadow-soft ${done ? 'border-brand/30' : 'border-line'}`}>
    <ActivityMedia activity={item.activity} className="h-40 w-full" />
    <div className={`flex items-center justify-between gap-2 px-5 py-3 ${done ? 'bg-sage/60' : 'bg-mist'}`}>
      <span className="inline-flex items-center gap-2 text-xs font-medium text-muted-foreground"><Clock3 className="size-3.5" aria-hidden="true" />{item.time}</span>
      <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${done ? 'bg-brand text-white' : 'border border-line bg-card text-forest'}`}>{done && <Check className="size-3" aria-hidden="true" />}{STATUS[item.status] ?? 'To do'}</span>
    </div>
    <div className="flex flex-1 flex-col gap-4 p-5">
      <div className="flex items-start gap-3"><span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-sage text-brand-strong"><Icon className="size-5" aria-hidden="true" /></span><div className="min-w-0"><p className="text-xs font-medium text-muted-foreground">{categoryLabel(item.activity.category)}</p><h3 className="mt-1 text-lg font-semibold leading-snug text-forest">{item.activity.name}</h3></div></div>
      <div className="flex items-center gap-6 rounded-xl bg-mist px-4 py-3"><div><strong className="text-xl tabular-nums text-forest">{item.sets}</strong><p className="text-xs text-muted-foreground">Sets</p></div><span className="h-8 w-px bg-line" aria-hidden="true" /><div><strong className="text-xl tabular-nums text-forest">{item.target}</strong><p className="text-xs capitalize text-muted-foreground">{item.activity.targetType}</p></div><span className="ml-auto text-xs text-muted-foreground">{item.activity.difficulty}</span></div>
      {item.notes && <p className="rounded-xl border-l-2 border-brand/40 bg-sage/20 px-3 py-2 text-sm text-forest">{item.notes}</p>}
      <div className="flex flex-wrap gap-2"><Button variant="outline" size="sm" onClick={onDetails}>View instructions</Button>{item.activity.videoUrl && <Button asChild variant="outline" size="sm"><a href={item.activity.videoUrl} target="_blank" rel="noopener noreferrer"><Play className="size-3.5" aria-hidden="true" />Watch video</a></Button>}</div>
      <div className="mt-auto border-t border-line pt-4"><div className="flex flex-wrap gap-2">
        <Button className="flex-1" disabled={save.isPending} aria-pressed={done} onClick={() => update(done ? 'planned' : 'completed')}><Check className="size-4" aria-hidden="true" />{done ? 'Completed · Undo' : 'Mark as done'}</Button>
        <Button variant="outline" disabled={save.isPending} aria-pressed={item.status === 'skipped'} onClick={() => update('skipped')}>Skip</Button>
      </div></div>
      <details className="text-sm"><summary className="cursor-pointer font-medium text-muted-foreground">Feedback or difficulty?</summary><div className="mt-3 space-y-3"><label className="grid gap-2">How did it feel?<Textarea rows={2} maxLength={1000} placeholder="Share a note with your dietitian" value={feedback} onChange={(e) => setFeedback(e.target.value)} /></label><div className="flex flex-wrap gap-2"><Button variant="outline" size="sm" disabled={save.isPending} onClick={() => update(item.status)}><MessageSquare className="size-3.5" aria-hidden="true" />Save feedback</Button><Button variant="outline" size="sm" disabled={save.isPending} onClick={() => update('uncomfortable')}>Felt uncomfortable</Button></div></div></details>
      {!['planned','completed'].includes(item.status) && <button type="button" disabled={save.isPending} className="w-fit text-xs font-medium text-brand-strong underline disabled:opacity-50" onClick={() => update('planned')}>Reset to do later</button>}
      {item.status === 'uncomfortable' && <p role="status" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Pause this activity and contact your care team for an alternative.</p>}
    </div>
  </article>;
}
