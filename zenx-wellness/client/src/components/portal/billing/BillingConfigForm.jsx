import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { billingFormSchema, emptyBilling, configPayload } from '@/lib/billing';
import { BillingFields } from './BillingFields';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';
import { hasPermission } from '@/lib/permissions';
export function BillingConfigForm({ data, save, saving }) {
  const { user } = useAuth();
  const form = useForm({ resolver: zodResolver(billingFormSchema), defaultValues: emptyBilling });
  useEffect(() => { if (!form.formState.isDirty) form.reset(data.configured ? { total: ((data.pricing?.baseMinor ?? data.totalMinor) / 100).toFixed(2), discount: ((data.pricing?.discountMinor ?? 0) / 100).toFixed(2), currency: data.currency, dueDate: data.dueDate ?? '', timezone: data.timezone, paymentLink: data.paymentLink, staffNote: data.staffNote, clientNote: data.clientNote } : emptyBilling); }, [data, form]);
  return <form className="space-y-3" onSubmit={form.handleSubmit((values) => save({ values: configPayload(values) }).catch(() => {}))}>
    <h3 className="font-semibold">Fee and payment details</h3><BillingFields form={form} lockDeadline={data.autoDeactivate && !hasPermission(user, 'payments.automation')} />
    <Button disabled={saving}>Save payment details</Button>
  </form>;
}
