import { FormField, FormItem, FormLabel, FormControl, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { PLAN_DURATIONS } from '@/lib/planDurations';

export function MembershipPlanPricingFields({ form, disabled }) {
  return <div className="space-y-3 rounded-xl border border-line bg-mist p-4">
    <p className="text-xs font-semibold uppercase tracking-wide text-brand-strong">Membership defaults</p>
    <div className="grid gap-4 sm:grid-cols-2">
      <FormField control={form.control} name="amount" render={({ field }) => <FormItem>
        <FormLabel>Membership amount (₹)</FormLabel>
        <FormControl><Input type="number" min="0" max="10000000" step="0.01" inputMode="decimal" placeholder="e.g. 3000" disabled={disabled} {...field} /></FormControl>
        <FormMessage />
      </FormItem>} />
      <FormField control={form.control} name="duration" render={({ field }) => <FormItem>
        <FormLabel>Plan duration</FormLabel>
        <Select value={field.value} onValueChange={field.onChange} disabled={disabled}>
          <FormControl><SelectTrigger className="w-full"><SelectValue placeholder="Choose duration" /></SelectTrigger></FormControl>
          <SelectContent>{PLAN_DURATIONS.map((duration) => <SelectItem key={duration} value={duration}>{duration}</SelectItem>)}</SelectContent>
        </Select>
        <FormMessage />
      </FormItem>} />
    </div>
    <p className="text-xs leading-relaxed text-muted-foreground">These values fill in when a client selects this membership. Your team can adjust them for that client and add a discount.</p>
  </div>;
}
