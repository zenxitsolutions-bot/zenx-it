import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ClipboardList } from 'lucide-react';
import { MembershipPlanCard } from './MembershipPlanCard';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/portal/shared/EmptyState';
import { useProgramPlans } from '@/hooks/useProgramPlans';
import { ProgramPlanFormDialog } from './ProgramPlanFormDialog';
import { useAuth } from '@/hooks/useAuth';
import { hasPermission } from '@/lib/permissions';

export function ProgramPlansScreen() {
  const { user } = useAuth();
  const canManage = hasPermission(user, 'program_plans.manage');
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [searchParams, setSearchParams] = useSearchParams();

  useEffect(() => {
    if (!canManage || searchParams.get('create') !== '1') return;
    setCreateOpen(true);
    const next = new URLSearchParams(searchParams);
    next.delete('create');
    setSearchParams(next, { replace: true });
  }, [canManage, searchParams, setSearchParams]);

  const { data, isLoading, isError, refetch } = useProgramPlans();

  return (
    <div className="portal-page portal-collection-page">
      <div className="portal-page-heading mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-muted-foreground">Available to every dietitian, for their clients</p>
          <h1 className="mt-1 text-3xl text-forest">Membership plans</h1>
          <p className="mt-1 text-muted-foreground">Create and manage the plans clients can be enrolled in.</p>
        </div>
        {canManage && <Button onClick={() => setCreateOpen(true)} className="rounded-full bg-coral text-white hover:bg-coral/90">
          + Create plan
        </Button>}
      </div>

      {isLoading ? (
        <div className="grid gap-2">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : isError ? (
        <EmptyState
          title="Couldn't load plans"
          description="Something went wrong on our end."
          action={
            <button type="button" onClick={() => refetch()} className="text-sm font-semibold text-coral hover:underline">
              Try again
            </button>
          }
        />
      ) : !data?.length ? (
        <EmptyState icon={ClipboardList} title="No plans yet" description="Create the first plan clients can be enrolled in." />
      ) : (
        <div className="membership-plan-grid">
          {data.map((plan) => <MembershipPlanCard key={plan._id} plan={plan} canManage={canManage} onEdit={() => setEditing(plan)} />)}
        </div>
      )}

      <ProgramPlanFormDialog open={createOpen} onOpenChange={setCreateOpen} />
      {editing && (
        <ProgramPlanFormDialog open={Boolean(editing)} onOpenChange={(open) => !open && setEditing(null)} plan={editing} />
      )}
    </div>
  );
}
