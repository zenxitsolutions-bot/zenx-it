import { useState } from 'react';
import { ArrowRight, LockKeyhole, ChevronUp } from 'lucide-react';
import { usePaymentAmount } from '@/hooks/usePaymentAmount';
import { usePaymentCheckout } from '@/hooks/usePaymentCheckout';
import { Button } from '@/components/ui/button';
import { money } from '@/lib/billing';
import { PaymentAmountSelector } from './PaymentAmountSelector';
import { PaymentMethodPicker } from './PaymentMethodPicker';
import { GatewayPaymentRequest } from './GatewayPaymentRequest';
import { BankPaymentOptions } from './BankPaymentOptions';
import { DemoPaymentPreview } from './DemoPaymentPreview';

export function CompanyPaymentOptions({ data }) {
  const { pay, busy, message } = usePaymentCheckout();
  const [expanded, setExpanded] = useState(false);
  const [method, setMethod] = useState('');
  const amount = usePaymentAmount(data, expanded);
  const setup = amount.options.data === undefined ? data.companyPayments : amount.options.data;
  const review = data.onlinePayments?.some((p) => p.status === 'review');
  const available = Boolean(setup?.razorpay || setup?.mode === 'demo');
  const options = [
    ...(data.currency === 'INR' ? [{ value: 'upi', label: 'UPI QR', description: 'Scan with your UPI app' }] : []),
    { value: 'card', label: 'Card', description: 'Credit or debit card' },
    { value: 'netbanking', label: 'Netbanking', description: 'Pay through your bank' },
    { value: 'link', label: 'Payment link', description: 'Open secure checkout' },
  ];
  return <div className="space-y-4">
    {review && <p role="alert" className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm">A payment was received and needs review because your bill changed. Contact your care team before paying again.</p>}
    {data.remainingMinor > 0 && !review && <>
      <div className="payment-callout">
        <div><strong>Ready when you are.</strong><p>{available ? 'Choose an amount and a convenient way to pay.' : 'Your care team has not enabled online payments yet. Contact them for help.'}</p></div>
        <Button disabled={!available} aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>{expanded ? 'Close payment' : 'Pay now'}{expanded ? <ChevronUp className="size-4" /> : <ArrowRight className="size-4" />}</Button>
      </div>
      {expanded && available && <section className="payment-checkout" aria-label="Make a payment">
        <div className="payment-checkout-heading"><div><span className="section-kicker">YOUR PAYMENT</span><h2>Make it simple. Pay your way.</h2></div><span className="payment-secure-label"><LockKeyhole className="size-3.5" aria-hidden="true" />{setup?.mode === 'demo' ? 'Demo preview' : 'Secure checkout'}</span></div>
        <PaymentAmountSelector data={data} state={amount} />
        {amount.valid && amount.options.isFetching && <p role="status" className="text-sm text-muted-foreground">Updating payment details…</p>}
        {amount.options.isError && <p role="alert" className="text-sm text-red-600">{amount.options.error.response?.data?.error || 'Could not load payment details.'}</p>}
        {amount.valid && !amount.options.isFetching && !amount.options.isError && <>
          {setup?.mode === 'demo' ? <DemoPaymentPreview key={amount.amountMinor} amountMinor={amount.amountMinor} currency={data.currency} setup={setup} /> : <>
            <PaymentMethodPicker value={method} onChange={setMethod} options={options} />
            {method && <div className="payment-selected-panel">
              <p className="payment-selected-amount">Selected amount <strong>{money(amount.amountMinor, data.currency)}</strong></p>
              {method === 'netbanking' && <BankPaymentOptions setup={setup} busy={busy} amountMinor={amount.amountMinor} pay={pay} />}
              {method === 'card' && <div className="space-y-3"><p className="text-sm text-muted-foreground">Enter your card details in secure checkout. Your balance updates after verification.</p><Button onClick={() => pay(amount.amountMinor, 'card')} disabled={busy}>{busy ? 'Opening checkout…' : setup?.mode === 'test' ? 'Pay (test)' : 'Pay'}</Button>{setup?.mode === 'test' && <p className="text-xs text-muted-foreground">Test mode · no real money collected.</p>}</div>}
              {method === 'link' && <GatewayPaymentRequest key={`link-${amount.amountMinor}`} kind="link" amountMinor={amount.amountMinor} currency={data.currency} />}
              {method === 'upi' && <GatewayPaymentRequest key={`qr-${amount.amountMinor}`} kind="qr" amountMinor={amount.amountMinor} currency={data.currency} />}
            </div>}
          </>}
        </>}
      </section>}
    </>}
    {message && <p role="status" aria-live="polite" className="rounded-xl border border-line bg-card p-4 text-sm">{message}</p>}
  </div>;
}
