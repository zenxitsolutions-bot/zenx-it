import { PhoneCalendar } from '../shared/PhoneCalendar';
import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { formatInTimeZone, fromZonedTime } from 'date-fns-tz';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { useViewerTimezone } from '@/hooks/useViewerTimezone';
import { todayDateValue, zonedCalendarDate } from '@/lib/timezone';
import { DietitianCallCard } from './DietitianCallCard';
import { CallCard } from '../client/CallCard';
import './DietitianScheduler.css';
import { CalendarSlotActions } from './CalendarSlotActions';
import { SchedulerMonthDay } from './SchedulerMonthDay';
import { AvailabilityExceptionFormDialog } from './AvailabilityExceptionFormDialog';
import { useAvailabilityExceptions, useDeleteAvailabilityException } from '@/hooks/useAvailability';
import { toast } from 'sonner';

const shift = (key, amount) => {
  const date = new Date(`${key}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
};
const label = (key, options) => new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', ...options }).format(new Date(`${key}T12:00:00Z`));
const clock = (hour) => `${hour % 12 || 12}:00 ${hour < 12 ? 'AM' : 'PM'}`;
const minutes = (call, timezone) => {
  const [h, m] = formatInTimeZone(call.scheduledAt, timezone, 'HH:mm').split(':').map(Number);
  return h * 60 + m;
};

// Simultaneous appointments share horizontal lanes, so each remains selectable.
function layout(calls, timezone) {
  const lanes = [];
  const items = [...calls].sort((a, b) => new Date(a.scheduledAt) - new Date(b.scheduledAt)).map((call) => {
    const start = minutes(call, timezone);
    const end = Math.min(1440, start + Number(call.durationMinutes || 30));
    let lane = lanes.findIndex((until) => until <= start);
    if (lane < 0) lane = lanes.length;
    lanes[lane] = end;
    return { call, start, end, lane };
  });
  return items.map((item) => ({ ...item, width: 100 / Math.max(1, lanes.length) }));
}

export function DietitianScheduler({ calls: realCalls = [], onReschedule, onCreate, canManage = false, clientMode = false, showAssignee = false, showAvailability = true }) {
  const { timezone } = useViewerTimezone();
  const today = todayDateValue(timezone);
  const [anchor, setAnchor] = useState(today);
  const [view, setView] = useState('week');
  const [slot, setSlot] = useState(null);
  const [blockRange, setBlockRange] = useState(null);
  const [selectedBlock, setSelectedBlock] = useState(null);
  const exceptions = useAvailabilityExceptions(!clientMode && showAvailability);
  const deleteBlock = useDeleteAvailabilityException();
  const blocks = clientMode || !showAvailability ? [] : (exceptions.data ?? []).filter((item) => item.kind === 'closed');
  const canEdit = canManage && typeof onCreate === 'function';
  const canBlock = canManage && !clientMode && showAvailability;
  const openSlot = (day, time = '09:00') => { if (canEdit) setSlot({ day, time }); };
  function blocksForDay(day) {
    const start = fromZonedTime(day+'T00:00:00', timezone).getTime();
    const end = fromZonedTime(shift(day, 1)+'T00:00:00', timezone).getTime();
    return blocks.filter((b) => new Date(b.startAt).getTime() < end && new Date(b.endAt).getTime() > start).map((block) => ({
      block,
      start: new Date(block.startAt).getTime() <= start ? 0 : minutes({ scheduledAt: block.startAt }, timezone),
      end: new Date(block.endAt).getTime() >= end ? 1440 : minutes({ scheduledAt: block.endAt }, timezone),
    }));
  }
  const blockButton = (block, style) => <button key={block._id} type="button" className="scheduler-block" style={style} onClick={() => setSelectedBlock(block)} title={block.note || 'Blocked time'}>Blocked{block.note ? ' ? '+block.note : ''}</button>;
  const AppointmentCard = clientMode ? CallCard : DietitianCallCard;
  const personName = (call) => clientMode ? call.dietitian?.name ?? "Your dietitian" : call.client?.name ?? call.enquiry?.name ?? "Client";
  const calls = realCalls;
  const [selectedId, setSelectedId] = useState(null);
  const selected = calls.find((call) => call._id === selectedId);
  const weekday = new Date(`${anchor}T12:00:00Z`).getUTCDay();
  const monday = shift(anchor, -((weekday + 6) % 7));
  const monthStart = `${anchor.slice(0, 7)}-01`;
  const monthWeekday = new Date(`${monthStart}T12:00:00Z`).getUTCDay();
  const start = view === 'month' ? shift(monthStart, -((monthWeekday + 6) % 7)) : view === 'week' ? monday : anchor;
  const days = Array.from({ length: view === 'month' ? 42 : view === 'week' ? 7 : 1 }, (_, i) => shift(start, i));
  const byDay = (day) => calls.filter((call) => zonedCalendarDate(call.scheduledAt, timezone) === day);
  const visible = days.flatMap(byDay);
  const firstHour = Math.min(8, ...visible.map((call) => Math.floor(minutes(call, timezone) / 60)));
  const lastHour = Math.min(24, Math.max(18, ...visible.map((call) => Math.ceil((minutes(call, timezone) + Number(call.durationMinutes || 30)) / 60))));
  const hours = Array.from({ length: lastHour - firstHour }, (_, i) => firstHour + i);
  const move = (direction) => {
    if (view !== 'month') return setAnchor(shift(anchor, direction * (view === 'week' ? 7 : 1)));
    const date = new Date(`${monthStart}T12:00:00Z`);
    date.setUTCMonth(date.getUTCMonth() + direction);
    setAnchor(date.toISOString().slice(0, 10));
  };
  const event = (call, style) => <button key={call._id} type="button" className={`scheduler-event scheduler-${call.status}`} style={style} onClick={() => setSelectedId(call._id)} title={`${personName(call)} · ${formatInTimeZone(call.scheduledAt, timezone, 'h:mm a')} · ${call.status}`}>
    <strong>{personName(call)}</strong>
    <span>{formatInTimeZone(call.scheduledAt, timezone, 'h:mm a')} · {call.status}</span>
    <span>{call.enquiry ? 'Follow-up' : 'Consultation'}</span>
  </button>;

  return <section className="scheduler" aria-label="Appointment calendar">
    <PhoneCalendar calls={calls} timezone={timezone} canManage={canEdit} bookOnDateSelect={!clientMode} onSelect={setSelectedId} onSlot={openSlot} blocks={blocks} onBlock={setSelectedBlock} />
    <div className="hidden min-[650px]:block">
    <div className="scheduler-toolbar">
      <div className="flex items-center gap-1">
        <Button variant="outline" size="icon" aria-label="Previous period" onClick={() => move(-1)}><ChevronLeft className="size-4" /></Button>
        <Button variant="outline" onClick={() => setAnchor(today)}>Today</Button>
        <Button variant="outline" size="icon" aria-label="Next period" onClick={() => move(1)}><ChevronRight className="size-4" /></Button>
      </div>
      <h2 className="font-semibold text-forest" aria-live="polite">{view === 'month' ? label(anchor, { month: 'long', year: 'numeric' }) : `${label(days[0], { month: 'short', day: 'numeric' })}${view === 'week' ? ` – ${label(days[6], { month: 'short', day: 'numeric' })}` : ''}, ${anchor.slice(0, 4)}`}</h2>
      <div className="flex gap-1">{['day', 'week', 'month'].map((mode) => <Button key={mode} variant={view === mode ? 'default' : 'ghost'} onClick={() => setView(mode)} className="capitalize" aria-pressed={view === mode}>{mode}</Button>)}</div>
    </div>
    <div className="scheduler-caption"><span>Your local time · {timezone}</span><span>{!canManage ? "Click an appointment to see its details" : clientMode ? "Click a date or time to book; click an appointment to attend, change or cancel" : canBlock ? "Click a date or empty time to book or block; click an appointment to change or cancel" : "Click a date or empty time to book a client call; click an appointment to change or cancel"}</span></div>
    {view === 'month' ? <div className="scheduler-month">
      {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day) => <div className="scheduler-day-heading" key={day}>{day}</div>)}
      {days.map((day) => <SchedulerMonthDay key={day} day={day} today={today} month={anchor.slice(0, 7)} canCreate={canEdit} onCreate={openSlot}>{blocksForDay(day).map(({ block }) => blockButton(block))}{byDay(day).map((call) => event(call))}</SchedulerMonthDay>)}
    </div> : <div className="scheduler-scroll"><div className="scheduler-grid" style={{ gridTemplateColumns: `72px repeat(${days.length}, minmax(125px, 1fr))` }}>
      <div className="scheduler-day-heading">Time</div>
      {days.map((day) => <button type="button" key={day} disabled={!canEdit} className={`scheduler-day-heading ${day === today ? 'scheduler-today' : ''}`} aria-label={`Calendar actions for ${day}`} onClick={() => openSlot(day)}>{label(day, { weekday: 'short', month: 'short', day: 'numeric' })}</button>)}
      <div className="scheduler-hours">{hours.map((hour) => <div key={hour}>{clock(hour)}</div>)}</div>
      {days.map((day) => <div key={day} className={`scheduler-day ${day === today ? 'scheduler-today' : ''}`} style={{ height: hours.length * 80 }}>
        {canEdit && hours.flatMap((hour) => [0, 30].map((minute) => {
          const time = String(hour).padStart(2, '0')+':'+String(minute).padStart(2, '0');
          return <button key={time} type="button" className="scheduler-slot" style={{ top: (hour-firstHour)*80+minute*80/60 }} aria-label={(canBlock ? 'Create appointment or block ' : 'Book a client call ')+day+' at '+time} onClick={() => openSlot(day, time)} />;
        }))}
        {blocksForDay(day).map(({ block, start: minute, end }) => {
          const top = Math.max(minute, firstHour*60), bottom = Math.min(end, lastHour*60);
          return bottom > top ? blockButton(block, {position:'absolute', top:(top-firstHour*60)*80/60, height:(bottom-top)*80/60, left:2, right:2}) : null;
        })}
        {layout(byDay(day), timezone).map(({ call, start: minute, end, lane, width }) => event(call, { position: 'absolute', top: (minute - firstHour * 60) * 80 / 60, height: Math.max(30, (end - minute) * 80 / 60), left: `calc(${lane * width}% + 2px)`, width: `calc(${width}% - 4px)` }))}
      </div>)}
    </div></div>}
    {visible.length === 0 && <p className="p-4 text-center text-sm text-muted-foreground">No appointments in this {view}. {canManage ? 'Schedule a call to book a client check-in.' : 'Try another period or adjust your filters.'}</p>}
    </div>
    {exceptions.isError && !clientMode && showAvailability && <p role="alert" className="p-3 text-sm text-destructive">Could not load blocked dates. <button type="button" className="underline" onClick={() => exceptions.refetch()}>Try again</button></p>}
    <CalendarSlotActions allowBlock={canBlock} slot={slot} timezone={timezone} onClose={() => setSlot(null)} onCreate={onCreate} onBlock={setBlockRange} />
    <AvailabilityExceptionFormDialog open={Boolean(blockRange)} initialRange={blockRange} onOpenChange={(open) => !open && setBlockRange(null)} />
    <Dialog open={Boolean(selectedBlock)} onOpenChange={(open) => !open && setSelectedBlock(null)}><DialogContent><DialogHeader><DialogTitle>Blocked time</DialogTitle><DialogDescription>{selectedBlock && formatInTimeZone(selectedBlock.startAt, timezone, 'MMM d, h:mm a')+' ? '+formatInTimeZone(selectedBlock.endAt, timezone, 'MMM d, h:mm a')+' ? '+timezone}</DialogDescription></DialogHeader><p>{selectedBlock?.note || 'Not available for booking.'}</p>{canEdit && <Button disabled={deleteBlock.isPending} onClick={() => deleteBlock.mutate(selectedBlock._id, {onSuccess: () => {setSelectedBlock(null); toast.success('Time unblocked.');}, onError: () => toast.error('Could not remove this block.')})}>Unblock this time</Button>}</DialogContent></Dialog>
    <Dialog open={Boolean(selected)} onOpenChange={(open) => !open && setSelectedId(null)}><DialogContent><DialogHeader><DialogTitle>Appointment details</DialogTitle><DialogDescription>Review this consultation and manage its status.</DialogDescription></DialogHeader>{selected && <AppointmentCard call={selected} showAssignee={showAssignee} onReschedule={onReschedule && selected.status === 'scheduled' && new Date(selected.scheduledAt).getTime() >= Date.now() ? () => { onReschedule(selected); setSelectedId(null); } : undefined} />}</DialogContent></Dialog>
  </section>;
}
