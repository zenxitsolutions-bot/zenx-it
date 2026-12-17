
export function StaffPaymentMethods({ data }) {
  const defaults = data.companyPaymentDefaults;

  return <section className="space-y-3 rounded-xl border border-line p-4">
    <h3 className="font-semibold">Payment options</h3>
    <div className="flex flex-wrap gap-2 text-sm">
      {defaults?.razorpay && <span className="rounded-lg bg-sage/30 px-3 py-2">Razorpay · {defaults.mode === 'test' ? 'Test mode' : 'Automatic confirmation'}</span>}
      <span className="rounded-lg bg-mist px-3 py-2">Manual payment records</span>
    </div>
    <p className="text-xs text-muted-foreground">Company methods are managed in ZenX Admin and appear in the client’s My payments page. Gateway-generated UPI QR, payment links, card and netbanking payments are verified and recorded automatically. Manual records require payment permission.</p>
  </section>;
}
