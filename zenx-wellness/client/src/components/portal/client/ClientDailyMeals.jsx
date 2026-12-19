import { Sparkles, Utensils } from 'lucide-react';
import { ActivityDayPicker } from '@/components/portal/activities/ActivityDayPicker';
import { Progress } from '@/components/ui/progress';
import { EmptyState } from '@/components/portal/shared/EmptyState';
import { computeMealCompletion } from '@/lib/clientPortal';
import { toLocalCalendarDate } from '@/lib/calendarDate';
import { DayTabs } from './DayTabs';
import { MealCard } from './MealCard';

export function ClientDailyMeals({ plan, date, meals, onDateChange, onToggle, isPending, swapAvailability }) {
  const daily = computeMealCompletion({ meals });
  const weekly = computeMealCompletion(plan);
  return <section className="space-y-5" aria-label="Your meal plan">
    <div className="grid gap-5 rounded-card border border-line bg-card p-5 lg:grid-cols-[minmax(0,1fr)_280px]">
      <div><div className="mb-4 flex items-center gap-2"><Utensils className="size-5 text-brand" aria-hidden="true" /><h2 className="text-xl font-semibold text-forest">Nourish your day</h2></div>
        <ActivityDayPicker date={date} today={toLocalCalendarDate()} onChange={onDateChange} dateLabel="Meal plan date"><DayTabs weekStart={plan.week} weekEnd={plan.weekEnd} selectedDay={date} onSelect={onDateChange} /></ActivityDayPicker>
      </div>
      <aside className="flex flex-col justify-center rounded-2xl bg-forest p-5 text-white"><Sparkles className="mb-3 size-5 text-sage" aria-hidden="true" /><p className="text-sm text-white/75">Your daily progress</p><p className="mt-2 text-3xl font-semibold">{daily.completed}<span className="text-lg font-normal text-white/60"> / {daily.total}</span></p><p className="mt-1 text-xs text-white/75">Meals enjoyed</p><Progress aria-label="Daily meal completion" className="mt-4 bg-white/20 [&>div]:bg-sage" value={daily.total ? daily.completed / daily.total * 100 : 0} /><p className="mt-3 text-xs text-white/75">{weekly.completed} of {weekly.total} meals completed across this plan.</p></aside>
    </div>
    {meals.length ? <div className="grid items-start gap-4 md:grid-cols-2 2xl:grid-cols-3">{meals.map((meal) => {
      const swap = swapAvailability(meal);
      return <MealCard key={`${meal.day}-${meal.time}-${meal.mealType}`} meal={meal} isPending={isPending} canRequestSwap={swap.allowed} swapUnavailableReason={swap.reason} onToggleEaten={() => onToggle(meal,'completed')} onToggleSwap={() => onToggle(meal,'swapRequested')} />;
    })}</div> : <EmptyState icon={Utensils} title="No meals planned for this day" description="Choose another date to explore the meals your dietitian has planned." />}
  </section>;
}
