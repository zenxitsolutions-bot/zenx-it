import { CreationSection } from '../shared/CreationSection';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { isValidPhoneNumber } from 'libphonenumber-js';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PhoneInput } from '@/components/ui/phone-input';
import { Form, FormField, FormItem, FormLabel, FormControl, FormMessage } from '@/components/ui/form';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useUpdateUser } from '@/hooks/useUsers';
import { toE164OrEmpty } from '@/lib/phone';
import { TimezoneSelect } from '@/components/shared/TimezoneSelect';
import { DIET_PREFERENCES } from '@/lib/dietPreferences';
import { contactEditPatch } from '@/lib/permissions';

const schema = z.object({
  email: z.string().email('Enter a valid email').optional(),
  // PhoneInput always produces E.164 (e.g. "+14155550123") or '' — same isValidPhoneNumber check
  // as the server (server/src/schemas/user.schema.js).
  phone: z.string().refine((v) => !v || isValidPhoneNumber(v), 'Enter a valid phone number'),
  timezone: z.string().optional(),
  dietPreference: z.string().optional(),
  allergies: z.string().max(1000, 'Keep allergies under 1000 characters').optional(),
});

function toFormValues(client) {
  return {
    email: client.email,
    phone: toE164OrEmpty(client.phone),
    timezone: client.timezone || 'UTC',
    dietPreference: client.dietPreference ?? 'none',
    allergies: client.allergies ?? '',
  };
}

// Spec §2026-round2-fixes item 3: "Edit Client, both admin and dietitian portals." Spec item 8
// (timezone rollout) added timezone to the same allowlist — user.controller.js#updateUser
// restricts a dietitian caller to exactly {email, phone, timezone, ...} on a client actually
// assigned to them; this dialog only ever sends fields in that allowlist rather than relying on
// the server to silently drop anything else.
export function ClientContactEditDialog({ open, onOpenChange, client }) {
  const updateUser = useUpdateUser();
  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: toFormValues(client),
  });

  useEffect(() => {
    if (open) form.reset(toFormValues(client));
  }, [open, client, form]);

  function onSubmit(values) {
    updateUser.mutate(
      {
        userId: client._id,
        ...contactEditPatch(values, client),
        timezone: values.timezone,
        dietPreference: values.dietPreference !== 'none' ? values.dietPreference : null,
        allergies: values.allergies?.trim() ? values.allergies.trim() : null,
      },
      {
        onSuccess: () => {
          toast.success('Contact info updated.');
          onOpenChange(false);
        },
        onError: (error) => {
          if (error.response?.status === 409) {
            form.setError('email', { message: 'That email is already registered to another account' });
            return;
          }
          toast.error("We couldn't save that — please try again.");
        },
      }
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="creation-dialog contact-edit-dialog">
        <DialogHeader>
          <DialogTitle>Edit client info</DialogTitle>
          <DialogDescription>Keep {client.name}'s contact details and dietary preferences up to date.</DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="creation-form">
            <CreationSection number="01" title="Contact & timezone" description="The details used to stay in touch and schedule appointments.">
            {typeof client.email === 'string' && <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Email address</FormLabel>
                  <FormControl>
                    <Input type="email" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />}
            {Object.hasOwn(client, 'phone') && <FormField
              control={form.control}
              name="phone"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Phone number</FormLabel>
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
            />}
            <FormField
              control={form.control}
              name="timezone"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Timezone</FormLabel>
                  <FormControl>
                    <TimezoneSelect id="client-timezone" value={field.value} onChange={field.onChange} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            </CreationSection>
            <CreationSection number="02" title="Dietary preferences" description="Keep food preferences and allergies clear for the care team.">
            <FormField
              control={form.control}
              name="dietPreference"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Diet preference</FormLabel>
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
                  <FormLabel>Allergies</FormLabel>
                  <FormControl>
                    <Textarea rows={2} placeholder="e.g. peanuts, lactose, gluten" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            </CreationSection>
            <div className="creation-footer">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button
              type="submit"
              disabled={updateUser.isPending}
              className="min-w-32"
            >
              {updateUser.isPending ? 'Saving…' : 'Save changes'}
            </Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
