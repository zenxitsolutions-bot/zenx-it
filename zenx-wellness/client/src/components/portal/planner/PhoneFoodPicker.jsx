import { useState } from 'react';
import { Check, Search } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { RecipeMedia } from '../dietitian/RecipeMedia';
import { plannerDayLabel } from '@/lib/plannerDayLabels';
import { PLANNER_SLOTS, plannerTime, isPlannerTime } from '@/lib/wellnessPlanner';
export function PhoneFoodPicker({ target, dates, recipes, timeForMeal = plannerTime, loading, error, onRetry, disabled, onClose, onAssign, relativeDays = false }) {
  const [search,setSearch] = useState('');
  const [recipeId,setRecipeId] = useState('');
  const [mealType,setMealType] = useState(target.mealType);
  const [time,setTime] = useState(() => timeForMeal(target.mealType));
  const [chosen,setChosen] = useState([target.date]);
  const filtered = recipes.filter((recipe) => (recipe.title ?? '').toLowerCase().includes(search.trim().toLowerCase()));
  const selected = recipes.find((recipe) => recipe._id===recipeId);
  const mealTypes = [...new Set([...PLANNER_SLOTS.map((slot) => slot.label),target.mealType])];
  const validDates = chosen.filter((date) => dates.includes(date));
  function assign() {
    if (!selected || disabled || !validDates.length || !isPlannerTime(time)) return;
    const result = onAssign({recipeId,dates:validDates,mealType,time});
    if (result?.added) onClose();
  }
  return <Dialog open onOpenChange={(open) => !open && onClose()}><DialogContent className="phone-food-picker flex h-[calc(100dvh-24px)] flex-col gap-3 sm:max-w-lg">
    <DialogHeader className="shrink-0 pr-8"><DialogTitle>Add food</DialogTitle><DialogDescription>{plannerDayLabel(target.date,dates,relativeDays,{weekday:'short',month:'short',day:'numeric'})} ? Tap a food, then Add to plan. No dragging needed.</DialogDescription></DialogHeader>
    <div className="grid shrink-0 grid-cols-2 gap-3"><label className="text-xs text-muted-foreground">Meal<select value={mealType} onChange={(e) => {setMealType(e.target.value);setTime(timeForMeal(e.target.value));}} className="mt-1 h-11 w-full rounded-lg border border-line bg-cream px-2 text-forest">{mealTypes.map((type) => <option key={type}>{type}</option>)}</select></label><label className="text-xs text-muted-foreground">Time<Input className="mt-1" value={time} onChange={(e) => setTime(e.target.value)} aria-invalid={!isPlannerTime(time)} placeholder="8:00 AM" /></label></div>
    <label className="relative block shrink-0"><Search aria-hidden="true" className="absolute left-3 top-3.5 size-4 text-muted-foreground" /><Input aria-label="Search food to assign" placeholder="Search food, e.g. idli, dal..." className="pl-9" value={search} onChange={(e) => setSearch(e.target.value)} /></label>
    <div className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain pr-1" aria-label="Available foods">{loading ? <p className="p-3 text-sm">Loading foods...</p> : error ? <div role="alert">Could not load foods. <Button variant="outline" onClick={onRetry}>Retry</Button></div> : !filtered.length ? <p className="p-3 text-sm text-muted-foreground">No foods found. Try another name.</p> : filtered.slice(0,60).map((recipe) => <button key={recipe._id} type="button" aria-pressed={recipeId===recipe._id} disabled={disabled} onClick={() => setRecipeId(recipe._id)} className={'flex min-h-18 w-full items-center gap-3 rounded-xl border p-3 text-left disabled:opacity-50 '+(recipeId===recipe._id ? 'border-brand bg-sage/50' : 'border-line bg-card')}><RecipeMedia recipe={recipe} className="size-12 shrink-0 rounded-lg" /><span className="min-w-0 flex-1"><strong className="line-clamp-2 text-sm text-forest">{recipe.title}</strong><span className="block text-xs text-muted-foreground">{recipe.mealType}{recipe.kcal ? ' ? '+recipe.kcal+' kcal' : ''}</span></span>{recipeId===recipe._id && <Check className="size-5 shrink-0 text-brand" aria-hidden="true" />}</button>)}{filtered.length>60 && <p className="p-2 text-xs text-muted-foreground">Search to narrow {filtered.length} foods.</p>}</div>
    <div className="shrink-0 space-y-2 border-t border-line pt-3"><p className="text-sm font-medium">Assign to one or more {relativeDays ? 'days' : 'dates'}</p><div className="max-h-28 overflow-y-auto rounded-lg border border-line p-2"><div className="mb-2 flex gap-2"><Button variant="ghost" size="sm" onClick={() => setChosen(dates)}>All {relativeDays ? 'days' : 'dates'}</Button><Button variant="ghost" size="sm" onClick={() => setChosen([target.date])}>This {relativeDays ? 'day' : 'date'} only</Button></div><div className="flex flex-wrap gap-2">{dates.map((date) => <label key={date} className="flex min-h-11 items-center gap-2 rounded-lg border border-line px-2 text-xs"><input type="checkbox" checked={chosen.includes(date)} onChange={(e) => setChosen((current) => e.target.checked ? [...current,date] : current.filter((day) => day!==date))} />{plannerDayLabel(date,dates,relativeDays,{month:'short',day:'numeric'})}</label>)}</div></div>
      {selected && <p className="truncate text-xs text-muted-foreground">{selected.title} ? {mealType} ? {time}</p>}
      <Button className="w-full" disabled={!selected || disabled || loading || error || !validDates.length || !isPlannerTime(time)} onClick={assign}>Add to {validDates.length===1 ? mealType : validDates.length+(relativeDays ? ' days' : ' dates')}</Button><p className="text-[11px] text-muted-foreground">Existing foods are kept. Meal changes follow draft/publish controls.</p>
    </div>
  </DialogContent></Dialog>;
}
