import { ClipboardList, Pencil } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

export function MembershipPlanCard({ plan, canManage, onEdit }) {
  return <article className="membership-plan-card">
    <div className="membership-plan-top"><span><ClipboardList size={22} aria-hidden="true" /></span><Badge variant={plan.active ? 'secondary' : 'outline'}>{plan.active ? 'Active' : 'Inactive'}</Badge></div>
    <h2>{plan.name}</h2><p>{plan.description || 'No description added.'}</p>
    {canManage && <div><Button type="button" variant="outline" onClick={onEdit}><Pencil size={15} aria-hidden="true" />Edit plan</Button></div>}
  </article>;
}
