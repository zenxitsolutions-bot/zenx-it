import { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { plannerDayLabel } from '@/lib/plannerDayLabels';
import { isPlannerTime } from '@/lib/wellnessPlanner';

export function MultiDateMealDialog({ dates, initialDate, recipeTitle, mealType, time, disabled, onApply, onClose, relativeDays = false }) {
  const [selected, setSelected] = useState([initialDate]);
  const [mealTime, setMealTime] = useState(time);
  return <Dialog open onOpenChange={(open) => !open && onClose()}>
    <DialogContent className="max-h-[90dvh] overflow-y-auto">
      <DialogHeader>
        <DialogTitle>Assign food to your plan</DialogTitle>
        <DialogDescription>{recipeTitle} · {mealType}. Keep this {relativeDays ? 'day' : 'date'} or select more {relativeDays ? 'days' : 'dates'} for the same meal. Different foods can use different times; duplicate foods will be skipped.</DialogDescription>
      </DialogHeader>
      <label className="block text-sm">Meal time<Input className="mt-1" value={mealTime} onChange={(event) => setMealTime(event.target.value)} aria-invalid={!isPlannerTime(mealTime)} placeholder="1:00 PM" /></label>
      <div className="flex gap-3">
        <Button variant="outline" onClick={() => setSelected(dates)}>Select all {relativeDays ? 'days' : 'dates'}</Button>
        <Button variant="ghost" onClick={() => setSelected([])}>Clear</Button>
      </div>
      <div className="grid max-h-72 grid-cols-2 gap-2 overflow-y-auto">
        {dates.map((date) => <label key={date} className="flex cursor-pointer items-center gap-2 rounded-lg border p-3 text-sm">
          <input type="checkbox" checked={selected.includes(date)} onChange={(event) => setSelected((current) => event.target.checked ? [...current, date] : current.filter((value) => value !== date))} />
          {plannerDayLabel(date, dates, relativeDays, { weekday: 'short', month: 'short', day: 'numeric' })}
        </label>)}
      </div>
      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={onClose}>Cancel</Button>
        <Button disabled={disabled || !selected.length || !isPlannerTime(mealTime)} onClick={() => onApply(selected,mealTime)}>Assign to {selected.length} {relativeDays ? (selected.length === 1 ? 'day' : 'days') : (selected.length === 1 ? 'date' : 'dates')}</Button>
      </div>
    </DialogContent>
  </Dialog>;
}
