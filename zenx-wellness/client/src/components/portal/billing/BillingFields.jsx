import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
export function BillingFields({ form, prefix = '', lockDeadline = false }) {
  const field = (key) => `${prefix}${key}`;
  const error = (key) => field(key).split('.').reduce((v, k) => v?.[k], form.formState.errors)?.message;
  return <div className="grid gap-3 sm:grid-cols-2">
    <label className="text-sm">Total fee<Input type="number" min="0" step="0.01" {...form.register(field('total'))} /><span className="text-red-600">{error('total')}</span></label>
    <label className="text-sm">Currency<select className="h-10 w-full rounded-lg border p-2" {...form.register(field('currency'))}>{['INR','USD','GBP','EUR','AED'].map((v) => <option key={v}>{v}</option>)}</select></label>
    <label className="text-sm">Payment due date<Input type="date" readOnly={lockDeadline} {...form.register(field('dueDate'))} /></label>
    <label className="text-sm">Billing timezone<Input readOnly={lockDeadline} placeholder="Asia/Kolkata" {...form.register(field('timezone'))} /><span className="text-red-600">{error('timezone')}</span></label>
    <label className="text-sm sm:col-span-2">Payment link (optional HTTPS checkout URL)<Input type="url" placeholder="https://" {...form.register(field('paymentLink'))} /><span className="text-red-600">{error('paymentLink')}</span></label>
    <label className="text-sm">Note for client<Textarea {...form.register(field('clientNote'))} /></label>
    <label className="text-sm">Private staff note<Textarea {...form.register(field('staffNote'))} /></label>
  </div>;
}
