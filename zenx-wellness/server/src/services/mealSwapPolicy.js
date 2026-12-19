import { dateForWeekdaySlot } from '../utils/calendarDate.js';
import { templateTimeMinutes } from '../lib/planTemplate.js';
import { effectiveTimezone, formatInZone, wallClockToUtc } from './timezoneService.js';

// A meal's date/time belongs to the client's local calendar, not the server's clock zone.
// Convert once to an instant so a passed slot cannot reopen during a DST clock rollback.
export function canRequestMealSwap({ week, day, time, user, now = new Date() }) {
  const mealDate = dateForWeekdaySlot(week, day);
  const minute = templateTimeMinutes(time);
  if (!mealDate || minute === null) return false;
  const clock = `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
  const timezone = effectiveTimezone(user);
  const scheduled = wallClockToUtc(mealDate, clock, timezone);
  if (!Number.isFinite(scheduled.getTime()) || formatInZone(scheduled, timezone, 'yyyy-MM-dd HH:mm') !== `${mealDate} ${clock}`) return false;
  return scheduled.getTime() > new Date(now).getTime();
}
