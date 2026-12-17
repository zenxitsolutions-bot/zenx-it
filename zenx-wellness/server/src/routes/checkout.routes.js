import { createGatewayRequest, refreshGatewayRequest } from '../services/gatewayRequests.js';
import { Router } from 'express';
import { authenticate } from '../middleware/authenticate.js';
import { blockIfMustChangePassword } from '../middleware/blockIfMustChangePassword.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { ApiError } from '../utils/ApiError.js';
import { createCheckout, findOnlineOrder, verifyCheckoutSignature, settleCheckout } from '../services/onlinePayments.js';
import { unseal, validSignature } from '../../../shared/paymentSecurity.mjs';
import { readBilling } from '../models/Billing.js';
import { clientPaymentOptions } from '../services/companyPayments.js';
import { paymentAmount } from '../services/paymentAmount.js';

const id = (value, prefix) => typeof value === 'string' && new RegExp(`^${prefix}_[a-zA-Z0-9]{1,80}$`).test(value);
export const checkoutRouter = Router();
checkoutRouter.use(authenticate, blockIfMustChangePassword, (req, res, next) => {
  if (req.user.role !== 'client') return next(ApiError.forbidden());
  next();
});
checkoutRouter.post('/request', asyncHandler(async (req, res) => res.json(await createGatewayRequest(req.user, req.body?.kind, req.body?.amountMinor))));
checkoutRouter.post('/status', asyncHandler(async (req, res) => {
  if (!/^[a-f0-9-]{36}$/i.test(req.body?.id || '')) throw ApiError.badRequest('Invalid request ID');
  res.json(await refreshGatewayRequest(req.user, req.body.id));
}));
checkoutRouter.post('/options', asyncHandler(async (req, res) => {
  const billing = await readBilling(req.user.id, req.user.companyId);
  const amount = paymentAmount(billing, req.body?.amountMinor);
  res.json(await clientPaymentOptions(req.user.companyId, billing, amount));
}));
checkoutRouter.post('/order', asyncHandler(async (req, res) => res.json(await createCheckout(req.user, req.body?.amountMinor))));
checkoutRouter.post('/verify', asyncHandler(async (req, res) => {
  const { razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signature } = req.body;
  if (!id(orderId, 'order') || !id(paymentId, 'pay')) throw ApiError.badRequest('Invalid payment confirmation');
  const order = await findOnlineOrder(orderId, req.user.companyId, req.user.id);
  verifyCheckoutSignature(order, paymentId, signature);
  res.json(await settleCheckout(order, paymentId));
}));
export const razorpayWebhook = asyncHandler(async (req, res) => {
  let event;
  try { event = JSON.parse(req.body.toString('utf8')); } catch { throw ApiError.badRequest('Invalid webhook'); }
  const payment = event?.payload?.payment?.entity;
  const reference = event.event === 'qr_code.credited' ? event.payload?.qr_code?.entity?.id : event.event === 'payment_link.paid' ? event.payload?.payment_link?.entity?.id : payment?.order_id;
  if (!/^(order|qr|plink)_[a-zA-Z0-9]{1,80}$/.test(reference || '') || !id(payment?.id, 'pay')) throw ApiError.badRequest('Payment entity required');
  const order = await findOnlineOrder(reference, req.params.companyId);
  const credentials = unseal(order.credential_cipher, order.company_id);
  if (!validSignature(req.body, req.get('x-razorpay-signature'), credentials.webhookSecret)) throw ApiError.badRequest('Invalid webhook signature');
  if (['payment.captured', 'order.paid', 'qr_code.credited', 'payment_link.paid'].includes(event.event)) await settleCheckout(order, payment.id);
  res.json({ received: true });
});
