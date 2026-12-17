import { money } from '@/lib/billing';

export function PaymentQrCard({ setup, amountMinor, currency, demo = false }) {
  return <div className="flex flex-col items-center gap-3 rounded-2xl border border-line bg-card p-5 text-center">
    <span className="rounded-full bg-sage/30 px-3 py-1 text-xs font-medium text-brand">{demo ? 'DEMO QR · No money transferred' : 'UPI · Scan & pay'}</span>
    <h3 className="text-sm font-semibold">{demo ? 'Demo payment QR' : 'Scan with any UPI app'}</h3>
    <div className="w-full max-w-[264px] rounded-2xl border border-line bg-white p-3"><img src={setup.qr} alt={demo ? 'Demo QR encoding a preview amount, not a payment' : 'UPI payment QR for selected amount'} width="240" height="240" className="aspect-square h-auto w-full" /></div>
    <strong className="text-3xl tracking-tight">{money(amountMinor, currency)}</strong>
    <p className="text-sm font-medium">{setup.receiverName}</p>
    {!demo && <p className="break-all text-xs text-muted-foreground">{setup.upiId}</p>}
    <p className="max-w-xs text-xs text-muted-foreground">{demo ? 'Scanning shows demo text and the selected amount. This QR cannot send money.' : 'Check the receiver and amount in your UPI app before confirming.'}</p>
  </div>;
}
