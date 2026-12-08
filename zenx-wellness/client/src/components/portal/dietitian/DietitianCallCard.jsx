import { useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { useUpdateCall } from '@/hooks/useCalls';
import { useViewerTimezone } from '@/hooks/useViewerTimezone';
import { formatDate, formatTime } from '@/lib/format';
import { timezoneOffsetLabel } from '@/lib/timezone';
import { JoinMeetingButton } from '@/components/portal/shared/JoinMeetingButton';
import { UserAvatar } from '@/components/portal/shared/UserAvatar';
import { useAuth } from '@/hooks/useAuth';
import { hasPermission } from '@/lib/permissions';

const STATUS_VARIANT = { scheduled: 'default', completed: 'secondary', cancelled: 'outline' };

export function DietitianCallCard({ call, onReschedule, showAssignee = false }) {
  const { user } = useAuth();
  const canManage = hasPermission(user, 'calls.manage');
  const { timezone } = useViewerTimezone();
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const updateCall = useUpdateCall();
  const isScheduled = call.status === 'scheduled';
  // A follow-up call booked directly against an enquiry (spec §2026-round2-fixes item 1) has no
  // client yet — call.enquiry carries the same {name, phone, email} shape a client would, so this
  // falls back to it rather than showing a generic "Client" placeholder.
  const person = call.client ?? call.enquiry;

  function setStatus(status) {
    if (!canManage) return;
    updateCall.mutate(
      { callId: call._id, status },
      {
        onSuccess: () => toast.success(status === 'completed' ? 'Marked complete.' : 'Call cancelled.'),
        onError: () => toast.error("That didn't save — please try again."),
      }
    );
    setConfirmingCancel(false);
  }

  return (
    <article className="rounded-card bg-white p-4 shadow-soft">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <UserAvatar userId={call.client?._id ?? null} name={person?.name ?? 'Client'} className="size-9 text-forest" />
          <div className="min-w-0 break-words">
            <div className="flex items-center gap-1.5">
              <strong className="text-sm text-forest">{person?.name ?? 'Client'}</strong>
              {call.enquiry && (
                <Badge variant="outline" className="text-[10px]">
                  Lead
                </Badge>
              )}
            </div>
            <span className="text-xs text-muted-foreground">
              {formatDate(call.scheduledAt, { weekday: 'long', day: 'numeric', month: 'short' }, timezone)} · {formatTime(call.scheduledAt, timezone)}
            </span>
            <p className="mt-1 text-xs text-muted-foreground">Your local time · {timezone} ({timezoneOffsetLabel(timezone, new Date(call.scheduledAt))})</p>
          </div>
        </div>
        <Badge variant={STATUS_VARIANT[call.status]} className="capitalize">
          {call.status}
        </Badge>
      </div>

      {call.enquiry && <p className="mt-2 text-xs text-muted-foreground">{call.enquiry.phone} · {call.enquiry.email}</p>}
      {showAssignee && call.dietitian?.name && (
        <p className="mt-1 text-xs text-muted-foreground">Assigned to {call.dietitian.name}</p>
      )}

      {call.notes && <p className="mt-2 text-sm text-forest">{call.notes}</p>}

      <JoinMeetingButton call={call} label="Attend call" className="mt-4" />
      <p className="mt-2 text-xs text-muted-foreground">Duration: {call.durationMinutes ?? 30} minutes</p>
      {isScheduled && !call.meetingUrl && (
        <p className="mt-4 rounded-lg bg-sage/20 px-3 py-2 text-sm text-muted-foreground">
          No video meeting link is attached to this appointment yet.
        </p>
      )}

      {isScheduled && canManage && (
        <div className="mt-4 flex items-center gap-4">
          {confirmingCancel ? (
            <div className="flex items-center gap-3 text-sm">
              <span className="text-forest">Cancel this call?</span>
              <button type="button" onClick={() => setStatus('cancelled')} className="font-semibold text-destructive hover:underline">
                Yes, cancel
              </button>
              <button type="button" onClick={() => setConfirmingCancel(false)} className="text-muted-foreground hover:underline">
                Never mind
              </button>
            </div>
          ) : (
            <>
              <button type="button" onClick={() => setStatus('completed')} className="text-sm font-semibold text-sage-deep hover:underline">
                Mark complete
              </button>
              {onReschedule && (
                <button type="button" onClick={onReschedule} className="text-sm font-semibold text-forest hover:underline">
                  Reschedule
                </button>
              )}
              <button type="button" onClick={() => setConfirmingCancel(true)} className="text-sm font-semibold text-destructive hover:underline">
                Cancel
              </button>
            </>
          )}
        </div>
      )}
    </article>
  );
}
