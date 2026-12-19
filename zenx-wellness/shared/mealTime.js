// One clock parser for stored meal times in both the planner API and client portal.
export function mealTimeMinutes(value) {
  const text = String(value).trim();
  if (!/^(?:[01]?\d|2[0-3]):[0-5]\d$/.test(text) && !/^(?:0?[1-9]|1[0-2]):[0-5]\d\s*(AM|PM)$/i.test(text)) return null;
  const [, hours, minutes, period] = text.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
  return (period ? Number(hours) % 12 + (period.toUpperCase() === 'PM' ? 12 : 0) : Number(hours)) * 60 + Number(minutes);
}
