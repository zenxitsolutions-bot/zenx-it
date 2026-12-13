import { PhonePaymentCards } from './PhonePaymentCards';
import { BillingStatus } from './BillingStatus';
import { useAuth } from '@/hooks/useAuth';
import { hasPermission } from '@/lib/permissions';
import { money } from '@/lib/billing';
import { Button } from '@/components/ui/button';
export function PaymentRows({ rows, history = false, onSelect, empty }) {
  const { user } = useAuth();
  const canManage = hasPermission(user, 'payments.manage');
  if (!rows.length) return <p className="rounded-xl border border-line bg-card p-6 text-muted-foreground">{empty}</p>;
  return <><PhonePaymentCards rows={rows} history={history} onSelect={onSelect} canManage={canManage} /><div className="hidden min-[650px]:block overflow-x-auto rounded-xl border border-line bg-card"><table className="w-full text-left text-sm">
    <thead className="border-b border-line bg-mist"><tr>{(history ? ['Client','Paid on','Amount','Method','Status',''] : ['Client','Due date','Remaining','Status','Access','']).map((label,index) => <th className="whitespace-nowrap p-3 font-semibold" key={index}>{label}</th>)}</tr></thead>
    <tbody>{rows.map((r) => <tr key={r.id} className="border-b border-line last:border-0">
      <td className="p-3 font-medium">{r.name}</td>
      {history ? <><td className="p-3">{r.paidOn}</td><td className={`p-3 ${r.voided ? 'line-through' : ''}`}>{money(r.amountMinor,r.currency)}</td><td className="p-3">{r.method}</td><td className="p-3">{r.voided ? 'Voided' : 'Recorded'}</td></> : <><td className="p-3">{r.dueDate ?? 'Not set'}</td><td className="p-3">{r.configured ? money(r.remainingMinor,r.currency) : 'Not set up'}</td><td className="p-3"><BillingStatus tone={!r.configured ? 'neutral' : r.pastDue || r.remainingMinor > 0 ? 'warning' : 'success'}>{r.pastDue ? 'Past due' : r.status ?? 'Not set up'}</BillingStatus></td><td className="p-3">{r.configured ? <BillingStatus tone={r.restricted ? 'paused' : 'success'}>{r.restricted ? 'Paused for payment' : 'Account active'}</BillingStatus> : '?'}</td></>}
      <td className="p-3"><Button variant="outline" aria-label={`View payments for ${r.name}`} onClick={() => onSelect(history ? r.clientId : r.id)}>{!history && !r.configured && canManage ? 'Set up payments' : 'View payments'}</Button></td>
    </tr>)}</tbody>
  </table></div></>;
}
