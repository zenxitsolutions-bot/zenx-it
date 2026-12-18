import { CreationSection } from '../shared/CreationSection';
import { calculateFeePricing } from '@/lib/billingPricing';
import { DietitianMatchPreview } from './DietitianMatchPreview';
import { useEffect, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { BillingSetupFields } from '../billing/BillingSetupFields';
import { billingFormSchema, receiptFormSchema, emptyBilling, emptyReceipt, configPayload, receiptPayload } from '@/lib/billing';
import { toast } from 'sonner';
import { isValidPhoneNumber } from 'libphonenumber-js';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Form, FormField, FormItem, FormLabel, FormControl, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { PhoneInput } from '@/components/ui/phone-input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useDietitians } from '@/hooks/useClients';
import { useProgramPlans } from '@/hooks/useProgramPlans';
import { useMembershipSelection } from '@/hooks/useMembershipSelection';
import { useCreateUser, useUpdateUser } from '@/hooks/useUsers';
import { generateTempPassword } from '@/lib/generateTempPassword';
import { useSaveConsultationSchedule } from '@/hooks/useConsultationSchedule';
import { PLAN_DURATIONS } from '@/lib/planDurations';
import { DIET_PREFERENCES } from '@/lib/dietPreferences';
import { defaultConsultationScheduleValues, toApiPayload } from '@/lib/consultationSchedule';
import { ConsultationScheduleFields } from '@/components/portal/shared/ConsultationScheduleFields';
import { toLocalCalendarDate } from '@/lib/calendarDate';
import { useAuth } from '@/hooks/useAuth';
import { creatableRoles, hasPermission } from '@/lib/permissions';

// Phone/address are only required for a dietitian (spec §2026-round2-fixes item 1's explicit "Add
// and require: Email, Phone Number, Address") — enforced below via superRefine, mirroring the
// server's own createUserSchema so a client never gets a 400 the form itself could have caught.
const schema = z
  .object({
    name: z.string().min(1, 'Enter a name'),
    setUpBilling: z.boolean().optional(), billingConfig: z.any(), initialPaid: z.boolean().optional(), initialReceipt: z.any(),
    autoDeactivate: z.boolean().optional(), graceDays: z.coerce.number().int().min(0).max(365),
    email: z.string().email('Enter a valid email'),
    password: z.string().min(8, 'At least 8 characters'),
    role: z.enum(['client', 'dietitian', 'admin']),
    phone: z.string().optional(),
    address: z.string().optional(),
    qualifications: z.string().optional(),
    joinedOn: z.string().optional(),
    assignedDietitian: z.string().optional(),
    programPlan: z.string().optional(),
    planDuration: z.string().optional(),
    dietPreference: z.string().optional(),
    allergies: z.string().max(1000, 'Keep allergies under 1000 characters').optional(),
    // Consultation schedule (client role only) — same field names ConsultationScheduleFields.jsx
    // expects, so it can bind directly to this same form; only actually required when the
    // "Set up a consultation schedule now" checkbox is on (see the superRefine below). Saving
    // works with or without a dietitian assigned — see consultationScheduleService.js.
    setUpSchedule: z.boolean().optional(),
    frequencyPreset: z.enum(['7', '14', 'custom']).optional(),
    customFrequencyDays: z.string().optional(),
    preferredWeekday: z.string().optional(),
    preferredTime: z.string().optional(),
    startDate: z.string().optional(),
    active: z.enum(['true', 'false']).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.role === 'client' && data.setUpBilling) {
      for (const [key, validator] of [['billingConfig', billingFormSchema], ...(data.initialPaid ? [['initialReceipt', receiptFormSchema]] : [])]) {
        const result = validator.safeParse(data[key]);
        if (!result.success) for (const issue of result.error.issues) ctx.addIssue({ ...issue, path: [key, ...issue.path] });
      }
      if (data.autoDeactivate && !data.billingConfig.dueDate) ctx.addIssue({ code: 'custom', path: ['billingConfig','dueDate'], message: 'Automatic deactivation requires a due date' });
      const pricing = calculateFeePricing(data.billingConfig.total, data.billingConfig.discount ?? '0');
      if (data.initialPaid && pricing && Math.round(Number(data.initialReceipt.amount) * 100) > pricing.totalMinor) ctx.addIssue({ code: 'custom', path: ['initialReceipt'], message: 'Payment exceeds total fee' });
    }
    // Format is checked regardless of role — a client/admin's phone, if they bother typing one,
    // should be rejected here too rather than only on the server's own round-trip. The
    // PhoneInput field always produces E.164 (e.g. "+14155550123") or '', so this is the same
    // isValidPhoneNumber check the server runs (server/src/schemas/user.schema.js).
    if (data.phone?.trim() && !isValidPhoneNumber(data.phone.trim())) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Enter a valid phone number', path: ['phone'] });
    }
    if (data.role === 'client' && data.setUpSchedule && data.frequencyPreset === 'custom' && !data.customFrequencyDays) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Enter a number of days', path: ['customFrequencyDays'] });
    }
    if (data.role !== 'dietitian') return;
    if (!data.phone?.trim()) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Phone number is required for a dietitian', path: ['phone'] });
    }
    if (!data.address?.trim()) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Address is required for a dietitian', path: ['address'] });
    }
  });

const EMPTY = {
  setUpBilling: false, billingConfig: { ...emptyBilling, total: '' }, initialPaid: false, initialReceipt: emptyReceipt, autoDeactivate: false, graceDays: 0,
  name: '',
  email: '',
  password: '',
  role: 'client',
  phone: '',
  address: '',
  qualifications: '',
  joinedOn: toLocalCalendarDate(),
  assignedDietitian: 'none',
  programPlan: 'none',
  planDuration: 'none',
  dietPreference: 'none',
  allergies: '',
  setUpSchedule: false,
  ...defaultConsultationScheduleValues(),
};

// Admin-only: create a new client, dietitian, or admin account directly (no self-registration needed).
export function UserFormDialog({ open, onOpenChange, initialRole }) {
  const { user: viewer } = useAuth();
  const allowedRoles = useMemo(() => creatableRoles(viewer), [viewer]);
  const mayAssign = viewer.role === 'admin';
  const maySchedule = hasPermission(viewer, 'calls.manage');
  const maySetProgram = hasPermission(viewer, 'program_plans.view');
  const createUser = useCreateUser();
  const saveSchedule = useSaveConsultationSchedule();
  const updateDietitian = useUpdateUser();
  const { data: dietitians } = useDietitians(mayAssign);
  const { data: programPlans } = useProgramPlans({ activeOnly: true }, maySetProgram);

  const form = useForm({ resolver: zodResolver(schema), defaultValues: EMPTY });
  const selectMembership = useMembershipSelection(form, programPlans, hasPermission(viewer, 'payments.manage'));
  const role = form.watch('role');
  const setUpSchedule = form.watch('setUpSchedule');
  const assignedDietitianId = form.watch('assignedDietitian');
  const selectedDietitian = (dietitians ?? []).find((d) => d._id === assignedDietitianId);

  // Selecting a dietitian in "Assign a dietitian" already picks up their real, existing account —
  // unlike the client being created here, they're not a new row, so their timezone can be updated
  // right away rather than waiting for this form to submit.
  function saveDietitianTimezone(timezone) {
    if (!selectedDietitian || !hasPermission(viewer, 'staff.edit')) return;
    updateDietitian.mutate(
      { userId: selectedDietitian._id, timezone },
      {
        onSuccess: () => toast.success("Dietitian's timezone updated."),
        onError: () => toast.error("We couldn't update that — please try again."),
      }
    );
  }

  useEffect(() => {
    if (open) form.reset({ ...EMPTY, setUpBilling: hasPermission(viewer, 'payments.manage'), role: allowedRoles.includes(initialRole) ? initialRole : allowedRoles[0] ?? 'client' });
  }, [open, form, allowedRoles, initialRole, viewer]);

  function onSubmit(values) {
    if (!allowedRoles.includes(values.role)) return;
    const payload = {
      name: values.name,
      email: values.email,
      password: values.password,
      role: values.role,
      phone: values.phone || undefined,
      address: values.address || undefined,
      qualifications: values.role === 'dietitian' && values.qualifications ? values.qualifications : undefined,
      joinedOn: values.role === 'dietitian' && values.joinedOn ? values.joinedOn : undefined,
      assignedDietitian: values.role === 'client' && values.assignedDietitian !== 'none' ? values.assignedDietitian : null,
      programPlan: values.role === 'client' && values.programPlan !== 'none' ? values.programPlan : null,
      planDuration: values.role === 'client' && values.planDuration !== 'none' ? values.planDuration : null,
      dietPreference: values.role === 'client' && values.dietPreference !== 'none' ? values.dietPreference : null,
      allergies: values.role === 'client' && values.allergies?.trim() ? values.allergies.trim() : null,
    };
    if (!mayAssign) delete payload.assignedDietitian;
    if (values.role === 'client' && values.setUpBilling && hasPermission(viewer, 'payments.manage')) {
      payload.billing = { config: configPayload(values.billingConfig),
        ...(hasPermission(viewer, 'payments.automation') ? { automation: { autoDeactivate: values.autoDeactivate, graceDays: values.graceDays } } : {}),
        ...(values.initialPaid ? { initialPayment: receiptPayload(values.initialReceipt) } : {}) };
    }
    if (values.role === 'client' && !values.setUpBilling) payload.billing = null;
    if (!maySetProgram) {
      delete payload.programPlan;
      delete payload.planDuration;
    }

    createUser.mutate(payload, {
      onSuccess: (user) => {
        toast.success(`${values.name} was added as a ${values.role}.`);
        onOpenChange(false);
        // A follow-up save, not part of the same request — the account already exists regardless
        // of whether this succeeds (see consultationScheduleService.js's own non-blocking
        // principle applied here too).
        if (values.role === 'client' && values.setUpSchedule && maySchedule) {
          saveSchedule.mutate(
            { client: user._id, ...toApiPayload(values), regenerateFutureCalls: false },
            { onError: () => toast.error(`${values.name} was added, but the consultation schedule couldn't be saved — set it up from their profile's Settings tab.`) }
          );
        }
      },
      onError: (error) => {
        const message = error.response?.data?.error || "We couldn't add that user — please try again.";
        toast.error(message);
      },
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="creation-dialog user-creation-dialog">
        <DialogHeader>
          <DialogTitle>Add a user</DialogTitle>
          <DialogDescription>Create an account, connect their care team and set up client payments.</DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="creation-form user-creation-form">
            <CreationSection number="01" title="Account details" description="Choose a role and enter their sign-in and contact details.">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Full name</FormLabel>
                  <FormControl>
                    <Input placeholder="Their full name" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Email address</FormLabel>
                  <FormControl>
                    <Input type="email" placeholder="them@example.com" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="password"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Temporary password</FormLabel>
                  <div className="flex items-center gap-2">
                    <FormControl>
                      <Input type="text" autoComplete="new-password" {...field} />
                    </FormControl>
                    <Button type="button" variant="outline" onClick={() => field.onChange(generateTempPassword())}>
                      Generate
                    </Button>
                  </div>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="role"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Role</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {allowedRoles.map((option) => <SelectItem key={option} value={option}>{option === 'client' ? 'Client' : option === 'dietitian' ? 'Dietitian' : 'Admin'}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="phone"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Phone number{role === 'dietitian' && ' *'}</FormLabel>
                  <FormControl>
                    <PhoneInput
                      value={field.value}
                      onChange={(value) => field.onChange(value || '')}
                      onBlur={field.onBlur}
                      name={field.name}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="address"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Address{role === 'dietitian' && ' *'}</FormLabel>
                  <FormControl>
                    <Input placeholder="Street, city, postcode" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            {role === 'dietitian' && (
              <>
              <FormField
                control={form.control}
                name="qualifications"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Credentials / qualifications (optional)</FormLabel>
                    <FormControl>
                      <Textarea rows={2} placeholder="e.g. Registered Dietitian, MS in Clinical Nutrition" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="joinedOn"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Date of joining</FormLabel>
                    <FormControl>
                      <Input type="date" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              </>
            )}

            </CreationSection>
            {role === 'client' && <BillingSetupFields form={form} />}
            {role === 'client' && (
              <>
                <CreationSection number="03" title="Care & preferences" description="Assign a dietitian and choose the right plan." className="creation-full">
                {mayAssign && <FormField
                  control={form.control}
                  name="assignedDietitian"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Assign a dietitian (optional)</FormLabel>
                      <Select value={field.value} onValueChange={field.onChange}>
                        <FormControl>
                          <SelectTrigger className="w-full">
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="none">Unassigned</SelectItem>
                          {(dietitians ?? []).map((d) => (
                            <SelectItem key={d._id} value={d._id}>
                              {d.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                      <DietitianMatchPreview dietitians={dietitians ?? []} value={field.value} />
                    </FormItem>
                  )}
                />}
                {maySetProgram && <FormField
                  control={form.control}
                  name="programPlan"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Membership plan (optional)</FormLabel>
                      <Select value={field.value} onValueChange={selectMembership}>
                        <FormControl>
                          <SelectTrigger className="w-full">
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="none">No plan</SelectItem>
                          {(programPlans ?? []).map((p) => (
                            <SelectItem key={p._id} value={p._id}>
                              {p.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <p className="text-xs text-muted-foreground">Selecting a membership fills its duration{hasPermission(viewer, 'payments.manage') ? ' and the plan amount in Client payments above' : ''}. You can adjust the values for this client.</p>
                      <FormMessage />
                    </FormItem>
                  )}
                />}
                {maySetProgram && <FormField
                  control={form.control}
                  name="planDuration"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Plan duration (optional)</FormLabel>
                      <Select value={field.value} onValueChange={field.onChange}>
                        <FormControl>
                          <SelectTrigger className="w-full">
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="none">None</SelectItem>
                          {PLAN_DURATIONS.map((duration) => (
                            <SelectItem key={duration} value={duration}>
                              {duration}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />}
                <FormField
                  control={form.control}
                  name="dietPreference"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Diet preference (optional)</FormLabel>
                      <Select value={field.value} onValueChange={field.onChange}>
                        <FormControl>
                          <SelectTrigger className="w-full">
                            <SelectValue placeholder="Choose a preference" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="none">Not specified</SelectItem>
                          {DIET_PREFERENCES.map((option) => (
                            <SelectItem key={option.value} value={option.value}>
                              {option.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="allergies"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Allergies (optional)</FormLabel>
                      <FormControl>
                        <Textarea rows={2} placeholder="e.g. peanuts, lactose, gluten" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                </CreationSection>
                <div className="creation-full creation-schedule">
                {maySchedule && <FormField
                  control={form.control}
                  name="setUpSchedule"
                  render={({ field }) => (
                    <FormItem>
                      <label className="flex items-center gap-2 text-sm font-medium text-forest">
                        <input type="checkbox" checked={field.value} onChange={(e) => field.onChange(e.target.checked)} className="size-4" />
                        Set up a consultation schedule now
                      </label>
                    </FormItem>
                  )}
                />
                }
                {setUpSchedule && maySchedule && (
                  <div className="rounded-lg border border-line p-4">
                    <ConsultationScheduleFields
                      control={form.control}
                      watch={form.watch}
                      warning={null}
                      dietitianTimezone={selectedDietitian?.timezone}
                      onDietitianTimezoneChange={hasPermission(viewer, 'staff.edit') ? saveDietitianTimezone : undefined}
                    />
                  </div>
                )}
                </div>
              </>
            )}

            <div className="creation-footer">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
              <Button
                type="submit"
                disabled={createUser.isPending}
                className="rounded-full bg-coral text-white hover:bg-coral/90"
              >
                {createUser.isPending ? 'Adding…' : 'Add user'}
              </Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
