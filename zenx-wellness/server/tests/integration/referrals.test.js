import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { assertIntegrationTestsEnabled } from '../integrationOptIn.js';
import { app } from '../../src/app.js';
import { pool, withTransaction } from '../../src/db/pool.js';
import { createSession } from '../../src/models/AuthSession.js';
import { signAccessToken } from '../../src/utils/jwt.js';
import { createEnquiry } from '../../src/models/Enquiry.js';
import { creditReferralRewards, backfillReferralRewards } from '../../src/services/referralRewards.js';
import { convertReferral } from '../../src/models/Referral.js';
import { withAccountAccessTransaction } from '../../src/models/AccessControl.js';
import { captureReferral } from '../../src/models/Referral.js';
assertIntegrationTestsEnabled();
const company = randomUUID(), otherCompany = randomUUID(), users = {};
let server, base, code, referralId, friendId, unassignedReward, foreignReward;
async function user(key, role, companyId = company, assigned = null) {
  const id = randomUUID(), sid = randomUUID(), passwordHash = 'integration-only';
  await pool.query('INSERT INTO users (id,name,email,password_hash,role,company_id,assigned_dietitian_id) VALUES (?,?,?,?,?,?,?)',
    [id, key, `${id}@referral.test`, passwordHash, role, companyId, assigned]);
  await createSession({ id: sid, kind: 'wellness', accountId: id, companyId, refreshToken: randomUUID(), passwordHash, expiresAt: new Date(Date.now()+3600000) });
  users[key] = { id, token: signAccessToken({ id, role, companyId }, sid) };
}
async function request(key, path, method = 'GET', body) {
  const response = await fetch(base + '/api' + path, { method, headers: { ...(key ? { Authorization: `Bearer ${users[key].token}` } : {}), 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  return { status: response.status, data: await response.json() };
}
async function dietitianPermissions(permissions) {
  await pool.query('UPDATE user_permissions SET permissions_json=? WHERE user_id=? AND company_id=?', [JSON.stringify(permissions), users.dietitian.id, company]);
}
async function rewardFixture(key, companyId) {
  await user(`${key}Referrer`, 'client', companyId); await user(`${key}Friend`, 'client', companyId);
  const referrer = users[`${key}Referrer`].id, friend = users[`${key}Friend`].id;
  const enquiry = await createEnquiry({ companyId, name: `${key} enquiry`, email: `${friend}@referral.test`, phone: '+14155552673', goal: 'Scoped reward fixture' });
  const referral = randomUUID(), payment = randomUUID(), credit = randomUUID();
  await pool.query('INSERT INTO client_payments (id,client_id,amount_minor,method,paid_on,note,recorded_by) VALUES (?,?,?,?,?,?,?)',
    [payment, friend, 10000, 'UPI', '2026-12-15', '', users.admin.id]);
  await pool.query(`INSERT INTO client_referrals (id,company_id,referrer_id,enquiry_id,friend_id,friend_email,currency,referrer_minor,friend_minor,minimum_minor,approved_at,payment_id)
    VALUES (?,?,?,?,?,?,'INR',20000,10000,10000,CURRENT_TIMESTAMP,?)`, [referral, companyId, referrer, enquiry.id, friend, `${friend}@referral.test`, payment]);
  await pool.query('INSERT INTO referral_credits (id,company_id,referral_id,client_id,currency,amount_minor) VALUES (?,?,?,?,?,?)', [credit, companyId, referral, referrer, 'INR', 20000]);
  return { referral, credit, referrer };
}
const settings = { enabled: true, currency: 'INR', referrerMinor: 20000, friendMinor: 10000, minimumMinor: 10000 };
const config = { totalMinor: 50000, currency: 'INR', dueDate: null, timezone: 'Asia/Kolkata', paymentLink: '', staffNote: '', clientNote: '' };
before(async () => {
  for (const id of [company, otherCompany]) await pool.query('INSERT INTO companies (id,name,slug) VALUES (?,?,?)', [id, 'Referral test', id]);
  await user('admin', 'admin'); await user('dietitian', 'dietitian'); await user('outsider', 'admin', otherCompany);
  await user('client', 'client', company, users.dietitian.id);
  server = app.listen(0, '127.0.0.1'); await once(server, 'listening'); base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => { server?.closeAllConnections(); if (server) await new Promise((resolve) => server.close(resolve)); await pool.end(); });

test('referral link, conversion, automatic rewards, privacy and credit use', async () => {
  assert.equal((await request('dietitian', '/referrals')).status, 403);
  assert.equal((await request('client', '/referrals/settings', 'PUT', settings)).status, 403);
  assert.equal((await request('admin', '/referrals/settings', 'PUT', settings)).status, 200);
  const self = await request('client', '/referrals'); code = self.data.code;
  assert.match(code, /^[A-F0-9]{18}$/);
  assert.equal((await request('client', '/referrals')).data.code, code);
  const payload = { companySlug: company, goal: 'General wellness', name: 'Friend', email: `${randomUUID()}@referral.test`, phone: '+14155552671', referralCode: code };
  const created = await request(null, '/enquiries', 'POST', payload); assert.equal(created.status, 201, JSON.stringify(created.data));
  let tracked = await request('admin', '/referrals'); referralId = tracked.data.referrals[0].id;
  assert.equal(tracked.data.referrals[0].status, 'Enquiry received');
  const plan = randomUUID(); await pool.query('INSERT INTO program_plans (id,company_id,name) VALUES (?,?,?)', [plan, company, 'Test plan']);
  const converted = await request('admin', `/enquiries/${created.data._id}`, 'PATCH', { status: 'converted', planId: plan, planDuration: '1 month', password: 'Integration123!', assignedDietitian: users.dietitian.id });
  assert.equal(converted.status, 200, JSON.stringify(converted.data)); friendId = converted.data.convertedUserId;
  assert.equal((await request('client', '/referrals')).data.balances.length, 0);
  assert.equal((await request('admin', `/referrals/${referralId}/approve`, 'POST')).status, 404);
  assert.equal((await request('admin', `/billing/clients/${friendId}`, 'PUT', config)).status, 200);
  await pool.query('INSERT INTO user_permissions (user_id,company_id,permissions_json,updated_by) VALUES (?,?,?,?)', [users.dietitian.id, company, JSON.stringify({ 'payments.view': true, 'payments.manage': true }), users.admin.id]);
  const paid = await request('dietitian', `/billing/clients/${friendId}/receipts`, 'POST', { amountMinor: 10000, method: 'UPI', paidOn: '2026-12-15', reference: '', note: '' });
  assert.equal(paid.status, 201, JSON.stringify(paid.data));
  const repeated = await Promise.all([1, 2].map(() => withAccountAccessTransaction(users.admin.id, friendId, ({ conn }) => creditReferralRewards(friendId, company, users.admin.id, conn))));
  assert.deepEqual(repeated, [false, false]);
  tracked = await request('admin', '/referrals'); assert.equal(tracked.data.credits.length, 2);
  const privateView = await request('client', '/referrals');
  assert.equal(privateView.data.referrals[0].status, 'Rewards added');
  assert.equal(privateView.data.balances[0].availableMinor, 20000);
  assert.equal((await request('client', '/billing/me')).data.rewardBalances[0].availableMinor, 20000);
  for (const key of ['friendName', 'friendId', 'referrerName', 'amount_minor', 'payment_id', 'friend_email']) assert.equal(key in privateView.data.referrals[0], false);
  assert.equal(privateView.data.credits.length, 1);
  const credit = tracked.data.credits.find((c) => c.clientId === users.client.id);
  assert.equal((await request('outsider', `/referrals/credits/${credit.id}/apply`, 'POST')).status, 404);
  assert.equal((await request('client', `/referrals/credits/${credit.id}/apply`, 'POST')).status, 403);
  assert.equal((await request('admin', `/billing/clients/${users.client.id}`, 'PUT', { ...config, totalMinor: 5000 })).status, 200);
  const concurrent = await Promise.all([1, 2].map(() => request('admin', `/referrals/credits/${credit.id}/apply`, 'POST')));
  assert.deepEqual(concurrent.map((r) => r.status).sort(), [200, 400]);
  const billing = await request('admin', `/billing/clients/${users.client.id}`);
  assert.equal(billing.data.totalMinor, 0); assert.equal(billing.data.paidMinor, 0); assert.equal(billing.data.payments.length, 0);
  const updated = await request('client', '/referrals'); assert.equal(updated.data.credits[0].availableMinor, 15000);
  assert.deepEqual((await request('outsider', '/referrals')).data.referrals, []);
});

test('tenant code mismatch, duplicate attribution, self referral and transactional rollback', async () => {
  const [referrers] = await pool.query('SELECT * FROM users WHERE id=?', [users.client.id]);
  for (const [companyId, email] of [[otherCompany, 'wrong@example.test'], [company, referrers[0].email]]) {
    if (companyId === otherCompany) await request('outsider', '/referrals/settings', 'PUT', settings);
    await assert.rejects(withTransaction(async (conn) => {
      const e = await createEnquiry({ companyId, name: 'Rejected', goal: 'Wellness', email, phone: '+14155552671' }, conn);
      await captureReferral(e, code, conn);
    }));
  }
  const [[{ count }]] = await pool.query("SELECT COUNT(*) AS count FROM enquiries WHERE name='Rejected'"); assert.equal(count, 0);
  const [r] = await pool.query('SELECT friend_email FROM client_referrals WHERE id=?', [referralId]);
  await assert.rejects(withTransaction(async (conn) => {
    const e = await createEnquiry({ companyId: company, name: 'Duplicate', goal: 'Wellness', email: r[0].friend_email, phone: '+14155552671' }, conn);
    await captureReferral(e, code, conn);
  }));
});

test('read-only dietitian referral grants expose only assigned-client data and the company programme', async () => {
  await dietitianPermissions({});
  assert.equal((await request('dietitian', '/referrals')).status, 403);
  assert.equal((await request('dietitian', '/referrals/settings', 'PUT', settings)).status, 403);
  unassignedReward = await rewardFixture('unassigned', company); foreignReward = await rewardFixture('foreign', otherCompany);
  await dietitianPermissions({ 'referrals.view': true, 'clients.view': true });
  const view = await request('dietitian', '/referrals');
  assert.equal(view.status, 200, JSON.stringify(view.data)); assert.deepEqual(view.data.settings, settings);
  assert.deepEqual(view.data.referrals.map((entry) => entry.id), [referralId]);
  assert.ok(view.data.credits.length > 0); assert.ok(view.data.balances.length > 0);
  for (const entry of [...view.data.credits, ...view.data.balances]) assert.ok([friendId, users.client.id].includes(entry.clientId));
  for (const excluded of [unassignedReward, foreignReward]) {
    assert.equal(view.data.referrals.some((entry) => entry.id === excluded.referral), false);
    assert.equal(view.data.credits.some((entry) => entry.id === excluded.credit), false);
    assert.equal(view.data.balances.some((entry) => entry.clientId === excluded.referrer), false);
  }
  assert.equal((await request('dietitian', '/referrals/settings', 'PUT', { ...settings, friendMinor: 1 })).status, 403);
  await dietitianPermissions({ 'referrals.view': true, 'clients.view': false });
  assert.equal((await request('dietitian', '/referrals')).status, 403, 'referrals.view cannot override a missing client-view dependency');
});

test('dietitian programme management needs all grants and cannot cross company or client ownership', async () => {
  const foreignBefore = (await request('outsider', '/referrals')).data.settings;
  await dietitianPermissions({ 'referrals.view': true, 'referrals.manage': true });
  assert.equal((await request('dietitian', '/referrals/settings', 'PUT', settings)).status, 403, 'payment-management dependency remains mandatory');
  await dietitianPermissions({ 'clients.view': true, 'referrals.view': true, 'referrals.manage': true, 'payments.view': true, 'payments.manage': true });
  const changed = { ...settings, referrerMinor: 25000, friendMinor: 15000 };
  const saved = await request('dietitian', '/referrals/settings', 'PUT', changed);
  assert.equal(saved.status, 200, JSON.stringify(saved.data));
  assert.deepEqual((await request('dietitian', '/referrals')).data.settings, changed);
  assert.deepEqual((await request('admin', '/referrals')).data.settings, changed);
  const [[stored]] = await pool.query('SELECT updated_by FROM referral_settings WHERE company_id=?', [company]); assert.equal(stored.updated_by, users.dietitian.id);
  assert.deepEqual((await request('outsider', '/referrals')).data.settings, foreignBefore);
  assert.equal((await request('dietitian', `/referrals/credits/${foreignReward.credit}/apply`, 'POST')).status, 404);
  assert.equal((await request('dietitian', `/referrals/credits/${unassignedReward.credit}/apply`, 'POST')).status, 403);
  const [[unused]] = await pool.query('SELECT used_minor FROM referral_credits WHERE id=?', [unassignedReward.credit]); assert.equal(Number(unused.used_minor), 0);
  assert.equal((await request('dietitian', '/referrals/settings', 'PUT', settings)).status, 200);
});

test('revoking referral grants blocks an existing dietitian session immediately', async () => {
  const originalToken = users.dietitian.token;
  assert.equal((await request('dietitian', '/referrals')).status, 200);
  await dietitianPermissions({ 'referrals.view': false, 'referrals.manage': true, 'payments.view': true, 'payments.manage': true });
  assert.equal((await request('dietitian', '/referrals')).status, 403);
  assert.equal((await request('dietitian', '/referrals/settings', 'PUT', { ...settings, referrerMinor: 1 })).status, 403);
  assert.equal(users.dietitian.token, originalToken, 'revocation is checked without issuing a new token');
  assert.deepEqual((await request('admin', '/referrals')).data.settings, settings);
  assert.deepEqual((await request('outsider', '/referrals')).data.settings, settings);
});

test('dietitian grants scope reward data and adjustments to assigned clients', async () => {
  await pool.query('UPDATE user_permissions SET permissions_json=? WHERE user_id=? AND company_id=?', [
    JSON.stringify({ 'referrals.view': true, 'referrals.manage': true, 'payments.view': true, 'payments.manage': true }), users.dietitian.id, company]);
  const view = await request('dietitian', '/referrals'); assert.equal(view.status, 200); assert.equal(view.data.referrals.length, 1);
  assert.equal((await request('dietitian', '/referrals/settings', 'PUT', settings)).status, 200);
  await pool.query('UPDATE users SET assigned_dietitian_id=NULL WHERE id IN (?,?)', [friendId, users.client.id]);
  assert.equal((await request('dietitian', `/referrals/credits/${view.data.credits[0].id}/apply`, 'POST')).status, 403);
  const cleared = await request('dietitian', '/referrals');
  assert.equal(cleared.data.referrals.length, 0); assert.deepEqual(cleared.data.credits, []); assert.deepEqual(cleared.data.balances, []);
});

test('voiding the qualifying receipt holds unused rewards without rewriting applied discounts', async () => {
  const before = await request('admin', '/referrals');
  const friendCredit = before.data.credits.find((c) => c.clientId === friendId);
  const billing = await request('admin', `/billing/clients/${friendId}`);
  const paymentId = billing.data.payments[0].id;
  assert.equal((await request('admin', `/billing/clients/${friendId}/receipts/${paymentId}/void`, 'POST', { reason: 'Reversed test payment' })).status, 200);
  const after = await request('client', '/referrals');
  assert.equal(after.data.credits[0].onHold, true);
  assert.equal(after.data.credits[0].availableMinor, 0);
  assert.equal((await request('admin', `/referrals/credits/${friendCredit.id}/apply`, 'POST')).status, 400);
  const ownBilling = await request('admin', `/billing/clients/${users.client.id}`);
  assert.equal(ownBilling.data.totalMinor, 0);
});

test('automatic reward failure rolls the payment back; retry credits each account once', async () => {
  const email = `${randomUUID()}@referral.test`;
  const enquiry = await withTransaction(async (conn) => {
    const e = await createEnquiry({ companyId: company, name: 'Reward rollback test', email, phone: '+14155552672', goal: 'Wellness' }, conn);
    await captureReferral(e, code, conn); return e;
  });
  await user('rollbackFriend', 'client');
  const friend = { id: users.rollbackFriend.id, companyId: company, email, phone: '+14155552672' };
  await withTransaction((conn) => convertReferral(enquiry.id, friend, conn));
  const path = `/billing/clients/${friend.id}`;
  assert.equal((await request('admin', path, 'PUT', config)).status, 200);
  await pool.query("CREATE TRIGGER referral_test_fail BEFORE INSERT ON referral_credits FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Synthetic reward failure'");
  const receipt = { amountMinor: 10000, method: 'UPI', paidOn: '2026-12-15', reference: '', note: '' };
  try { assert.equal((await request('admin', `${path}/receipts`, 'POST', receipt)).status, 500); }
  finally { await pool.query('DROP TRIGGER referral_test_fail'); }
  assert.equal((await request('admin', path)).data.payments.length, 0);
  const [[r]] = await pool.query('SELECT approved_at FROM client_referrals WHERE enquiry_id=?', [enquiry.id]);
  assert.equal(r.approved_at, null);
  assert.equal((await request('admin', `${path}/receipts`, 'POST', receipt)).status, 201);
  const [[{ count }]] = await pool.query('SELECT COUNT(*) AS count FROM referral_credits c JOIN client_referrals r ON r.id=c.referral_id WHERE r.enquiry_id=?', [enquiry.id]);
  assert.equal(count, 2);
  const conn = await pool.getConnection();
  try {
    await assert.rejects(backfillReferralRewards(conn), /explicit company/);
    assert.equal(await backfillReferralRewards(conn, otherCompany), 0);
    assert.equal(await backfillReferralRewards(conn, company), 0);
  } finally { conn.release(); }
});

test('record UPI and rewards together; history is separate and void restores the reward balance', async () => {
  const path = `/billing/clients/${users.client.id}`;
  assert.equal((await request('admin', path, 'PUT', { ...config, totalMinor: 200000 })).status, 200);
  const before = await request('admin', path);
  assert.equal(before.data.rewardBalances[0].availableMinor, 20000);
  const values = { amountMinor: 180000, rewardsMinor: 20000, method: 'UPI', paidOn: '2026-12-15', reference: 'TEST-UPI-1800', note: 'Only cash receipt contains this private note' };
  const paid = await request('admin', `${path}/receipts`, 'POST', values);
  assert.equal(paid.status, 201, JSON.stringify(paid.data));
  assert.equal(paid.data.remainingMinor, 0); assert.equal(paid.data.paidMinor, 180000);
  const receipt = paid.data.payments.find((p) => p.reference === values.reference);
  assert.equal(receipt.amountMinor, 180000);
  const rewardUse = paid.data.rewardUses.find((r) => r.paymentId === receipt.id);
  assert.equal(rewardUse.amountMinor, 20000);
  assert.equal(paid.data.rewardBalances[0].availableMinor, 0);
  const clientView = await request('client', '/billing/me');
  assert.equal(clientView.data.rewardUses.some((r) => r.id === rewardUse.id), true);
  assert.equal(JSON.stringify(clientView.data).includes(values.note), false);
  const restored = await request('admin', `${path}/receipts/${receipt.id}/void`, 'POST', { reason: 'Test correction' });
  assert.equal(restored.status, 200); assert.equal(restored.data.remainingMinor, 200000);
  assert.equal(restored.data.rewardBalances[0].availableMinor, 20000);
  assert.ok(restored.data.rewardUses.find((r) => r.id === rewardUse.id).reversedAt);
});

test('reward-only payments, currency mismatch, excessive totals and concurrent double-spend', async () => {
  const path = `/billing/clients/${users.client.id}`;
  const values = { amountMinor: 0, rewardsMinor: 20001, method: 'UPI', paidOn: '2026-12-15', reference: '', note: '' };
  assert.equal((await request('admin', `${path}/receipts`, 'POST', values)).status, 400);
  assert.equal((await request('admin', `${path}/receipts`, 'POST', { ...values, rewardsMinor: 0 })).status, 400);
  assert.equal((await request('admin', `${path}/receipts`, 'POST', { ...values, amountMinor: 200000, rewardsMinor: 20000 })).status, 400);
  assert.equal((await request('rollbackFriend', `${path}/receipts`, 'POST', { ...values, rewardsMinor: 20000 })).status, 403);
  const results = await Promise.all([1, 2].map(() => request('admin', `${path}/receipts`, 'POST', { ...values, rewardsMinor: 20000 })));
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 400]);
  const final = await request('admin', path);
  assert.equal(final.data.remainingMinor, 180000); assert.equal(final.data.paidMinor, 0);
  assert.equal(final.data.payments.filter((p) => !p.voidedAt).length, 0);
  assert.equal(final.data.rewardBalances[0].availableMinor, 0);
  const foreign = await request('outsider', `${path}/receipts`, 'POST', { ...values, rewardsMinor: 20000 });
  assert.equal(foreign.status, 404);
  const friendPath = `/billing/clients/${users.rollbackFriend.id}`;
  assert.equal((await request('admin', friendPath, 'PUT', { ...config, currency: 'USD' })).status, 400);
  const [[credit]] = await pool.query('SELECT id FROM referral_credits WHERE client_id=?', [users.rollbackFriend.id]);
  await pool.query('UPDATE referral_credits SET currency=? WHERE id=?', ['USD', credit.id]); // Simulate a foreign-currency reward in this disposable database.
  assert.equal((await request('admin', `${friendPath}/receipts`, 'POST', { ...values, rewardsMinor: 10000 })).status, 400);
});

test('reward-only corrections restore balance once and stay tenant and permission scoped', async () => {
  const path = `/billing/clients/${users.client.id}`;
  const view = await request('admin', path);
  const use = view.data.rewardUses.find((r) => !r.paymentId && !r.reversedAt && r.amountMinor === 20000);
  assert.ok(use);
  const endpoint = `${path}/reward-uses/${use.id}/void`;
  assert.equal((await request('client', endpoint, 'POST', { reason: 'Not allowed' })).status, 403);
  assert.equal((await request('outsider', endpoint, 'POST', { reason: 'Wrong company' })).status, 404);
  const results = await Promise.all([1,2].map(() => request('admin', endpoint, 'POST', { reason: 'Correct rewards-only entry' })));
  assert.deepEqual(results.map((r) => r.status).sort(), [200,400]);
  const restored = await request('admin', path);
  assert.equal(restored.data.remainingMinor, 200000);
  assert.equal(restored.data.rewardBalances[0].availableMinor, 20000);
  assert.ok(restored.data.rewardUses.find((r) => r.id === use.id).reversedAt);
});
