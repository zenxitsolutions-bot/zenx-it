import { PaymentMethodPicker } from './PaymentMethodPicker';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { money } from '@/lib/billing';
import { PaymentQrCard } from './PaymentQrCard';

export function DemoPaymentPreview({ amountMinor, currency, setup }) {

  const [method, setMethod] = useState('');
  const [complete, setComplete] = useState(false);
  return <section className={`grid gap-5 ${method === 'UPI' ? 'lg:grid-cols-2' : ''}`} aria-label="Demo payment preview">
    {method === 'UPI' && <PaymentQrCard setup={setup} amountMinor={amountMinor} currency={currency} demo />}
    <div className="space-y-4 rounded-2xl border border-line bg-card p-5">
    <div><h3 className="font-semibold">Demo checkout · {money(amountMinor, currency)}</h3><p className="mt-1 text-sm text-muted-foreground">Preview only. No money is sent, no payment app opens and your account balance stays unchanged.</p></div>
    <PaymentMethodPicker value={method} onChange={(value) => { setMethod(value); setComplete(false); }} options={[{ value: 'UPI', label: 'UPI QR', description: 'Scan and pay' }, { value: 'Card', label: 'Card', description: 'Credit or debit' }, { value: 'Netbanking', label: 'Netbanking', description: 'Your bank' }]} />
    {method && <div className="rounded-xl bg-mist p-4 text-sm">
      {method === 'UPI' && <p>Demo receiver: ZenX Demo Clinic<br />Dummy UPI ID: demo@upi.invalid<br />In a real setup, clients can scan the QR or open Google Pay / PhonePe. This dummy ID cannot be used to pay.</p>}
      {method === 'Card' && <p>Demo card: •••• 4242<br />Real card details are entered only in the provider’s secure checkout. Do not enter real card details here.</p>}
      {method === 'Netbanking' && <p>Choose a supported bank in secure gateway checkout, then authenticate on the bank’s page. A verified live payment is recorded automatically. This demo only previews the flow and does not redirect to a bank.</p>}
    </div>}
    {method && <Button onClick={() => setComplete(true)}>Pay (demo)</Button>}
    {complete && <p role="status" className="rounded-xl border border-line p-3 text-sm">Demo successful: {method}, {money(amountMinor, currency)}. Nothing was charged or recorded. You can choose another method and try again.</p>}
    </div>
  </section>;
}
