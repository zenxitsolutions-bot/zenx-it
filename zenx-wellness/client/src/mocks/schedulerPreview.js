import { fromZonedTime } from 'date-fns-tz';

// Preview fixtures only; never persisted or passed to appointment mutations.
export function schedulerPreview(anchor, timezone) {
  const monday = new Date(`${anchor}T12:00:00Z`);
  monday.setUTCDate(monday.getUTCDate() - (monday.getUTCDay() + 6) % 7);
  const names = ['Priya Shah', 'Alex Morgan', 'Sam Taylor', 'Jamie Lee', 'Cleo Patel'];
  return Array.from({ length: 20 }, (_, i) => {
    const day = new Date(monday);
    day.setUTCDate(day.getUTCDate() + Math.floor(i / 4));
    const time = ['09:00', '10:30', '13:00', '15:30'][i % 4];
    return {
      _id: `scheduler-preview-${i}`,
      client: { name: names[(i + Math.floor(i / 4)) % names.length] },
      scheduledAt: fromZonedTime(`${day.toISOString().slice(0, 10)}T${time}:00`, timezone).toISOString(),
      status: i % 7 === 0 ? 'cancelled' : i % 3 === 0 ? 'completed' : 'scheduled',
      notes: 'Sample consultation for calendar preview.',
    };
  });
}
