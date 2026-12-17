import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

export function vaultKey() {
  const raw = process.env.COMPANY_PAYMENTS_ENCRYPTION_KEY || '';
  if (!/^[a-f0-9]{64}$/i.test(raw)) throw new Error('Configure COMPANY_PAYMENTS_ENCRYPTION_KEY on both API servers before connecting a gateway');
  const key = Buffer.from(raw, 'hex');
  return key;
}
export function seal(value, companyId) {
  const iv = randomBytes(12), cipher = createCipheriv('aes-256-gcm', vaultKey(), iv);
  cipher.setAAD(Buffer.from(companyId));
  const body = Buffer.concat([cipher.update(JSON.stringify(value)), cipher.final()]);
  return [iv, cipher.getAuthTag(), body].map((b) => b.toString('base64')).join('.');
}
export function unseal(value, companyId) {
  if (!value) return {};
  const [iv, tag, body] = value.split('.').map((s) => Buffer.from(s, 'base64'));
  const cipher = createDecipheriv('aes-256-gcm', vaultKey(), iv);
  cipher.setAAD(Buffer.from(companyId)); cipher.setAuthTag(tag);
  return JSON.parse(Buffer.concat([cipher.update(body), cipher.final()]).toString());
}
export function validSignature(body, signature, secret) {
  if (!secret || typeof signature !== 'string' || !/^[a-f0-9]{64}$/i.test(signature)) return false;
  const expected = createHmac('sha256', secret).update(body).digest();
  return timingSafeEqual(expected, Buffer.from(signature, 'hex'));
}
export function normalizePaymentSettings(input = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Invalid payment settings');
  const text = (key, limit) => {
    if (input[key] != null && typeof input[key] !== 'string') throw new Error(`Invalid ${key}`);
    const value = (input[key] || '').trim();
    if (value.length > limit) throw new Error(`${key} is too long`);
    return value;
  };
  const upiId = text('upiId', 255), receiverName = text('receiverName', 120), hostedUrl = text('hostedUrl', 1024);
  const keyId = text('keyId', 100), keySecret = text('keySecret', 255), webhookSecret = text('webhookSecret', 255);
  if (upiId && (!/^[a-zA-Z0-9._-]{2,}@[a-zA-Z0-9.-]{2,}$/.test(upiId) || !receiverName)) throw new Error('Enter a valid UPI ID and receiver name');
  if (hostedUrl) {
    let url; try { url = new URL(hostedUrl); } catch { throw new Error('Enter a valid HTTPS payment link'); }
    if (url.protocol !== 'https:' || url.username || url.password || !url.hostname.includes('.')) throw new Error('Payment links must use HTTPS without embedded credentials');
  }
  if (keyId && !/^rzp_(test|live)_[a-zA-Z0-9]+$/.test(keyId)) throw new Error('Enter a valid Razorpay test or live key ID');
  return { enabled: input.enabled === true, upiId, receiverName, hostedUrl, keyId, keySecret, webhookSecret,
    clearGateway: input.clearGateway === true };
}
export async function razorpayRequest(credentials, path, body, request = fetch) {
  if (!/^\/(orders|payments|payment_links|payments\/qr_codes)(\/[a-zA-Z0-9_]+)?(\/payments)?(\?count=1)?$/.test(path)) throw new Error('Invalid gateway request');
  const response = await request(`https://api.razorpay.com/v1${path}`, {
    method: body ? 'POST' : 'GET', headers: { Authorization: `Basic ${Buffer.from(`${credentials.keyId}:${credentials.keySecret}`).toString('base64')}`, 'Content-Type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error('Razorpay could not complete the request. Check the merchant credentials and try again.');
  return response.json();
}
export function upiIntent(settings, amountMinor) {
  return `upi://pay?${new URLSearchParams({ pa: settings.upiId, pn: settings.receiverName, am: (amountMinor / 100).toFixed(2), cu: 'INR', tn: 'Wellness plan payment' })}`;
}
