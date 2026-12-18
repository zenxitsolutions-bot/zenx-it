import { dateForMealDay } from './calendarDate.js';

const activityId = (item) => item.activityId?._id ?? item.activityId ?? item.activity?._id;
const timeKey = (value) => {
  const parts = String(value ?? '').match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  return parts ? `${parts[1].padStart(2, '0')}:${parts[2]}` : '';
};

export function savedActivityConflictFromError(error) {
  const details = error.response?.data?.details;
  if (error.response?.status !== 409 || details?.code !== 'ACTIVITY_ASSIGNMENT_CONFLICT'
    || !details.activityId || !/^\d{4}-\d{2}-\d{2}$/.test(details.date ?? '') || !timeKey(details.time)
    || !Number.isInteger(details.existing?.target) || details.existing.target < 1 || details.existing.target > 1440
    || !Number.isInteger(details.existing?.sets) || details.existing.sets < 1 || details.existing.sets > 20
    || (details.existing.notes != null && typeof details.existing.notes !== 'string')) return null;
  return details;
}

// Match the activity's actual client date, not just a positional weekday or a library ID.
// The existing server record is never mutated: only this client's unpublished draft changes.
export function keepExistingSavedActivity(activities, conflict, week) {
  if (!conflict?.existing) return { activities, matched: false };
  const index = activities.findIndex((item) => activityId(item) === conflict.activityId
    && dateForMealDay(week, item.day) === conflict.date && timeKey(item.time) === timeKey(conflict.time));
  if (index < 0) return { activities, matched: false };
  return { matched: true, activities: activities.map((item, position) => position === index ? {
    ...item, target: conflict.existing.target, sets: conflict.existing.sets, notes: conflict.existing.notes || '',
  } : item) };
}

export function savedActivityReuseMessage(summary) {
  const count = Number(summary?.reused) || 0;
  if (count < 1) return null;
  return `${count} existing ${count === 1 ? 'activity was' : 'activities were'} kept with recorded progress unchanged.`;
}
