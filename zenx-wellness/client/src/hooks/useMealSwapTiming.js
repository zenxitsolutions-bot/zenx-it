import { useEffect, useMemo, useState } from 'react';
import { useViewerTimezone } from './useViewerTimezone';
import { mealSwapAvailability, mealSwapDeadline } from '../lib/mealSwapTiming';

// Refresh at the next cutoff and on return to the tab, without polling every meal.
export function useMealSwapTiming(plan) {
  const { timezone } = useViewerTimezone();
  const [now, setNow] = useState(Date.now);
  const week = plan?.week, meals = plan?.meals;
  const deadlines = useMemo(() => new Map((meals ?? []).map((meal) => [meal, mealSwapDeadline(week, meal, timezone)])), [week, meals, timezone]);
  useEffect(() => {
    const refresh = () => setNow(Date.now());
    const current = Date.now();
    const next = Math.min(...[...deadlines.values()].filter((deadline) => deadline != null && deadline > current));
    const timer = Number.isFinite(next) ? setTimeout(refresh, Math.min(next - current, 2_147_483_647)) : null;
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [deadlines, now]);
  return (meal) => mealSwapAvailability(deadlines.get(meal), Date.now());
}
