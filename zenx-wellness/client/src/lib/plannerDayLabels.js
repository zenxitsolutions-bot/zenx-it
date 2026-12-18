import { formatCalendarDate } from './calendarDate.js';

export function plannerDayLabel(date, dates, relativeDays = false, options) {
  if (relativeDays) {
    const index = dates.indexOf(date);
    return index >= 0 ? `Day ${index + 1}` : 'Day';
  }
  return options ? formatCalendarDate(date, options)
    : `${formatCalendarDate(date, { day: 'numeric' })} ${formatCalendarDate(date, { weekday: 'short' })}`;
}

export function plannerDayRange(dates, visibleDates, relativeDays = false) {
  if (!visibleDates.length) return relativeDays ? 'Choose the number of days to start' : 'Choose a client and dates to start';
  const options = { month: 'short', day: 'numeric' };
  const first = plannerDayLabel(visibleDates[0], dates, relativeDays, options);
  const last = plannerDayLabel(visibleDates.at(-1), dates, relativeDays, options);
  return first === last ? first : `${first} – ${last}`;
}
