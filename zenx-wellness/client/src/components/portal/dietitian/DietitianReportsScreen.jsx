import { useEffect, useState } from 'react';
import { FileText } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { CarePageHero } from '@/components/portal/shared/CarePageHero';
import { ReportReviewToolbar } from './ReportReviewToolbar';
import { EmptyState } from '@/components/portal/shared/EmptyState';
import { useReports } from '@/hooks/useReports';
import { useClients } from '@/hooks/useClients';
import { DietitianReportCard } from './DietitianReportCard';
import { usePagination } from '@/hooks/usePagination';
import { PaginationControls } from '@/components/portal/shared/PaginationControls';


export function DietitianReportsScreen() {
  const clientsQuery = useClients();
  const [clientId, setClientId] = useState('');
  const [filter, setFilter] = useState('All');

  const clients = clientsQuery.data ?? [];
  const selectedClient = clients.find((c) => c._id === clientId);

  // Never show every client's reports mixed together — default to the first client as soon as
  // the list loads, so there's always exactly one client selected.
  useEffect(() => {
    if (!clientId && clients.length > 0) setClientId(clients[0]._id);
  }, [clientId, clients]);

  const { data, isLoading, isError, refetch } = useReports(clientId || null);

  const visible = (data ?? []).filter((r) => filter === 'All' || r.status === filter.toLowerCase());
  const pagination = usePagination(visible, { pageSize: 12, resetKey: `${clientId}:${filter}` });

  return (
    <div className="portal-page portal-collection-page staff-records-page">
      <CarePageHero eyebrow="RECORDS & REVIEWS" title="A clearer picture of their health." description="Review client documents, leave helpful feedback and keep track of what needs attention." icon={FileText} />

      {clientsQuery.isLoading ? (
        <Skeleton className="mb-6 h-16 w-full" />
      ) : clients.length === 0 ? (
        <EmptyState title="No clients yet" description="Once you have a client assigned, their reports will show up here." />
      ) : (
        <>
          <ReportReviewToolbar clients={clients} clientId={clientId} onClientChange={setClientId} filter={filter} onFilterChange={setFilter} reports={data ?? []} loading={isLoading} error={isError} />
          <div className="care-section-heading"><div><h2>{selectedClient?.name ?? 'Client'}: documents</h2><p>Open a document to view it, then add your feedback below.</p></div></div>

          {isLoading ? (
            <div className="grid gap-3">
              <Skeleton className="h-32 w-full" />
              <Skeleton className="h-32 w-full" />
            </div>
          ) : isError ? (
            <EmptyState
              title="Couldn't load reports"
              description="Something went wrong on our end."
              action={
                <button type="button" onClick={() => refetch()} className="text-sm font-semibold text-coral hover:underline">
                  Try again
                </button>
              }
            />
          ) : visible.length === 0 ? (
            <EmptyState icon={FileText} title={filter === 'All' ? 'No documents yet' : `No ${filter.toLowerCase()} records`} description="Documents uploaded by this client will appear here. Try another status or select a different client." />
          ) : (
            <div className="record-review-list">
              {pagination.pageItems.map((report) => (
                <DietitianReportCard key={report._id} report={report} />
              ))}
            </div>
          )}
          <PaginationControls {...pagination} onPageChange={pagination.setPage} itemLabel="reports" />
        </>
      )}
    </div>
  );
}
