import { CompanyPaymentOptions } from './CompanyPaymentOptions';
import { BillingStatus } from './BillingStatus';
import { money } from '@/lib/billing';
import { BillingPaymentHistory } from './BillingPaymentHistory';
export function BillingSummary({ data, staff = false, hideHistory = false, hideStaffNote = false }) {

  if (!data.configured) return <p className="text-muted-foreground">Payment details have not been set up yet.</p>;
  return <div className="space-y-4">
    {data.restricted && <div role="alert" className="rounded-xl border border-amber-300 bg-amber-50 p-4">{staff ? 'Client account access is paused. Review the balance and access settings below.' : 'Your account access is paused. You can view payments here. Contact your care team to confirm payment or restore access.'}</div>}
    {data.pricing && data.pricing.discountMinor > 0 && <p className="billing-discount-breakdown text-sm text-muted-foreground">Plan amount {money(data.pricing.baseMinor, data.currency)} <span>Discount -{money(data.pricing.discountMinor, data.currency)}</span></p>}
    <div className="payment-balance-grid grid gap-3 sm:grid-cols-3">{[['Total fee',data.totalMinor],['Paid',data.paidMinor],['Remaining',data.remainingMinor]].map(([label, value]) => <div key={label} className="rounded-xl border border-line bg-card p-4"><p className="text-sm text-muted-foreground">{(label)}</p><strong className="text-xl">{money(value,data.currency)}</strong></div>)}</div>
    <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground"><BillingStatus tone={data.remainingMinor === 0 ? 'success' : 'warning'}>{(data.status)}</BillingStatus>{!data.dueDate && 'Due date not set'}{data.dueDate && ` · Due ${data.dueDate} (${data.timezone})`}{data.overdue && ' · Overdue'}</p>
    {data.clientNote && <p className="whitespace-pre-wrap">{data.clientNote}</p>}
    {!staff && <CompanyPaymentOptions data={data} />}
    {staff && data.onlinePayments?.filter((p) => p.status === 'review').map((p) => <p key={p.id} role="alert" className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm">Captured online payment needs reconciliation: {money(p.amountMinor, p.currency)} · {p.reference}. The bill changed after checkout began. Check this transaction in Razorpay before recording or refunding it.</p>)}
    {staff && !hideStaffNote && data.staffNote && <details className="text-sm"><summary className="cursor-pointer text-muted-foreground">Private note</summary><p className="mt-2 whitespace-pre-wrap">{data.staffNote}</p></details>}
    {!hideHistory && <BillingPaymentHistory data={data} staff={staff} />}
  </div>;
}
