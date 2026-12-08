import { z } from 'zod';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { receiptFormSchema, emptyReceipt, receiptPayload } from '@/lib/billing';
import { ReceiptFields } from './ReceiptFields';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
export function RecordPaymentForm({ data, save, saving }) {
  const form = useForm({ resolver: zodResolver(receiptFormSchema), defaultValues: emptyReceipt });
  const voidForm = useForm({ resolver: zodResolver(z.object({ receipt: z.string().min(1), reason: z.string().trim().min(1) })) });
  return <div className="space-y-5">
    {data.remainingMinor > 0 && <form className="space-y-3" onSubmit={form.handleSubmit(async (values) => {
      try { await save({ action: 'receipts', values: receiptPayload(values) }); form.reset(emptyReceipt); } catch {}
    })}><h3 className="font-semibold">Record payment received</h3><ReceiptFields form={form} /><p className="text-sm text-red-600">{Object.values(form.formState.errors).map((e) => e.message).join('. ')}</p><Button disabled={saving}>Record payment</Button></form>}
    {data.payments.some((p) => !p.voidedAt) && <details className="rounded-xl border border-line p-3"><summary className="cursor-pointer text-sm font-medium">Correct an existing receipt</summary><form className="mt-3 space-y-2" onSubmit={voidForm.handleSubmit(async ({ receipt, reason }) => { try { await save({ action: `receipts/${receipt}/void`, values: { reason } }); voidForm.reset(); } catch {} })}>
      <h3 className="font-semibold">Correct a receipt</h3><p className="text-sm text-muted-foreground">Void an incorrect receipt, then record its replacement. The original stays in the history.</p>
      <label className="block text-sm">Receipt<select className="h-10 w-full rounded-lg border p-2" {...voidForm.register('receipt')}><option value="">Choose a receipt</option>{data.payments.filter((p) => !p.voidedAt).map((p) => <option key={p.id} value={p.id}>{p.paidOn} · {p.method} · {(p.amountMinor / 100).toFixed(2)}</option>)}</select></label>
      <label className="block text-sm">Reason<Input {...voidForm.register('reason')} required /></label><Button variant="outline" disabled={saving}>Void receipt</Button>
    </form></details>}
  </div>;
}
