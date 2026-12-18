import { FormField, FormItem, FormLabel, FormControl, FormMessage } from '@/components/ui/form';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { PLAN_DURATIONS } from '@/lib/planDurations';
import { DIET_PREFERENCES } from '@/lib/dietPreferences';
import { CreationSection } from '../shared/CreationSection';
import { DietitianMatchPreview } from './DietitianMatchPreview';

export function EnquiryConversionCareFields({ editor }) {
  const { form, plansQuery, dietitiansQuery, selectMembership, dietitians, mayManagePayments, maySetProgram, isSaving } = editor;
  return <CreationSection number="03" title="Care & preferences" description="Assign their care team and membership, then adjust the defaults for this client." className="creation-full">
    <FormField control={form.control} name="assignedDietitian" render={({ field }) => <FormItem>
      <FormLabel>Assign a dietitian (optional)</FormLabel>
      <Select value={field.value} onValueChange={field.onChange} disabled={isSaving || dietitiansQuery.isLoading}>
        <FormControl><SelectTrigger className="w-full"><SelectValue placeholder="Unassigned" /></SelectTrigger></FormControl>
        <SelectContent><SelectItem value="none">Unassigned</SelectItem>{dietitians.map((dietitian) => <SelectItem key={dietitian._id} value={dietitian._id}>{dietitian.name}</SelectItem>)}</SelectContent>
      </Select><FormMessage /><DietitianMatchPreview dietitians={dietitians} value={field.value} />
      {dietitiansQuery.isError && <p role="alert" className="text-xs text-destructive">Dietitians could not load. <button type="button" className="underline" onClick={() => dietitiansQuery.refetch()}>Try again</button></p>}
    </FormItem>} />
    {maySetProgram && <FormField control={form.control} name="planId" render={({ field }) => <FormItem>
      <FormLabel>Membership plan (optional)</FormLabel>
      <Select value={field.value} onValueChange={selectMembership} disabled={isSaving || plansQuery.isLoading}>
        <FormControl><SelectTrigger className="w-full"><SelectValue placeholder="No membership" /></SelectTrigger></FormControl>
        <SelectContent><SelectItem value="none">No membership</SelectItem>{(plansQuery.data ?? []).map((plan) => <SelectItem key={plan._id} value={plan._id}>{plan.name}</SelectItem>)}</SelectContent>
      </Select><FormMessage />
      <p className="text-xs text-muted-foreground">Selecting a membership fills its duration{mayManagePayments ? ' and the amount in Client payments above' : ''}. You can adjust the values for this client.</p>
      {plansQuery.isError && <p role="alert" className="text-xs text-destructive">Membership plans could not load. <button type="button" className="underline" onClick={() => plansQuery.refetch()}>Try again</button></p>}
    </FormItem>} />}
    {maySetProgram && <FormField control={form.control} name="planDuration" render={({ field }) => <FormItem>
      <FormLabel>Plan duration (optional)</FormLabel>
      <Select value={field.value} onValueChange={field.onChange} disabled={isSaving}>
        <FormControl><SelectTrigger className="w-full"><SelectValue placeholder="None" /></SelectTrigger></FormControl>
        <SelectContent><SelectItem value="none">None</SelectItem>{PLAN_DURATIONS.map((duration) => <SelectItem key={duration} value={duration}>{duration}</SelectItem>)}</SelectContent>
      </Select><FormMessage />
    </FormItem>} />}
    <FormField control={form.control} name="dietPreference" render={({ field }) => <FormItem>
      <FormLabel>Diet preference (optional)</FormLabel>
      <Select value={field.value} onValueChange={field.onChange} disabled={isSaving}>
        <FormControl><SelectTrigger className="w-full"><SelectValue placeholder="Not specified" /></SelectTrigger></FormControl>
        <SelectContent><SelectItem value="none">Not specified</SelectItem>{DIET_PREFERENCES.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent>
      </Select><FormMessage />
    </FormItem>} />
    <FormField control={form.control} name="allergies" render={({ field }) => <FormItem>
      <FormLabel>Allergies (optional)</FormLabel><FormControl><Textarea rows={2} placeholder="e.g. peanuts, lactose, gluten" disabled={isSaving} {...field} /></FormControl><FormMessage />
    </FormItem>} />
  </CreationSection>;
}
