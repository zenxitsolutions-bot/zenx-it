import { dateForMealDay, dayValueForDate, planRangeDates } from './calendarDate.js';
import { remapMealDay } from './planBuilder.js';

export const MAX_SAVED_ACTIVITIES = 2000;
let localActivityId = 0;
const nextId = () => `saved-activity-${++localActivityId}`;
const activityId = (item) => item.activityId?._id ?? item.activityId ?? item.activity?._id;
const snapshot = (activity) => activity && typeof activity === 'object' ? structuredClone(activity) : undefined;

export function copySavedActivities(template, week) {
  return (template.activities ?? []).map((item) => ({ ...item, localId: nextId(),
    activityId: activityId(item), activity: snapshot(item.activity),
    day: remapMealDay(item.day, template.week, week),
  }));
}

export function rebaseSavedActivities(activities, fromWeek, toWeek) {
  return activities.map((item) => ({ ...item, day: remapMealDay(item.day, fromWeek, toWeek) }));
}

export function savedActivitiesPayload(activities) {
  return activities.map((item) => ({ day: item.day, activityId: activityId(item), time: item.time,
    target: Number(item.target), sets: Number(item.sets), notes: item.notes?.trim() || '',
  }));
}

export function savedActivitiesOutsideRange(activities, week, weekEnd) {
  return activities.filter((item) => { const date = dateForMealDay(week, item.day); return !date || date < week || date > weekEnd; });
}

export function savedActivityAssignments(activities, catalog, week) {
  return activities.map((item) => ({ ...item, _id: item.localId, activityId: activityId(item),
    activity: item.activity ?? catalog.find((entry) => entry._id === activityId(item)) ?? { _id: activityId(item), name: 'Saved activity' },
    date: dateForMealDay(week, item.day), status: 'planned',
  }));
}

export function validateSavedActivityValues(values, allowedDates) {
  if (!values.dates?.length || values.dates.length > 90 || values.dates.some((date) => !allowedDates.includes(date))) return 'Choose between 1 and 90 dates within this plan.';
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(values.time ?? '')) return 'Choose a valid time for the activity.';
  if (!Number.isInteger(Number(values.target)) || Number(values.target) < 1 || Number(values.target) > 1440) return 'Enter a whole-number target between 1 and 1440.';
  if (!Number.isInteger(Number(values.sets)) || Number(values.sets) < 1 || Number(values.sets) > 20) return 'Enter between 1 and 20 sets.';
  if (String(values.notes ?? '').length > 2000) return 'Keep activity notes under 2001 characters.';
  return null;
}

export function validateSavedActivities(activities, week, weekEnd) {
  if (activities.length > MAX_SAVED_ACTIVITIES) return `A saved plan can include up to ${MAX_SAVED_ACTIVITIES} activities.`;
  const dates = planRangeDates(week, weekEnd);
  const seen = new Set();
  for (const item of activities) {
    if (!activityId(item)) return 'Choose a library activity for every movement entry.';
    const date = dateForMealDay(week, item.day);
    const problem = validateSavedActivityValues({ ...item, dates: [date] }, dates);
    if (problem) return problem;
    const key = `${date}|${activityId(item)}|${item.time}`;
    if (seen.has(key)) return 'The same activity is assigned twice at the same date and time.';
    seen.add(key);
  }
  return null;
}

export function applySavedActivityDraft(activities, values, week, weekEnd) {
  const problem = validateSavedActivityValues(values, planRangeDates(week, weekEnd));
  if (problem) throw new Error(problem);
  const id = values.activity?._id;
  if (!id) throw new Error('Choose a library activity first.');
  const previous = activities.find((item) => item.localId === values.localId);
  const result = activities.filter((item) => item !== previous);
  const seen = new Set(result.map((item) => `${dateForMealDay(week, item.day)}|${activityId(item)}|${item.time}`));
  let added = 0, updated = 0, skipped = 0;
  for (const date of [...new Set(values.dates)]) {
    const key = `${date}|${id}|${values.time}`;
    if (seen.has(key)) { skipped++; continue; }
    const editing = previous && !updated;
    result.push({ localId: editing ? previous.localId : nextId(), activityId: id,
      activity: snapshot(values.activity), day: dayValueForDate(week, weekEnd, date), time: values.time,
      target: Number(values.target), sets: Number(values.sets), notes: values.notes?.trim() || '',
    });
    if (editing) updated++; else added++;
    seen.add(key);
  }
  if (previous && !updated) result.push(previous);
  if (result.length > MAX_SAVED_ACTIVITIES) throw new Error(`A saved plan can include up to ${MAX_SAVED_ACTIVITIES} activities.`);
  return { activities: result, added, updated, skipped };
}
