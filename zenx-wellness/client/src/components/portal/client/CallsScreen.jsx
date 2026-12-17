import { useState } from 'react';
import { CarePageHero } from '@/components/portal/shared/CarePageHero';
import { CalendarDays, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/portal/shared/EmptyState';
import { useAuth } from '@/hooks/useAuth';
import { useCalls } from '@/hooks/useCalls';
import { DietitianScheduler } from '../dietitian/DietitianScheduler';
import { CallFormDialog } from './CallFormDialog';

export function CallsScreen() {
  const { user } = useAuth();
  const { data, isLoading, isError, refetch } = useCalls();
  const [dialog, setDialog] = useState(null);
  const canBook = Boolean(user.assignedDietitian);
  const book = (initialScheduledAt) => setDialog({ mode: 'book', initialScheduledAt });
  return <div className="portal-page">
    <CarePageHero eyebrow="YOUR CARE CALENDAR" title="Time for a check-in." description="Book a check-in, attend your call or manage an upcoming appointment." icon={CalendarDays} action={<Button disabled={!canBook} onClick={() => book()} size="lg"><Plus className="size-4" aria-hidden="true" />Book a call</Button>} />
    {!canBook && <p className="mb-4 text-sm text-muted-foreground">Booking will be available once a dietitian is assigned to you. Contact your care team for help.</p>}
    {isLoading ? <Skeleton className="h-96 w-full" /> : isError ? <EmptyState title="Couldn't load your calendar" description="Please try again." action={<Button variant="outline" onClick={() => refetch()}>Try again</Button>} /> :
      <DietitianScheduler clientMode calls={data ?? []} canManage={canBook} onCreate={book} onReschedule={(call) => setDialog({mode:'reschedule', call})} />}
    <CallFormDialog open={Boolean(dialog)} onOpenChange={(open) => !open && setDialog(null)} mode={dialog?.mode} call={dialog?.call} initialScheduledAt={dialog?.initialScheduledAt} />
  </div>;
}
