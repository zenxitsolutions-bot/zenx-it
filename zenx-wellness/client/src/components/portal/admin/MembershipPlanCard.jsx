import { ClipboardList, Pencil } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { membershipAmountLabel } from '@/lib/membershipPlan';

export function MembershipPlanCard({ plan, canManage, onEdit }) {
  return <article className="membership-plan-card">
    <div className="membership-plan-top"><span><ClipboardList size={22} aria-hidden="true" /></span><Badge variant={plan.active ? 'secondary' : 'outline'}>{plan.active ? 'Active' : 'Inactive'}</Badge></div>
    <h2>{plan.name}</h2><p>{plan.description || 'No description added.'}</p>
    <dl className="mt-4 grid grid-cols-2 gap-3 rounded-xl border border-line bg-mist p-3 text-sm">
      <div className="min-w-0"><dt className="text-xs text-muted-foreground">Membership amount</dt><dd className="mt-1 break-words font-semibold text-forest">{membershipAmountLabel(plan.amount)}</dd></div>
      <div className="min-w-0"><dt className="text-xs text-muted-foreground">Duration</dt><dd className="mt-1 font-semibold text-forest">{plan.duration || 'Duration not set'}</dd></div>
    </dl>
    {canManage && <div><Button type="button" variant="outline" onClick={onEdit}><Pencil size={15} aria-hidden="true" />Edit plan</Button></div>}
  </article>;
}
