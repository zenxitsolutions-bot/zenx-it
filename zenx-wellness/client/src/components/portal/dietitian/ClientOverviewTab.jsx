import { DietitianMatchPreview } from '@/components/portal/admin/DietitianMatchPreview';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Skeleton } from '@/components/ui/skeleton';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useCurrentPlan } from '@/hooks/usePlans';
import { useDietitians } from '@/hooks/useClients';
import { useUpdateUser } from '@/hooks/useUsers';
import { useAuth } from '@/hooks/useAuth';
import { formatCalendarDate } from '@/lib/calendarDate';
import { formatDate } from '@/lib/format';
import { dietPreferenceLabel } from '@/lib/dietPreferences';
import { planEndDate } from '@/lib/planDurations';
import { ACCOUNT_STATUS_LABEL } from '@/lib/accountStatus';
import { ClientContactEditDialog } from './ClientContactEditDialog';
import { DownloadPlanPdfButton } from '@/components/portal/shared/DownloadPlanPdfButton';
import { hasPermission } from '@/lib/permissions';

// Spec §6 item 1: client information, plan, and plan duration — plus a quick pointer at the
// current weekly meal plan (full history of those lives in the Meal plans tab). Spec
// §2026-round2-fixes item 3: email/phone are editable here too — the same allowlisted
// {email, phone}-only path an admin's edit dialog uses, restricted server-side to a client
// actually assigned to the calling dietitian (see user.controller.js#updateUser).
export function ClientOverviewTab({ client }) {
  const { user } = useAuth();
  const planQuery = useCurrentPlan(hasPermission(user, 'diet_plans.view') ? client._id : null);
  const [editingContact, setEditingContact] = useState(false);
  const { companySlug } = useParams();
  const isAdmin = user?.role === 'admin' && hasPermission(user, 'clients.edit');
  const { data: dietitians } = useDietitians(isAdmin);
  const updateUser = useUpdateUser();
  const activeDietitians = (dietitians ?? []).filter((d) => !d.accountStatus || d.accountStatus === 'active');
  const currentDietitian = (dietitians ?? []).find((d) => d._id === client.assignedDietitian);
  const currentPlanParams = planQuery.plan
    ? new URLSearchParams({
        plan: planQuery.plan._id,
        client: client._id,
        week: planQuery.plan.week,
        weekEnd: planQuery.plan.weekEnd || planQuery.plan.week,
      })
    : null;

  function handleDietitianChange(value) {
    updateUser.mutate(
      { userId: client._id, assignedDietitian: value === 'none' ? null : value },
      {
        onSuccess: () => toast.success('Dietitian updated.'),
        onError: () => toast.error("We couldn't update the dietitian — please try again."),
      }
    );
  }

  return (
    <div className="profile-overview-grid grid gap-5 min-[700px]:grid-cols-2">
      <section className="rounded-card bg-white p-6 shadow-soft">
        <div className="flex items-center justify-between">
          <h2 className="text-xl">Client information</h2>
          {hasPermission(user, 'clients.edit') && <button type="button" onClick={() => setEditingContact(true)} className="text-sm font-semibold text-forest hover:underline">
            Edit
          </button>}
        </div>
        <dl className="mt-4 grid gap-3 text-sm">
          {typeof client.email === 'string' && <div className="flex justify-between gap-4">
            <dt className="text-muted-foreground">Email</dt>
            <dd className="text-forest">{client.email}</dd>
          </div>}
          {Object.hasOwn(client, 'phone') && <div className="flex justify-between gap-4">
            <dt className="text-muted-foreground">Phone</dt>
            <dd className="text-forest">{client.phone || '—'}</dd>
          </div>}
          <div className="flex justify-between gap-4">
            <dt className="text-muted-foreground">Account</dt>
            <dd className="text-forest">{ACCOUNT_STATUS_LABEL[client.accountStatus ?? 'active']}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-muted-foreground">Client since</dt>
            <dd className="text-forest">{formatDate(client.createdAt)}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-muted-foreground">Diet preference</dt>
            <dd className="text-forest">{dietPreferenceLabel(client.dietPreference)}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-muted-foreground">Allergies</dt>
            <dd className="text-right text-forest">{client.allergies || '—'}</dd>
          </div>
          <div className="flex items-center justify-between gap-4">
            <dt className="text-muted-foreground">Dietitian</dt>
            <dd className="text-forest">
              {isAdmin ? (
                <Select
                  value={client.assignedDietitian ?? 'none'}
                  onValueChange={handleDietitianChange}
                  disabled={updateUser.isPending}
                >
                  <SelectTrigger className="w-48">
                    <SelectValue placeholder="Unassigned" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Unassigned</SelectItem>
                    {activeDietitians.map((d) => (
                      <SelectItem key={d._id} value={d._id}>
                        {d.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                currentDietitian?.name || user?.name || '—'
              )}
            </dd>
          </div>
        </dl>
          {isAdmin && <DietitianMatchPreview dietitians={dietitians ?? []} value={client.assignedDietitian} />}

      </section>

      <section className="rounded-card bg-white p-6 shadow-soft">
        <h2 className="text-xl">Membership plan</h2>
        <div className="mt-4 rounded-xl bg-cream p-3">
          <strong className="block text-sm text-forest">{client.programPlan?.name ?? 'No plan assigned'}</strong>
          {client.planDuration && (
            <span className="text-xs text-muted-foreground">
              {client.planDuration}
              {client.planStartedOn && planEndDate(client.planStartedOn, client.planDuration)
                ? ` · ${formatCalendarDate(client.planStartedOn, { day: 'numeric', month: 'short', year: 'numeric' })} – ${formatCalendarDate(planEndDate(client.planStartedOn, client.planDuration), { day: 'numeric', month: 'short', year: 'numeric' })}`
                : ''}
            </span>
          )}
        </div>
      </section>

      {hasPermission(user, 'diet_plans.view') && <section className="rounded-card bg-white p-6 shadow-soft min-[700px]:col-span-2">
        <h2 className="text-xl">Current weekly meal plan</h2>
        {planQuery.isLoading ? (
          <Skeleton className="mt-4 h-14 w-full" />
        ) : planQuery.plan ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-cream p-3">
            <div>
              <Link
                to={`/${companySlug}/app/plan?${currentPlanParams.toString()}`}
                className="block text-sm font-semibold text-forest hover:underline"
              >
                {planQuery.plan.title}
              </Link>
              <span className="text-xs text-muted-foreground">
                Week of {formatCalendarDate(planQuery.plan.week, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} · {planQuery.plan.published ? 'Published' : 'Draft'} ·{' '}
                {planQuery.plan.meals.length} meal{planQuery.plan.meals.length === 1 ? '' : 's'}
              </span>
            </div>
            <DownloadPlanPdfButton planId={planQuery.plan._id} size="sm" />
          </div>
        ) : (
          <p className="mt-4 text-sm text-muted-foreground">No weekly plan assigned yet.</p>
        )}
      </section>

      }
      <ClientContactEditDialog open={editingContact} onOpenChange={setEditingContact} client={client} />
    </div>
  );
}
