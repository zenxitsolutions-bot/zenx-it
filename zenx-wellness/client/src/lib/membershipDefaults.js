import { calculateFeePricing } from './billingPricing.js';
import { PLAN_DURATIONS } from './planDurations.js';

// Copy defaults only on membership selection; a later catalogue edit cannot
// overwrite this client's fee or duration.
export function membershipSelectionDefaults(plan, mayManagePayments = false) {
  if (!plan) return {};
  const defaults = {};
  if (PLAN_DURATIONS.includes(plan.duration)) defaults.planDuration = plan.duration;
  const pricing = typeof plan.amount === 'number' ? calculateFeePricing(String(plan.amount)) : null;
  if (mayManagePayments && pricing) {
    defaults['billingConfig.total'] = (pricing.baseMinor / 100).toFixed(2);
    defaults['billingConfig.currency'] = 'INR';
    defaults.setUpBilling = true;
  }
  return defaults;
}
