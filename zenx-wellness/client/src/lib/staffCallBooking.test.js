import test from 'node:test';
import assert from 'node:assert/strict';
import { activeBookingHosts, defaultBookingHost, staffCallSchema } from './staffCallBooking.js';

const hosts = [{ _id: 'assigned', accountStatus: 'active' }, { _id: 'filtered' }, { _id: 'inactive', accountStatus: 'inactive' }];

test('booking defaults stay within available active hosts and accept both assigned-client shapes', () => {
  assert.deepEqual(activeBookingHosts(hosts).map((host) => host._id), ['assigned', 'filtered']);
  assert.equal(defaultBookingHost({ assignedDietitian: { _id: 'assigned' } }, hosts), 'assigned');
  assert.equal(defaultBookingHost({ assignedDietitian: 'assigned' }, hosts, 'filtered'), 'filtered');
  assert.equal(defaultBookingHost({ assignedDietitian: 'inactive' }, hosts), '');
  assert.equal(defaultBookingHost({ assignedDietitian: 'another-company' }, hosts, 'unlisted-filter'), '');
  assert.equal(defaultBookingHost({}, hosts), '');
});

test('admin creation needs both participants while dietitian scheduling and rescheduling retain their contracts', () => {
  const values = { client: 'client', scheduledAt: '2027-01-04T15:30:00.000Z', notes: '', reminderMinutesBefore: '15' };
  const admin = staffCallSchema({ isAdmin: true, isReschedule: false });
  assert.equal(admin.safeParse(values).success, false);
  assert.equal(admin.safeParse({ ...values, dietitian: 'assigned' }).success, true);
  assert.equal(admin.safeParse({ ...values, dietitian: '', scheduledAt: 'not-a-time' }).success, false);
  assert.equal(staffCallSchema({ isAdmin: false, isReschedule: false }).safeParse(values).success, true);
  assert.equal(staffCallSchema({ isAdmin: true, isReschedule: true }).safeParse({ scheduledAt: values.scheduledAt }).success, true);
});
