import { StaffPaymentMethods } from './StaffPaymentMethods';
import { Button } from '@/components/ui/button';
import { BillingPaymentHistory } from './BillingPaymentHistory';
import { BillingStatus } from './BillingStatus';
export function BillingStaffOverview({ data, canManage, canAccess, onTab, save, saving }) {
  return <div className="billing-staff-overview space-y-4">
    {canManage && data.onlinePayments?.filter((p) => p.status === 'review').map((p) => <Button key={p.id} variant="outline" disabled={saving} onClick={() => save({ action: 'online-reconcile', values: { orderId: p.id } }).catch(() => {})}>Apply verified payment: {p.reference}</Button>)}
    {data.configured && <>
      <StaffPaymentMethods data={data} canManage={canManage} onTab={onTab} />
      <section className="rounded-xl border border-line p-4"><div className="mb-3 flex items-center justify-between gap-2"><h3 className="font-semibold">Recent payments</h3><Button variant="link" size="sm" onClick={() => onTab('history')}>View full history</Button></div><BillingPaymentHistory data={{...data,payments:data.payments.slice(0,3)}} staff hideTitle /></section>
      <section className="rounded-xl border border-line p-4"><h3 className="mb-2 font-semibold">Account access</h3><div className="flex flex-wrap items-center justify-between gap-2"><BillingStatus tone={data.restricted ? 'paused' : 'success'}>{data.restricted ? 'Paused for payment' : 'Account active'}</BillingStatus>{canAccess && <Button variant="link" size="sm" onClick={() => onTab('access')}>Manage access</Button>}</div><p className="mt-2 text-xs text-muted-foreground">Payment access only. Suspension and program expiry are managed separately.</p></section>
      {data.staffNote && <details className="rounded-xl border border-line p-4 text-sm"><summary className="cursor-pointer font-semibold">Private note</summary><p className="mt-2 whitespace-pre-wrap text-muted-foreground">{data.staffNote}</p></details>}
    </>}
  </div>;
}
