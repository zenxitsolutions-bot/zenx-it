import { money } from '@/lib/billing';
export function BillingPaymentHistory({ data, staff = false, hideTitle = false }) {
  return <div className="space-y-3">
    {!hideTitle && <h3 className="font-semibold">Payment history</h3>}
    {!data.payments.length && <p className="text-sm text-muted-foreground">No payments recorded.</p>}
    {data.payments.map((p) => <div key={p.id} className="rounded-xl border border-line p-3">
      <div className="flex flex-wrap items-center justify-between gap-2"><strong className={p.voidedAt ? 'line-through opacity-60' : ''}>{money(p.amountMinor,data.currency)}</strong><span className="text-sm text-muted-foreground">{p.method} · {p.paidOn}{p.voidedAt ? ' · Voided' : ''}</span></div>
      {staff && (p.reference || p.note || p.voidReason) && <details className="mt-2 text-sm text-muted-foreground"><summary className="cursor-pointer">Receipt details</summary><p className="mt-2 whitespace-pre-wrap">{p.reference} {p.note}{p.voidReason && ` · Void reason: ${p.voidReason}`}</p></details>}
    </div>)}
  </div>;
}
