import { Input } from '@/components/ui/input';
import { money } from '@/lib/billing';

export function PaymentRewardsFields({ data, form, state }) {
  return <section className="rounded-xl border border-line bg-sage/20 p-4 space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2"><label className="flex items-center gap-2 font-semibold"><input type="checkbox" checked={state.useRewards} disabled={state.limit <= 0} onChange={(e) => state.toggle(e.target.checked)} />Use rewards</label><span className="text-sm">{money(state.available, data.currency)} available</span></div>
    {state.available === 0 && <p className="text-sm text-muted-foreground">This client has no available rewards in {data.currency} yet.</p>}
    {state.useRewards && <label className="block text-sm">Rewards to use<Input className="mt-1" inputMode="decimal" {...form.register('rewards')} /><span className="text-xs text-muted-foreground">Maximum {money(state.limit, data.currency)}. Enter only actual UPI/card/bank money in Amount paid below.</span></label>}
    {state.useRewards && <div className="grid gap-2 text-sm sm:grid-cols-3"><p>Money received<strong className="block">{money(state.cashMinor, data.currency)}</strong></p><p>Rewards used<strong className="block">{money(state.rewardsMinor, data.currency)}</strong></p><p>Still due<strong className="block">{money(state.remainingMinor, data.currency)}</strong></p></div>}
    {state.invalid && <p className="text-sm text-red-700" role="alert">Rewards cannot exceed the available balance, and rewards plus money cannot exceed the amount due.</p>}
  </section>;
}
