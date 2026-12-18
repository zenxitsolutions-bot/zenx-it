import { useEffect, useState } from 'react';
import { X, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { plannerDayLabel } from '@/lib/plannerDayLabels';
import { PLANNER_SLOTS, isPlannerTime, initialAssignmentDates, nextPlannerTime } from '@/lib/wellnessPlanner';
export function PlannerMultiAssign({ selected, dates, visibleDates, activeDay, meals = [], week, ready, disabled, onAssign, onClose, relativeDays = false }) {
  const [chosen, setChosen] = useState([]);
  const [type, setType] = useState('Breakfast');
  const [time, setTime] = useState('8:00 AM');
  const viewKey = visibleDates.join(',');
  const initialType = PLANNER_SLOTS.some((s) => s.label === selected?.item.mealType) ? selected.item.mealType : 'Breakfast';
  const suggestedTime = nextPlannerTime(meals,week,initialAssignmentDates(dates,visibleDates,activeDay)[0],initialType);
  useEffect(() => { setChosen(initialAssignmentDates(dates, viewKey.split(',').filter(Boolean), activeDay)); setType(initialType); setTime(suggestedTime); }, [selected, dates, viewKey, activeDay, initialType, suggestedTime]);
  if (!selected) return null;
  return <section aria-label={relativeDays ? 'Assign selected item to multiple days' : 'Assign selected item to multiple dates'} className="sticky bottom-20 min-[1050px]:bottom-4 z-20 space-y-3 rounded-card border border-brand/25 bg-card p-4 shadow-lift">
    <div className="flex flex-wrap items-center gap-3"><strong className="mr-auto text-sm text-forest">{selected.item.title ?? selected.item.name}</strong>{selected.kind === 'food' && <><select aria-label="Meal slot" value={type} onChange={(e) => { setType(e.target.value); setTime(nextPlannerTime(meals,week,chosen[0],e.target.value)); }} className="h-9 rounded-lg border border-line bg-cream px-2 text-xs">{PLANNER_SLOTS.map((s) => <option key={s.label}>{s.label}</option>)}</select><Input aria-label="Meal time" className="h-9 w-28" value={time} onChange={(e) => setTime(e.target.value)} placeholder="8:00 AM" /></>}<button type="button" onClick={onClose} aria-label="Clear selected library item" className="rounded p-1 hover:bg-sage"><X className="size-4" /></button></div>
    <div className="flex flex-wrap items-center gap-2"><span className="mr-1 text-xs text-muted-foreground">Apply to multiple {relativeDays ? 'days' : 'dates'}</span>{visibleDates.map((date) => <label key={date} className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-line px-2 py-1.5 text-xs"><input type="checkbox" checked={chosen.includes(date)} onChange={(e) => setChosen((current) => e.target.checked ? [...current,date] : current.filter((d) => d!==date))} />{plannerDayLabel(date,dates,relativeDays,{weekday:'short',day:'numeric'})}</label>)}<Button variant="ghost" size="sm" disabled={!dates.length} onClick={() => setChosen(chosen.length===dates.length ? [] : dates)}>{chosen.length===dates.length ? (relativeDays ? 'Clear days' : 'Clear dates') : (relativeDays ? 'All plan days' : 'All plan dates')}</Button><Button className="ml-auto" disabled={!ready || disabled || !chosen.length || (selected.kind === 'food' && !isPlannerTime(time))} onClick={() => { const result = onAssign({ ...selected, dates: chosen, mealType: type, time }); if (selected.kind === 'food' && result?.added > 0) onClose(); }}><Check className="size-4" />{selected.kind === 'activity' ? 'Set targets for' : 'Assign to'} {chosen.length} {chosen.length===1?'day':'days'}</Button></div>
    {chosen.some((date) => !visibleDates.includes(date)) && <p className="text-xs text-muted-foreground">{chosen.filter((date) => !visibleDates.includes(date)).length} selected {relativeDays ? 'days' : 'dates'} are outside this view.</p>}
    {!ready && <p className="text-xs text-muted-foreground">{relativeDays ? 'Choose the number of plan days above before assigning.' : 'Choose a client and plan dates above before assigning.'}</p>}
  </section>;
}
