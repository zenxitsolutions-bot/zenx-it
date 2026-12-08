import { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { formatCalendarDate } from '@/lib/calendarDate';

export function MultiDateMealDialog({ dates, initialDate, recipeTitle, time, onApply, onClose }) {
  const [selected, setSelected] = useState([initialDate]);
  return <Dialog open onOpenChange={(open) => !open && onClose()}>
    <DialogContent>
      <DialogHeader>
        <DialogTitle>Assign food to multiple dates</DialogTitle>
        <DialogDescription>{recipeTitle} at {time}. Choose dates within this plan. Existing food at this time will be kept; occupied dates will be skipped.</DialogDescription>
      </DialogHeader>
      <div className="flex gap-3">
        <Button variant="outline" onClick={() => setSelected(dates)}>Select all dates</Button>
        <Button variant="ghost" onClick={() => setSelected([])}>Clear</Button>
      </div>
      <div className="grid max-h-72 grid-cols-2 gap-2 overflow-y-auto">
        {dates.map((date) => <label key={date} className="flex cursor-pointer items-center gap-2 rounded-lg border p-3 text-sm">
          <input type="checkbox" checked={selected.includes(date)} onChange={(event) => setSelected((current) => event.target.checked ? [...current, date] : current.filter((value) => value !== date))} />
          {formatCalendarDate(date, { weekday: 'short', month: 'short', day: 'numeric' })}
        </label>)}
      </div>
      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={onClose}>Cancel</Button>
        <Button disabled={!selected.length} onClick={() => onApply(selected)}>Assign to {selected.length} {selected.length === 1 ? 'date' : 'dates'}</Button>
      </div>
    </DialogContent>
  </Dialog>;
}
