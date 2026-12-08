import { useState } from 'react';
import { Plus } from 'lucide-react';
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
  return <div className="mx-auto max-w-[1600px] px-4 py-7 md:px-9 md:py-9">
    <div className="mb-7 flex flex-wrap items-start justify-between gap-4">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-brand-strong">Stay close to your care team</p>
        <h1 className="mt-1.5 text-3xl font-semibold text-forest">Calendar</h1>
        <p className="mt-1.5 text-muted-foreground">Book a check-in, attend your call, or manage an upcoming appointment.</p>
      </div>
      <Button disabled={!canBook} onClick={() => book()} size="lg" className="rounded-pill"><Plus className="size-4" aria-hidden="true" />Book a call</Button>
    </div>
    {!canBook && <p className="mb-4 text-sm text-muted-foreground">Booking will be available once a dietitian is assigned to you. Contact your care team for help.</p>}
    {isLoading ? <Skeleton className="h-96 w-full" /> : isError ? <EmptyState title="Couldn't load your calendar" description="Please try again." action={<Button variant="outline" onClick={() => refetch()}>Try again</Button>} /> :
      <DietitianScheduler clientMode calls={data ?? []} canManage={canBook} onCreate={book} onReschedule={(call) => setDialog({mode:'reschedule', call})} />}
    <CallFormDialog open={Boolean(dialog)} onOpenChange={(open) => !open && setDialog(null)} mode={dialog?.mode} call={dialog?.call} initialScheduledAt={dialog?.initialScheduledAt} />
  </div>;
}
