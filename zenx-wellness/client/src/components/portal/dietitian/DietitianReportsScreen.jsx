import { useEffect, useState } from 'react';
import { FileText, Users } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { CarePageHero } from '@/components/portal/shared/CarePageHero';
import { EmptyState } from '@/components/portal/shared/EmptyState';
import { useClients } from '@/hooks/useClients';
import { ClientReportsWorkspace } from './ClientReportsWorkspace';

export function DietitianReportsScreen() {
  const clientsQuery = useClients();
  const [clientId, setClientId] = useState('');
  const clients = clientsQuery.data ?? [];
  useEffect(() => {
    if (clientsQuery.data && !clientsQuery.data.some((client) => client._id === clientId)) setClientId(clientsQuery.data[0]?._id ?? '');
  }, [clientId, clientsQuery.data]);
  const selectedClient = clients.find((client) => client._id === clientId);
  return <div className="portal-page portal-collection-page staff-records-page staff-report-workspace-page">
    <CarePageHero eyebrow="RECORDS & REVIEWS" title="Client reports & feedback" description="Review uploaded documents and keep each conversation connected to the right report." icon={FileText} />
    {clientsQuery.isLoading ? <Skeleton className="h-72 w-full" /> : clientsQuery.isError ? <EmptyState title="Couldn't load clients" description="Try loading the client list again." action={<button type="button" className="text-sm font-semibold text-brand" onClick={() => clientsQuery.refetch()}>Try again</button>} /> : !clients.length ? <EmptyState icon={Users} title="No clients yet" description="Reports become available when a client is assigned and uploads a document." /> : <>
      <section className="report-client-context" aria-label="Select report client"><div><span className="report-library-icon"><Users size={20} aria-hidden="true" /></span><div><h2>{selectedClient?.name ?? 'Client documents'}</h2><p>Documents and feedback for this client only</p></div></div>
        <div><label htmlFor="report-review-client">Choose a client</label><Select value={clientId} onValueChange={setClientId}><SelectTrigger id="report-review-client" className="w-full"><SelectValue placeholder="Select a client" /></SelectTrigger><SelectContent>{clients.map((client) => <SelectItem key={client._id} value={client._id}>{client.name}</SelectItem>)}</SelectContent></Select></div>
      </section>
      {clientId && <ClientReportsWorkspace key={clientId} clientId={clientId} />}
    </>}
  </div>;
}
