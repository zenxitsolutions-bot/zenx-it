import { randomUUID } from 'node:crypto';
import { pool } from '../db/pool.js';
import { withAccountAccessTransaction } from '../models/AccessControl.js';
import { readBilling } from '../models/Billing.js';
import { companyPaymentSetup, gatewayCredentials } from './companyPayments.js';
import { paymentAmount } from './paymentAmount.js';
import { razorpayRequest, unseal } from '../../../shared/paymentSecurity.mjs';
import { settleCheckout } from './onlinePayments.js';
import { ApiError } from '../utils/ApiError.js';

function gatewayUrl(value) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || !['rzp.io', 'razorpay.com', 'checkout.razorpay.com'].includes(url.hostname) || url.username || url.password) throw ApiError.badRequest('Invalid gateway URL');
  return value;
}
export async function createGatewayRequest(user, kind, requested) {
  if (!['qr', 'link'].includes(kind)) throw ApiError.badRequest('Choose QR or payment link');
  return withAccountAccessTransaction(user.id, user.id, async ({ actor, conn }) => {
    if (actor.role !== 'client' || actor.companyId !== user.companyId) throw ApiError.forbidden();
    const billing = await readBilling(actor.id, actor.companyId, conn, true);
    const amount = paymentAmount(billing, requested);
    if (amount < 100) throw ApiError.badRequest('Minimum gateway payment is 1.00');
    if (kind === 'qr' && billing.currency !== 'INR') throw ApiError.badRequest('UPI QR requires INR billing');
    const setup = await companyPaymentSetup(actor.companyId, conn);
    if (!setup?.enabled || !setup.gatewayVerified || !setup.keyId || !setup.cipher) throw ApiError.badRequest('Your company must connect its merchant gateway first');
    const [existing] = await conn.execute(`SELECT * FROM online_payment_orders WHERE company_id=? AND client_id=? AND instrument_kind=?
      AND amount_minor=? AND currency=? AND credential_cipher=? AND status='created' AND created_at>DATE_SUB(UTC_TIMESTAMP(),INTERVAL 10 MINUTE)
      ORDER BY created_at DESC LIMIT 1`, [actor.companyId, actor.id, kind, amount, billing.currency, setup.cipher]);
    if (existing[0]) {
      const previous = await razorpayRequest(gatewayCredentials(setup, actor.companyId), kind === 'qr'
        ? `/payments/qr_codes/${existing[0].provider_order_id}` : `/payment_links/${existing[0].provider_order_id}`);
      const emptyClosedQr = kind === 'qr' && previous.status === 'closed' && previous.payments_count_received === 0;
      if (!['expired', 'cancelled'].includes(previous.status) && !emptyClosedQr) return publicRequest(existing[0], setup);
    }
    const id = randomUUID(), expires = Math.floor(Date.now() / 1000) + 1200;
    const body = kind === 'qr' ? { type: 'upi_qr', name: 'Wellness payment', usage: 'single_use', fixed_amount: true,
      payment_amount: amount, close_by: expires, notes: { zenx_order_id: id } }
      : { amount, currency: billing.currency, accept_partial: false, reference_id: id, description: 'Wellness plan payment',
        expire_by: expires, notify: { sms: false, email: false }, reminder_enable: false, notes: { zenx_order_id: id } };
    let remote;
    try { remote = await razorpayRequest(gatewayCredentials(setup, actor.companyId), kind === 'qr' ? '/payments/qr_codes' : '/payment_links', body); }
    catch { throw ApiError.badRequest('The gateway could not generate this payment request. Check that this method is enabled on your company merchant account.'); }
    const valid = kind === 'qr' ? /^qr_[a-zA-Z0-9]+$/.test(remote.id) && remote.payment_amount === amount && remote.fixed_amount === true && remote.usage === 'single_use'
      : /^plink_[a-zA-Z0-9]+$/.test(remote.id) && remote.amount === amount && remote.currency === billing.currency && remote.reference_id === id && remote.accept_partial === false;
    if (!valid) throw ApiError.badRequest('Gateway request could not be verified');
    const details = { url: gatewayUrl(kind === 'qr' ? remote.image_url : remote.short_url), expiresAt: expires };
    await conn.execute(`INSERT INTO online_payment_orders (id,company_id,client_id,provider_order_id,amount_minor,currency,credential_cipher,instrument_kind,instrument_json)
      VALUES (?,?,?,?,?,?,?,?,?)`, [id, actor.companyId, actor.id, remote.id, amount, billing.currency, setup.cipher, kind, JSON.stringify(details)]);
    return publicRequest({ id, provider_order_id: remote.id, amount_minor: amount, currency: billing.currency, instrument_kind: kind, instrument_json: details, status: 'created' }, setup);
  });
}
function publicRequest(row, setup) {
  const details = typeof row.instrument_json === 'string' ? JSON.parse(row.instrument_json) : row.instrument_json;
  return { id: row.id, kind: row.instrument_kind, amountMinor: Number(row.amount_minor), currency: row.currency, status: row.status,
    url: details.url, expiresAt: details.expiresAt, mode: setup.keyId.startsWith('rzp_test_') ? 'test' : 'live' };
}
export async function refreshGatewayRequest(user, requestId) {
  const [rows] = await pool.execute('SELECT * FROM online_payment_orders WHERE id=? AND company_id=? AND client_id=?', [requestId, user.companyId, user.id]);
  const order = rows[0];
  if (!order || !['qr', 'link'].includes(order.instrument_kind)) throw ApiError.notFound('Payment request not found');
  if (order.status !== 'created') return { status: order.status };
  const credentials = unseal(order.credential_cipher, order.company_id);
  const remote = await razorpayRequest(credentials, order.instrument_kind === 'qr' ? `/payments/qr_codes/${order.provider_order_id}/payments?count=1` : `/payment_links/${order.provider_order_id}`);
  const paymentId = order.instrument_kind === 'qr' ? remote.items?.[0]?.id : remote.payments?.[0]?.payment_id;
  if (paymentId && /^pay_[a-zA-Z0-9]+$/.test(paymentId)) return settleCheckout(order, paymentId);
  const details = typeof order.instrument_json === 'string' ? JSON.parse(order.instrument_json) : order.instrument_json;
  if (Date.now() >= details.expiresAt * 1000 || ['expired', 'cancelled'].includes(remote.status)) return { status: 'expired' };
  return { status: 'pending' };
}
