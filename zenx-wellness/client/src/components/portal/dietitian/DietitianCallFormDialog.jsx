import { CreationSection } from '../shared/CreationSection';
import { CallDurationField } from '@/components/portal/shared/CallDurationField';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Form, FormField, FormItem, FormLabel, FormControl, FormMessage } from '@/components/ui/form';
import { Textarea } from '@/components/ui/textarea';
import { CallReminderField } from '@/components/portal/shared/CallReminderField';
import { SlotPicker } from '@/components/portal/shared/SlotPicker';
import { useStaffCallBooking } from '@/hooks/useStaffCallBooking';
import { StaffCallParticipants } from './StaffCallParticipants';

// Shared staff booking form; admin chooses a host, dietitian always books as themself.
export function DietitianCallFormDialog(props) {
  const { open, onOpenChange, mode, call } = props;
  const booking = useStaffCallBooking(props);
  const { form, isReschedule, isPending, selectedClient } = booking;
  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="creation-dialog compact-creation-dialog">
      <DialogHeader>
        <DialogTitle>{isReschedule ? 'Reschedule call' : 'Schedule a call'}</DialogTitle>
        <DialogDescription>{isReschedule ? 'Pick a new available time for this check-in.' : 'Choose a client and book their next check-in.'}</DialogDescription>
      </DialogHeader>
      <Form {...form}>
        <form onSubmit={form.handleSubmit(booking.submit)} noValidate className="creation-form creation-single-column">
          <CreationSection number="01" title="Appointment details">
            <CallDurationField key={String(open)+mode+(call?._id ?? '')} value={booking.durationMinutes} onChange={booking.setDurationMinutes} />
            {!isReschedule && <StaffCallParticipants booking={booking} />}
            <FormField control={form.control} name="scheduledAt" render={({ field }) => <FormItem>
              <FormLabel>Date &amp; time</FormLabel>
              <FormControl><SlotPicker durationMinutes={Number(booking.durationMinutes)} dietitianId={booking.dietitianId}
                excludeCallId={isReschedule ? call?._id : undefined} date={booking.date} onDateChange={booking.setDate}
                value={field.value} onChange={field.onChange} otherPartyTimezone={selectedClient?.detectedTimezone || selectedClient?.timezone} otherPartyLabel="Client" /></FormControl>
              <FormMessage />
            </FormItem>} />
            {!isReschedule && <>
              <CallReminderField control={form.control} />
              <FormField control={form.control} name="notes" render={({ field }) => <FormItem>
                <FormLabel>Notes (optional)</FormLabel><FormControl><Textarea rows={3} {...field} /></FormControl><FormMessage />
              </FormItem>} />
            </>}
          </CreationSection>
          <div className="creation-footer">
            <Button type="button" variant="outline" disabled={isPending} onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={isPending || booking.participantsUnavailable} className="mt-1 w-full rounded-full">
              {isPending ? 'Saving…' : isReschedule ? 'Save new time' : 'Schedule call'}
            </Button>
          </div>
        </form>
      </Form>
    </DialogContent>
  </Dialog>;
}
