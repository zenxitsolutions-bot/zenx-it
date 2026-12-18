import { ClipboardList, Check } from 'lucide-react';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Form, FormField, FormItem, FormLabel, FormControl, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useCreateProgramPlan, useUpdateProgramPlan } from '@/hooks/useProgramPlans';
import { membershipPlanFormSchema, membershipPlanFormValues, membershipPlanPayload } from '@/lib/membershipPlan';
import { MembershipPlanPricingFields } from './MembershipPlanPricingFields';

// plan: null (create) | a plan object (edit)
export function ProgramPlanFormDialog({ open, onOpenChange, plan }) {
  const isEdit = Boolean(plan);
  const createPlan = useCreateProgramPlan();
  const updatePlan = useUpdateProgramPlan();
  const isSaving = createPlan.isPending || updatePlan.isPending;

  const form = useForm({ resolver: zodResolver(membershipPlanFormSchema), defaultValues: membershipPlanFormValues(plan) });

  useEffect(() => {
    if (open) form.reset(membershipPlanFormValues(plan));
  }, [open, plan, form]);

  function onSubmit(values) {
    const payload = membershipPlanPayload(values);
    const mutation = isEdit ? updatePlan : createPlan;
    const mutateArgs = isEdit ? { planId: plan._id, ...payload, active: values.active === 'true' } : payload;

    mutation.mutate(mutateArgs, {
      onSuccess: () => {
        toast.success(isEdit ? 'Plan updated.' : 'Plan created.');
        onOpenChange(false);
      },
      onError: () => toast.error("We couldn't save that — please try again."),
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="membership-plan-dialog sm:max-w-2xl">
        <DialogHeader className="membership-plan-dialog-header">
          <span className="membership-dialog-icon"><ClipboardList size={24} aria-hidden="true" /></span>
          <DialogTitle>{isEdit ? 'Edit membership plan' : 'Create a membership plan'}</DialogTitle>
          <DialogDescription>Define a membership your team can enrol clients in.</DialogDescription>
        </DialogHeader>

        <div className="membership-plan-form-layout"><aside><span className="section-kicker">MEMBERSHIP DETAILS</span><h3>A clear starting point.</h3><p>Choose the name, default amount and duration for this membership.</p><p>Your team can edit the amount and duration when enrolling a client. Existing client fees stay unchanged when you edit these defaults.</p></aside>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="grid gap-4">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Name</FormLabel>
                  <FormControl>
                    <Input placeholder="e.g. Weight Loss" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Description (optional)</FormLabel>
                  <FormControl>
                    <Textarea rows={3} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <MembershipPlanPricingFields form={form} disabled={isSaving} />
            {isEdit && (
              <FormField
                control={form.control}
                name="active"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Status</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger className="w-full">
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="true">Active</SelectItem>
                        <SelectItem value="false">Inactive</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}

            <Button type="submit" disabled={isSaving} className="mt-1 w-full rounded-full">
              <Check size={16} aria-hidden="true" />
              {isSaving ? 'Saving…' : isEdit ? 'Save changes' : 'Create plan'}
            </Button>
          </form>
        </Form>
        </div>
      </DialogContent>
    </Dialog>
  );
}
