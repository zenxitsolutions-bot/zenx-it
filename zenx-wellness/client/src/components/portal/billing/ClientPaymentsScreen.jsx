import { RefreshCw, ReceiptText } from 'lucide-react';
import { useBilling } from '@/hooks/useBilling';
import { BillingSummary } from './BillingSummary';
import { BillingPaymentHistory } from './BillingPaymentHistory';
import { Button } from '@/components/ui/button';
import { CarePageHero } from '@/components/portal/shared/CarePageHero';
import { RewardBalances } from '@/components/portal/referrals/RewardBalances';

export function ClientPaymentsScreen() {
  const { data, isLoading, isError, refetch, isFetching } = useBilling();
  return <div className="portal-page client-payments-page">
    <CarePageHero icon={ReceiptText} eyebrow="YOUR MEMBERSHIP" title="Your care. A clear balance." description="A clear view of your balance, payments and rewards." action={<Button variant="outline" disabled={isFetching} onClick={() => refetch()}><RefreshCw className={`size-4 ${isFetching ? 'animate-spin' : ''}`} />Refresh</Button>} />
    {isLoading ? <div role="status" className="payment-loading-card">Loading your payment details…</div> : isError ? <div role="alert" className="payment-loading-card">Could not load payments. <Button onClick={() => refetch()}>Try again</Button></div> : <div className="payment-workspace">
      <div className="min-w-0 space-y-5">
        <section className="payment-account-card"><div className="mb-5"><span className="section-kicker">ACCOUNT SUMMARY</span><h2>Your balance, made clear.</h2></div><BillingSummary data={data} hideHistory /></section>
        <section className="payment-history-card"><div className="mb-5 flex items-center gap-3"><span className="shortcut-icon"><ReceiptText className="size-5" aria-hidden="true" /></span><div><h2>Payment history</h2><p className="text-xs text-muted-foreground">Your recorded payments and reward use.</p></div></div><BillingPaymentHistory data={data} hideTitle /></section>
      </div>
      <aside className="payment-rewards-aside"><RewardBalances balances={data.rewardBalances} emptyCurrency={data.currency || 'INR'} /></aside>
    </div>}
  </div>;
}
