import { formatInTimeZone, fromZonedTime } from 'date-fns-tz';
import { mealTimeMinutes } from '../../../shared/mealTime.js';
import { dateForMealDay } from './calendarDate.js';

export function mealSwapDeadline(week, meal, timezone) {
  const date = dateForMealDay(week, meal?.day);
  const minutes = mealTimeMinutes(meal?.time);
  const day = date && new Date(`${date}T00:00:00Z`);
  if (!day || !Number.isFinite(day.getTime()) || day.toISOString().slice(0, 10) !== date || minutes == null) return null;
  const clock = `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
  try {
    const deadline = fromZonedTime(`${date}T${clock}:00`, timezone).getTime();
    return Number.isFinite(deadline) && formatInTimeZone(deadline, timezone, 'yyyy-MM-dd HH:mm') === `${date} ${clock}` ? deadline : null;
  } catch { return null; }
}

export function mealSwapAvailability(deadline, now = Date.now()) {
  if (deadline == null) return { allowed: false, reason: 'A valid scheduled meal time is needed to request a swap.' };
  if (deadline <= now) return { allowed: false, reason: 'Swap requests close once the scheduled meal time has passed.' };
  return { allowed: true, reason: '' };
}
