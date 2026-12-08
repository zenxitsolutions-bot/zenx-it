import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { formatInTimeZone } from 'date-fns-tz';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { useViewerTimezone } from '@/hooks/useViewerTimezone';
import { todayDateValue, zonedCalendarDate } from '@/lib/timezone';
import { DietitianCallCard } from './DietitianCallCard';
import './DietitianScheduler.css';
import { schedulerPreview } from '@/mocks/schedulerPreview';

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

export function DietitianScheduler({ calls: realCalls = [], onReschedule }) {
  const { timezone } = useViewerTimezone();
  const today = todayDateValue(timezone);
  const [anchor, setAnchor] = useState(today);
  const [view, setView] = useState('week');
  const [preview, setPreview] = useState(false);
  const calls = preview ? schedulerPreview(anchor, timezone) : realCalls;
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
  const event = (call, style) => <button key={call._id} type="button" className={`scheduler-event scheduler-${call.status}`} style={style} onClick={() => setSelectedId(call._id)} title={`${call.client?.name ?? call.enquiry?.name ?? 'Client'} · ${formatInTimeZone(call.scheduledAt, timezone, 'h:mm a')} · ${call.status}`}>
    <strong>{call.client?.name ?? call.enquiry?.name ?? 'Client'}</strong>
    <span>{formatInTimeZone(call.scheduledAt, timezone, 'h:mm a')} · {call.status}</span>
    <span>{call.enquiry ? 'Follow-up' : 'Consultation'}</span>
  </button>;

  return <section className="scheduler" aria-label="Appointment calendar">
    <div className="scheduler-toolbar">
      <div className="flex items-center gap-1">
        <Button variant="outline" onClick={() => { setPreview(!preview); setSelectedId(null); }}>{preview ? 'Show my appointments' : 'Show sample week'}</Button>
        <Button variant="outline" size="icon" aria-label="Previous period" onClick={() => move(-1)}><ChevronLeft className="size-4" /></Button>
        <Button variant="outline" onClick={() => setAnchor(today)}>Today</Button>
        <Button variant="outline" size="icon" aria-label="Next period" onClick={() => move(1)}><ChevronRight className="size-4" /></Button>
      </div>
      <h2 className="font-semibold text-forest" aria-live="polite">{view === 'month' ? label(anchor, { month: 'long', year: 'numeric' }) : `${label(days[0], { month: 'short', day: 'numeric' })}${view === 'week' ? ` – ${label(days[6], { month: 'short', day: 'numeric' })}` : ''}, ${anchor.slice(0, 4)}`}</h2>
      <div className="flex gap-1">{['day', 'week', 'month'].map((mode) => <Button key={mode} variant={view === mode ? 'default' : 'ghost'} onClick={() => setView(mode)} className="capitalize" aria-pressed={view === mode}>{mode}</Button>)}</div>
    </div>
    <div className="scheduler-caption"><span>Your local time · {timezone}</span><span>Click an appointment for details and actions</span></div>
    {preview && <p className="border-t bg-amber-50 px-4 py-3 text-sm text-amber-900">Sample calendar · 20 example consultations. These appointments are for preview only.</p>}
    {view === 'month' ? <div className="scheduler-month">
      {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day) => <div className="scheduler-day-heading" key={day}>{day}</div>)}
      {days.map((day) => <div key={day} className={`scheduler-month-day ${day === today ? 'scheduler-today' : ''} ${day.slice(0, 7) !== anchor.slice(0, 7) ? 'scheduler-outside' : ''}`}><div className="mb-2 text-sm font-semibold">{Number(day.slice(-2))}</div>{byDay(day).map((call) => event(call))}</div>)}
    </div> : <div className="scheduler-scroll"><div className="scheduler-grid" style={{ gridTemplateColumns: `72px repeat(${days.length}, minmax(125px, 1fr))` }}>
      <div className="scheduler-day-heading">Time</div>
      {days.map((day) => <div key={day} className={`scheduler-day-heading ${day === today ? 'scheduler-today' : ''}`}>{label(day, { weekday: 'short', month: 'short', day: 'numeric' })}</div>)}
      <div className="scheduler-hours">{hours.map((hour) => <div key={hour}>{clock(hour)}</div>)}</div>
      {days.map((day) => <div key={day} className={`scheduler-day ${day === today ? 'scheduler-today' : ''}`} style={{ height: hours.length * 80 }}>
        {layout(byDay(day), timezone).map(({ call, start: minute, end, lane, width }) => event(call, { position: 'absolute', top: (minute - firstHour * 60) * 80 / 60, height: Math.max(30, (end - minute) * 80 / 60), left: `calc(${lane * width}% + 2px)`, width: `calc(${width}% - 4px)` }))}
      </div>)}
    </div></div>}
    {visible.length === 0 && <p className="p-4 text-center text-sm text-muted-foreground">No appointments in this {view}. Use “Schedule a call” to book a client check-in.</p>}
    <Dialog open={Boolean(selected)} onOpenChange={(open) => !open && setSelectedId(null)}><DialogContent><DialogHeader><DialogTitle>Appointment details</DialogTitle><DialogDescription>{preview ? 'Sample appointment — preview only.' : 'Review this consultation and manage its status.'}</DialogDescription></DialogHeader>{selected && (preview ? <div className="space-y-2"><strong>{selected.client.name}</strong><p>{formatInTimeZone(selected.scheduledAt, timezone, 'EEEE, MMM d · h:mm a')}</p><p className="capitalize">{selected.status}</p><p>{selected.notes}</p></div> : <DietitianCallCard call={selected} onReschedule={selected.status === 'scheduled' && new Date(selected.scheduledAt).getTime() >= Date.now() ? () => { onReschedule(selected); setSelectedId(null); } : undefined} />)}</DialogContent></Dialog>
  </section>;
}
