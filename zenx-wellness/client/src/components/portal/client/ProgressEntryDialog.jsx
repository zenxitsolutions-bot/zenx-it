import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Form } from '@/components/ui/form';
import { Check, Loader2, Sprout } from 'lucide-react';
import { ProgressCheckInFields } from './ProgressCheckInFields';
import { useCreateProgress } from '@/hooks/useProgress';

const measurementField = z.union([z.coerce.number().positive('Enter a valid measurement'), z.literal('')]).optional();

const schema = z.object({
  date: z.string().min(1),
  weight: z.coerce.number().positive('Enter a valid weight'),
  waist: measurementField,
  hip: measurementField,
  thigh: measurementField,
  upperArm: measurementField,
  energy: z.union([z.coerce.number().min(0).max(10), z.literal('')]).optional(),
  adherence: z.union([z.coerce.number().min(0).max(100), z.literal('')]).optional(),
});

const today = () => new Date().toISOString().slice(0, 10);
const emptyValues = { date: today(), weight: '', waist: '', hip: '', thigh: '', upperArm: '', energy: '', adherence: '' };

export function ProgressEntryDialog({ open, onOpenChange }) {
  const createProgress = useCreateProgress();
  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: emptyValues,
  });

  function handleOpenChange(next) {
    onOpenChange(next);
    if (!next) form.reset(emptyValues);
  }

  function onSubmit(values) {
    createProgress.mutate(
      {
        date: values.date,
        weight: values.weight,
        waist: values.waist === '' ? undefined : values.waist,
        hip: values.hip === '' ? undefined : values.hip,
        thigh: values.thigh === '' ? undefined : values.thigh,
        upperArm: values.upperArm === '' ? undefined : values.upperArm,
        energy: values.energy === '' ? undefined : values.energy,
        adherence: values.adherence === '' ? undefined : values.adherence,
      },
      {
        onSuccess: () => {
          toast.success('Progress logged — nice work!');
          handleOpenChange(false);
        },
        onError: () => toast.error("We couldn't save that — please try again."),
      }
    );
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="progress-check-in-dialog sm:max-w-xl">
        <DialogHeader className="check-in-header">
          <span className="check-in-header-icon"><Sprout size={22} aria-hidden="true" /></span>
          <span className="check-in-kicker">A MOMENT FOR YOU</span>
          <DialogTitle>Your daily check-in</DialogTitle>
          <DialogDescription>Small updates help you and your dietitian see the bigger picture.</DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="check-in-form">
            <div className="check-in-body"><ProgressCheckInFields /></div>
            <div className="check-in-footer">
              <span>Date and weight are required. Other fields are optional.</span>
            <Button
              type="submit"
              disabled={createProgress.isPending}
              className="check-in-save"
            >
              {createProgress.isPending ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Check className="size-4" aria-hidden="true" />}
              {createProgress.isPending ? 'Saving…' : 'Save progress'}
            </Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
