import { unseal, razorpayRequest } from '../../../shared/paymentSecurity.mjs';
import { ApiError } from '../utils/ApiError.js';

export async function verifyGatewayCapture(order, paymentId) {
  const credentials = unseal(order.credential_cipher, order.company_id);
  const payment = await razorpayRequest(credentials, `/payments/${paymentId}`);
  const matches = payment.id === paymentId && payment.amount === Number(order.amount_minor) && payment.currency === order.currency;
  if (!matches) throw ApiError.badRequest('Payment does not match this request');
  if (Number(payment.amount_refunded || 0) > 0) throw ApiError.badRequest('This transaction has a refund. Contact your care team before paying again.');
  let confirmed = false;
  if (order.instrument_kind === 'qr') {
    const [qr, payments] = await Promise.all([razorpayRequest(credentials, `/payments/qr_codes/${order.provider_order_id}`),
      razorpayRequest(credentials, `/payments/qr_codes/${order.provider_order_id}/payments?count=1`)]);
    if (qr.id !== order.provider_order_id || !qr.fixed_amount || qr.usage !== 'single_use' || qr.payment_amount !== Number(order.amount_minor)
      || order.currency !== 'INR' || payment.method !== 'upi' || !payments.items?.some((p) => p.id === paymentId)) throw ApiError.badRequest('Payment does not belong to this QR');
    confirmed = true;
  } else if (order.instrument_kind === 'link') {
    const link = await razorpayRequest(credentials, `/payment_links/${order.provider_order_id}`);
    if (link.id !== order.provider_order_id || link.reference_id !== order.id || link.amount !== Number(order.amount_minor)
      || link.currency !== order.currency || link.accept_partial !== false || !link.payments?.some((p) => p.payment_id === paymentId)) throw ApiError.badRequest('Payment does not belong to this link');
    confirmed = link.status === 'paid' && link.amount_paid === Number(order.amount_minor);
  } else {
    const remote = await razorpayRequest(credentials, `/orders/${order.provider_order_id}`);
    if (payment.order_id !== order.provider_order_id || remote.id !== order.provider_order_id || remote.amount !== Number(order.amount_minor)
      || remote.currency !== order.currency) throw ApiError.badRequest('Payment does not match this order');
    confirmed = remote.status === 'paid';
  }
  return { payment, captured: confirmed && payment.status === 'captured' && payment.captured === true };
}
