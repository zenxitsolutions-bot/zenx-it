import { test } from 'node:test';
import assert from 'node:assert/strict';
import { enquiryConversionFormValues, enquiryConversionFormSchema, enquiryConversionPayload } from './enquiryConversion.js';

function conversionValues() {
  const values = enquiryConversionFormValues(true, { name: 'Enquiry Client', email: 'client@conversion.test', phone: '+14155550123' });
  return { ...values, planId: 'membership-1', planDuration: '6 months', password: 'Temporary123!',
    billingConfig: { ...values.billingConfig, total: '2800.50', discount: '300.25' } };
}

test('enquiry conversion uses the client-specific membership duration, fee and discount', () => {
  const values = conversionValues();
  const payload = enquiryConversionPayload(enquiryConversionFormSchema.parse(values), { mayManagePayments: true });
  assert.equal(payload.planDuration, '6 months');
  assert.equal(payload.billing.config.totalMinor, 250025);
  assert.deepEqual(payload.billing.config.pricing, { baseMinor: 280050, discountMinor: 30025 });
  assert.equal(Object.hasOwn(payload, 'setUpSchedule'), false);
  assert.equal(Object.hasOwn(payload, 'preferredTime'), false);
  assert.equal(Object.hasOwn(payload.billing, 'automation'), false);
});

test('skipped conversion payments send an explicit opt-out and ignore unfinished payment fields', () => {
  const values = { ...conversionValues(), setUpBilling: false, billingConfig: { total: '' } };
  assert.equal(enquiryConversionFormSchema.safeParse(values).success, true);
  assert.equal(enquiryConversionPayload(values, { mayManagePayments: true }).billing, null);
  assert.equal(enquiryConversionPayload(conversionValues()).billing, null,
    'staff without payment permission must never send a fee setup');
});

test('conversion rejects excessive discount, overpayment and automatic deactivation without a due date', () => {
  const values = conversionValues();
  const invalidDiscount = enquiryConversionFormSchema.safeParse({ ...values,
    billingConfig: { ...values.billingConfig, discount: '3000' } });
  assert.equal(invalidDiscount.success, false);
  assert.ok(invalidDiscount.error.issues.some((issue) => issue.path.join('.') === 'billingConfig.discount'));
  const overpaid = enquiryConversionFormSchema.safeParse({ ...values, initialPaid: true,
    initialReceipt: { ...values.initialReceipt, amount: '2500.26' } });
  assert.equal(overpaid.success, false);
  assert.ok(overpaid.error.issues.some((issue) => issue.path.join('.') === 'initialReceipt'));
  const withoutDueDate = enquiryConversionFormSchema.safeParse({ ...values, autoDeactivate: true });
  assert.equal(withoutDueDate.success, false);
  assert.ok(withoutDueDate.error.issues.some((issue) => issue.path.join('.') === 'billingConfig.dueDate'));
  assert.equal(enquiryConversionFormSchema.safeParse({ ...values, graceDays: 366 }).success, false);
});

test('conversion can record a permitted initial receipt and access automation with the new client', () => {
  const values = { ...conversionValues(), initialPaid: true, autoDeactivate: true, graceDays: 3 };
  values.billingConfig.dueDate = '2026-12-31';
  values.initialReceipt = { ...values.initialReceipt, amount: '2000', method: 'UPI', reference: 'TEST-UPI' };
  const payload = enquiryConversionPayload(enquiryConversionFormSchema.parse(values), { mayManagePayments: true, mayAutomate: true });
  assert.equal(payload.billing.initialPayment.amountMinor, 200000);
  assert.equal(payload.billing.initialPayment.method, 'UPI');
  assert.deepEqual(payload.billing.automation, { autoDeactivate: true, graceDays: 3 });
});

test('conversion reset values are independent and retain consultation validation', () => {
  const first = enquiryConversionFormValues(true);
  first.billingConfig.total = '100';
  first.initialReceipt.amount = '50';
  const second = enquiryConversionFormValues();
  assert.equal(second.setUpBilling, false);
  assert.equal(second.billingConfig.total, '');
  assert.equal(second.initialReceipt.amount, '');
  assert.equal(enquiryConversionFormSchema.safeParse({ ...conversionValues(), setUpSchedule: true,
    frequencyPreset: 'custom', customFrequencyDays: '' }).success, false);
});

test('conversion prefills the enquiry contact details and allows client-specific corrections', () => {
  const source = { _id: 'enquiry-1', name: 'Original Name', email: 'original@conversion.test', phone: '+14155550123', address: 'Original address' };
  const values = enquiryConversionFormValues(false, source);
  assert.equal(values.name, source.name);
  assert.equal(values.email, source.email);
  assert.equal(values.phone, source.phone);
  assert.equal(values.address, source.address);
  assert.equal(values.role, 'client');
  const parsed = enquiryConversionFormSchema.parse({ ...values, password: 'Temporary123!',
    name: ' Corrected Name ', email: ' CORRECTED@conversion.test ', phone: '+919876543210', address: ' New address ' });
  const payload = enquiryConversionPayload(parsed);
  assert.deepEqual(payload.client, { name: 'Corrected Name', email: 'corrected@conversion.test', phone: '+919876543210', address: 'New address' });
  assert.equal(source.name, 'Original Name');
  assert.equal(Object.hasOwn(payload.client, 'role'), false);
  assert.equal(Object.hasOwn(payload, 'role'), false);
});

test('conversion accepts no membership or duration and omits membership fields without permission', () => {
  const values = { ...conversionValues(), setUpBilling: false, planId: 'none', planDuration: 'none' };
  const payload = enquiryConversionPayload(enquiryConversionFormSchema.parse(values));
  assert.equal(payload.planId, null);
  assert.equal(payload.planDuration, null);
  assert.equal(payload.billing, null);
  const empty = enquiryConversionPayload({ ...values, planId: '', planDuration: '' });
  assert.equal(empty.planId, null);
  assert.equal(empty.planDuration, null);
  const withoutPermission = enquiryConversionPayload(conversionValues(), { maySetProgram: false });
  assert.equal(Object.hasOwn(withoutPermission, 'planId'), false);
  assert.equal(Object.hasOwn(withoutPermission, 'planDuration'), false);
});

test('conversion validates optional contact corrections while requiring a visible email', () => {
  const values = conversionValues();
  assert.equal(enquiryConversionFormSchema.safeParse({ ...values, phone: '', address: '' }).success, true);
  for (const patch of [{ name: ' ' }, { email: '' }, { email: 'not-an-email' }, { phone: '123' }, { address: 'x'.repeat(256) }, { role: 'admin' }]) {
    assert.equal(enquiryConversionFormSchema.safeParse({ ...values, ...patch }).success, false, JSON.stringify(patch));
  }
});

test('redacted contacts can be reused without revealing or clearing the original values', () => {
  const values = enquiryConversionFormValues(false, { name: 'Private Contact Client' });
  assert.equal(values.reuseEnquiryEmail, true);
  assert.equal(values.reuseEnquiryPhone, true);
  const payload = enquiryConversionPayload(enquiryConversionFormSchema.parse({ ...values, password: 'Temporary123!' }));
  assert.equal(Object.hasOwn(payload.client, 'email'), false);
  assert.equal(Object.hasOwn(payload.client, 'phone'), false);
  assert.equal(Object.hasOwn(payload.client, 'reuseEnquiryEmail'), false);
  assert.equal(Object.hasOwn(payload, 'reuseEnquiryPhone'), false);
  const corrected = enquiryConversionPayload(enquiryConversionFormSchema.parse({ ...values,
    password: 'Temporary123!', email: 'new@conversion.test', phone: '+14155550123' }));
  assert.equal(corrected.client.email, 'new@conversion.test');
  assert.equal(corrected.client.phone, '+14155550123');
});

test('clearing a visible phone is explicit while a visible email cannot be cleared', () => {
  const values = conversionValues();
  const payload = enquiryConversionPayload(enquiryConversionFormSchema.parse({ ...values, phone: '' }));
  assert.equal(Object.hasOwn(payload.client, 'phone'), true);
  assert.equal(payload.client.phone, '');
  assert.equal(enquiryConversionFormSchema.safeParse({ ...values, email: '' }).success, false);
});
