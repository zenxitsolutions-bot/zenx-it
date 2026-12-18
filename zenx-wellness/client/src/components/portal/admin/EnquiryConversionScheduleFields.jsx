import { FormField, FormItem } from '@/components/ui/form';
import { ConsultationScheduleFields } from '../shared/ConsultationScheduleFields';

export function EnquiryConversionScheduleFields({ editor }) {
  const { form, maySchedule, dietitians, isSaving } = editor;
  const setUpSchedule = form.watch('setUpSchedule');
  const assigned = dietitians.find((dietitian) => dietitian._id === form.watch('assignedDietitian'));
  if (!maySchedule) return null;
  return <div className="creation-full creation-schedule">
    <FormField control={form.control} name="setUpSchedule" render={({ field }) => <FormItem>
      <label className="flex items-center gap-2 text-sm font-medium text-forest"><input type="checkbox" checked={field.value} onChange={(event) => field.onChange(event.target.checked)} className="size-4" disabled={isSaving} />Set up a consultation schedule now</label>
    </FormItem>} />
    {setUpSchedule && <div className="rounded-lg border border-line p-4">
      {!assigned && <p className="mb-3 text-xs text-muted-foreground">You can save the schedule now. Calls will be generated once a dietitian is assigned.</p>}
      <ConsultationScheduleFields control={form.control} watch={form.watch} warning={null} dietitianTimezone={assigned?.timezone} />
    </div>}
  </div>;
}
