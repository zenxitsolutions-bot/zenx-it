import { useCallback } from 'react';
import { useBeforeUnload, useBlocker } from 'react-router-dom';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';

export function SavedDietLeaveGuard({ dirty, busy, onDiscard }) {
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty
    && (currentLocation.pathname !== nextLocation.pathname || currentLocation.search !== nextLocation.search));
  useBeforeUnload(useCallback((event) => {
    if (dirty) { event.preventDefault(); event.returnValue = ''; }
  }, [dirty]));
  return <Dialog open={blocker.state === 'blocked'} onOpenChange={(open) => { if (!open && blocker.state === 'blocked') blocker.reset(); }}>
    <DialogContent className="sm:max-w-md"><DialogHeader><DialogTitle>{busy ? 'Saving your diet chart' : 'Leave unsaved chart changes?'}</DialogTitle><DialogDescription>{busy ? 'Wait for the current save or publish to finish before leaving.' : 'Save or publish the chart to keep your changes. You can also discard these changes and leave.'}</DialogDescription></DialogHeader>
      <div className="flex flex-wrap justify-end gap-2"><Button variant="outline" onClick={() => blocker.reset?.()}>Keep editing</Button><Button disabled={busy} onClick={() => { onDiscard(); blocker.proceed?.(); }}>Discard and leave</Button></div>
    </DialogContent>
  </Dialog>;
}
