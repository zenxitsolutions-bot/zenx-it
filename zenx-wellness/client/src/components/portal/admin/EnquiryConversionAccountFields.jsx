import { FormField, FormItem, FormLabel, FormControl, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { PhoneInput } from '@/components/ui/phone-input';
import { Button } from '@/components/ui/button';
import { generateTempPassword } from '@/lib/generateTempPassword';
import { CreationSection } from '../shared/CreationSection';

export function EnquiryConversionAccountFields({ form, disabled }) {
  const reuseEmail = form.watch('reuseEnquiryEmail');
  const reusePhone = form.watch('reuseEnquiryPhone');
  return <CreationSection number="01" title="Account details" description="Review the contact details from this enquiry and set their sign-in password.">
    <FormField control={form.control} name="name" render={({ field }) => <FormItem>
      <FormLabel>Full name</FormLabel><FormControl><Input placeholder="Their full name" disabled={disabled} {...field} /></FormControl><FormMessage />
    </FormItem>} />
    <FormField control={form.control} name="email" render={({ field }) => <FormItem>
      <FormLabel>Email address</FormLabel><FormControl><Input type="email" placeholder={reuseEmail ? 'Leave blank to use enquiry email' : 'them@example.com'} disabled={disabled} {...field} /></FormControl><FormMessage />
      {reuseEmail && <p className="text-xs text-muted-foreground">The enquiry email is hidden by your permissions. Leave blank to use it, or enter the client's email.</p>}
    </FormItem>} />
    <FormField control={form.control} name="password" render={({ field }) => <FormItem>
      <FormLabel>Temporary password</FormLabel>
      <div className="flex items-center gap-2"><FormControl><Input type="text" autoComplete="new-password" disabled={disabled} {...field} /></FormControl>
        <Button type="button" variant="outline" disabled={disabled} onClick={() => field.onChange(generateTempPassword())}>Generate</Button></div>
      <FormMessage />
    </FormItem>} />
    <FormField control={form.control} name="role" render={() => <FormItem>
      <FormLabel>Role</FormLabel><FormControl><Input value="Client" readOnly /></FormControl>
    </FormItem>} />
    <FormField control={form.control} name="phone" render={({ field }) => <FormItem>
      <FormLabel>Phone number (optional)</FormLabel><FormControl><PhoneInput value={field.value} name={field.name} onChange={(value) => field.onChange(value || '')} onBlur={field.onBlur} disabled={disabled} /></FormControl><FormMessage />
      {reusePhone && <p className="text-xs text-muted-foreground">The enquiry phone is hidden by your permissions. Leave blank to keep it.</p>}
    </FormItem>} />
    <FormField control={form.control} name="address" render={({ field }) => <FormItem>
      <FormLabel>Address (optional)</FormLabel><FormControl><Input placeholder="Street, city, postcode" disabled={disabled} {...field} /></FormControl><FormMessage />
    </FormItem>} />
  </CreationSection>;
}
