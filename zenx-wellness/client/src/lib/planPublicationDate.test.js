import test from 'node:test';
import assert from 'node:assert/strict';
import { newDietStartDate, planPublicationDate } from './planPublicationDate.js';

const now = new Date('2026-12-19T00:30:00Z');
const client = { _id: 'client', timezone: 'America/Chicago' };
const status = (week, options = {}) => planPublicationDate({ client, week, weekEnd: '2026-12-24', now, ...options });

test('publication uses the client calendar day rather than the UTC or staff day', () => {
  assert.equal(status('2026-12-18').blocked, false);
  assert.equal(status('2026-12-17').blocked, true);
  assert.equal(status('2026-12-20').blocked, false);
  const india = status('2026-12-18', { client: { ...client, timezone: 'Asia/Kolkata' } });
  assert.equal(india.earliestDate, '2026-12-19');
  assert.equal(india.blocked, true);
  assert.match(india.reason, /2026-12-19/);
});

test('detected client timezone wins, followed by a valid saved zone and UTC', () => {
  assert.equal(status('2026-12-18', { client: { ...client, detectedTimezone: 'Asia/Kolkata' } }).blocked, true);
  assert.equal(status('2026-12-18', { client: { ...client, detectedTimezone: 'Bad/Zone' } }).blocked, false);
  const fallback = status('2026-12-18', { client: { ...client, timezone: 'Bad/Zone' } });
  assert.equal(fallback.timezone, 'UTC');
  assert.equal(fallback.blocked, true);
});

test('unchanged published schedules remain editable while backdating and re-publication are blocked', () => {
  const existing = { _id: 'plan', client: { _id: 'client' }, week: '2026-12-14', weekEnd: '2026-12-24', published: true };
  assert.equal(status('2026-12-14', { existing }).blocked, false);
  assert.equal(status('2026-12-14', { existing }).editingPublished, true);
  assert.equal(status('2026-12-14', { existing: { ...existing, published: false } }).blocked, true);
  assert.equal(status('2026-12-14', { existing, client: { ...client, _id: 'other' } }).blocked, true);
  assert.equal(status('2026-12-13', { existing }).blocked, true);
  assert.equal(status('2026-12-14', { existing, weekEnd: '2026-12-25' }).blocked, true);
});

test('new assignments clamp old week context to client today and preserve future start dates', () => {
  assert.equal(newDietStartDate(client, undefined, now), '2026-12-18');
  assert.equal(newDietStartDate(client, '2026-12-14', now), '2026-12-18');
  assert.equal(newDietStartDate(client, '2026-12-25', now), '2026-12-25');
  assert.equal(newDietStartDate({ ...client, detectedTimezone: 'Asia/Kolkata' }, '2026-12-18', now), '2026-12-19');
});

test('publication waits for client details instead of assuming the staff timezone', () => {
  assert.equal(status('2026-12-20', { client: null }).blocked, true);
  assert.equal(status('2026-12-20', { client: null }).ready, false);
});
