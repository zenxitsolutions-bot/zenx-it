import { BillingPricingFields } from './BillingPricingFields';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
export function BillingFields({ form, prefix = '', lockDeadline = false }) {
  const field = (key) => `${prefix}${key}`;
  const error = (key) => field(key).split('.').reduce((v, k) => v?.[k], form.formState.errors)?.message;
  return <div className="grid gap-3 sm:grid-cols-2">
    <BillingPricingFields form={form} prefix={prefix} />
    <label className="text-sm">Currency<select className="h-10 w-full rounded-lg border p-2" {...form.register(field('currency'))}>{['INR','USD','GBP','EUR','AED'].map((v) => <option key={v}>{v}</option>)}</select></label>
    <label className="text-sm">Payment due date<Input type="date" readOnly={lockDeadline} {...form.register(field('dueDate'))} /></label>
    <label className="text-sm">Billing timezone<Input readOnly={lockDeadline} placeholder="Asia/Kolkata" {...form.register(field('timezone'))} /><span className="text-red-600">{error('timezone')}</span></label>
    <p className="text-sm text-muted-foreground sm:col-span-2">Client payment links and UPI QR codes are generated automatically through the company gateway.</p>
    <label className="text-sm">Note for client<Textarea {...form.register(field('clientNote'))} /></label>
    <label className="text-sm">Private staff note<Textarea {...form.register(field('staffNote'))} /></label>
  </div>;
}
