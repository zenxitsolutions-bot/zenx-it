import { z } from 'zod';
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0,10) === value;
}, 'Use a valid calendar date');
export const dateRangeFields = { from: date.optional(), to: date.optional() };
export function withDateRange(schema) {
  return schema.refine((value) => !value.from || !value.to || value.from <= value.to, { message:'End date cannot be before start date', path:['to'] });
}
export const dateRangeQuerySchema = withDateRange(z.object(dateRangeFields));
