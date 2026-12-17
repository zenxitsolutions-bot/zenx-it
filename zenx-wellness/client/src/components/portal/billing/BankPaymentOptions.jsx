import { Button } from '@/components/ui/button';

export function BankPaymentOptions({ setup, busy, amountMinor, pay }) {

  return <div className="space-y-3">
    <section className="flex flex-col gap-3 rounded-2xl border border-line bg-card p-4">
      <h3 className="font-semibold">{("Netbanking")}</h3>
      <p className="flex-1 text-sm text-muted-foreground">Choose your bank in secure checkout, then sign in on your bank’s page. Verified live payments update automatically.</p>
      <Button variant="outline" disabled={!setup?.razorpay || busy} onClick={() => pay(amountMinor, 'netbanking')}>{busy ? 'Opening checkout...' : setup?.mode === 'test' ? 'Pay (test)' : 'Pay'}</Button>
      {!setup?.razorpay && <p className="text-xs text-muted-foreground">Your company must enable a payment gateway to offer netbanking.</p>}
    </section>
  </div>;
}
