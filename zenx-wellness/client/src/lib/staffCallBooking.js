import { z } from 'zod';

export const bookingPersonId = (person) => person?._id ?? person?.id ?? person ?? '';

export function activeBookingHosts(hosts = []) {
  return hosts.filter((host) => !host.accountStatus || host.accountStatus === 'active');
}

export function defaultBookingHost(client, hosts, preferredId = '') {
  const available = new Set(activeBookingHosts(hosts).map(bookingPersonId));
  if (available.has(preferredId)) return preferredId;
  const assigned = bookingPersonId(client?.assignedDietitian);
  return available.has(assigned) ? assigned : '';
}

export function staffCallSchema({ isAdmin, isReschedule }) {
  const scheduledAt = z.string().datetime({ offset: true, message: 'Choose an available time' });
  if (isReschedule) return z.object({ scheduledAt });
  return z.object({
    client: z.string().min(1, 'Choose a client'),
    dietitian: isAdmin ? z.string().min(1, 'Choose a dietitian') : z.string().optional(),
    scheduledAt,
    notes: z.string().optional(),
    reminderMinutesBefore: z.string(),
  });
}
