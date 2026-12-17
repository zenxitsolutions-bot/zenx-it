import { ApiError } from '../utils/ApiError.js';

export function assertReferralIdentity(referrer, friend) {
  if (referrer.id === friend.id || referrer.email?.trim().toLowerCase() === friend.email?.trim().toLowerCase()
    || (referrer.phone && friend.phone && referrer.phone === friend.phone)) {
    throw ApiError.badRequest('You cannot refer yourself');
  }
}

export function qualifiesForReferral(payment, currency, settings) {
  return Boolean(payment && !payment.voided_at && currency === settings.currency
    && Number(payment.amount_minor) >= settings.minimumMinor);
}

export function referralCreditAmount(available, remaining) {
  return Math.max(0, Math.min(Number(available), Number(remaining)));
}
