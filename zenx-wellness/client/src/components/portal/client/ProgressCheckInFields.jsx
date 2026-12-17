import { useFormContext } from 'react-hook-form';
import { CalendarDays, Ruler, Activity } from 'lucide-react';
import { FormField, FormItem, FormLabel, FormControl, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';

export function ProgressCheckInFields() {
  const { control } = useFormContext();
  const groups = [
    { title: 'The essentials', hint: 'Start with your date and weight.', icon: CalendarDays, fields: [
      { name: 'date', label: 'Check-in date', type: 'date' },
      { name: 'weight', label: 'Weight (kg)', step: '0.1', placeholder: 'e.g. 67.5' },
    ] },
    { title: 'Body measurements', hint: 'Optional · enter measurements in cm.', icon: Ruler, fields: [
      { name: 'waist', label: 'Waist (cm)', step: '0.1', placeholder: 'e.g. 80' },
      { name: 'hip', label: 'Hip (cm)', step: '0.1', placeholder: 'e.g. 98' },
      { name: 'thigh', label: 'Thigh (cm)', step: '0.1', placeholder: 'e.g. 56' },
      { name: 'upperArm', label: 'Upper arm (cm)', step: '0.1', placeholder: 'e.g. 30' },
    ] },
    { title: 'How are you feeling?', hint: 'Optional · a little context for your dietitian.', icon: Activity, fields: [
      { name: 'energy', label: 'Energy (0–10)', min: '0', max: '10', placeholder: 'e.g. 7' },
      { name: 'adherence', label: 'Plan adherence (%)', min: '0', max: '100', placeholder: 'e.g. 80' },
    ] },
  ];
  return groups.map(({ title, hint, icon: Icon, fields }) => (
    <fieldset className="check-in-section" key={title}>
      <legend><span><Icon size={16} aria-hidden="true" /></span>{title}</legend>
      <p>{hint}</p>
      <div className="check-in-fields">
        {fields.map(({ name, label, type = 'number', ...input }) => (
          <FormField key={name} control={control} name={name} render={({ field }) => (
            <FormItem>
              <FormLabel>{label}</FormLabel>
              <FormControl><Input type={type} inputMode={type === 'number' ? 'decimal' : undefined} {...input} {...field} /></FormControl>
              <FormMessage />
            </FormItem>
          )} />
        ))}
      </div>
    </fieldset>
  ));
}
