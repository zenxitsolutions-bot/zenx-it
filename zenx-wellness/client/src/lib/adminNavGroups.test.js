import test from 'node:test';
import assert from 'node:assert/strict';
import { ADMIN_NAV_GROUPS, groupAdminNav, activeAdminGroup } from './adminNavGroups.js';

test('each configured admin destination belongs to exactly one menu category', () => {
  const paths = ADMIN_NAV_GROUPS.flatMap((group) => group.paths);
  assert.equal(paths.length, new Set(paths).size);
});

test('grouping preserves only the supplied permission-filtered destinations, including future routes', () => {
  const permitted = [{ to: '/app/reports' }, { to: '/app/permissions' }, { to: '/app/future-page' }];
  const groups = groupAdminNav(permitted);
  assert.deepEqual(groups.flatMap((group) => group.items).map((item) => item.to).sort(), permitted.map((item) => item.to).sort());
  assert.equal(groups.some((group) => group.items.length === 0), false);
  assert.equal(groupAdminNav([]).length, 0);
});

test('nested account and report routes expand the relevant category without prefix collisions', () => {
  const groups = groupAdminNav([{ to: '/app/users' }, { to: '/app/reports' }]);
  assert.equal(activeAdminGroup(groups, '/clinic/app/users/dietitians/123', 'clinic'), 'administration');
  assert.equal(activeAdminGroup(groups, '/clinic/app/reports', 'clinic'), 'planning');
  assert.equal(activeAdminGroup(groups, '/clinic/app/users-extra', 'clinic'), undefined);
});
