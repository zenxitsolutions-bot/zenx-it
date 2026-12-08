import { useState } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/portal/shared/EmptyState';
import { UserAvatar } from '@/components/portal/shared/UserAvatar';
import { useClient } from '@/hooks/useClients';
import { useAuth } from '@/hooks/useAuth';
import { ACCOUNT_STATUS_LABEL, ACCOUNT_STATUS_BADGE_VARIANT } from '@/lib/accountStatus';
import { DietitianDetailsForm } from './DietitianDetailsForm';
import { DietitianDetailsView } from './DietitianDetailsView';
import { DietitianWorkingHoursTab } from './DietitianWorkingHoursTab';
import { ResetUserPasswordDialog } from './ResetUserPasswordDialog';
import { canEditAccount, canResetAccount, hasPermission } from '@/lib/permissions';

// Spec §2026-round2-fixes item 2: "Edit Dietitian page" — full personal/contact/credential
// editing plus working hours, which writes to the exact same availability model (and reuses the
// exact same WeeklyHoursForm component) the dietitian's own self-service screen and the booking
// engine already use — see DietitianWorkingHoursTab.jsx.
export function DietitianProfileScreen() {
  const { id, companySlug } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user: viewer } = useAuth();
  const [resetOpen, setResetOpen] = useState(false);
  const { data: dietitian, isLoading, isError, refetch } = useClient(id);
  const mayEdit = canEditAccount(viewer, dietitian);
  const editing = mayEdit && searchParams.get('edit') === '1';

  function setEditing(on) {
    const next = new URLSearchParams(searchParams);
    if (on) next.set('edit', '1');
    else next.delete('edit');
    setSearchParams(next, { replace: true });
  }

  return (
    <div className="portal-page">
      <button
        type="button"
        onClick={() => navigate(`/${companySlug}/app/users`)}
        className="mb-4 inline-flex items-center gap-1 text-sm font-semibold text-forest hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Back to users
      </button>

      {isLoading ? (
        <Skeleton className="h-24 w-full" />
      ) : isError || !dietitian ? (
        <EmptyState
          title="Couldn't load this dietitian"
          description="Something went wrong on our end."
          action={
            <button type="button" onClick={() => refetch()} className="text-sm font-semibold text-coral hover:underline">
              Try again
            </button>
          }
        />
      ) : (
        <>
          <div className="portal-page-heading mb-6 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <UserAvatar userId={dietitian._id ?? null} name={dietitian.name} className="size-14 text-xl text-forest" />
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-3xl text-forest">{dietitian.name}</h1>
                  <Badge variant={ACCOUNT_STATUS_BADGE_VARIANT[dietitian.accountStatus ?? 'active']} className="capitalize">
                    {ACCOUNT_STATUS_LABEL[dietitian.accountStatus ?? 'active']}
                  </Badge>
                  {dietitian.mustChangePassword && <Badge variant="outline">Must change password</Badge>}
                </div>
                <p className="text-muted-foreground">{dietitian.email}</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
            {canResetAccount(viewer, dietitian) && (
              <Button type="button" variant="outline" onClick={() => setResetOpen(true)}>
                Reset password
              </Button>
            )}
            {mayEdit && (editing ? (
              <Button type="button" variant="outline" onClick={() => setEditing(false)}>
                Cancel
              </Button>
            ) : (
              <Button type="button" className="rounded-full bg-coral text-white hover:bg-coral/90" onClick={() => setEditing(true)}>
                Edit details
              </Button>
            ))}
            </div>
          </div>
          <ResetUserPasswordDialog open={resetOpen} onOpenChange={setResetOpen} user={dietitian} />

          <Tabs defaultValue="details">
            <TabsList>
              <TabsTrigger value="details">Details</TabsTrigger>
              {hasPermission(viewer, 'calls.manage') && <TabsTrigger value="hours">Working hours</TabsTrigger>}
            </TabsList>

            <TabsContent value="details" className="mt-4">
              {editing ? (
                <DietitianDetailsForm dietitian={dietitian} onSaved={() => setEditing(false)} />
              ) : (
                <DietitianDetailsView dietitian={dietitian} />
              )}
            </TabsContent>

            {hasPermission(viewer, 'calls.manage') && <TabsContent value="hours" className="mt-4">
              <DietitianWorkingHoursTab dietitian={dietitian} />
            </TabsContent>}
          </Tabs>
        </>
      )}
    </div>
  );
}
