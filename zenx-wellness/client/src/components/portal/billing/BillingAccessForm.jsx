import { useEffect } from 'react';
import { z } from 'zod';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/hooks/useAuth';
import { hasPermission } from '@/lib/permissions';
const schema = z.object({ autoDeactivate: z.boolean(), graceDays: z.coerce.number().int().min(0).max(365), override: z.enum(['automatic','active','inactive']), until: z.string(), reason: z.string().trim().max(1000) });
export function BillingAccessForm({ data, save, saving }) {
  const { user } = useAuth();
  const form = useForm({ resolver: zodResolver(schema), defaultValues: { autoDeactivate: false, graceDays: 0, override: 'automatic', until: '', reason: '' } });
  useEffect(() => { if (!form.formState.isDirty) form.reset({ autoDeactivate: data.autoDeactivate, graceDays: data.graceDays, override: data.accessOverride ?? 'automatic', until: data.overrideUntil ?? '', reason: data.overrideReason ?? '' }); }, [data, form]);
  const errors = Object.values(form.formState.errors).map((e) => e.message).join('. ');
  return <div className="space-y-4">
    <h3 className="font-semibold">Account access</h3><p className="text-sm">Payment access: {data.restricted ? 'Paused' : 'Active'}. Suspension and program expiry are managed separately.</p>
    {hasPermission(user,'payments.automation') && <div className="space-y-2"><label className="flex gap-2 text-sm"><input type="checkbox" {...form.register('autoDeactivate')} />Automatically pause access when overdue</label><label className="block text-sm">Grace days<Input type="number" min="0" max="365" {...form.register('graceDays')} /></label><p className="text-sm text-muted-foreground">Access pauses after the due date plus grace period ends in the billing timezone. Off by default.</p><Button disabled={saving} onClick={form.handleSubmit((v) => save({ action: 'automation', values: { autoDeactivate: v.autoDeactivate, graceDays: v.graceDays } }).catch(() => {}))}>Save automatic rule</Button></div>}
    {hasPermission(user,'payments.access') && <div className="space-y-2">
      <label className="block text-sm">Manual payment access<select className="h-10 w-full rounded-lg border p-2" {...form.register('override')}><option value="automatic">Follow automatic rule</option><option value="active">Keep active, even if unpaid</option><option value="inactive">Pause access manually</option></select></label>
      <label className="block text-sm">Override valid through (optional)<Input type="date" {...form.register('until')} /></label>
      <label className="block text-sm">Private reason<Input {...form.register('reason')} /></label>
      <p className="text-sm text-muted-foreground">Leave the end date empty to keep the override until staff change it.</p>
      <Button disabled={saving} onClick={form.handleSubmit((v) => {
        if (!v.reason) { form.setError('reason', { message: 'Enter a reason' }); return; }
        return save({ action: 'access', values: { override: v.override === 'automatic' ? null : v.override, until: v.until || null, reason: v.reason } }).catch(() => {});
      })}>Save access override</Button>
    </div>}
    <p className="text-sm text-red-600">{errors}</p>
  </div>;
}
