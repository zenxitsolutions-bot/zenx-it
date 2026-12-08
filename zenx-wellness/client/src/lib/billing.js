import { z } from 'zod';
import { todayDateValue } from './timezone';
export const PAYMENT_METHODS = ['UPI', 'Card', 'Bank transfer', 'Cash', 'Other'];
const amount = z.string().regex(/^\d+(\.\d{1,2})?$/, 'Enter an amount with at most 2 decimal places').refine((v) => Number(v) <= 10000000, 'Amount is too large');
export const billingFormSchema = z.object({
  total: amount, currency: z.enum(['INR', 'USD', 'GBP', 'EUR', 'AED']), dueDate: z.string(),
  timezone: z.string().refine((value) => { try { new Intl.DateTimeFormat('en', { timeZone: value }); return true; } catch { return false; } }, 'Enter an IANA timezone such as Asia/Kolkata'), paymentLink: z.union([z.literal(''), z.string().url().startsWith('https://')]),
  staffNote: z.string().max(2000), clientNote: z.string().max(2000),
});
export const receiptFormSchema = z.object({ amount: amount.refine((v) => Number(v) > 0, 'Enter a positive amount'), method: z.enum(PAYMENT_METHODS), paidOn: z.string().min(1), reference: z.string().max(200), note: z.string().max(2000) });
export const emptyBilling = { total: '0', currency: 'INR', dueDate: '', timezone: 'Asia/Kolkata', paymentLink: '', staffNote: '', clientNote: '' };
export const emptyReceipt = { amount: '', method: 'UPI', paidOn: todayDateValue(), reference: '', note: '' };
export const money = (minor, currency = 'INR') => new Intl.NumberFormat(undefined, { style: 'currency', currency }).format((minor ?? 0) / 100);
export function configPayload(values) {
  const { total, ...rest } = values;
  return { ...rest, totalMinor: Math.round(Number(total) * 100), dueDate: rest.dueDate || null };
}
export function receiptPayload(values) {
  const { amount, ...rest } = values;
  return { ...rest, amountMinor: Math.round(Number(amount) * 100) };
}
