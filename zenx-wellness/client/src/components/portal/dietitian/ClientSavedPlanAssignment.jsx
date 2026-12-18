import { useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { SavedDietEditor } from './SavedDietEditor';

export function ClientSavedPlanAssignment({ assignment, clients, onClose, onEditingChange, onBusyChange, onPublished }) {
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  useEffect(() => { onEditingChange?.(dirty || busy); }, [dirty, busy, onEditingChange]);
  useEffect(() => { onBusyChange?.(busy); }, [busy, onBusyChange]);
  function requestClose() {
    if (busy) return;
    if (dirty) setDiscardOpen(true);
    else onClose();
  }
  return <>
    <SavedDietEditor {...assignment} mode="assign" clients={clients} backLabel="Back to client plans"
      onClose={requestClose} onDirtyChange={setDirty} onBusyChange={setBusy} onPublished={onPublished} />
    <Dialog open={discardOpen} onOpenChange={setDiscardOpen}><DialogContent className="sm:max-w-md">
      <DialogHeader><DialogTitle>Discard assignment changes?</DialogTitle><DialogDescription>Your client plan has not been published. Keep editing or discard these changes to return to client plans.</DialogDescription></DialogHeader>
      <div className="flex flex-wrap justify-end gap-2"><Button type="button" variant="outline" onClick={() => setDiscardOpen(false)}>Keep editing</Button><Button type="button" disabled={busy} onClick={onClose}>Discard changes</Button></div>
    </DialogContent></Dialog>
  </>;
}
