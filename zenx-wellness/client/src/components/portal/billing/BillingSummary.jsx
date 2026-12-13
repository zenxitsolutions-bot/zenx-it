import { BillingStatus } from './BillingStatus';
import { money } from '@/lib/billing';
import { BillingPaymentHistory } from './BillingPaymentHistory';
export function BillingSummary({ data, staff = false, hideHistory = false, hideStaffNote = false }) {
  if (!data.configured) return <p className="text-muted-foreground">Payment details have not been set up yet.</p>;
  return <div className="space-y-4">
    {data.restricted && <div role="alert" className="rounded-xl border border-amber-300 bg-amber-50 p-4">{staff ? 'Client account access is paused. Review the balance and access settings below.' : 'Your account access is paused. You can view payments here. Contact your care team to confirm payment or restore access.'}</div>}
    <div className="grid gap-3 sm:grid-cols-3">{[['Total fee',data.totalMinor],['Paid',data.paidMinor],['Remaining',data.remainingMinor]].map(([label, value]) => <div key={label} className="rounded-xl border border-line bg-card p-4"><p className="text-sm text-muted-foreground">{label}</p><strong className="text-xl">{money(value,data.currency)}</strong></div>)}</div>
    <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground"><BillingStatus tone={data.remainingMinor === 0 ? 'success' : 'warning'}>{data.status}</BillingStatus>{!data.dueDate && 'Due date not set'}{data.dueDate && ` · Due ${data.dueDate} (${data.timezone})`}{data.overdue && ' · Overdue'}</p>
    {data.clientNote && <p className="whitespace-pre-wrap">{data.clientNote}</p>}
    {data.paymentLink && data.remainingMinor > 0 && <a href={data.paymentLink} target="_blank" rel="noopener noreferrer" className="inline-block rounded-full bg-brand px-5 py-2 text-white">Pay now</a>}
    {!staff && <p className="text-sm text-muted-foreground">Your care team confirms payments made through the link.</p>}
    {staff && !hideStaffNote && data.staffNote && <details className="text-sm"><summary className="cursor-pointer text-muted-foreground">Private note</summary><p className="mt-2 whitespace-pre-wrap">{data.staffNote}</p></details>}
    {!hideHistory && <BillingPaymentHistory data={data} staff={staff} />}
  </div>;
}
