import { verifyGatewayCapture } from './verifyGatewayCapture.js';
import { randomUUID } from 'node:crypto';
import { pool, withTransaction } from '../db/pool.js';
import { readBilling, recordPayment, auditBilling } from '../models/Billing.js';
import { withAccountAccessTransaction } from '../models/AccessControl.js';
import { companyPaymentSetup, gatewayCredentials } from './companyPayments.js';
import { razorpayRequest, validSignature, unseal } from '../../../shared/paymentSecurity.mjs';
import { localBillingDay } from './billingPolicy.js';
import { ApiError } from '../utils/ApiError.js';
import { paymentAmount } from './paymentAmount.js';

export async function createCheckout(user, requested) {
  return withAccountAccessTransaction(user.id, user.id, async ({ actor, conn }) => {
    if (actor.role !== 'client' || actor.companyId !== user.companyId) throw ApiError.forbidden();
    const billing = await readBilling(actor.id, actor.companyId, conn, true);
    const amountMinor = paymentAmount(billing, requested);
    const setup = await companyPaymentSetup(actor.companyId, conn);
    if (!billing.configured || !Number.isSafeInteger(amountMinor) || amountMinor < 100) throw ApiError.badRequest('No payable balance, or balance is below the gateway minimum');
    if (!setup?.enabled || !setup.gatewayVerified || !setup.keyId) throw ApiError.badRequest('Online checkout is not configured for this company');
    const credentials = gatewayCredentials(setup, actor.companyId);
    // Reuse a recent order for this exact balance and credentials. Repeated taps cannot create extra checkouts.
    const [open] = await conn.execute(`SELECT * FROM online_payment_orders WHERE client_id=? AND company_id=? AND status='created'
      AND instrument_kind='order' AND amount_minor=? AND currency=? AND credential_cipher=? AND created_at>DATE_SUB(UTC_TIMESTAMP(), INTERVAL 15 MINUTE) ORDER BY created_at DESC LIMIT 1`,
    [actor.id, actor.companyId, amountMinor, billing.currency, setup.cipher]);
    let order = open[0];
    if (!order) {
      const id = randomUUID();
      let remote;
      try { remote = await razorpayRequest(credentials, '/orders', { amount: amountMinor, currency: billing.currency, receipt: id, notes: { zenx_order_id: id } }); }
      catch { throw ApiError.badRequest('Checkout is unavailable. Please try again or contact your care team.'); }
      if (!/^order_[a-zA-Z0-9]+$/.test(remote.id) || remote.amount !== amountMinor || remote.currency !== billing.currency) throw ApiError.badRequest('Gateway order could not be verified');
      await conn.execute(`INSERT INTO online_payment_orders (id,company_id,client_id,provider_order_id,amount_minor,currency,credential_cipher)
        VALUES (?,?,?,?,?,?,?)`, [id, actor.companyId, actor.id, remote.id, amountMinor, billing.currency, setup.cipher]);
      order = { provider_order_id: remote.id, amount_minor: amountMinor, currency: billing.currency };
    }
    return { orderId: order.provider_order_id, keyId: credentials.keyId, amount: Number(order.amount_minor), currency: order.currency,
      mode: credentials.keyId.startsWith('rzp_test_') ? 'test' : 'live', name: 'Wellness plan payment', prefill: { name: actor.name, email: actor.email } };
  });
}

export async function findOnlineOrder(orderId, companyId, clientId) {
  const [rows] = await pool.execute(`SELECT * FROM online_payment_orders WHERE provider_order_id=? AND company_id=?${clientId ? ' AND client_id=?' : ''}`,
    [orderId, companyId, ...(clientId ? [clientId] : [])]);
  if (!rows[0]) throw ApiError.notFound('Payment order not found');
  return rows[0];
}
export function verifyCheckoutSignature(order, paymentId, signature) {
  const credentials = unseal(order.credential_cipher, order.company_id);
  if (!validSignature(`${order.provider_order_id}|${paymentId}`, signature, credentials.keySecret)) throw ApiError.badRequest('Payment signature could not be verified');
}
export async function settleCheckout(order, paymentId) {
  const credentials = unseal(order.credential_cipher, order.company_id);
  const { payment, captured } = await verifyGatewayCapture(order, paymentId);
  if (!captured) return { status: 'pending' };
  return withTransaction(async (conn) => {
    // Same lock order as staff receipts/rewards, including webhook confirmation without a browser session.
    await conn.query('SELECT main_admin_user_id FROM company_access_control WHERE company_id=? FOR UPDATE', [order.company_id]);
    const [users] = await conn.query('SELECT id,company_id FROM users WHERE id=? FOR UPDATE', [order.client_id]);
    const [rows] = await conn.execute('SELECT * FROM online_payment_orders WHERE id=? FOR UPDATE', [order.id]);
    const current = rows[0];
    if (['paid', 'review', 'test_paid'].includes(current.status)) return { status: current.status };
    if (credentials.keyId.startsWith('rzp_test_')) {
      await conn.execute("UPDATE online_payment_orders SET status='test_paid',provider_payment_id=? WHERE id=?", [paymentId, order.id]);
      return { status: 'test_paid' }; // Sandbox money never changes a real bill or earns referral rewards.
    }
    const billing = await readBilling(order.client_id, order.company_id, conn, true);
    const review = users[0]?.company_id !== order.company_id || !billing.configured || billing.currency !== order.currency || billing.remainingMinor < Number(order.amount_minor);
    let receiptId = null;
    if (!review) receiptId = await recordPayment(order.client_id, { amountMinor: Number(order.amount_minor),
      method: payment.method === 'upi' ? 'UPI' : payment.method === 'card' ? 'Card' : payment.method === 'netbanking' ? 'Netbanking' : 'Other',
      paidOn: localBillingDay(billing.timezone), reference: paymentId, note: 'Verified Razorpay payment' }, order.client_id, conn);
    else await auditBilling(order.client_id, order.client_id, 'online_payment_review', { orderId: order.id, paymentId, reason: 'Billing changed after checkout began; captured funds require reconciliation' }, conn);
    await conn.execute('UPDATE online_payment_orders SET status=?,provider_payment_id=?,receipt_id=? WHERE id=?', [review ? 'review' : 'paid', paymentId, receiptId, order.id]);
    return { status: review ? 'review' : 'paid' };
  });
}
