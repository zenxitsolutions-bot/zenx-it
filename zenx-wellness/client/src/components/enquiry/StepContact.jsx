import { FormField, FormItem, FormLabel, FormControl, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { PhoneInput } from '@/components/ui/phone-input';

export function StepContact({ form }) {
  return (
    <div>
      <p className="text-xs font-bold tracking-widest text-sage-deep">A LITTLE ABOUT YOU</p>
      <h2 className="mt-2 mb-2 text-2xl">Where can we reach you?</h2>

      <div className="mt-6 grid gap-4">
        <FormField
          control={form.control}
          name="name"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Your name</FormLabel>
              <FormControl>
                <Input placeholder="Your full name" {...field} />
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
                <Input type="email" placeholder="you@example.com" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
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
        />
        <FormField control={form.control} name="referralCode" render={({ field }) => (
          <FormItem><FormLabel>Referral code (optional)</FormLabel><FormControl>
            <Input {...field} placeholder="Code from a friend" autoCapitalize="characters" maxLength={32} />
          </FormControl><FormMessage /></FormItem>
        )} />
      </div>
    </div>
  );
}
