import { useAuth } from '@/hooks/useAuth';
import { hasPermission } from '@/lib/permissions';
import { BillingFields } from './BillingFields';
import { ReceiptFields } from './ReceiptFields';
import { Input } from '@/components/ui/input';
export function BillingSetupFields({ form }) {
  const { user } = useAuth();
  if (!hasPermission(user, 'payments.manage')) return null;
  return <div className="space-y-3 rounded-xl border border-line p-4">
    <label className="flex gap-2 text-sm font-semibold"><input type="checkbox" {...form.register('setUpBilling')} />Add plan amount and discount (optional)</label>
    {form.watch('setUpBilling') && <>
      <BillingFields form={form} prefix="billingConfig." />
      <label className="flex gap-2 text-sm"><input type="checkbox" {...form.register('initialPaid')} />Record a payment already received</label>
      {form.watch('initialPaid') && <ReceiptFields form={form} prefix="initialReceipt." />}
      {hasPermission(user, 'payments.automation') && <>
        <label className="flex gap-2 text-sm"><input type="checkbox" {...form.register('autoDeactivate')} />Automatically pause access if unpaid after the due date</label>
        {form.watch('autoDeactivate') && <label className="text-sm">Grace period (days)<Input type="number" min="0" max="365" {...form.register('graceDays')} /><span className="text-red-600">{form.formState.errors.graceDays?.message}</span></label>}
      </>}
      <p className="text-sm text-red-600">{form.formState.errors.billingConfig?.dueDate?.message || form.formState.errors.initialReceipt?.message}</p>
    </>}
  </div>;
}
