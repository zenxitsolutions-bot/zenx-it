import { pool, withTransaction } from '../db/pool.js';
import { syncWellnessPayments } from './WellnessDb.js';
import { normalizePaymentSettings, seal, unseal, razorpayRequest } from '../services/paymentSecurity.js';
import { ApiError } from '../utils/ApiError.js';

export async function preparePayments(input, companyId, previous = null) {
  let value;
  try { value = normalizePaymentSettings(input); } catch (error) { throw ApiError.badRequest(error.message); }
  let credentials = {};
  if (!value.clearGateway && value.keyId && previous?.credential_cipher && (!value.keySecret || !value.webhookSecret)) {
    try { credentials = unseal(previous.credential_cipher, companyId); }
    catch { throw ApiError.badRequest('Saved gateway credentials cannot be read. Restore the payment vault key, provide both secrets again, or disconnect the gateway.'); }
  }
  if (value.clearGateway) credentials = {};
  else if (value.keyId) credentials = {
    keyId: value.keyId,
    keySecret: value.keySecret || (credentials.keyId === value.keyId ? credentials.keySecret : ''),
    webhookSecret: value.webhookSecret || (credentials.keyId === value.keyId ? credentials.webhookSecret : ''),
  };
  else credentials = {};
  if (credentials.keyId) {
    if (!credentials.keySecret || !credentials.webhookSecret) throw ApiError.badRequest('Provide the Razorpay key secret and webhook secret');
    // Validate the vault before making an external call; secrets never leave the server response.
    try { seal(credentials, companyId); }
    catch { throw ApiError.badRequest('Gateway encryption is not configured. Configure the shared payment vault on both API servers first.'); }
    try { await razorpayRequest(credentials, '/payments?count=1'); }
    catch { throw ApiError.badRequest('Could not verify Razorpay credentials. The previous setup has been kept.'); }
  }
  const settings = { enabled: value.enabled, upiId: value.upiId, receiverName: value.receiverName, hostedUrl: value.hostedUrl,
    keyId: credentials.keyId || '', gatewayVerified: Boolean(credentials.keyId) };
  if (settings.enabled && !settings.keyId) throw ApiError.badRequest('Connect the company merchant gateway or turn off client payments');
  return { settings, cipher: credentials.keyId ? seal(credentials, companyId) : null };
}
export async function writePayments(companyId, prepared, conn = pool) {
  await conn.execute(`INSERT INTO company_payment_settings (company_id,settings_json,credential_cipher) VALUES (?,?,?)
    ON DUPLICATE KEY UPDATE settings_json=VALUES(settings_json),credential_cipher=VALUES(credential_cipher),revision=revision+1`,
  [companyId, JSON.stringify(prepared.settings), prepared.cipher]);
}
export async function readPayments(companyId, conn = pool, lock = false) {
  const [rows] = await conn.execute(`SELECT * FROM company_payment_settings WHERE company_id=?${lock ? ' FOR UPDATE' : ''}`, [companyId]);
  return rows[0] || null;
}
export function publicPayments(row) {
  if (!row) return { enabled: false, upiId: '', receiverName: '', hostedUrl: '', keyId: '', gatewayVerified: false, syncPending: false };
  return { ...(typeof row.settings_json === 'string' ? JSON.parse(row.settings_json) : row.settings_json),
    syncPending: row.revision !== row.synced_revision };
}
export async function syncPayments(companyId) {
  // Hold this row while copying, so two saves cannot apply an older revision last.
  return withTransaction(async (conn) => {
    const row = await readPayments(companyId, conn, true);
    if (!row || row.revision === row.synced_revision) return true;
    try {
      if (!await syncWellnessPayments(row)) return false;
      await conn.execute('UPDATE company_payment_settings SET synced_revision=revision WHERE company_id=?', [companyId]);
      return true;
    } catch { return false; } // Canonical configuration remains saved for retry.
  });
}
export function startPaymentSync() {
  let running = false;
  const run = async () => {
    if (running) return; running = true;
    try {
      const [rows] = await pool.query('SELECT company_id FROM company_payment_settings WHERE revision<>synced_revision LIMIT 50');
      for (const row of rows) await syncPayments(row.company_id);
    } catch { console.warn('[payments] Company payment sync pending; check database connectivity and migrations.'); }
    finally { running = false; }
  };
  void run(); const timer = setInterval(run, 30000); timer.unref();
}
