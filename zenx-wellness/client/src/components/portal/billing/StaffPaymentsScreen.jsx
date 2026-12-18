import { Search } from 'lucide-react';
import { PaymentOverviewCards } from './PaymentOverviewCards';
import { useMemo, useState } from 'react';
import { useBillingOverview } from '@/hooks/useBilling';
import { ClientBillingPanel } from './ClientBillingPanel';
import { PaymentRows } from './PaymentRows';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { DateRangeFilter } from '../shared/DateRangeFilter';

export function StaffPaymentsScreen() {
  const [range,setRange] = useState({from:'',to:''});
  const { data, isLoading, isError, refetch } = useBillingOverview({from:range.from || undefined,to:range.to || undefined});
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(null);
  const clients = useMemo(() => (data?.clients ?? []).filter((c) => c.name.toLowerCase().includes(search.trim().toLowerCase())), [data, search]);
  const pastDue = clients.filter((c) => c.pastDue).sort((a,b) => a.dueDate.localeCompare(b.dueDate));
  const upcoming = clients.filter((c) => c.configured && c.remainingMinor > 0 && c.dueDate && !c.pastDue).sort((a,b) => a.dueDate.localeCompare(b.dueDate));
  const history = (data?.history ?? []).filter((p) => p.name.toLowerCase().includes(search.trim().toLowerCase()));
  const collectionTotals = (data?.collectionTotals ?? []).filter((p) => p.name.toLowerCase().includes(search.trim().toLowerCase()));
  const selectedClient = data?.clients.find((c) => c.id === selected) ?? data?.history.find((receipt) => receipt.clientId === selected);
  return <div className="portal-page staff-payments-page space-y-5">
    <div className="portal-page-heading flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-3xl text-forest">Payments</h1><p className="text-sm text-muted-foreground">Client balances, due payments and payment history.</p></div><Button variant="outline" onClick={() => refetch()}>Refresh</Button></div>
    <DateRangeFilter value={range} onChange={setRange} description="Receipts and collected totals use payment dates. Current pending balances use due dates. Both endpoints are included; clear dates to include clients without a due date." />
    {isLoading ? <p>Loading payments...</p> : isError ? <p role="alert">Could not load payments. Please try Refresh.</p> : <>
      <PaymentOverviewCards clients={clients} collections={collectionTotals} ranged={Boolean(range.from || range.to)} />
      <div className="payment-search"><Search className="size-4" aria-hidden="true" /><Input aria-label="Search payments by client name" placeholder="Search by client name" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
      <Tabs defaultValue="all">
        <TabsList className="h-auto flex-wrap"><TabsTrigger value="past-due">Past due ({pastDue.length})</TabsTrigger><TabsTrigger value="upcoming">Upcoming ({upcoming.length})</TabsTrigger><TabsTrigger value="history">Payment history</TabsTrigger><TabsTrigger value="all">All clients ({clients.length})</TabsTrigger></TabsList>
        <TabsContent value="past-due"><p className="mb-3 text-sm text-muted-foreground">Unpaid balances after the due date. Access can remain active during grace days or a manual override.</p><PaymentRows rows={pastDue} onSelect={setSelected} empty="No past-due payments." /></TabsContent>
        <TabsContent value="upcoming"><p className="mb-3 text-sm text-muted-foreground">Unpaid balances due today or later, with the nearest dates first.</p><PaymentRows rows={upcoming} onSelect={setSelected} empty="No upcoming payments. Set a due date in a client's payment details." /></TabsContent>
        <TabsContent value="history"><p className="mb-3 text-sm text-muted-foreground">Most recent {data?.historyLimit ?? 500} receipts{range.from || range.to ? ' within the selected dates' : ''}. Collected totals include all matching receipts. Open a client to see their full history.</p><PaymentRows rows={history} history onSelect={setSelected} empty="No payments recorded in this range." /></TabsContent>
        <TabsContent value="all"><PaymentRows rows={clients} onSelect={setSelected} empty="No matching clients." /></TabsContent>
      </Tabs>
      <p className="text-xs text-muted-foreground">Set a due date to track upcoming and past-due payments. Open a client to view receipts, record a payment or manage access.</p>
      <Dialog open={Boolean(selectedClient)} onOpenChange={(open) => { if (!open) setSelected(null); }}>
        <DialogContent className="billing-workspace-dialog sm:max-w-6xl"><DialogHeader className="billing-workspace-header"><DialogTitle>{selectedClient?.name}</DialogTitle><DialogDescription>Manage payments, fee details and account access.</DialogDescription></DialogHeader><div className="billing-workspace-body">{selectedClient && <ClientBillingPanel key={selected} clientId={selected} />}</div></DialogContent>
      </Dialog>
    </>}
  </div>;
}
