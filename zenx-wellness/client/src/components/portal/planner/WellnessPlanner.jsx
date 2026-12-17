import { PhoneFoodPicker } from './PhoneFoodPicker';
import { usePhoneLayout } from '@/hooks/usePhoneLayout';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';
import { hasPermission } from '@/lib/permissions';
import { dateForMealDay, formatCalendarDate } from '@/lib/calendarDate';
import { PLANNER_SLOTS, plannerDays } from '@/lib/wellnessPlanner';
import { useActivities, useActivityAssignments, useActivityAction } from '@/hooks/useActivities';
import { ActivityDetails } from '../activities/ActivityDetails';
import { PlannerLibrary } from './PlannerLibrary';
import { PlannerMealSlot } from './PlannerMealSlot';
import { PlannerMovementSlot } from './PlannerMovementSlot';
import { PlannerMultiAssign } from './PlannerMultiAssign';

export function WellnessPlanner({ client, dates, week, meals, recipes, ready, busy, recipesLoading, recipesError, onRetryRecipes, canAssignFood, allowSwaps, onAssignFood, onAssignFoodDates, onAssignActivity, onEditMeal, onAddMeal, activeDay }) {
  const { user } = useAuth();
  const phone = usePhoneLayout();
  const libraryRef = useRef(null);
  const [foodTarget,setFoodTarget] = useState(null);
  const [phoneDay,setPhoneDay] = useState(null);
  const [libraryOpen,setLibraryOpen] = useState(false);
  const canViewActivities = hasPermission(user,'activity_plans.view');
  const canBrowseActivities = hasPermission(user,'activities.view');
  const canBrowseFood = hasPermission(user,'recipes.view');
  const canAssignActivities = canViewActivities && hasPermission(user,'activity_plans.manage') && !busy;
  const library = useActivities(canBrowseActivities);
  const assignments = useActivityAssignments({ client, from: dates[0], to: dates.at(-1), enabled: Boolean(client) && canViewActivities });
  const remove = useActivityAction('removeActivityAssignment');
  const [kind,setKind] = useState(canBrowseFood ? 'food' : 'activity');
  const [selected,setSelected] = useState(null);
  const [pending,setPending] = useState(null);
  const [details,setDetails] = useState(null);
  const [page,setPage] = useState(0);
  const [weekends,setWeekends] = useState(false);
  useEffect(() => { setSelected(null); setPending(null); setFoodTarget(null); setPage(0); }, [client,dates]);
  useEffect(() => { const index=dates.indexOf(activeDay); if(index>=0) {setPage(Math.floor(index/7)); if([0,6].includes(new Date(activeDay+'T00:00:00Z').getUTCDay()))setWeekends(true);} }, [activeDay,dates]);
  const safePage = Math.min(page,Math.max(0,Math.ceil(dates.length/7)-1));
  const shown = plannerDays(dates,safePage,weekends);
  const phoneDates = dates.slice(safePage*7,safePage*7+7);
  const selectedPhoneDay = phoneDates.includes(phoneDay) ? phoneDay : phoneDates.includes(activeDay) ? activeDay : phoneDates[0];
  const gridDates = phone ? (selectedPhoneDay ? [selectedPhoneDay] : []) : shown;
  const slots = useMemo(() => [...new Set([...PLANNER_SLOTS.map((slot)=>slot.label), ...meals.filter((meal)=>meal.mealType==='Custom').map((meal)=>meal.customMealType || 'Custom')])], [meals]);
  useEffect(() => { if (phone && libraryOpen && pending?.kind === 'activity') libraryRef.current?.scrollIntoView({block:'start'}); }, [phone,libraryOpen,pending]);
  function requestActivity(values) {
    onAssignActivity({...values,onAssigned:()=>{setSelected(null);setPending(null);setLibraryOpen(false);}});
  }
  function pick(value) {
    setSelected(value);
    setLibraryOpen(false);
    if (!pending || value.kind!==pending.kind || !ready) return;
    if(value.kind==='food') onAssignFood({ ...pending,recipeId:value.item._id });
    else requestActivity({ activity:value.item,date:pending.date });
    setPending(null);
  }
  function add(kind,target) {
    if (phone && kind==='food' && ready && canAssignFood && canBrowseFood && !busy) {setFoodTarget(target);return;}
    if(selected?.kind===kind) {
      if(kind==='food') onAssignFood({ ...target, recipeId:selected.item._id });
      else requestActivity({ activity:selected.item,date:target.date });
    } else {setLibraryOpen(true);setKind(kind);setPending({kind,...target});toast.info(`Select ${kind==='food'?'a food':'an activity'} from the library.`);}
  }
  return <div className="workspace-planner grid min-w-0 items-start gap-5 xl:grid-cols-[280px_minmax(0,1fr)]">
    <div className="min-w-0 min-[650px]:contents"><Button variant="outline" className="mb-3 w-full min-[650px]:hidden" aria-haspopup={phone && canAssignFood && canBrowseFood && ready ? 'dialog' : undefined} aria-expanded={phone && canAssignFood && canBrowseFood && ready ? Boolean(foodTarget) : libraryOpen} aria-controls={phone && canAssignFood && canBrowseFood && ready ? undefined : 'phone-planner-library'} onClick={() => phone && canAssignFood && canBrowseFood && ready ? setFoodTarget({date:selectedPhoneDay,mealType:'Breakfast'}) : setLibraryOpen((open) => !open)}>{phone && canAssignFood && canBrowseFood && ready ? 'Add food to plan' : libraryOpen ? 'Close library' : 'Browse foods & activities'}</Button><Button variant="ghost" className="mb-3 w-full min-[650px]:hidden" onClick={() => {setKind('activity');setLibraryOpen((open) => !open);}} disabled={!canBrowseActivities}>{libraryOpen ? 'Close library' : 'Browse activities'}</Button><div ref={libraryRef} style={{scrollMarginTop:80}} id="phone-planner-library" className={libraryOpen ? 'min-[650px]:contents' : 'hidden min-[650px]:contents'}>
    <PlannerLibrary recipes={recipes} activities={library.data??[]} kind={kind} onKindChange={setKind} selected={selected} onSelect={pick} canFood={canAssignFood||allowSwaps} canActivities={canAssignActivities} busy={busy} loading={kind==='food'?recipesLoading:library.isLoading} error={kind==='food'?recipesError:library.isError} onRetry={kind==='food'?onRetryRecipes:library.refetch} canBrowseFood={canBrowseFood} canBrowseActivities={canBrowseActivities} />
    </div></div>
    <div className="min-w-0 space-y-4">
      <section className="min-w-0 overflow-hidden rounded-card border border-line bg-card shadow-soft">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-4"><div><h2 className="text-xl text-forest">This week</h2><p className="mt-1 text-xs text-muted-foreground">{shown.length ? `${formatCalendarDate(shown[0],{month:'short',day:'numeric'})} – ${formatCalendarDate(shown.at(-1),{month:'short',day:'numeric'})}` : 'Choose a client and dates to start'}</p></div><div className="flex flex-wrap items-center gap-3"><label className="hidden min-[650px]:flex items-center gap-1.5 text-xs text-muted-foreground"><input type="checkbox" checked={weekends} onChange={(e)=>setWeekends(e.target.checked)} />Show weekend</label><Button variant="outline" size="icon-sm" aria-label="Previous plan week" disabled={safePage===0} onClick={()=>setPage(safePage-1)}><ChevronLeft className="size-4" /></Button><Button variant="outline" size="icon-sm" aria-label="Next plan week" disabled={(safePage+1)*7>=dates.length} onClick={()=>setPage(safePage+1)}><ChevronRight className="size-4" /></Button>{canAssignFood && <Button size="sm" variant="outline" disabled={!ready||busy} onClick={()=>onAddMeal(phone ? selectedPhoneDay : shown[0])}><Plus className="size-3.5" />Custom meal</Button>}</div></div>
        <div className="flex gap-2 overflow-x-auto border-b border-line p-3 min-[650px]:hidden" role="group" aria-label="Planner date">{phoneDates.map((date) => <Button key={date} variant={date===selectedPhoneDay ? 'default' : 'outline'} className="h-12 shrink-0" aria-pressed={date===selectedPhoneDay} onClick={() => setPhoneDay(date)}>{formatCalendarDate(date,{weekday:'short',day:'numeric'})}</Button>)}</div>
        {!ready ? <div className="grid min-h-80 place-items-center p-8 text-center"><div><h3 className="text-lg font-semibold text-forest">Your week starts here</h3><p className="mt-2 max-w-sm text-sm text-muted-foreground">Choose a client, start date and end date above. Food and activities are ready in the library.</p></div></div> : <div className="overflow-x-auto"><div className="grid" style={{gridTemplateColumns:`repeat(${gridDates.length}, minmax(168px, 1fr))`}}>
          {gridDates.map((date)=><section key={date} className="min-w-0 border-r border-line last:border-r-0"><h3 className="border-b border-line bg-sage/70 px-3 py-3 text-center text-sm font-semibold text-forest">{formatCalendarDate(date,{weekday:'short',day:'numeric'})}</h3>
            {slots.map((type)=><PlannerMealSlot key={type} date={date} type={type} meals={meals.filter((meal)=>dateForMealDay(week,meal.day)===date&&(meal.mealType==='Custom'?(meal.customMealType||'Custom'):meal.mealType)===type)} recipes={recipes} canAssign={canAssignFood&&PLANNER_SLOTS.some((s)=>s.label===type)} allowSwaps={allowSwaps} busy={busy} onAdd={(target)=>add('food',target)} onEdit={onEditMeal} />)}
            {canViewActivities && <PlannerMovementSlot date={date} assignments={(assignments.data??[]).filter((item)=>item.date===date)} canAssign={canAssignActivities} loading={assignments.isLoading} error={assignments.isError} onAdd={(target)=>add('activity',target)} onDetails={(item)=>setDetails({...item.activity,target:item.target,sets:item.sets,assignment:item})} removing={remove.isPending} onRemove={(id)=>remove.mutate(id,{onError:()=>toast.error('Could not remove activity.')})} />}
          </section>)}
        </div></div>}
        <div className="border-t border-line bg-mist px-4 py-3 text-xs leading-relaxed text-muted-foreground">Meal changes follow draft/publish controls above. Activities are visible to the client as soon as assigned.{!phone && !weekends?' Weekends are hidden; turn on Show weekend to view them.':''}{assignments.isError && <Button className="ml-2" size="sm" variant="outline" onClick={()=>assignments.refetch()}>Retry activities</Button>}</div>
      </section>
      <PlannerMultiAssign selected={phone && selected?.kind==='food' ? null : selected} dates={dates} visibleDates={phone ? phoneDates : shown} ready={ready} disabled={busy || (selected?.kind==='food'?!canAssignFood:!canAssignActivities)} onClose={()=>setSelected(null)} onAssign={(values)=>values.kind==='food'?onAssignFoodDates({recipeId:values.item._id,dates:values.dates,mealType:values.mealType,time:values.time}):requestActivity({activity:values.item,date:values.dates[0],dates:values.dates})} />
    </div>
    {phone && foodTarget && <PhoneFoodPicker key={client+'|'+dates.join(',')+'|'+foodTarget.date+'|'+foodTarget.mealType} target={foodTarget} dates={dates} recipes={recipes} loading={recipesLoading} error={recipesError} onRetry={onRetryRecipes} disabled={!ready || busy || !canAssignFood || !canBrowseFood} onClose={() => setFoodTarget(null)} onAssign={onAssignFoodDates} />}
    {details && <ActivityDetails activity={details} assignment={details.assignment} onClose={()=>setDetails(null)} />}
  </div>;
}
