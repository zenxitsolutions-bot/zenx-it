import { useCallback } from 'react';
import { membershipSelectionDefaults } from '@/lib/membershipDefaults';

export function useMembershipSelection(form, plans, mayManagePayments, { field = 'programPlan', clientOnly = true } = {}) {
  return useCallback((planId) => {
    if ((clientOnly && form.getValues('role') !== 'client') || form.getValues(field) === planId) return;
    form.setValue(field, planId, { shouldDirty: true, shouldValidate: true });
    const defaults = membershipSelectionDefaults(plans?.find((plan) => plan._id === planId), mayManagePayments);
    for (const [path, value] of Object.entries(defaults)) {
      form.setValue(path, value, { shouldDirty: true, shouldValidate: true });
    }
  }, [form, plans, mayManagePayments, field, clientOnly]);
}
