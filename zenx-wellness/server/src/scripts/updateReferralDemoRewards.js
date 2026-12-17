import { env } from '../config/env.js';
import { pool } from '../db/pool.js';
import { backfillReferralRewards } from '../services/referralRewards.js';

if (env.nodeEnv === 'production' || !['localhost', '127.0.0.1', '[::1]'].includes(new URL(env.mysqlUrl).hostname)) {
  throw new Error('Demo reward update is restricted to a local development database');
}
const conn = await pool.getConnection();
try {
  const [companies] = await conn.query('SELECT id,name FROM companies WHERE slug=?', ['referral-demo']);
  if (companies.length !== 1 || companies[0].name !== 'XYZ Referral Demo — DUMMY DATA') throw new Error('Expected isolated dummy company was not found');
  const count = await backfillReferralRewards(conn, companies[0].id);
  for (const [email, name] of [
    ['neha@referral-demo.example.test', 'Demo Neha — Rewards added automatically'],
    ['arjun@referral-demo.example.test', 'Demo Arjun — Rewards added automatically'],
  ]) {
    await conn.query('UPDATE users SET name=? WHERE company_id=? AND email=?', [name, companies[0].id, email]);
    await conn.query('UPDATE enquiries SET name=? WHERE company_id=? AND email=?', [name, companies[0].id, email]);
  }
  console.log(`Automatically credited ${count} referral(s) in the dummy company only.`);
} finally { conn.release(); await pool.end(); }
