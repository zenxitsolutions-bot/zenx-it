import { dateForWeekdaySlot } from '../utils/calendarDate.js';
import { effectiveTimezone, formatInZone } from './timezoneService.js';

// Meal dates are civil days. Compare them with the client's day, never the host's day:
// an evening meal in America/Chicago is still current after UTC has crossed midnight.
export function canRequestMealSwap({ week, day, user, now = new Date() }) {
  const mealDate = dateForWeekdaySlot(week, day);
  const today = formatInZone(now, effectiveTimezone(user), 'yyyy-MM-dd');
  return !mealDate || mealDate >= today;
}
