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
  return <article className={cn('saved-plan-card flex min-w-0 flex-col gap-3 rounded-card border bg-card p-4 shadow-soft', active ? 'border-brand ring-1 ring-brand/20' : 'border-line')}>
    <div className="flex items-start gap-2.5">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-sage text-brand-strong"><FolderHeart className="size-4" /></span>
      <div className="min-w-0 flex-1">
        <h3 className="line-clamp-2 min-h-10 break-words text-sm font-semibold leading-5 text-forest" title={plan.title || 'Untitled weekly plan'}>{plan.title || 'Untitled weekly plan'}</h3>
        <p className="mt-1 text-[11px] text-muted-foreground">{plan.meals?.length || 0} meals · {plan.activities?.length || 0} activities</p>
      </div>
      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-mist px-2 py-1 text-[11px] font-semibold text-brand-strong"><CalendarDays className="size-3" />{savedDietDays(plan)} days</span>
    </div>
    <label className="block text-xs font-semibold text-muted-foreground">Choose a client
      <Select value={active ? selectedClientId || '' : ''} onValueChange={(clientId) => onSelectClient(plan, clientId)} disabled={busy || !canAssign || !clients.length}>
        <SelectTrigger className="mt-1.5 w-full"><SelectValue placeholder={clients.length ? 'Select a client' : 'No clients available'} /></SelectTrigger>
        <SelectContent>{clients.map((client) => <SelectItem key={client._id} value={client._id}>{client.name}</SelectItem>)}</SelectContent>
      </Select>
    </label>
    <Button type="button" variant="outline" size="sm" className="mt-auto w-full" disabled={busy || !canEdit} onClick={() => onEdit(plan)}><Pencil className="size-3.5" />Edit saved plan</Button>
    {!canEdit && <p className="mt-2 text-[11px] text-muted-foreground">{canAssign ? 'Only the owner or an admin can change this saved plan.' : 'Plan editing permission is required.'}</p>}
  </article>;
}
