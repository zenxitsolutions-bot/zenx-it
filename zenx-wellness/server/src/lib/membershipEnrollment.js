import { billingSetupSchema } from '../schemas/billing.schema.js';

// Copy defaults into a new client enrollment once. A membership edit never
// changes an existing client's agreed duration or fee. Explicit values win.
export function membershipEnrollment(plan, { planDuration, billing, canManagePayments = false } = {}) {
  const duration = planDuration === undefined ? plan?.duration ?? null : planDuration;
  if (billing !== undefined || !canManagePayments || plan?.amount == null) {
    return { planDuration: duration, billing };
  }
  const baseMinor = Math.round(plan.amount * 100);
  return { planDuration: duration, billing: billingSetupSchema.parse({ config: {
    totalMinor: baseMinor, pricing: { baseMinor, discountMinor: 0 }, currency: 'INR',
  } }) };
}
