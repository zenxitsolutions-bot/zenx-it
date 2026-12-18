import { addCalendarDays, toLocalCalendarDate } from './calendarDate.js';

const DAY_MS = 86_400_000;

export function calendarWeekStart(date = toLocalCalendarDate()) {
  const day = new Date(`${date}T12:00:00Z`).getUTCDay();
  return addCalendarDays(date, -((day + 6) % 7));
}

export function membershipWeek(client, today = toLocalCalendarDate()) {
  if (!client.programPlan) return { label: 'No membership', status: 'Not assigned' };
  if (!client.planStartedOn) return { label: 'Start date not set', status: 'Dates not set' };
  if (today < client.planStartedOn) return { label: 'Starts soon', status: 'Upcoming' };
  if (client.planEndDate && today > client.planEndDate) return { label: 'Membership ended', status: 'Expired' };
  const days = Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${client.planStartedOn}T00:00:00Z`)) / DAY_MS);
  return { label: `Week ${Math.floor(days / 7) + 1}`, status: today === client.planEndDate ? 'Ends today' : 'Active' };
}

export function assignedPlansForWeek(plans = [], week = '') {
  if (!week) return plans;
  const end = addCalendarDays(week, 6);
  return plans.filter((plan) => plan.week <= end && (plan.weekEnd || plan.week) >= week);
}

export function plannerAssignmentHref(companySlug, clientId, plan, edit = false, week = '', origin = 'clients') {
  const params = new URLSearchParams({ client: clientId });
  if (['clients', 'saved'].includes(origin)) params.set('returnTo', origin);
  if (plan) {
    params.set('plan', plan._id);
    params.set('week', plan.week);
    params.set('weekEnd', plan.weekEnd || plan.week);
    if (edit && plan.published) params.set('edit', '1');
  } else if (week) {
    params.set('week', week);
    params.set('weekEnd', addCalendarDays(week, 6));
  }
  return `/${companySlug}/app/plan?${params}`;
}

export function plannerReturnHref(companySlug, params) {
  const tab = params.get('returnTo');
  return ['clients', 'saved'].includes(tab) ? `/${companySlug}/app/plan?tab=${tab}` : null;
}
