import { dateForWeekdaySlot } from '../utils/calendarDate.js';
import { validTemplateDate } from './planTemplate.js';

export function templateActivities(activities = []) {
  return activities.map((item) => ({ day: item.day, activityId: item.activityId,
    time: item.time, target: Number(item.target), sets: Number(item.sets), notes: item.notes || '',
    ...(item.activity ? { activity: item.activity } : {}) }));
}

export function validateTemplateActivities(data, context) {
  const seen = new Set();
  (data.activities || []).forEach((item, index) => {
    const day = dateForWeekdaySlot(data.week, item.day);
    if (!day || !validTemplateDate(day) || day < data.week || day > data.weekEnd) context.addIssue({ code: 'custom', path: ['activities', index, 'day'], message: 'Activity date must be inside the plan dates' });
    const key = `${day}|${item.activityId}|${item.time}`;
    if (seen.has(key)) context.addIssue({ code: 'custom', path: ['activities', index], message: 'This activity is already assigned to this date and time' });
    seen.add(key);
  });
}
