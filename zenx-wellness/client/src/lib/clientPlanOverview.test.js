import test from 'node:test';
import assert from 'node:assert/strict';
import { assignedPlansForWeek, calendarWeekStart, membershipWeek, plannerAssignmentHref, plannerReturnHref } from './clientPlanOverview.js';

test('membership week uses calendar days across year and DST boundaries, not ISO week number', () => {
  const client = { programPlan: { name: 'Care plan' }, planStartedOn: '2026-12-28', planEndDate: '2027-03-28' };
  assert.deepEqual(membershipWeek(client, '2027-01-03'), { label: 'Week 1', status: 'Active' });
  assert.deepEqual(membershipWeek(client, '2027-01-04'), { label: 'Week 2', status: 'Active' });
  assert.equal(membershipWeek({ ...client, planStartedOn: '2026-03-02', planEndDate: '2026-06-02' }, '2026-03-09').label, 'Week 2');
  assert.equal(membershipWeek(client, '2026-12-27').status, 'Upcoming');
  assert.equal(membershipWeek(client, '2027-03-28').status, 'Ends today');
  assert.equal(membershipWeek(client, '2027-03-29').status, 'Expired');
  assert.equal(membershipWeek({ programPlan: null }, '2027-01-01').status, 'Not assigned');
});

test('selected week includes schedules that span its boundaries and excludes adjacent days', () => {
  const plans = [{ _id: 'spanning', week: '2026-12-01', weekEnd: '2026-12-31' }, { _id: 'prior', week: '2026-12-07', weekEnd: '2026-12-13' }, { _id: 'next', week: '2026-12-21', weekEnd: '2026-12-27' }];
  assert.equal(calendarWeekStart('2026-12-20'), '2026-12-14');
  assert.deepEqual(assignedPlansForWeek(plans, '2026-12-14').map((plan) => plan._id), ['spanning']);
  assert.equal(assignedPlansForWeek(plans, '').length, 3);
});

test('published edit links identify the exact client/plan and preserve custom date ranges', () => {
  const plan = { _id: 'p-1', week: '2026-12-15', weekEnd: '2026-12-25', published: true };
  const url = new URL(plannerAssignmentHref('clinic', 'client-1', plan, true), 'https://example.test');
  assert.equal(url.pathname, '/clinic/app/plan');
  assert.equal(url.searchParams.get('plan'), 'p-1');
  assert.equal(url.searchParams.get('client'), 'client-1');
  assert.equal(url.searchParams.get('weekEnd'), '2026-12-25');
  assert.equal(url.searchParams.get('edit'), '1');
  assert.equal(plannerReturnHref('clinic', url.searchParams), '/clinic/app/plan?tab=clients');
  assert.equal(new URL(plannerAssignmentHref('clinic', 'client-1', null, false, '2026-12-14'), 'https://example.test').searchParams.get('weekEnd'), '2026-12-20');
});

test('publish return destinations stay within the selected company and known planner lists', () => {
  assert.equal(plannerReturnHref('clinic', new URLSearchParams('returnTo=saved')), '/clinic/app/plan?tab=saved');
  assert.equal(plannerReturnHref('clinic', new URLSearchParams()), null);
  assert.equal(plannerReturnHref('clinic', new URLSearchParams('returnTo=https://other.example')), null);
  assert.equal(plannerReturnHref('clinic', new URLSearchParams('returnTo=planner')), null);
  const build = new URL(plannerAssignmentHref('clinic', 'client-1', null), 'https://example.test');
  assert.equal(plannerReturnHref('clinic', build.searchParams), '/clinic/app/plan?tab=clients');
  assert.equal(build.searchParams.has('edit'), false);
});
