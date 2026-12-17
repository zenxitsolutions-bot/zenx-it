import { verifyGatewayCapture } from './verifyGatewayCapture.js';
import { recordPayment, auditBilling } from '../models/Billing.js';
import { localBillingDay } from './billingPolicy.js';
import { ApiError } from '../utils/ApiError.js';

export async function reconcileOnlinePayment({ conn, client, current, orderId, actorId }) {
  const [rows] = await conn.execute('SELECT * FROM online_payment_orders WHERE id=? AND client_id=? AND company_id=? FOR UPDATE', [orderId, client.id, client.companyId]);
  const order = rows[0];
  if (!order) throw ApiError.notFound();
  if (order.status === 'paid') return;
  if (order.status !== 'review') throw ApiError.badRequest('This payment does not need review');
  const verified = await verifyGatewayCapture(order, order.provider_payment_id);
  if (!verified.captured) throw ApiError.badRequest('Payment has not been captured or has been refunded');
  if (!current.configured || current.currency !== order.currency) throw ApiError.badRequest('The billing currency must match the captured payment');
  // Link a receipt staff already entered with this exact gateway reference instead of charging twice.
  const [existing] = await conn.execute('SELECT id,amount_minor FROM client_payments WHERE client_id=? AND reference=? AND voided_at IS NULL FOR UPDATE', [client.id, order.provider_payment_id]);
  if (existing.length > 1 || (existing[0] && Number(existing[0].amount_minor) !== Number(order.amount_minor))) throw ApiError.badRequest('Existing receipts for this transaction need correction first');
  let receiptId = existing[0]?.id;
  if (!receiptId) {
    if (current.remainingMinor < Number(order.amount_minor)) throw ApiError.badRequest('Remaining balance is below the captured payment. Correct the bill or arrange a refund through Razorpay before reconciling.');
    receiptId = await recordPayment(client.id, { amountMinor: Number(order.amount_minor), method: 'Other', paidOn: localBillingDay(current.timezone),
      reference: order.provider_payment_id, note: 'Verified Razorpay payment reconciled by staff' }, actorId, conn);
  }
  await conn.execute("UPDATE online_payment_orders SET status='paid',receipt_id=? WHERE id=?", [receiptId, order.id]);
  await auditBilling(client.id, actorId, 'online_payment_reconciled', { orderId, receiptId }, conn);
}
