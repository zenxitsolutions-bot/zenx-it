import { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { UserDirectoryCard } from './UserDirectoryCard';
import { Search, X, UserPlus, Users } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/portal/shared/EmptyState';
import { useAuth } from '@/hooks/useAuth';
import { useUsers } from '@/hooks/useUsers';
import { useDietitians } from '@/hooks/useClients';
import { UserFormDialog } from './UserFormDialog';
import { UserEditDialog } from './UserEditDialog';
import { ResetUserPasswordDialog } from './ResetUserPasswordDialog';
import { usePagination } from '@/hooks/usePagination';
import { PaginationControls } from '@/components/portal/shared/PaginationControls';
import { hasPermission, creatableRoles, canResetAccount } from '@/lib/permissions';
import { ClientContactEditDialog } from '@/components/portal/dietitian/ClientContactEditDialog';

const ROLE_TABS = [
  { value: 'all', label: 'All' },
  { value: 'client', label: 'Clients' },
  { value: 'dietitian', label: 'Dietitians' },
  { value: 'admin', label: 'Admins' },
];


export function UsersScreen() {
  const [roleFilter, setRoleFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [resetting, setResetting] = useState(null);
  const navigate = useNavigate();
  const { companySlug } = useParams();
  const { user: viewer } = useAuth();
  const canCreate = creatableRoles(viewer).length > 0;
  const maySeeStaff = viewer.role === 'admin' && hasPermission(viewer, 'staff.view');
  const [searchParams, setSearchParams] = useSearchParams();

  useEffect(() => {
    if (!canCreate || searchParams.get('create') !== '1') return;
    setCreateOpen(true);
    const next = new URLSearchParams(searchParams);
    next.delete('create');
    setSearchParams(next, { replace: true });
  }, [canCreate, searchParams, setSearchParams]);

  const { data, isLoading, isError, refetch } = useUsers(!maySeeStaff ? { role: 'client' } : roleFilter === 'all' ? undefined : { role: roleFilter });
  const { data: dietitians } = useDietitians(viewer.role === 'admin');

  const visible = (data ?? []).filter((u) => u.name.toLowerCase().includes(search.toLowerCase()));
  const pagination = usePagination(visible, { pageSize: 20, resetKey: `${roleFilter}:${search}` });
  const dietitianName = (id) => dietitians?.find((d) => d._id === id)?.name;

  // Dietitians get their own richer page (spec §2026-round2-fixes item 2 — personal/contact
  // details, credentials, working hours, account status); client/admin edits stay in the dialog.
  function openProfile(user, { edit = false } = {}) {
    if (user.role === 'dietitian') {
      navigate(`/${companySlug}/app/users/dietitians/${user._id}${edit ? '?edit=1' : ''}`);
      return;
    }
    setEditing(user);
  }

  return (
    <div className="portal-page user-directory-page">
      <div className="portal-page-heading mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-muted-foreground">{data ? `${data.length} ${data.length === 1 ? 'account' : 'accounts'}` : ''}</p>
          <h1 className="mt-1 text-3xl text-forest">{maySeeStaff ? 'Manage users' : 'Manage clients'}</h1>
          <p className="mt-1 text-muted-foreground">{maySeeStaff ? 'Manage your clients and care team in one place.' : 'Keep client contact details organised and up to date.'}</p>
        </div>
        {canCreate && <Button onClick={() => setCreateOpen(true)} className="rounded-full bg-coral text-white hover:bg-coral/90">
          <UserPlus className="size-4" aria-hidden="true" />
          {maySeeStaff ? 'Add user' : 'Add client'}
        </Button>}
      </div>

      <div className="directory-toolbar">
        <div className="directory-role-filters" role="group" aria-label="Account type">
          {ROLE_TABS.filter((tab) => maySeeStaff || tab.value === 'client').map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => setRoleFilter(tab.value)}
              aria-pressed={!maySeeStaff || roleFilter === tab.value}
              className={`rounded-full px-3 py-1.5 text-sm font-semibold transition-colors ${
                roleFilter === tab.value ? 'bg-white text-forest shadow-soft' : 'text-forest/70 hover:text-forest'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <div className="directory-search"><Search size={18} aria-hidden="true" /><Input aria-label="Search users" placeholder="Search by name..." value={search} onChange={(e) => setSearch(e.target.value)} />{search && <button type="button" aria-label="Clear search" onClick={() => setSearch('')}><X size={16} aria-hidden="true" /></button>}</div>
      </div>

      {isLoading ? (
        <div className="grid gap-2">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : isError ? (
        <EmptyState
          title="Couldn't load users"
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
          title={data?.length ? 'No users match' : 'No users yet'}
          description={data?.length ? 'Try a different search.' : 'Add your first user to get started.'}
        />
      ) : (
        <section aria-label="Account directory"><div className="directory-results-heading"><h2>{maySeeStaff ? 'Your directory' : 'Your clients'}</h2><span>{visible.length} {visible.length === 1 ? 'account' : 'accounts'}{search ? ' found' : ''}</span></div><div className="user-directory-grid">
          {pagination.pageItems.map((u) => <UserDirectoryCard key={u._id} user={u} viewer={viewer} maySeeStaff={maySeeStaff} dietitianName={dietitianName(u.assignedDietitian)} onEdit={() => openProfile(u, { edit: true })} onView={() => openProfile(u)} onReset={() => setResetting(u)} />)}
        </div></section>
      )}

      <PaginationControls {...pagination} onPageChange={pagination.setPage} itemLabel="users" />

      {canCreate && createOpen && <UserFormDialog open={createOpen} onOpenChange={setCreateOpen} />}
      {editing && viewer.role === 'dietitian' && <ClientContactEditDialog open onOpenChange={(open) => !open && setEditing(null)} client={editing} />}
      {editing && viewer.role === 'admin' && (
        <UserEditDialog
          open={Boolean(editing)}
          onOpenChange={(open) => !open && setEditing(null)}
          user={editing}
          onResetPassword={canResetAccount(viewer, editing) ? () => {
            setResetting(editing);
            setEditing(null);
          } : undefined}
        />
      )}
      {resetting && (
        <ResetUserPasswordDialog
          open={Boolean(resetting)}
          onOpenChange={(open) => !open && setResetting(null)}
          user={resetting}
        />
      )}
    </div>
  );
}
