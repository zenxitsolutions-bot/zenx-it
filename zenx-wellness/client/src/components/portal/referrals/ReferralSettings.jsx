import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

const amount = z.coerce.number().min(0).max(100000).refine((n) => Math.abs(n * 100 - Math.round(n * 100)) < 0.00001, 'Use up to two decimal places');
const schema = z.object({ enabled: z.boolean(), currency: z.enum(['INR', 'USD', 'GBP', 'EUR', 'AUD', 'CAD']),
  referrer: amount, friend: amount, minimum: amount.refine((n) => n >= 0.01, 'Enter at least 0.01') });

export function ReferralSettings({ settings, mutation, readOnly = false }) {
  const form = useForm({ resolver: zodResolver(schema), defaultValues: { enabled: settings.enabled,
    currency: settings.currency, referrer: settings.referrerMinor / 100, friend: settings.friendMinor / 100, minimum: settings.minimumMinor / 100 } });
  const submit = form.handleSubmit(({ enabled, currency, referrer, friend, minimum }) => {
    if (readOnly || mutation.isPending) return;
    mutation.mutate({ action: 'settings',
      values: { enabled, currency, referrerMinor: Math.round(referrer * 100), friendMinor: Math.round(friend * 100), minimumMinor: Math.round(minimum * 100) } });
  });
  return <form onSubmit={submit} className="rounded-card border border-line bg-card p-5 shadow-soft space-y-4">
    <h2 className="text-xl">Referral programme</h2>
    {readOnly && <p role="status" className="text-sm text-muted-foreground">You have view-only access. Your admin can grant management access in Team permissions.</p>}
    <fieldset disabled={readOnly || mutation.isPending} className="space-y-4" aria-label="Referral programme settings">
    <label className="flex items-center gap-2"><input type="checkbox" {...form.register('enabled')} /> Enable new referrals</label>
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <label className="text-sm">Currency<select {...form.register('currency')} className="mt-2 block w-full rounded-xl border border-line bg-cream p-3">{['INR', 'USD', 'GBP', 'EUR', 'AUD', 'CAD'].map((c) => <option key={c}>{c}</option>)}</select></label>
      {[['referrer', 'Referrer credit'], ['friend', 'New client credit'], ['minimum', 'Minimum first payment']].map(([key, label]) => <label key={key} className="text-sm">{label}
        <Input className="mt-2" type="number" step="0.01" min={key === 'minimum' ? '0.01' : '0'} {...form.register(key)} />
        {form.formState.errors[key] && <span className="text-red-700" role="alert">{form.formState.errors[key].message}</span>}
      </label>)}
    </div>
    </fieldset>
    <p className="text-sm text-muted-foreground">After a qualifying first payment is recorded, rewards are added automatically to both clients' balances. No approval or manual crediting needed. Changes apply to new referrals.</p>
    <p className="text-xs text-muted-foreground">Programme settings apply to this clinic. Dietitians see reward balances and referral history for their assigned clients.</p>
    {!readOnly && <Button disabled={mutation.isPending} type="submit">Save programme</Button>}
  </form>;
}
