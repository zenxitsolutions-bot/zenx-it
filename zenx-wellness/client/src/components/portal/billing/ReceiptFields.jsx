import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { PAYMENT_METHODS } from '@/lib/billing';
export function ReceiptFields({ form, prefix = '', allowZero = false }) {
  const field = (key) => `${prefix}${key}`;
  const errors = prefix ? form.formState.errors[prefix.replace(/\.$/, '')] : form.formState.errors;
  return <div className="grid gap-3 sm:grid-cols-2">
    <label className="text-sm">Amount paid<Input type="number" min={allowZero ? '0' : '0.01'} step="0.01" {...form.register(field('amount'))} /><span className="text-red-600">{errors?.amount?.message}</span></label>
    <label className="text-sm">Paid via<select className="h-10 w-full rounded-lg border p-2" {...form.register(field('method'))}>{PAYMENT_METHODS.map((v) => <option key={v} value={v}>{v === 'Bank transfer' ? 'Manual bank transfer' : v}</option>)}</select></label>
    <label className="text-sm">Payment date<Input type="date" {...form.register(field('paidOn'))} /></label>
    <label className="text-sm">Reference / transaction ID<Input {...form.register(field('reference'))} /></label>
    <label className="text-sm sm:col-span-2">Private payment note<Textarea {...form.register(field('note'))} /></label>
  </div>;
}
