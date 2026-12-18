import { useEffect, useState } from 'react';
import { Dumbbell, Utensils, Search } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { PlannerLibraryItem } from './PlannerLibraryItem';
export function PlannerLibrary({ recipes, activities, kind, onKindChange, selected, onSelect, canFood, canActivities, busy, loading, error, onRetry, canBrowseFood, canBrowseActivities, foodOnly = false }) {
  const [search, setSearch] = useState(''); const [category, setCategory] = useState('All');
  useEffect(() => { setCategory('All'); setSearch(''); }, [kind]);
  const items = kind === 'food' ? recipes : activities;
  const categories = [...new Set(items.map((item) => item.mealType ?? item.category))];
  const filtered = items.filter((item) => (category === 'All' || (item.mealType ?? item.category) === category) && `${item.title ?? item.name} ${item.equipment ?? ''}`.toLowerCase().includes(search.toLowerCase()));
  const disabled = busy || !(kind === 'food' ? canFood : canActivities);
  function changeKind(value) { onKindChange(value); setCategory('All'); }
  return <aside className="workspace-library h-fit rounded-card border border-line bg-card p-4 shadow-soft xl:sticky xl:top-24">
    <h2 className="mb-3 text-xl text-forest">Add to plan</h2>
    <div className="mb-3 flex gap-2" role="group" aria-label="Planner library"><Button className="flex-1" size="sm" variant={kind === 'food' ? 'default' : 'outline'} disabled={!canBrowseFood} onClick={() => changeKind('food')}><Utensils className="size-3.5" />Food</Button>{!foodOnly && <Button className="flex-1" size="sm" variant={kind === 'activity' ? 'default' : 'outline'} disabled={!canBrowseActivities} onClick={() => changeKind('activity')}><Dumbbell className="size-3.5" />Activities</Button>}</div>
    <label className="relative mb-3 block"><Search className="pointer-events-none absolute left-3 top-3 size-4 text-muted-foreground" /><Input aria-label="Search planner library" className="pl-9" placeholder={kind === 'food' ? 'Search food...' : 'Search activities...'} value={search} onChange={(e) => setSearch(e.target.value)} /></label>
    <select aria-label="Library category" value={category} onChange={(e) => setCategory(e.target.value)} className="mb-3 h-10 w-full rounded-lg border border-line bg-cream px-3 text-sm"><option value="All">All categories</option>{categories.map((value) => <option key={value}>{value}</option>)}</select>
    <div className="grid max-h-[480px] gap-2 overflow-y-auto pr-1">
      {loading ? <p className="py-5 text-sm text-muted-foreground">Loading library...</p> : error ? <div role="alert" className="text-sm">Could not load the library. <Button variant="outline" onClick={onRetry}>Retry</Button></div> : !filtered.length ? <p className="py-5 text-sm text-muted-foreground">No matching items.</p> : filtered.slice(0,60).map((item) => <PlannerLibraryItem key={kind+item._id} item={item} kind={kind} disabled={disabled} selected={selected?.kind===kind && selected.item._id===item._id} onSelect={() => onSelect({ kind, item })} />)}
      {filtered.length > 60 && <p className="text-xs text-muted-foreground">Showing 60 of {filtered.length}. Search to narrow the list.</p>}
    </div>
    <p className="mt-4 rounded-lg bg-sage/50 p-3 text-xs leading-relaxed text-muted-foreground">Drag the grip onto a day, or select an item and click +. Select several dates below the schedule to assign the same item.</p>
  </aside>;
}
