import { Wallet, Plus, Pencil } from 'lucide-react';
import { BillingSummary } from './BillingSummary';
import { Button } from '@/components/ui/button';

export function BillingAccountRail({ data, canManage, onTab }) {
  return <aside className="billing-account-rail" aria-label="Client balance">
    <div className="billing-rail-heading"><span><Wallet size={20} aria-hidden="true" /></span><div><p>AT A GLANCE</p><h3>Account summary</h3></div></div>
    <BillingSummary data={data} staff hideHistory hideStaffNote />
    {canManage && <div className="billing-rail-actions">
      {data.configured && <Button type="button" onClick={() => onTab('record')}><Plus size={16} aria-hidden="true" />Record payment</Button>}
      <Button type="button" variant="outline" onClick={() => onTab('details')}><Pencil size={15} aria-hidden="true" />{data.configured ? 'Edit fee details' : 'Set up fees'}</Button>
    </div>}
    <p className="billing-rail-caption">The balance updates after a payment or fee change is saved.</p>
  </aside>;
}
