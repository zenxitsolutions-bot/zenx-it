import { pool } from '../db/pool.js';
import { unseal } from '../../../shared/paymentSecurity.mjs';
import QRCode from 'qrcode';
import { env } from '../config/env.js';
import { paymentAmount } from './paymentAmount.js';

export async function companyPaymentSetup(companyId, conn = pool) {
  const [rows] = await conn.execute('SELECT * FROM company_payment_settings WHERE company_id=?', [companyId]);
  if (!rows[0]) return null;
  const row = rows[0];
  const settings = typeof row.settings_json === 'string' ? JSON.parse(row.settings_json) : row.settings_json;
  return { ...settings, cipher: row.credential_cipher, revision: row.revision };
}
export function gatewayCredentials(setup, companyId) {
  return unseal(setup.cipher, companyId);
}
export async function staffPaymentDefaults(companyId, conn = pool) {
  const setup = await companyPaymentSetup(companyId, conn);
  if (!setup?.enabled) return null;
  return {
    razorpay: Boolean(setup.keyId && setup.gatewayVerified && setup.cipher),
    mode: setup.keyId?.startsWith('rzp_test_') ? 'test' : 'live' };
}
export async function clientPaymentOptions(companyId, billing, requested) {
  if (!billing.configured || billing.remainingMinor <= 0) return null;
  const amountMinor = paymentAmount(billing, requested);
  const setup = await companyPaymentSetup(companyId);
  if (!setup?.enabled) return null;
  if (setup.demo && env.nodeEnv !== 'production') {
    const [companies] = await pool.execute("SELECT id FROM companies WHERE id=? AND slug='payment-demo' AND name='ZenX Payment Demo - DUMMY DATA'", [companyId]);
    if (companies[0]) return { mode: 'demo', amountMinor, receiverName: 'ZenX Demo Clinic',
      qr: await QRCode.toDataURL(`DEMO ONLY - NOT A PAYMENT\nZenX Demo Clinic\n${billing.currency} ${(amountMinor / 100).toFixed(2)}\nNo money will be transferred.`, { width: 240, margin: 2 }) };
  }
  const result = { amountMinor, razorpay: Boolean(setup.keyId && setup.gatewayVerified && setup.cipher),
    gatewayOnly: true, mode: setup.keyId?.startsWith('rzp_test_') ? 'test' : 'live' };
  return result;
}
export async function onlinePaymentHistory(clientId, companyId, conn = pool) {
  const [rows] = await conn.execute(`SELECT id,amount_minor,currency,status,provider_payment_id,created_at FROM online_payment_orders
    WHERE client_id=? AND company_id=? AND status IN ('review','paid') ORDER BY created_at DESC LIMIT 50`, [clientId, companyId]);
  return rows.map((r) => ({ id: r.id, amountMinor: Number(r.amount_minor), currency: r.currency, status: r.status,
    reference: r.provider_payment_id, createdAt: r.created_at }));
}
