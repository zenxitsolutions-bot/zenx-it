import { ApiError } from '../utils/ApiError.js';

export function paymentAmount(billing, requested) {
  const amount = requested === undefined ? billing.remainingMinor : requested;
  if (!billing.configured || !Number.isSafeInteger(amount) || amount < 1 || amount > billing.remainingMinor) {
    throw ApiError.badRequest('Enter an amount greater than zero and no more than the amount due');
  }
  return amount;
}
