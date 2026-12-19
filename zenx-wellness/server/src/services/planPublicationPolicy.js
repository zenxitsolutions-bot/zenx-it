import { effectiveTimezone, formatInZone } from './timezoneService.js';
import { ApiError } from '../utils/ApiError.js';

// Live meal edits and swap resolutions remain possible after a diet starts. A
// different client or either new date is a new publication, even if its published
// flag is unchanged.
export function requiresPublicationDateCheck(previous, next) {
  if (!next.published) return false;
  return !previous?.published || previous.client !== next.client
    || previous.week !== next.week || previous.weekEnd !== next.weekEnd;
}

export function planPublicationDateViolation({ previous, next, client, now = new Date() }) {
  if (!requiresPublicationDateCheck(previous, next)) return null;
  const timezone = effectiveTimezone(client);
  const earliestDate = formatInZone(now, timezone, 'yyyy-MM-dd');
  if (next.week >= earliestDate) return null;
  return { code: 'PLAN_START_IN_PAST', field: 'week', earliestDate, timezone };
}

export function assertPlanPublicationDate(input) {
  const details = planPublicationDateViolation(input);
  if (details) throw ApiError.badRequest(
    `Choose a start date of ${details.earliestDate} or later for this client (${details.timezone}).`, details
  );
}
