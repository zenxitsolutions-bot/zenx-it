import { useBilling } from '@/hooks/useBilling';
import { BillingSummary } from './BillingSummary';
import { Button } from '@/components/ui/button';
import { ScreenHeader } from '@/components/portal/shared/ScreenHeader';
export function ClientPaymentsScreen() {
  const { data, isLoading, isError, refetch } = useBilling();
  return <div className="portal-page space-y-5"><ScreenHeader eyebrow="Your membership" title="My payments" description="Your balance, due date and payment history in one place." />
    {isLoading ? <p>Loading payments...</p> : isError ? <p>Could not load payments. <Button onClick={() => refetch()}>Try again</Button></p> : <BillingSummary data={data} />}
    <Button variant="outline" onClick={() => refetch()}>Refresh payment status</Button>
  </div>;
}
