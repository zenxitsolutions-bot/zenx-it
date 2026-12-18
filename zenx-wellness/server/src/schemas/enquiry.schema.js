import { z } from 'zod';
import { dateRangeFields, withDateRange } from './dateRange.schema.js';
import { isValidPhoneNumber } from 'libphonenumber-js';
import { PLAN_DURATIONS } from '../constants/planDurations.js';
import { DIET_PREFERENCES } from '../constants/dietPreferences.js';
import { billingSetupSchema } from './billing.schema.js';
import { createUserSchema } from './user.schema.js';

// Conversion shares Add client's contact validation without accepting role/tenant fields.
export const convertedClientSchema = createUserSchema.innerType()
  .pick({ name: true, email: true, phone: true, address: true, timezone: true })
  .partial().strict();

export const createEnquirySchema = z.object({
  // Which company's funnel this lead came through — the slug from the public URL
  // (/:companySlug/enquiry). Optional: the bare, un-slugged funnel still posts without one and
  // falls back to LEGACY_COMPANY_ID, so existing links keep working. The controller is what
  // resolves it to a company id and rejects a slug that matches nothing.
  companySlug: z.string().min(1).optional(),
  referralCode: z.string().trim().toUpperCase().max(32).regex(/^[A-Z0-9]*$/, 'Invalid referral code').optional(),
  goal: z.string().min(1),
  name: z.string().min(1),
  email: z.string().email(),
  // StepContact.jsx's PhoneField always sends E.164 (e.g. "+14155550123") — same isValidPhoneNumber
  // check the client itself runs (client/src/components/enquiry/enquirySchema.js).
  phone: z.string().min(1).refine(isValidPhoneNumber, 'Enter a valid phone number'),
  preferredSlot: z.string().optional(),
  note: z.string().optional(),
});

// Every status transition appends to enquiry_history — nothing is ever overwritten (see
// enquiry.controller.js#updateEnquiry). Each status has its own required fields:
// - 'new': no extra fields (rarely used — mostly a reset/undo path).
// - 'contacted': conversation notes are required.
// - 'closed' ("Unsuccessful" in the UI): a reason is required.
// - 'follow-up': books a real call against the enquiry (no client account yet; see
//   docs/specs/2026-round2-fixes.md item 1). Host is an admin in the org — `assignedTo`, or
//   legacy `dietitian`; the controller defaults to the acting admin when both are omitted.
// - 'converted' ("Successfully Converted / Won" in the UI): the only transition that ever creates
//   the lead's client account (password required then, checked in the
//   controller since it depends on DB state — has this enquiry already been converted? — a static
//   schema can't see; omitted on a second Convert click, which is then just a no-op status change).
export const updateEnquirySchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('new') }),
  z.object({ status: z.literal('contacted'), note: z.string().min(1, 'Add a note about the conversation') }),
  z.object({ status: z.literal('closed'), note: z.string().min(1, 'Add a reason') }),
  z.object({
    status: z.literal('follow-up'),
    assignedTo: z.string().min(1).optional(),
    dietitian: z.string().min(1).optional(),
    scheduledAt: z.coerce.date(),
    note: z.string().optional(),
  }),
  z.object({
    status: z.literal('converted'),
    client: convertedClientSchema.optional(),
    billing: billingSetupSchema.nullable().optional(),
    planId: z.string().min(1).nullable().optional(),
    planDuration: z.enum(PLAN_DURATIONS).nullable().optional(),
    password: z.string().min(8).optional(),
    assignedDietitian: z.string().min(1).nullable().optional(),
    dietPreference: z.enum(DIET_PREFERENCES).nullable().optional(),
    allergies: z
      .string()
      .trim()
      .max(1000)
      .optional()
      .nullable()
      .transform((value) => (value === '' ? null : value)),
  }),
]);

export const listEnquiriesQuerySchema = withDateRange(z.object({
  ...dateRangeFields,
  status: z.enum(['new', 'contacted', 'follow-up', 'converted', 'closed']).optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
}));
