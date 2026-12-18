import { z } from 'zod';
import { PLAN_DURATIONS } from './planDurations.js';

export const membershipPlanFormSchema = z.object({
  name: z.string().trim().min(1, 'Enter a name'),
  description: z.string().optional(),
  amount: z.string().trim().regex(/^\d+(\.\d{1,2})?$/, 'Enter an amount with at most 2 decimal places')
    .refine((value) => Number(value) <= 10000000, 'Amount is too large'),
  duration: z.enum(PLAN_DURATIONS, { message: 'Choose a duration' }),
  active: z.enum(['true', 'false']),
});

export function membershipPlanFormValues(plan) {
  return { name: plan?.name ?? '', description: plan?.description ?? '',
    amount: plan?.amount == null ? '' : String(plan.amount), duration: plan?.duration ?? '',
    active: plan?.active === false ? 'false' : 'true' };
}

export function membershipPlanPayload(values) {
  return { name: values.name, description: values.description || undefined,
    amount: Number(values.amount), duration: values.duration };
}

export function membershipAmountLabel(amount) {
  if (amount == null) return 'Amount not set';
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(amount);
}
