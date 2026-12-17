// Explicitly requested local demonstration. Isolated tenant; never modifies a real clinic.
import { randomBytes, randomUUID } from 'node:crypto';
import { env } from '../config/env.js';
import { pool, withTransaction } from '../db/pool.js';
import { createUser } from '../models/User.js';
import { createEnquiry, updateEnquiryById } from '../models/Enquiry.js';
import { captureReferral, convertReferral, referralCode } from '../models/Referral.js';
import { saveBillingConfig, recordPayment } from '../models/Billing.js';
import { hashPassword } from '../utils/password.js';

const slug = 'referral-demo';
const host = new URL(env.mysqlUrl).hostname;
if (env.nodeEnv === 'production' || !['localhost', '127.0.0.1', '[::1]'].includes(host)) {
  throw new Error('Referral demo is restricted to a local development database');
}
try {
  const [existing] = await pool.query('SELECT id FROM companies WHERE slug=?', [slug]);
  if (existing.length) throw new Error('Referral demo already exists; leaving its records and credentials unchanged');
  const password = `Demo-${randomBytes(9).toString('base64url')}!`;
  const passwordHash = await hashPassword(password);
  const companyId = randomUUID();
  const users = await withTransaction(async (conn) => {
    await conn.query('INSERT INTO companies (id,name,slug) VALUES (?,?,?)', [companyId, 'XYZ Referral Demo — DUMMY DATA', slug]);
    const make = (name, email, role, assignedDietitian = null) => createUser({ name, email, role, assignedDietitian, passwordHash, companyId, companySlug: slug }, conn);
    const admin = await make('Demo Administrator', 'admin@referral-demo.example.test', 'admin');
    const dietitian = await make('Demo Dietitian', 'dietitian@referral-demo.example.test', 'dietitian');
    const referrer = await make('Demo Priya — Referrer', 'priya@referral-demo.example.test', 'client', dietitian.id);
    await conn.query('INSERT INTO company_access_control (company_id,main_admin_user_id) VALUES (?,?)', [companyId, admin.id]);
    await conn.query('INSERT INTO referral_settings (company_id,enabled,currency,referrer_minor,friend_minor,minimum_minor,updated_by) VALUES (?,1,\'INR\',20000,10000,100000,?)', [companyId, admin.id]);
    await conn.query('INSERT INTO user_permissions (user_id,company_id,permissions_json,updated_by) VALUES (?,?,?,?)', [dietitian.id, companyId,
      JSON.stringify({ 'referrals.view': true, 'referrals.manage': true, 'payments.view': true, 'payments.manage': true }), admin.id]);
    return { admin, dietitian, referrer };
  });
  const code = await referralCode(users.referrer);
  const samples = [
    { name: 'Demo Ananya — Enquiry only', email: 'ananya@referral-demo.example.test', stage: 'enquiry' },
    { name: 'Demo Rahul — Converted, unpaid', email: 'rahul@referral-demo.example.test', stage: 'converted' },
    { name: 'Demo Neha — Rewards added automatically', email: 'neha@referral-demo.example.test', stage: 'paid' },
    { name: 'Demo Arjun — Rewards added automatically', email: 'arjun@referral-demo.example.test', stage: 'approved' },
  ];
  for (const sample of samples) await withTransaction(async (conn) => {
    const enquiry = await createEnquiry({ companyId, name: sample.name, email: sample.email, phone: '+14155552671', goal: 'General wellness', note: 'DUMMY DATA — referral demonstration only' }, conn);
    await captureReferral(enquiry, code, conn);
    if (sample.stage === 'enquiry') return;
    const friend = await createUser({ name: sample.name, email: sample.email, role: 'client', passwordHash, companyId, companySlug: slug, assignedDietitian: users.dietitian.id }, conn);
    await convertReferral(enquiry.id, friend, conn);
    await updateEnquiryById(enquiry.id, { status: 'converted', convertedUserId: friend.id }, conn);
    await saveBillingConfig(friend.id, companyId, { totalMinor: 500000, currency: 'INR', dueDate: null, timezone: 'Asia/Kolkata', paymentLink: '', staffNote: 'DUMMY DATA — no real payment', clientNote: 'Demonstration plan only' }, users.admin.id, conn);
    if (['paid', 'approved'].includes(sample.stage)) await recordPayment(friend.id, { amountMinor: 100000, method: 'UPI', paidOn: new Date().toISOString().slice(0, 10), reference: 'DEMO-NOT-A-REAL-PAYMENT', note: 'DUMMY DATA ONLY' }, users.admin.id, conn);
  });
  console.log(JSON.stringify({ url: `http://localhost:5173/${slug}/login`, admin: users.admin.email,
    client: users.referrer.email, dietitian: users.dietitian.email, password, code,
    stages: ['Enquiry received', 'Awaiting qualifying payment', 'Rewards added automatically'],
    rewards: 'Priya INR 400 total; Neha INR 100; Arjun INR 100; minimum first payment INR 1000' }, null, 2));
} finally {
  await pool.end();
}
