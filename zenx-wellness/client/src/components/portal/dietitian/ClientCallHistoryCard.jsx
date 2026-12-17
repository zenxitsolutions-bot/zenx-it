import { useState } from 'react';
import { Clock3, NotebookPen, Pencil, Check } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { useUpdateCall } from '@/hooks/useCalls';
import { useViewerTimezone } from '@/hooks/useViewerTimezone';
import { formatDate, formatTime } from '@/lib/format';
import { timezoneOffsetLabel } from '@/lib/timezone';
import { useAuth } from '@/hooks/useAuth';
import { hasPermission } from '@/lib/permissions';

const STATUS_VARIANT = { scheduled: 'default', completed: 'secondary', cancelled: 'outline' };

// Spec §6 item 5: per-call notes, editable any time (before/during/after), linked to and shown
// with that specific call in the history.
export function ClientCallHistoryCard({ call }) {
  const { user } = useAuth();
  const canManage = hasPermission(user, 'calls.manage');
  const { timezone } = useViewerTimezone();
  const updateCall = useUpdateCall();
  const [notes, setNotes] = useState(call.notes ?? '');
  const [editing, setEditing] = useState(false);
  const dirty = notes !== (call.notes ?? '');

  function save() {
    updateCall.mutate(
      { callId: call._id, notes },
      {
        onSuccess: () => { toast.success('Note saved.'); setEditing(false); },
        onError: () => toast.error("That didn't save — please try again."),
      }
    );
  }

  return (
    <article className="client-history-card">
      <div className="client-call-date" aria-hidden="true"><span>{formatDate(call.scheduledAt, { month: 'short' }, timezone)}</span><strong>{formatDate(call.scheduledAt, { day: 'numeric' }, timezone)}</strong></div>
      <div className="client-call-detail">
      <div className="client-call-heading">
        <div>
          <strong className="block text-sm text-forest">
            {formatDate(call.scheduledAt, { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' }, timezone)}
          </strong>
          <span className="client-call-time"><Clock3 size={14} aria-hidden="true" />{formatTime(call.scheduledAt, timezone)}{call.durationMinutes ? ` · ${call.durationMinutes} min` : ''}</span>
          <p className="client-call-zone">{timezone} ({timezoneOffsetLabel(timezone, new Date(call.scheduledAt))}) · Your local time</p>
        </div>
        <div className="flex items-center gap-2">
          {call.isRescheduled && <Badge variant="outline">Rescheduled</Badge>}
          <Badge variant={STATUS_VARIANT[call.status]} className="capitalize">
            {call.status}
          </Badge>
        </div>
      </div>

      {call.isRescheduled && call.originalScheduledAt && (
        <p className="mt-1 text-xs text-muted-foreground">
          Originally {formatDate(call.originalScheduledAt, undefined, timezone)} · {formatTime(call.originalScheduledAt, timezone)} ({timezoneOffsetLabel(timezone, new Date(call.originalScheduledAt))})
        </p>
      )}

      <div className="client-call-note">
        <div className="client-call-note-heading"><span><NotebookPen size={15} aria-hidden="true" />Consultation note</span>
          {canManage && !editing && <Button type="button" variant="ghost" size="sm" onClick={() => setEditing(true)}><Pencil size={13} aria-hidden="true" />{notes ? 'Edit note' : 'Add note'}</Button>}
        </div>
        {editing ? <label><span className="sr-only">Consultation note for {formatDate(call.scheduledAt, undefined, timezone)}</span>
        <Textarea
          autoFocus
          disabled={updateCall.isPending}
          readOnly={!canManage}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Add a note for this call — before, during, or after."
          className="mt-1"
          rows={2}
        />
        </label> : <p className={notes ? 'client-note-text' : 'client-note-empty'}>{notes || 'No notes added for this appointment.'}</p>}
      {editing && canManage && (
        <div className="mt-3 flex justify-end gap-2">
          <Button type="button" size="sm" variant="outline" disabled={updateCall.isPending} onClick={() => { setNotes(call.notes ?? ''); setEditing(false); }}>Cancel</Button>
          <Button
            type="button"
            size="sm"
            onClick={save}
            disabled={updateCall.isPending || !dirty}
            className="rounded-full bg-coral text-white hover:bg-coral/90"
          >
            <Check size={14} aria-hidden="true" />{updateCall.isPending ? 'Saving…' : 'Save note'}
          </Button>
        </div>
      )}
      </div>
      </div>
    </article>
  );
}
