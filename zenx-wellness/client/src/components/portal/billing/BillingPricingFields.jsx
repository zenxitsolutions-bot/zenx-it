import { Input } from '@/components/ui/input';
import { calculateFeePricing } from '@/lib/billingPricing';
import { money } from '@/lib/billing';

export function BillingPricingFields({ form, prefix = '' }) {
  const field = (key) => `${prefix}${key}`;
  const error = (key) => field(key).split('.').reduce((value, part) => value?.[part], form.formState.errors)?.message;
  const currency = form.watch(field('currency')) || 'INR';
  const pricing = calculateFeePricing(form.watch(field('total')), form.watch(field('discount')) ?? '0');
  return <div className="billing-pricing-fields">
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="text-sm">Plan amount (before discount)<Input type="number" min="0" step="0.01" inputMode="decimal" {...form.register(field('total'))} /><span className="text-red-600">{error('total')}</span></label>
      <label className="text-sm">Discount amount<Input type="number" min="0" step="0.01" inputMode="decimal" {...form.register(field('discount'))} /><span className="text-red-600">{error('discount')}</span></label>
    </div>
    <div className="billing-final-fee" aria-live="polite"><div><span>Final fee</span><p>Plan amount minus discount</p></div><strong>{pricing ? money(pricing.totalMinor, currency) : '—'}</strong></div>
  </div>;
}
