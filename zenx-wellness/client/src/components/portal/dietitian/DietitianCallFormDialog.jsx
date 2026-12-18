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
import { ClientField } from './ClientField';
import { useClients } from '@/hooks/useClients';
import { useAuth } from '@/hooks/useAuth';
import { useViewerTimezone } from '@/hooks/useViewerTimezone';
import { useCreateCall, useUpdateCall } from '@/hooks/useCalls';
import { reminderValueToMinutes, DEFAULT_CALL_REMINDER_VALUE } from '@/lib/callScheduling';
import { todayDateValue, zonedCalendarDate } from '@/lib/timezone';

const scheduleSchema = z.object({
  client: z.string().min(1, 'Choose a client'),
  scheduledAt: z.string().min(1, 'Choose an available time'),
  notes: z.string().optional(),
  reminderMinutesBefore: z.string(),
});
const rescheduleSchema = z.object({ scheduledAt: z.string().min(1, 'Choose an available time') });

// mode: 'schedule' (new call, pick a client) | 'reschedule' (change scheduledAt on an existing one)
export function DietitianCallFormDialog({ open, onOpenChange, mode, call, initialScheduledAt }) {
  const isReschedule = mode === 'reschedule';
  const { user } = useAuth();
  const { timezone } = useViewerTimezone();
  const clientsQuery = useClients();
  const createCall = useCreateCall();
  const updateCall = useUpdateCall();
  const isPending = isReschedule ? updateCall.isPending : createCall.isPending;
  const [durationMinutes, setDurationMinutes] = useState(30);
  const [date, setDate] = useState(() => todayDateValue(timezone));

  const form = useForm({
    resolver: zodResolver(isReschedule ? rescheduleSchema : scheduleSchema),
    defaultValues: { client: '', scheduledAt: '', notes: '', reminderMinutesBefore: DEFAULT_CALL_REMINDER_VALUE },
  });

  // Prefer the client's most recently detected device zone for the booking preview, falling back
  // to their profile zone when they have not opened the app since automatic detection was added.
  const selectedClientId = isReschedule ? call?.client?._id : form.watch('client');
  const selectedClient = (clientsQuery.data ?? []).find((c) => c._id === selectedClientId) ?? (isReschedule ? call?.client : null);

  useEffect(() => {
    if (!open) return;
    setDurationMinutes(isReschedule ? call?.durationMinutes ?? 30 : 30);
    const scheduledAt = isReschedule && call ? call.scheduledAt : initialScheduledAt || '';
    form.reset({ client: '', scheduledAt, notes: '', reminderMinutesBefore: DEFAULT_CALL_REMINDER_VALUE });
    setDate(scheduledAt ? zonedCalendarDate(scheduledAt, timezone) : todayDateValue(timezone));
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
        client: values.client,
        durationMinutes: duration, scheduledAt: values.scheduledAt,
        notes: values.notes || undefined,
        reminderMinutesBefore: reminderValueToMinutes(values.reminderMinutesBefore),
      },
      {
        onSuccess: () => {
          toast.success('Call scheduled.');
          onOpenChange(false);
        },
        onError: (error) => toast.error(error.response?.data?.error || "We couldn't schedule that — please try again."),
      }
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="creation-dialog compact-creation-dialog">
        <DialogHeader>
          <DialogTitle>{isReschedule ? 'Reschedule call' : 'Schedule a call'}</DialogTitle>
          <DialogDescription>
            {isReschedule ? 'Pick a new available time for this check-in.' : 'Book a check-in with one of your clients.'}
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="creation-form creation-single-column">
            <CreationSection number="01" title="Appointment details">
            <CallDurationField key={String(open)+mode+(call?._id ?? "")} value={durationMinutes} onChange={setDurationMinutes} />
            {!isReschedule && <ClientField control={form.control} clients={clientsQuery.data} />}
            <FormField
              control={form.control}
              name="scheduledAt"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Date &amp; time</FormLabel>
                  <FormControl>
                    <SlotPicker
                      durationMinutes={Number(durationMinutes)}
                      dietitianId={user._id}
                      excludeCallId={isReschedule ? call?._id : undefined}
                      date={date}
                      onDateChange={setDate}
                      value={field.value}
                      onChange={field.onChange}
                      otherPartyTimezone={selectedClient?.detectedTimezone || selectedClient?.timezone}
                      otherPartyLabel="Client"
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
                      <FormLabel>Notes (optional)</FormLabel>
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
              <Button type="submit" disabled={isPending} className="mt-1 w-full rounded-full bg-coral text-white hover:bg-coral/90">
              {isPending ? 'Saving…' : isReschedule ? 'Save new time' : 'Schedule call'}
            </Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
