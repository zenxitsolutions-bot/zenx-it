import { randomUUID, randomBytes } from 'node:crypto';
import { env } from '../config/env.js';
import { pool, withTransaction } from '../db/pool.js';
import { createUser } from '../models/User.js';
import { hashPassword } from '../utils/password.js';
import { saveBillingConfig, recordPayment } from '../models/Billing.js';

if (env.nodeEnv === 'production' || !['localhost', '127.0.0.1', '[::1]'].includes(new URL(env.mysqlUrl).hostname)) throw new Error('Payment demo requires a local development database');
try {
  const [existing] = await pool.query("SELECT id FROM companies WHERE slug='payment-demo'");
  if (existing.length) throw new Error('Payment demo already exists; leaving its credentials and records unchanged');
  const password = `Demo-${randomBytes(8).toString('hex')}!`, passwordHash = await hashPassword(password);
  await withTransaction(async (conn) => {
    const companyId = randomUUID();
    await conn.query("INSERT INTO companies (id,name,slug) VALUES (?,'ZenX Payment Demo - DUMMY DATA','payment-demo')", [companyId]);
    const make = (name, email, role, assignedDietitian = null) => createUser({ name, email, role, assignedDietitian, passwordHash, companyId, companySlug: 'payment-demo' }, conn);
    const admin = await make('Demo Administrator', 'admin@payment-demo.example.test', 'admin');
    const dietitian = await make('Demo Dietitian', 'dietitian@payment-demo.example.test', 'dietitian');
    const client = await make('Demo Payment Client', 'client@payment-demo.example.test', 'client', dietitian.id);
    await conn.query('INSERT INTO company_access_control (company_id,main_admin_user_id) VALUES (?,?)', [companyId, admin.id]);
    await saveBillingConfig(client.id, companyId, { totalMinor: 12000, currency: 'INR', dueDate: null, timezone: 'Asia/Kolkata', paymentLink: '', staffNote: 'DUMMY DATA ONLY', clientNote: 'Demo account only. Use Pay now to preview methods without sending money.' }, admin.id, conn);
    await recordPayment(client.id, { amountMinor: 2000, method: 'Cash', paidOn: new Date().toISOString().slice(0, 10), reference: 'DEMO-MANUAL-001', note: 'Dummy cash receipt; no real money received' }, admin.id, conn);
    await conn.query('INSERT INTO company_payment_settings (company_id,settings_json,revision,synced_revision) VALUES (?,?,1,1)', [companyId, JSON.stringify({ enabled: true, demo: true, upiId: '', receiverName: '', hostedUrl: '', keyId: '', gatewayVerified: false })]);
  });
  console.log(JSON.stringify({ url: 'http://localhost:5173/payment-demo/login', client: 'client@payment-demo.example.test', admin: 'admin@payment-demo.example.test', dietitian: 'dietitian@payment-demo.example.test', password, balance: 'INR 120 fee, INR 20 dummy cash receipt, INR 100 remaining' }));
} finally { await pool.end(); }
