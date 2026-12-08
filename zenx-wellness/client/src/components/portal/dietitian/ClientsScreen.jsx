import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Users } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/portal/shared/EmptyState';
import { UserAvatar } from '@/components/portal/shared/UserAvatar';
import { useAuth } from '@/hooks/useAuth';
import { useClients } from '@/hooks/useClients';
import { usePagination } from '@/hooks/usePagination';
import { PaginationControls } from '@/components/portal/shared/PaginationControls';
import { Button } from '@/components/ui/button';
import { hasPermission } from '@/lib/permissions';
import { UserFormDialog } from '@/components/portal/admin/UserFormDialog';

export function ClientsScreen() {
  const { user } = useAuth();
  const isAdmin = user.role === 'admin';
  const { data, isLoading, isError, refetch } = useClients();
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const navigate = useNavigate();

  const visible = (data ?? []).filter((c) => c.name.toLowerCase().includes(search.toLowerCase()));
  const pagination = usePagination(visible, { pageSize: 20, resetKey: search });

  return (
    <div className="portal-page portal-collection-page">
      <div className="portal-page-heading mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-muted-foreground">
            {data ? `${data.length} ${data.length === 1 ? 'person' : 'people'}${isAdmin ? ' across the business' : ' in your care'}` : ''}
          </p>
          <h1 className="mt-1 text-3xl text-forest">{isAdmin ? 'All clients' : 'Your clients'}</h1>
          <p className="mt-1 text-muted-foreground">
            {isAdmin ? 'Every client on the platform, across every dietitian.' : "Stay close to the progress that matters."}
          </p>
        </div>
        {hasPermission(user, 'clients.create') && <Button onClick={() => setCreateOpen(true)}>Add client</Button>}
      </div>

      <div className="portal-toolbar"><Input aria-label="Search clients" placeholder="Search clients…" value={search} onChange={(e) => setSearch(e.target.value)} /><span className="text-sm text-muted-foreground">{visible.length} clients</span></div>

      {isLoading ? (
        <div className="grid gap-2">
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
        </div>
      ) : isError ? (
        <EmptyState
          title="Couldn't load your clients"
          description="Something went wrong on our end."
          action={
            <button type="button" onClick={() => refetch()} className="text-sm font-semibold text-coral hover:underline">
              Try again
            </button>
          }
        />
      ) : visible.length === 0 ? (
        <EmptyState
          icon={Users}
          title={data?.length ? 'No clients match' : 'No clients yet'}
          description={
            data?.length
              ? 'Try a different search.'
              : isAdmin
                ? 'Clients will show up here once added, via Manage users or self-registration.'
                : 'Clients assigned to you will show up here.'
          }
        />
      ) : (
        <div className="portal-collection portal-collection-clients">
          {pagination.pageItems.map((client) => (
            <button
              key={client._id}
              type="button"
              onClick={() => navigate(`/${user.companySlug}/app/clients/${client._id}`)}
              className="flex min-w-0 items-center gap-3 rounded-card border border-line bg-white p-5 text-left shadow-soft transition-shadow hover:shadow-md"
            >
              <UserAvatar userId={client._id ?? null} name={client.name} className="size-9 text-forest" />
              <div className="min-w-0 flex-1">
                <strong className="block truncate text-forest">{client.name}</strong>
                <span className="block truncate text-xs text-muted-foreground">{client.email}</span>
              </div>
            </button>
          ))}
        </div>
      )}

      <PaginationControls {...pagination} onPageChange={pagination.setPage} itemLabel="clients" />
      {createOpen && hasPermission(user, 'clients.create') && <UserFormDialog open onOpenChange={setCreateOpen} initialRole="client" />}
    </div>
  );
}
