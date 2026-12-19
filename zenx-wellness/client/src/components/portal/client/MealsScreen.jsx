import { CarePageHero } from '@/components/portal/shared/CarePageHero';
import { ClientDailyActivities } from '@/components/portal/activities/ClientDailyActivities';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/portal/shared/EmptyState';
import { useCurrentPlan, useUpdateMealStatus } from '@/hooks/usePlans';
import { useMealSwapTiming } from '@/hooks/useMealSwapTiming';
import { getDayKeyForDate, groupMealsByDay } from '@/lib/clientPortal';
import { formatCalendarDate, planRangeDates, toLocalCalendarDate } from '@/lib/calendarDate';
import { ClientDailyMeals } from './ClientDailyMeals';
import { DownloadPlanPdfButton } from '@/components/portal/shared/DownloadPlanPdfButton';
import { Utensils, Dumbbell } from 'lucide-react';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';

export function MealsScreen() {
  // Placeholder until the plan loads. The effect then selects today when it sits inside this
  // plan's window, or the plan's first civil day (Wednesday on a Wed–Tue week).
  const [selectedDay, setSelectedDay] = useState('');
  const { plan, isLoading, isError, refetch } = useCurrentPlan();
  const updateMeal = useUpdateMealStatus();
  const swapAvailability = useMealSwapTiming(plan);

  // Sets the default tab once per distinct plan week — never re-runs on a background refetch of
  // the same plan (e.g. after toggling a meal's eaten status), so it doesn't yank the user back to
  // "today" after they've deliberately switched tabs.
  const defaultedForWeekRef = useRef(null);
  useEffect(() => {
    if (!plan?.week || defaultedForWeekRef.current === plan.week) return;
    defaultedForWeekRef.current = plan.week;
    const todayKey = getDayKeyForDate(plan.week, new Date(), plan.weekEnd);
    setSelectedDay(todayKey ?? planRangeDates(plan.week, plan.weekEnd)[0]);
  }, [plan?.week, plan?.weekEnd]);

  const mealsByDay = groupMealsByDay(plan);
  const dayMeals = mealsByDay[selectedDay] ?? [];

  function toggle(meal, field) {
    if (!plan) return;
    const next = !meal[field];
    if (field === 'swapRequested' && next && !swapAvailability(meal).allowed) {
      toast.error(swapAvailability(meal).reason);
      return;
    }
    updateMeal.mutate(
      { planId: plan._id, mealIndex: plan.meals.indexOf(meal), [field]: next },
      {
        onError: (error) => toast.error(error.response?.data?.error || "That didn't save — please try again."),
        onSuccess: () => {
          if (field === 'swapRequested' && next) {
            toast.success('Swap requested — your dietitian has been notified.');
          }
        },
      }
    );
  }

  return (
    <div className="portal-page">
      <CarePageHero eyebrow="YOUR DAILY RHYTHM" title="Eat well. Move gently." description={plan ? `${plan.title} | ${formatCalendarDate(plan.week)} - ${formatCalendarDate(plan.weekEnd)}` : 'Your meals and movement, planned with care. Choose a tab to get started.'} icon={Utensils} action={plan ? <DownloadPlanPdfButton planId={plan._id} /> : null} />

      <Tabs defaultValue="meals">
        <TabsList className="mb-5"><TabsTrigger value="meals"><Utensils className="mr-2 size-4" aria-hidden="true" />Meals</TabsTrigger><TabsTrigger value="activities"><Dumbbell className="mr-2 size-4" aria-hidden="true" />Activities</TabsTrigger></TabsList>
        <TabsContent value="activities"><ClientDailyActivities date={selectedDay || toLocalCalendarDate()} onDateChange={setSelectedDay} /></TabsContent>
        <TabsContent value="meals">
      {isLoading ? (
        <div className="grid gap-3">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      ) : isError ? (
        <EmptyState
          title="Couldn't load your meal plan"
          description="Something went wrong on our end."
          action={
            <button type="button" onClick={() => refetch()} className="text-sm font-semibold text-coral hover:underline">
              Try again
            </button>
          }
        />
      ) : !plan ? (
        <EmptyState
          icon={Utensils}
          title="No meal plan yet"
          description="Your dietitian hasn't published a weekly plan for you yet — check back soon."
        />
      ) : (
        <ClientDailyMeals plan={plan} date={selectedDay || plan.week} meals={dayMeals} onDateChange={setSelectedDay} onToggle={toggle} isPending={updateMeal.isPending} swapAvailability={swapAvailability} />
      )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
