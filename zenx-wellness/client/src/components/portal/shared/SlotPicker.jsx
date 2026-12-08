import { EditableBookingSelect } from './EditableBookingSelect';
import { Input } from '@/components/ui/input';
import { useAvailableSlots } from '@/hooks/useCalls';
import { useViewerTimezone } from '@/hooks/useViewerTimezone';
import { createCallSlotOptions } from '@/lib/callSlotLabels';
import { timezoneOffsetLabel, formatInZone, todayDateValue, zonedTimeToUtcIso } from '@/lib/timezone';

export { todayDateValue };

// Fully controlled: the parent dialog owns both `date` (which day's grid to show) and `value`
// (the selected slot's ISO string, wired to a react-hook-form field) — this mirrors how those
// dialogs already reset their form via a `useEffect` keyed on `open`, so resetting `date` there
// too keeps one reset mechanism instead of SlotPicker inventing its own.
//
// dietitianId: whose availability to query. excludeCallId: pass the call's own id when
// rescheduling so its current slot doesn't count against itself (server returns it as available).
// The other participant's latest detected zone is only a preview: their device can change zones
// after we last saw it. Booking always sends the unchanged UTC instant selected from the API.
export function SlotPicker({ dietitianId, excludeCallId, date, onDateChange, value, onChange, otherPartyTimezone, otherPartyLabel, durationMinutes = 30 }) {
  const { timezone } = useViewerTimezone();
  const { data, isLoading, isError } = useAvailableSlots({ dietitianId, date, excludeCallId, timezone, durationMinutes });
  const slotOptions = createCallSlotOptions(data?.slots, timezone);
  // A future appointment can have a different GMT offset from today's (US daylight saving).
  // Before selecting a slot, use midday on the chosen date rather than the current date.
  const offsetDate = value
    ? new Date(value)
    : date
      ? new Date(zonedTimeToUtcIso(`${date}T12:00`, timezone))
      : new Date();

  function changeDate(nextDate) {
    if (nextDate !== date) onChange('');
    onDateChange(nextDate);
  }

  return (
    <div className="grid gap-3">
      <Input type="date" min={todayDateValue(timezone)} value={date} onChange={(e) => changeDate(e.target.value)} />
      <p className="text-xs text-muted-foreground">
        Your local time · {timezone} ({timezoneOffsetLabel(timezone, offsetDate)}). Converted automatically.
      </p>

      <label className="text-sm font-medium" htmlFor="call-time">Start time</label>
      <EditableBookingSelect id="call-time" label="Start time" value={value || ''} options={value && !slotOptions.some((option) => option.value === value) ? [...slotOptions, {value, label:formatInZone(value,timezone)}] : slotOptions} placeholder={isLoading ? 'Loading available times...' : 'Choose an available time'} onChange={onChange} inputProps={{type:'time',step:60,value:value ? new Intl.DateTimeFormat('en-GB',{timeZone:timezone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(value)) : '',onChange:(event)=>onChange(event.target.value && date ? zonedTimeToUtcIso(date+'T'+event.target.value,timezone) : '')}} />
      <p className="text-xs text-muted-foreground">Double-click to enter time manually. Press F2 with a keyboard.</p>
      {isError && <p role="alert" className="text-sm text-destructive">Could not load available times. Please try another date or retry.</p>}
      {!isLoading && !isError && dietitianId && !slotOptions.length && <p className="text-sm text-muted-foreground">No available times for this date and duration. Choose another date or duration.</p>}
      {!dietitianId && <p className="text-sm text-destructive">No dietitian is available for this booking.</p>}
      {value && otherPartyTimezone && otherPartyTimezone !== timezone && <p className="rounded-lg bg-sage/30 px-2.5 py-1.5 text-xs text-forest">{otherPartyLabel ?? 'Other participant'} time: <strong>{formatInZone(value, otherPartyTimezone)}</strong> ({otherPartyTimezone}, {timezoneOffsetLabel(otherPartyTimezone, new Date(value))})</p>}
    </div>
  );
}
