import { z } from 'zod';
import { PLAN_DURATIONS } from './planDurations.js';
import { billingFormSchema, receiptFormSchema, emptyBilling, emptyReceipt, configPayload, receiptPayload } from './billing.js';
import { calculateFeePricing } from './billingPricing.js';
import { defaultConsultationScheduleValues } from './consultationSchedule.js';
import { todayDateValue } from './timezone.js';
import { isValidPhoneNumber } from 'libphonenumber-js';

export function enquiryConversionFormValues(mayManagePayments = false, enquiry = {}) {
  return { name: enquiry?.name ?? '', email: enquiry?.email ?? '', phone: enquiry?.phone ?? '', address: enquiry?.address ?? '',
    reuseEnquiryEmail: !Object.hasOwn(enquiry ?? {}, 'email'), reuseEnquiryPhone: !Object.hasOwn(enquiry ?? {}, 'phone'),
    role: 'client', planId: 'none', planDuration: 'none', password: '', assignedDietitian: 'none', dietPreference: 'none', allergies: '',
    setUpSchedule: false, ...defaultConsultationScheduleValues(), setUpBilling: mayManagePayments,
    billingConfig: { ...emptyBilling, total: '' }, initialPaid: false,
    initialReceipt: { ...emptyReceipt, paidOn: todayDateValue() }, autoDeactivate: false, graceDays: 0 };
}

export const enquiryConversionFormSchema = z.object({
  name: z.string().trim().min(1, 'Enter a name'),
  email: z.string().trim().toLowerCase().refine((value) => !value || z.string().email().safeParse(value).success, 'Enter a valid email'),
  phone: z.string().trim().optional().refine((value) => !value || isValidPhoneNumber(value), 'Enter a valid phone number'),
  address: z.string().trim().max(255, 'Keep the address under 255 characters').optional(),
  reuseEnquiryEmail: z.boolean().default(false), reuseEnquiryPhone: z.boolean().default(false),
  role: z.literal('client').default('client'),
  planId: z.string().optional(),
  planDuration: z.union([z.enum(PLAN_DURATIONS), z.literal('none'), z.literal('')]).optional(),
  password: z.string().min(8, 'At least 8 characters'),
  assignedDietitian: z.string().optional(), dietPreference: z.string().optional(),
  allergies: z.string().max(1000, 'Keep allergies under 1000 characters').optional(),
  setUpSchedule: z.boolean().optional(), frequencyPreset: z.enum(['7', '14', 'custom']).optional(),
  customFrequencyDays: z.string().optional(), preferredWeekday: z.string().optional(), preferredTime: z.string().optional(),
  startDate: z.string().optional(), active: z.enum(['true', 'false']).optional(),
  setUpBilling: z.boolean().optional(), billingConfig: z.any(), initialPaid: z.boolean().optional(), initialReceipt: z.any(),
  autoDeactivate: z.boolean().optional(), graceDays: z.coerce.number().int().min(0).max(365),
}).superRefine((data, ctx) => {
  if (!data.email && !data.reuseEnquiryEmail) ctx.addIssue({ code: 'custom', path: ['email'], message: 'Enter a valid email' });
  if (data.setUpSchedule && data.frequencyPreset === 'custom' && !data.customFrequencyDays) {
    ctx.addIssue({ code: 'custom', message: 'Enter a number of days', path: ['customFrequencyDays'] });
  }
  if (!data.setUpBilling) return;
  for (const [key, validator] of [['billingConfig', billingFormSchema], ...(data.initialPaid ? [['initialReceipt', receiptFormSchema]] : [])]) {
    const parsed = validator.safeParse(data[key]);
    if (!parsed.success) for (const issue of parsed.error.issues) ctx.addIssue({ ...issue, path: [key, ...issue.path] });
  }
  if (data.autoDeactivate && !data.billingConfig?.dueDate) ctx.addIssue({ code: 'custom', path: ['billingConfig', 'dueDate'], message: 'Automatic deactivation requires a due date' });
  const pricing = calculateFeePricing(data.billingConfig?.total, data.billingConfig?.discount ?? '0');
  if (data.initialPaid && pricing && Math.round(Number(data.initialReceipt?.amount) * 100) > pricing.totalMinor) {
    ctx.addIssue({ code: 'custom', path: ['initialReceipt'], message: 'Payment exceeds total fee' });
  }
});

// Only client/account and billing fields belong in conversion. Consultation scheduling
// remains its existing separate save after the client account has been created.
export function enquiryConversionPayload(values, { mayManagePayments = false, mayAutomate = false, maySetProgram = true } = {}) {
  const { planId, planDuration, password, assignedDietitian, dietPreference, allergies } = values;
  const email = values.email?.trim().toLowerCase() || '';
  const phone = values.phone?.trim() || '';
  return { ...(maySetProgram ? { planId: planId && planId !== 'none' ? planId : null,
    planDuration: planDuration && planDuration !== 'none' ? planDuration : null } : {}), password,
    client: { name: values.name.trim(), address: values.address?.trim() || '',
      ...(!values.reuseEnquiryEmail || email ? { email } : {}),
      ...(!values.reuseEnquiryPhone || phone ? { phone } : {}) },
    assignedDietitian: assignedDietitian && assignedDietitian !== 'none' ? assignedDietitian : null,
    dietPreference: dietPreference && dietPreference !== 'none' ? dietPreference : null,
    allergies: allergies?.trim() || null,
    billing: mayManagePayments && values.setUpBilling ? { config: configPayload(values.billingConfig),
      ...(mayAutomate ? { automation: { autoDeactivate: values.autoDeactivate, graceDays: values.graceDays } } : {}),
      ...(values.initialPaid ? { initialPayment: receiptPayload(values.initialReceipt) } : {}) } : null,
  };
}
