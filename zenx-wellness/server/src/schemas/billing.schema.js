import { z } from 'zod';
import { isValidTimezone } from '../services/timezoneService.js';

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}, 'Enter a real calendar date');
const money = z.number().int().min(0).max(1000000000);
export const receiptSchema = z.object({
  amountMinor: money.min(1), method: z.enum(['UPI', 'Card', 'Bank transfer', 'Cash', 'Other']),
  paidOn: day, reference: z.string().trim().max(200).default(''), note: z.string().trim().max(2000).default(''),
}).strict();
export const settlementSchema = receiptSchema.extend({ amountMinor: money, rewardsMinor: money.default(0) })
  .refine((v) => v.amountMinor + v.rewardsMinor > 0, 'Enter money received or rewards to use');
export const billingConfigSchema = z.object({
  totalMinor: money, pricing: z.object({ baseMinor: money, discountMinor: money }).strict().optional(), currency: z.enum(['INR', 'USD', 'GBP', 'EUR', 'AED']).default('INR'),
  dueDate: day.nullable().default(null), timezone: z.string().refine(isValidTimezone).default('Asia/Kolkata'),
  paymentLink: z.union([z.literal(''), z.string().url().max(2000).refine((v) => {
    const url = new URL(v); return url.protocol === 'https:' && !url.username && !url.password;
  }, 'Use an HTTPS payment link')]).default(''),
  staffNote: z.string().trim().max(2000).default(''), clientNote: z.string().trim().max(2000).default(''),
}).strict().superRefine((value, ctx) => {
  if (value.pricing && (value.pricing.discountMinor > value.pricing.baseMinor || value.totalMinor !== value.pricing.baseMinor - value.pricing.discountMinor)) ctx.addIssue({ code: 'custom', path: ['pricing'], message: 'Final fee must equal plan amount minus discount' });
});
export const automationSchema = z.object({ autoDeactivate: z.boolean(), graceDays: z.number().int().min(0).max(365) }).strict();
export const accessSchema = z.object({
  override: z.enum(['active', 'inactive']).nullable(), until: day.nullable().default(null),
  reason: z.string().trim().min(1).max(1000),
}).strict();
export const billingSetupSchema = z.object({
  config: billingConfigSchema, automation: automationSchema.optional(), initialPayment: receiptSchema.optional(),
}).strict().superRefine((v, ctx) => {
  if (v.automation?.autoDeactivate && !v.config.dueDate) ctx.addIssue({ code: 'custom', path: ['config', 'dueDate'], message: 'A due date is required' });
  if ((v.initialPayment?.amountMinor ?? 0) > v.config.totalMinor) ctx.addIssue({ code: 'custom', path: ['initialPayment'], message: 'Payment exceeds total fee' });
});
