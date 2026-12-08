import { useBilling } from '@/hooks/useBilling';
import { BillingSummary } from './BillingSummary';
import { Button } from '@/components/ui/button';
export function ClientPaymentsScreen() {
  const { data, isLoading, isError, refetch } = useBilling();
  return <div className="mx-auto max-w-4xl space-y-5 p-6 md:p-9"><h1 className="text-3xl text-forest">My payments</h1>
    {isLoading ? <p>Loading payments...</p> : isError ? <p>Could not load payments. <Button onClick={() => refetch()}>Try again</Button></p> : <BillingSummary data={data} />}
    <Button variant="outline" onClick={() => refetch()}>Refresh payment status</Button>
  </div>;
}
