import { useEffect, useState } from 'react';
import { addCalendarDays } from '../lib/calendarDate.js';
import { planPublicationDate } from '../lib/planPublicationDate.js';
import { zonedTimeToUtcIso } from '../lib/timezone.js';

export function usePlanPublicationDate({ client, week, weekEnd, existing }) {
  const [now, setNow] = useState(Date.now);
  const status = planPublicationDate({ client, week, weekEnd, existing });
  const { earliestDate, timezone } = status;
  useEffect(() => {
    if (!earliestDate) return;
    const refresh = () => setNow(Date.now());
    const midnight = earliestDate && Date.parse(zonedTimeToUtcIso(`${addCalendarDays(earliestDate, 1)}T00:00`, timezone));
    // Some zones skip midnight during DST. Avoid a zero-delay loop in that gap;
    // submit-time checks still compare the actual current instant.
    const timer = midnight ? setTimeout(refresh, Math.max(60_000, midnight - Date.now())) : null;
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [earliestDate, timezone, now]);
  return { ...status, check: (overrides = {}) => planPublicationDate({ client, week, weekEnd, existing, ...overrides }) };
}
