import { money } from '@/lib/billing';

export function PaymentAmountSelector({ data, state }) {

  return <fieldset className="space-y-3">
    <legend className="mb-3 text-sm font-semibold">{("How much would you like to pay?")}</legend>
    <div className="grid gap-3 sm:grid-cols-2">
      {[['due', 'Pay amount due', money(data.remainingMinor, data.currency)], ['other', 'Other amount', 'Make a partial payment']].map(([value, title, hint]) => <label key={value} className={`flex cursor-pointer items-center gap-3 rounded-2xl border p-4 ${state.choice === value ? 'border-brand bg-sage/30' : 'border-line bg-card'}`}>
        <input type="radio" name="payment-amount" value={value} checked={state.choice === value} onChange={() => state.setChoice(value)} className="accent-brand" />
        <span><span className="block text-sm font-semibold">{(title)}</span><span className="text-sm text-muted-foreground">{(hint)}</span></span>
      </label>)}
    </div>
    {state.choice === 'other' && <label className="block text-sm font-medium">Amount ({data.currency})<input inputMode="decimal" placeholder="Enter amount" value={state.custom} onChange={(e) => state.setCustom(e.target.value)} aria-invalid={!state.valid} aria-describedby="payment-amount-error" className="mt-2 h-12 w-full rounded-xl border border-line bg-card px-4" /></label>}
    {state.error && <p id="payment-amount-error" role="alert" className="text-sm text-red-600">{state.error}</p>}
  </fieldset>;
}
