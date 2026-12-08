import { fromZonedTime } from 'date-fns-tz';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { addCalendarDays } from '@/lib/calendarDate';
export function CalendarSlotActions({ slot, timezone, onClose, onCreate, onBlock, allowBlock = true }) {
  if (!slot) return null;
  const start = fromZonedTime(slot.day+'T'+slot.time+':00', timezone);
  return <Dialog open onOpenChange={(open) => !open && onClose()}><DialogContent className="sm:max-w-sm">
    <DialogHeader><DialogTitle>Calendar actions</DialogTitle><DialogDescription>{slot.day} ? {slot.time} ? {timezone}</DialogDescription></DialogHeader>
    <div className="grid gap-2">
      <Button onClick={() => { onClose(); onCreate(start.toISOString()); }}>{allowBlock ? "Create appointment" : "Book a call"}</Button>
      {allowBlock && <><Button variant="outline" onClick={() => { onClose(); onBlock({ startAt: start.toISOString(), endAt: new Date(start.getTime() + 30 * 60000).toISOString() }); }}>Block this time</Button>
      <Button variant="outline" onClick={() => { onClose(); onBlock({ startAt: fromZonedTime(slot.day+'T00:00:00', timezone).toISOString(), endAt: fromZonedTime(addCalendarDays(slot.day, 1)+'T00:00:00', timezone).toISOString() }); }}>Block this date or date range</Button></>}
    </div>
    <p className="text-xs text-muted-foreground">Click an existing appointment to change its time or cancel it.</p>
  </DialogContent></Dialog>;
}
