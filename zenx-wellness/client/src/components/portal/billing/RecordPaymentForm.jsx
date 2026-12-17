import { z } from 'zod';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { settlementFormSchema, emptyRewardReceipt, receiptPayload } from '@/lib/billing';
import { PaymentRewardsFields } from './PaymentRewardsFields';
import { useRewardPayment } from '@/hooks/useRewardPayment';
import { ReceiptFields } from './ReceiptFields';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
export function RecordPaymentForm({ data, save, saving }) {
  const form = useForm({ resolver: zodResolver(settlementFormSchema), defaultValues: emptyRewardReceipt });
  const rewards = useRewardPayment(data, form);
  const voidForm = useForm({ resolver: zodResolver(z.object({ receipt: z.string().min(1), reason: z.string().trim().min(1) })) });
  return <div className="space-y-5">
    <p className="text-sm text-muted-foreground">Record money received outside automatic checkout, including UPI, card, bank transfer or cash. Add the transaction ID and note after confirming receipt. Verified Razorpay payments already appear in history; do not enter them again.</p>
    {data.remainingMinor > 0 && <form className="space-y-3" onSubmit={form.handleSubmit(async (values) => {
      if (rewards.invalid) return;
      try { await save({ action: 'receipts', values: receiptPayload(values) }); form.reset(emptyRewardReceipt); } catch {}
    })}><h3 className="font-semibold">Record payment received</h3><PaymentRewardsFields data={data} form={form} state={rewards} /><ReceiptFields form={form} allowZero /><p className="text-sm text-red-600">{Object.values(form.formState.errors).map((e) => e.message).join('. ')}</p><Button disabled={saving || rewards.invalid}>Record payment</Button></form>}
    {(data.payments.some((p) => !p.voidedAt) || data.rewardUses?.some((r) => !r.reversedAt && !r.paymentId)) && <details className="rounded-xl border border-line p-3"><summary className="cursor-pointer text-sm font-medium">Correct a payment or reward entry</summary><form className="mt-3 space-y-2" onSubmit={voidForm.handleSubmit(async ({ receipt, reason }) => { try { await save({ action: receipt.startsWith('rewards:') ? `reward-uses/${receipt.slice(8)}/void` : `receipts/${receipt}/void`, values: { reason } }); voidForm.reset(); } catch {} })}>
      <h3 className="font-semibold">Correct an entry</h3><p className="text-sm text-muted-foreground">Voiding a receipt restores any rewards used with it. Reward-only entries can be restored separately. Originals stay in history.</p>
      <label className="block text-sm">Entry<select className="h-10 w-full rounded-lg border p-2" {...voidForm.register('receipt')}><option value="">Choose an entry</option>{data.payments.filter((p) => !p.voidedAt).map((p) => <option key={p.id} value={p.id}>{p.paidOn} · {p.method} · {(p.amountMinor / 100).toFixed(2)}</option>)}{(data.rewardUses ?? []).filter((r) => !r.reversedAt && !r.paymentId).map((r) => <option key={r.id} value={`rewards:${r.id}`}>{r.paidOn} · Rewards only · {(r.amountMinor / 100).toFixed(2)}</option>)}</select></label>
      <label className="block text-sm">Reason<Input {...voidForm.register('reason')} required /></label><Button variant="outline" disabled={saving}>Void / restore entry</Button>
    </form></details>}
  </div>;
}
