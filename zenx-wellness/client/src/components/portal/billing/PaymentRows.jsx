import { money } from '@/lib/billing';
import { Button } from '@/components/ui/button';
export function PaymentRows({ rows, history = false, onSelect, empty }) {
  if (!rows.length) return <p className="rounded-xl border border-line bg-card p-6 text-muted-foreground">{empty}</p>;
  return <div className="overflow-x-auto rounded-xl border border-line bg-card"><table className="w-full text-left text-sm">
    <thead className="border-b border-line bg-mist"><tr>{(history ? ['Client','Paid on','Amount','Method','Status',''] : ['Client','Due date','Remaining','Status','Access','']).map((label,index) => <th className="whitespace-nowrap p-3 font-semibold" key={index}>{label}</th>)}</tr></thead>
    <tbody>{rows.map((r) => <tr key={r.id} className="border-b border-line last:border-0">
      <td className="p-3 font-medium">{r.name}</td>
      {history ? <><td className="p-3">{r.paidOn}</td><td className={`p-3 ${r.voided ? 'line-through' : ''}`}>{money(r.amountMinor,r.currency)}</td><td className="p-3">{r.method}</td><td className="p-3">{r.voided ? 'Voided' : 'Recorded'}</td></> : <><td className="p-3">{r.dueDate ?? 'Not set'}</td><td className="p-3">{r.configured ? money(r.remainingMinor,r.currency) : 'Not set up'}</td><td className="p-3">{r.pastDue ? 'Past due' : r.status ?? 'Not set up'}</td><td className="p-3">{r.configured ? r.restricted ? 'Paused for payment' : 'Active for payment' : '-'}</td></>}
      <td className="p-3"><Button variant="outline" aria-label={`View payments for ${r.name}`} onClick={() => onSelect(history ? r.clientId : r.id)}>View payments</Button></td>
    </tr>)}</tbody>
  </table></div>;
}
