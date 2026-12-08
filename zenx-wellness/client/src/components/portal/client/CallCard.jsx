import { useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { useUpdateCall } from '@/hooks/useCalls';
import { useViewerTimezone } from '@/hooks/useViewerTimezone';
import { formatDate, formatTime } from '@/lib/format';
import { timezoneOffsetLabel } from '@/lib/timezone';
import { JoinMeetingButton } from '@/components/portal/shared/JoinMeetingButton';
import { UserAvatar } from '@/components/portal/shared/UserAvatar';

const STATUS_VARIANT = { scheduled: 'default', completed: 'secondary', cancelled: 'outline' };

export function CallCard({ call, onReschedule }) {
  const { timezone } = useViewerTimezone();
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const updateCall = useUpdateCall();
  const isPast = call.status !== 'scheduled';

  function cancel() {
    updateCall.mutate(
      { callId: call._id, status: 'cancelled' },
      {
        onSuccess: () => toast.success('Call cancelled.'),
        onError: () => toast.error("We couldn't cancel that — please try again."),
      }
    );
    setConfirmingCancel(false);
  }

  return (
    <article className="card-hover rounded-card border border-line bg-white p-5 shadow-soft">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-lg font-semibold text-forest">
            {formatDate(call.scheduledAt, { weekday: 'long', day: 'numeric', month: 'short' }, timezone)}
          </p>
          <div className="mt-2 flex items-center gap-2.5">
            <UserAvatar userId={call.dietitian ?? null} name={call.dietitian?.name ?? 'Your dietitian'} className="size-9" />
            <p className="min-w-0 text-sm text-muted-foreground">{formatTime(call.scheduledAt, timezone)} · with {call.dietitian?.name ?? 'your dietitian'}</p>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">Your local time · {timezone} ({timezoneOffsetLabel(timezone, new Date(call.scheduledAt))})</p>
          {call.notes && <p className="mt-1 text-sm text-forest">{call.notes}</p>}
        </div>
        <Badge variant={STATUS_VARIANT[call.status]} className="capitalize">
          {call.status}
        </Badge>
      </div>

      <JoinMeetingButton call={call} label="Attend call" className="mt-4" />
      <p className="mt-2 text-xs text-muted-foreground">Duration: {call.durationMinutes ?? 30} minutes</p>

      {!isPast && (
        <div className="mt-4 flex items-center gap-4">
          {confirmingCancel ? (
            <div className="flex items-center gap-3 text-sm">
              <span className="text-forest">Cancel this call?</span>
              <button type="button" onClick={cancel} disabled={updateCall.isPending} className="font-semibold text-destructive hover:underline">
                Yes, cancel
              </button>
              <button type="button" onClick={() => setConfirmingCancel(false)} className="text-muted-foreground hover:underline">
                Never mind
              </button>
            </div>
          ) : (
            <>
              {onReschedule && (
                <button type="button" onClick={onReschedule} className="text-sm font-semibold text-forest hover:underline">
                  Reschedule
                </button>
              )}
              <button type="button" onClick={() => setConfirmingCancel(true)} className="text-sm font-semibold text-destructive hover:underline">
                Cancel call
              </button>
            </>
          )}
        </div>
      )}
    </article>
  );
}
