import { CalendarDays, Pencil, FolderHeart } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useAuth } from '@/hooks/useAuth';
import { hasPermission } from '@/lib/permissions';
import { savedDietDays } from '@/lib/savedDiet';
import { cn } from '@/lib/utils';

export function SavedPlanCard({ plan, clients, active, selectedClientId, onSelectClient, onEdit, busy }) {
  const { user } = useAuth();
  const canAssign = hasPermission(user, 'diet_plans.edit');
  const canEdit = canAssign && (user.role === 'admin' || plan.createdBy === user._id);
  return <article className={cn('min-w-0 rounded-card border bg-card p-5 shadow-soft', active ? 'border-brand ring-1 ring-brand/20' : 'border-line')}>
    <div className="flex items-start justify-between gap-3">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-sage text-brand-strong"><FolderHeart className="size-5" /></span>
      <span className="inline-flex items-center gap-1.5 rounded-full bg-mist px-3 py-1.5 text-xs font-semibold text-brand-strong"><CalendarDays className="size-3.5" />{savedDietDays(plan)} days</span>
    </div>
    <h3 className="mt-4 break-words text-base font-semibold text-forest">{plan.title || 'Untitled weekly plan'}</h3>
    <p className="mt-1 text-xs text-muted-foreground">{plan.meals?.length || 0} meals · {plan.activities?.length || 0} activities</p>
    <label className="mt-5 block text-xs font-semibold text-muted-foreground">Choose a client
      <Select value={active ? selectedClientId || '' : ''} onValueChange={(clientId) => onSelectClient(plan, clientId)} disabled={busy || !canAssign || !clients.length}>
        <SelectTrigger className="mt-2 w-full"><SelectValue placeholder={clients.length ? 'Select client to prepare their diet' : 'No clients available'} /></SelectTrigger>
        <SelectContent>{clients.map((client) => <SelectItem key={client._id} value={client._id}>{client.name}</SelectItem>)}</SelectContent>
      </Select>
    </label>
    <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">Review and edit the chart before publishing to this client.</p>
    <Button type="button" variant="outline" className="mt-4 w-full" disabled={busy || !canEdit} onClick={() => onEdit(plan)}><Pencil className="size-4" />Edit saved plan</Button>
    {!canEdit && <p className="mt-2 text-[11px] text-muted-foreground">{canAssign ? 'Only the owner or an admin can change this saved plan.' : 'Plan editing permission is required.'}</p>}
  </article>;
}
