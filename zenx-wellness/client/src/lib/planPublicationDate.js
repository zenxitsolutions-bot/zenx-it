import { canonicalTimezone, zonedCalendarDate } from './timezone.js';

const idOf = (value) => value?._id ?? value?.id ?? value;

function clientCalendar(client, now) {
  const timezone = canonicalTimezone(client?.detectedTimezone) || canonicalTimezone(client?.timezone) || 'UTC';
  return { timezone, earliestDate: zonedCalendarDate(now, timezone) };
}

export function newDietStartDate(client, preferred, now = new Date()) {
  const { earliestDate } = clientCalendar(client, now);
  return preferred && preferred >= earliestDate ? preferred : earliestDate;
}

export function planPublicationDate({ client, week, weekEnd, existing, now = new Date() }) {
  if (!client) return { ready: false, blocked: true, reason: 'Wait for the client details to load.' };
  const { timezone, earliestDate } = clientCalendar(client, now);
  const editingPublished = Boolean(existing?.published && idOf(existing.client) === idOf(client)
    && existing.week === week && (existing.weekEnd || existing.week) === weekEnd);
  const blocked = Boolean(week && week < earliestDate && !editingPublished);
  return { ready: true, earliestDate, timezone, editingPublished, blocked,
    reason: blocked ? `Diet plans cannot be published to past dates. Choose ${earliestDate} or later (${timezone}).` : '',
  };
}
