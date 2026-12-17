import { Button } from '@/components/ui/button';
import { money } from '@/lib/billing';
import { useGatewayRequest } from '@/hooks/useGatewayRequest';

export function GatewayPaymentRequest({ kind, amountMinor, currency }) {

  const { request, busy, error, generate, status } = useGatewayRequest(amountMinor);
  const done = ['paid', 'test_paid', 'review', 'expired'].includes(status.data?.status);
  return <section className="space-y-4 rounded-2xl border border-line bg-card p-5">
    <h3 className="font-semibold">{kind === 'qr' ? 'Pay using UPI QR' : 'Secure payment link'}</h3>
    <p className="text-sm text-muted-foreground">{money(amountMinor, currency)} · Payment confirmation is checked automatically.</p>
    {!request && <Button disabled={busy} onClick={() => generate(kind)}>{busy ? 'Generating…' : kind === 'qr' ? 'Generate UPI QR' : 'Generate payment link'}</Button>}
    {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    {request && <>
      {request.mode === 'test' && <p className="text-sm font-medium">Test mode · no real money collected; your bill will not change.</p>}
      {!done && (kind === 'qr' ? <img src={request.url} alt="Gateway-generated UPI QR for the selected amount" width="264" height="264" className="h-auto w-full max-w-[264px] rounded-xl bg-white" />
        : <a href={request.url} target="_blank" rel="noopener noreferrer" className="inline-block rounded-xl bg-brand px-5 py-3 font-medium text-white">Pay {money(amountMinor, currency)}</a>)}
      <p role="status" className="text-sm">{status.data?.status === 'paid' ? 'Payment confirmed. Your balance has been updated.' : status.data?.status === 'test_paid' ? 'Test payment confirmed. Your actual bill is unchanged.' : status.data?.status === 'review' ? 'Payment received; your care team needs to review the changed bill. Do not pay again.' : status.data?.status === 'expired' ? 'This payment request has expired. Generate a new one only if no money was debited.' : 'Waiting for gateway confirmation. Please do not pay again if money was debited.'}</p>
      {status.data?.status === 'expired' && <Button disabled={busy} onClick={() => generate(kind)}>Generate new request</Button>}
      {!done && <><p className="text-xs text-muted-foreground">Valid until {new Date(request.expiresAt * 1000).toLocaleTimeString()}. Keep this page open or return after paying.</p><Button variant="outline" disabled={status.isFetching} onClick={() => status.refetch()}>{("Refresh payment status")}</Button></>}
      {status.isError && <p role="alert" className="text-sm text-muted-foreground">Confirmation is temporarily unavailable. Refresh shortly; do not pay again.</p>}
    </>}
  </section>;
}
