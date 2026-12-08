import { ChevronLeft, ChevronRight } from 'lucide-react';
import { addCalendarDays, formatCalendarDate } from '@/lib/calendarDate';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
export function ActivityDayPicker({ date, today, onChange, children, dateLabel = 'Activity date' }) {
  return <div className="space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-2"><Button size="icon" variant="outline" aria-label="Previous day" onClick={() => onChange(addCalendarDays(date,-1))}><ChevronLeft className="size-4" /></Button><span className="text-sm font-semibold text-forest">{formatCalendarDate(date,{weekday:'long',day:'numeric',month:'short'})}</span><Button size="icon" variant="outline" aria-label="Next day" onClick={() => onChange(addCalendarDays(date,1))}><ChevronRight className="size-4" /></Button></div><div className="flex items-center gap-2"><Button variant="outline" size="sm" onClick={() => onChange(today)}>Today</Button><Input aria-label={dateLabel} className="w-40" type="date" value={date} onChange={(e) => e.target.value && onChange(e.target.value)} /></div></div>
    {children ?? <div className="grid grid-cols-7 gap-1.5">{Array.from({length:7},(_,i) => addCalendarDays(today,i-3)).map((day) => <button key={day} type="button" aria-pressed={date===day} aria-label={formatCalendarDate(day,{weekday:'long',day:'numeric',month:'long'})} onClick={() => onChange(day)} className={`rounded-xl border px-1 py-2.5 text-center transition-colors ${date===day ? 'border-brand bg-brand text-white' : 'border-line bg-card text-forest hover:bg-sage/40'}`}><span className="block text-[11px] opacity-75">{formatCalendarDate(day,{weekday:'short'})}</span><strong className="mt-1 block text-base">{day.slice(-2)}</strong></button>)}</div>}
  </div>;
}
