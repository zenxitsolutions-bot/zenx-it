import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Form } from '@/components/ui/form';
import { useEnquiryConversion } from '@/hooks/useEnquiryConversion';
import { BillingSetupFields } from '../billing/BillingSetupFields';
import { EnquiryConversionAccountFields } from './EnquiryConversionAccountFields';
import { EnquiryConversionCareFields } from './EnquiryConversionCareFields';
import { EnquiryConversionScheduleFields } from './EnquiryConversionScheduleFields';

// Opened only for an enquiry without a client account; later status transitions
// keep using that existing client instead of showing account creation again.
export function EnquiryConvertedDialog({ open, onOpenChange, enquiry }) {
  const editor = useEnquiryConversion({ open, onOpenChange, enquiry });
  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="creation-dialog user-creation-dialog">
      <DialogHeader>
        <DialogTitle>Convert {enquiry.name} to a client</DialogTitle>
        <DialogDescription>Review their account details, membership and payments. Follow-up calls and enquiry history carry over to their client record.</DialogDescription>
      </DialogHeader>
      <Form {...editor.form}>
        <form onSubmit={editor.form.handleSubmit(editor.onSubmit)} noValidate className="creation-form user-creation-form">
          <EnquiryConversionAccountFields form={editor.form} disabled={editor.isSaving} />
          <BillingSetupFields form={editor.form} />
          <EnquiryConversionCareFields editor={editor} />
          <EnquiryConversionScheduleFields editor={editor} />
          <div className="creation-footer">
            <Button type="button" variant="outline" disabled={editor.isSaving} onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={editor.isSaving} className="rounded-full">{editor.isSaving ? 'Saving…' : 'Add client & mark successful'}</Button>
          </div>
        </form>
      </Form>
    </DialogContent>
  </Dialog>;
}
