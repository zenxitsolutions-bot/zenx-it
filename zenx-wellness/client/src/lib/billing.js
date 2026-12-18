import { calculateFeePricing } from './billingPricing.js';
import { z } from 'zod';
import { todayDateValue } from './timezone.js';
export const PAYMENT_METHODS = ['UPI', 'Card', 'Bank transfer', 'Cash', 'Other'];
const amount = z.string().regex(/^\d+(\.\d{1,2})?$/, 'Enter an amount with at most 2 decimal places').refine((v) => Number(v) <= 10000000, 'Amount is too large');
export const billingFormSchema = z.object({
  total: amount, discount: amount.default('0'), currency: z.enum(['INR', 'USD', 'GBP', 'EUR', 'AED']), dueDate: z.string(),
  timezone: z.string().refine((value) => { try { new Intl.DateTimeFormat('en', { timeZone: value }); return true; } catch { return false; } }, 'Enter an IANA timezone such as Asia/Kolkata'), paymentLink: z.union([z.literal(''), z.string().url().startsWith('https://')]),
  staffNote: z.string().max(2000), clientNote: z.string().max(2000),
}).refine((value) => Number(value.discount) <= Number(value.total), { message: 'Discount cannot exceed the plan amount', path: ['discount'] });
export const receiptFormSchema = z.object({ amount: amount.refine((v) => Number(v) > 0, 'Enter a positive amount'), method: z.enum(PAYMENT_METHODS), paidOn: z.string().min(1), reference: z.string().max(200), note: z.string().max(2000) });
export const settlementFormSchema = receiptFormSchema.extend({ amount, useRewards: z.boolean(), rewards: amount })
  .refine((v) => Number(v.amount) + (v.useRewards ? Number(v.rewards) : 0) > 0, { message: 'Enter money received or rewards to use', path: ['amount'] });
export const emptyBilling = { total: '0', discount: '0', currency: 'INR', dueDate: '', timezone: 'Asia/Kolkata', paymentLink: '', staffNote: '', clientNote: '' };
export const emptyReceipt = { amount: '', method: 'UPI', paidOn: todayDateValue(), reference: '', note: '' };
export const emptyRewardReceipt = { ...emptyReceipt, useRewards: false, rewards: '0' };
export const money = (minor, currency = 'INR') => new Intl.NumberFormat(undefined, { style: 'currency', currency }).format((minor ?? 0) / 100);
export function configPayload(values) {
  const { total, discount = '0', ...rest } = values;
  const pricing = calculateFeePricing(total, discount);
  if (!pricing) throw new Error('Enter a valid plan amount and discount');
  return { ...rest, totalMinor: pricing.totalMinor, pricing: { baseMinor: pricing.baseMinor, discountMinor: pricing.discountMinor }, dueDate: rest.dueDate || null };
}
export function receiptPayload(values) {
  const { amount, useRewards, rewards, ...rest } = values;
  return { ...rest, amountMinor: Math.round(Number(amount) * 100), ...(useRewards === undefined ? {} : { rewardsMinor: useRewards ? Math.round(Number(rewards) * 100) : 0 }) };
}
