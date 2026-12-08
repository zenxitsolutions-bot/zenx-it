import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkAvailability, listAvailableSlots } from '../../src/services/availability.js';
import { createCallSchema, updateCallSchema, availableSlotsQuerySchema } from '../../src/schemas/call.schema.js';
import { buildRequestIcs } from '../../src/emails/ics.js';

test('duration validates presets and custom whole minutes across booking, edits and slot queries', () => {
  for (const durationMinutes of [15, 30, 45, 60, 22, 1440]) {
    assert.ok(createCallSchema.safeParse({ scheduledAt: '2027-01-04T09:00:00Z', durationMinutes }).success);
    assert.ok(updateCallSchema.safeParse({ durationMinutes }).success);
    assert.ok(availableSlotsQuerySchema.safeParse({ date: '2027-01-04', durationMinutes: String(durationMinutes) }).success);
  }
  for (const durationMinutes of [0, -1, 1.5, 1441, 'abc', '']) {
    assert.equal(createCallSchema.safeParse({ scheduledAt: '2027-01-04T09:00:00Z', durationMinutes }).success, false);
  }
});

test('overlap uses each existing appointment duration, not requested duration', () => {
  const existingCalls = [{ scheduledAt: '2027-01-04T09:00:00Z', durationMinutes: 60 }];
  assert.equal(checkAvailability({ requestedStart: '2027-01-04T09:45:00Z', durationMinutes: 15, existingCalls }).reason, 'overlap');
  assert.equal(checkAvailability({ requestedStart: '2027-01-04T10:00:00Z', durationMinutes: 45, existingCalls }).ok, true);
  assert.equal(checkAvailability({ requestedStart: '2027-01-04T08:30:00Z', durationMinutes: 45, existingCalls }).reason, 'overlap');
});

test('manual minute starts and longer appointments respect blocks and closing time', () => {
  const workingHours = [{ weekday: 1, startTime: '09:00', endTime: '17:00' }];
  assert.equal(checkAvailability({ requestedStart: '2027-01-04T09:07:00Z', durationMinutes: 22, workingHours }).ok, true);
  assert.equal(checkAvailability({ requestedStart: '2027-01-04T16:30:00Z', durationMinutes: 45, workingHours }).reason, 'outside_hours');
  const exceptions = [{ kind: 'closed', startAt: '2027-01-04T09:30:00Z', endAt: '2027-01-04T10:00:00Z' }];
  assert.equal(checkAvailability({ requestedStart: '2027-01-04T09:00:00Z', durationMinutes: 45, exceptions }).reason, 'blocked');
  const slots = listAvailableSlots({ date: '2027-01-04', workingHours, durationMinutes: 45 });
  assert.ok(slots.includes('2027-01-04T09:15:00.000Z'));
  assert.ok(!slots.includes('2027-01-04T16:30:00.000Z'));
});

test('calendar invite ends after the chosen duration', () => {
  const ics = buildRequestIcs({ callId: 'duration-test', sequence: 0, summary: 'Consultation', start: '2027-01-04T09:00:00Z', durationMinutes: 45, organizer: { name: 'Dietitian', email: 'dietitian@example.test' } });
  assert.match(ics, /DTEND:20270104T094500Z/);
});
