import { CreationSection } from '../shared/CreationSection';
import { CallDurationField } from '@/components/portal/shared/CallDurationField';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Form, FormField, FormItem, FormLabel, FormControl, FormMessage } from '@/components/ui/form';
import { Textarea } from '@/components/ui/textarea';
import { CallReminderField } from '@/components/portal/shared/CallReminderField';
import { SlotPicker } from '@/components/portal/shared/SlotPicker';
import { useAuth } from '@/hooks/useAuth';
import { useViewerTimezone } from '@/hooks/useViewerTimezone';
import { useCreateCall, useUpdateCall } from '@/hooks/useCalls';
import { useDietitians } from '@/hooks/useClients';
import { reminderValueToMinutes, DEFAULT_CALL_REMINDER_VALUE } from '@/lib/callScheduling';
import { todayDateValue, zonedCalendarDate } from '@/lib/timezone';

const bookSchema = z.object({
  scheduledAt: z.string().min(1, 'Choose an available time'),
  notes: z.string().optional(),
  reminderMinutesBefore: z.string(),
});
const rescheduleSchema = z.object({ scheduledAt: z.string().min(1, 'Choose an available time') });

// mode: 'book' (create a new call) | 'reschedule' (change scheduledAt on an existing one).
export function CallFormDialog({ open, onOpenChange, mode, call, initialScheduledAt }) {
  const isReschedule = mode === 'reschedule';
  const { user } = useAuth();
  const { timezone } = useViewerTimezone();
  const createCall = useCreateCall();
  const updateCall = useUpdateCall();
  const isPending = isReschedule ? updateCall.isPending : createCall.isPending;
  const [durationMinutes, setDurationMinutes] = useState(30);
  const [date, setDate] = useState(() => todayDateValue(timezone));
  const dietitianId = isReschedule ? (call?.dietitian?._id ?? call?.dietitian) : user.assignedDietitian;
  const dietitiansQuery = useDietitians();
  const dietitian = (dietitiansQuery.data ?? []).find((d) => d._id === dietitianId) ?? call?.dietitian;

  const form = useForm({
    resolver: zodResolver(isReschedule ? rescheduleSchema : bookSchema),
    defaultValues: { scheduledAt: '', notes: '', reminderMinutesBefore: DEFAULT_CALL_REMINDER_VALUE },
  });

  useEffect(() => {
    if (!open) return;
    setDurationMinutes(isReschedule ? call?.durationMinutes ?? 30 : 30);
    const scheduledAt = isReschedule && call ? call.scheduledAt : '';
    form.reset({ scheduledAt, notes: '', reminderMinutesBefore: DEFAULT_CALL_REMINDER_VALUE });
    setDate(scheduledAt || initialScheduledAt ? zonedCalendarDate(scheduledAt || initialScheduledAt, timezone) : todayDateValue(timezone));
  }, [open, isReschedule, call, initialScheduledAt, form, timezone]);

  function onSubmit(values) {
    const duration = Number(durationMinutes);
    if (!Number.isInteger(duration) || duration < 1 || duration > 1440) { toast.error('Enter a duration between 1 and 1440 minutes.'); return; }
    if (isReschedule) {
      updateCall.mutate(
        { callId: call._id, durationMinutes: duration, scheduledAt: values.scheduledAt },
        {
          onSuccess: () => {
            toast.success('Call rescheduled.');
            onOpenChange(false);
          },
          onError: (error) =>
            toast.error(error.response?.data?.error || "We couldn't reschedule that — please try again."),
        }
      );
      return;
    }

    createCall.mutate(
      {
        durationMinutes: duration, scheduledAt: values.scheduledAt,
        notes: values.notes || undefined,
        reminderMinutesBefore: reminderValueToMinutes(values.reminderMinutesBefore),
      },
      {
        onSuccess: () => {
          toast.success('Call booked — see you then!');
          onOpenChange(false);
        },
        onError: (error) => toast.error(error.response?.data?.error || "We couldn't book that — please try again."),
      }
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="creation-dialog compact-creation-dialog">
        <DialogHeader>
          <DialogTitle>{isReschedule ? 'Reschedule your call' : 'Book a call'}</DialogTitle>
          <DialogDescription>
            {isReschedule ? 'Pick a new available time.' : 'Choose an available time for your next check-in.'}
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="creation-form creation-single-column">
            <CreationSection number="01" title="Appointment details">
            <CallDurationField key={String(open)+mode+(call?._id ?? "")} value={durationMinutes} onChange={setDurationMinutes} />
            <FormField
              control={form.control}
              name="scheduledAt"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Date &amp; time</FormLabel>
                  <FormControl>
                    <SlotPicker
                      durationMinutes={Number(durationMinutes)}
                      // Rescheduling must check the availability of the dietitian this call is
                      // actually *with* — not the client's current assignedDietitian, which can
                      // drift from it after a reassignment (an existing call's own dietitian never
                      // changes when a client is later moved to someone else). Booking a brand-new
                      // call has no existing dietitian to defer to, so it correctly falls back to
                      // the client's current assignment (matching createCall's own server-side
                      // derivation in call.controller.js).
                      dietitianId={dietitianId}
                      excludeCallId={isReschedule ? call?._id : undefined}
                      date={date}
                      onDateChange={setDate}
                      value={field.value}
                      onChange={field.onChange}
                      otherPartyTimezone={dietitian?.detectedTimezone || dietitian?.timezone}
                      otherPartyLabel="Your dietitian"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            {!isReschedule && (
              <>
                <CallReminderField control={form.control} />
                <FormField
                  control={form.control}
                  name="notes"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Anything you'd like to cover? (optional)</FormLabel>
                      <FormControl>
                        <Textarea rows={3} {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </>
            )}

            </CreationSection>
            <div className="creation-footer">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
              <Button type="submit" disabled={isPending} className="mt-1 w-full rounded-pill">
              {isPending ? 'Saving…' : isReschedule ? 'Save new time' : 'Book call'}
            </Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
