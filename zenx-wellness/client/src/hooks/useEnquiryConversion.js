import { useEffect, useRef } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { useAuth } from './useAuth';
import { useProgramPlans } from './useProgramPlans';
import { useDietitians } from './useClients';
import { useUpdateEnquiry } from './useEnquiries';
import { useSaveConsultationSchedule } from './useConsultationSchedule';
import { useMembershipSelection } from './useMembershipSelection';
import { hasPermission } from '@/lib/permissions';
import { toApiPayload } from '@/lib/consultationSchedule';
import { enquiryConversionFormSchema, enquiryConversionFormValues, enquiryConversionPayload } from '@/lib/enquiryConversion';

export function useEnquiryConversion({ open, onOpenChange, enquiry }) {
  const { user } = useAuth();
  const maySchedule = hasPermission(user, 'calls.manage');
  const mayManagePayments = hasPermission(user, 'payments.manage');
  const mayAutomate = hasPermission(user, 'payments.automation');
  const maySetProgram = hasPermission(user, 'program_plans.view');
  const updateEnquiry = useUpdateEnquiry();
  const saveSchedule = useSaveConsultationSchedule();
  const plansQuery = useProgramPlans({ activeOnly: true }, maySetProgram);
  const dietitiansQuery = useDietitians();
  const dietitians = (dietitiansQuery.data ?? []).filter((entry) => !entry.accountStatus || entry.accountStatus === 'active');
  const form = useForm({ resolver: zodResolver(enquiryConversionFormSchema), defaultValues: enquiryConversionFormValues(mayManagePayments, enquiry) });
  const selectMembership = useMembershipSelection(form, plansQuery.data, mayManagePayments, { field: 'planId', clientOnly: false });
  const session = useRef({ open: false, id: null });

  useEffect(() => {
    const id = enquiry?._id ?? null;
    // Only a new open or different lead starts a form. Query refreshes must not
    // erase contact details, client-specific prices or duration edits in progress.
    if (open && (!session.current.open || session.current.id !== id)) {
      form.reset(enquiryConversionFormValues(mayManagePayments, enquiry));
    }
    session.current = { open, id };
  }, [open, enquiry, form, mayManagePayments]);

  function onSubmit(values) {
    if (updateEnquiry.isPending) return;
    const enquiryValues = enquiryConversionPayload(values, { mayManagePayments, mayAutomate, maySetProgram });
    updateEnquiry.mutate({ enquiryId: enquiry._id, status: 'converted', ...enquiryValues }, {
      onSuccess: (updatedEnquiry) => {
        toast.success(`${values.name} is now a client.`);
        onOpenChange(false);
        if (maySchedule && values.setUpSchedule && updatedEnquiry.convertedUserId) {
          saveSchedule.mutate({ client: updatedEnquiry.convertedUserId, ...toApiPayload(values), regenerateFutureCalls: false }, {
            onError: () => toast.error(`${values.name} was converted, but the consultation schedule couldn't be saved — set it up from their profile's Settings tab.`),
          });
        }
      },
      onError: (error) => {
        const message = error.response?.data?.error || "We couldn't save that — please try again.";
        const code = error.response?.data?.details?.code;
        if (error.response?.status === 409 && (code === 'CLIENT_EMAIL_EXISTS' || /email/i.test(message))) {
          form.setError('email', { type: 'server', message });
          form.setFocus('email');
        }
        toast.error(message);
      },
    });
  }
  return { form, selectMembership, plansQuery, dietitiansQuery, dietitians, maySetProgram,
    maySchedule, mayManagePayments, isSaving: updateEnquiry.isPending, onSubmit };
}
