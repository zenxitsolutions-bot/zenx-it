import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Plus, Search } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { useClients } from '@/hooks/useClients';
import { useSavedPlans } from '@/hooks/usePlans';
import { useAuth } from '@/hooks/useAuth';
import { hasPermission } from '@/lib/permissions';
import { defaultWeekStart, endOfWeek } from '@/lib/planBuilder';
import { SavedPlansPanel } from './SavedPlansPanel';
import { SavedDietEditor } from './SavedDietEditor';

export function SavedWeeklyPlansScreen({ embedded = false, onEditingChange, onBusyChange }) {
  const { companySlug } = useParams();
  const { user } = useAuth();
  const clientsQuery = useClients();
  const savedPlansQuery = useSavedPlans();
  const [editor, setEditor] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pendingSelection, setPendingSelection] = useState(null);
  const [search, setSearch] = useState('');
  const editorRef = useRef(null);
  const clients = clientsQuery.data ?? [];
  const savedPlans = savedPlansQuery.data ?? [];
  const filtered = savedPlans.filter((plan) => plan.title?.toLowerCase().includes(search.trim().toLowerCase()));
  useEffect(() => { onEditingChange?.(dirty || busy); }, [dirty, busy, onEditingChange]);
  useEffect(() => { onBusyChange?.(busy); }, [busy, onBusyChange]);
  const selectionKey = editor ? `${editor.template._id}|${editor.clientId || ''}|${editor.mode}` : '';
  useEffect(() => { if (selectionKey) editorRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, [selectionKey]);

  function chooseEditor(next) {
    if (busy) return;
    if (next && editor && next.template._id === editor.template._id && next.clientId === editor.clientId && next.mode === editor.mode) {
      editorRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
      return;
    }
    if (dirty) setPendingSelection({ next });
    else { setEditor(next); setDirty(false); }
  }
  return <div className={embedded ? 'min-w-0 space-y-5' : 'portal-page space-y-5'}>
    {!editor && <>
    <div className={embedded ? 'flex flex-wrap items-center justify-between gap-4' : 'portal-page-heading'}>
      <div>
        {embedded ? <h2 className="text-xl font-semibold text-forest">Saved weekly plans</h2> : <h1 className="text-3xl text-forest">Saved weekly plans</h1>}
        <p className="mt-1 text-sm text-muted-foreground">Choose a client to edit and publish their diet, or edit the saved plan for future use.</p>
        {!embedded && <Link to={`/${companySlug}/app/plan`} className="mt-3 inline-block text-sm font-semibold text-brand hover:underline">Back to weekly planner</Link>}
      </div>
      <div className="flex flex-wrap items-center gap-3"><span className="rounded-full border border-line bg-card px-3 py-1.5 text-xs font-semibold text-muted-foreground">{savedPlans.length} saved plans</span>
        {hasPermission(user, 'diet_plans.edit') && <Button type="button" onClick={() => {
          const week = defaultWeekStart();
          chooseEditor({template:{_id:'new-saved-plan',isNew:true,title:'',week,weekEnd:endOfWeek(week),dayCount:7,meals:[],createdBy:user._id},clientId:'',mode:'template'});
        }}><Plus className="size-4" />Build saved plan</Button>}
      </div>
    </div>
    <label className="saved-plans-search flex items-center gap-2 rounded-xl border border-line bg-card px-3 py-1">
      <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" /><span className="sr-only">Search saved plans</span>
      <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Find a saved plan by title..." className="border-0 bg-transparent shadow-none" />
    </label>
    {clientsQuery.isLoading || savedPlansQuery.isLoading ? <Skeleton className="h-64 w-full" />
      : clientsQuery.isError || savedPlansQuery.isError ? <div role="alert" className="rounded-card border border-line bg-card p-6"><p>Could not load saved plans.</p><Button variant="outline" className="mt-3" onClick={() => { clientsQuery.refetch(); savedPlansQuery.refetch(); }}>Try again</Button></div>
        : search.trim() && !filtered.length ? <p className="rounded-card border border-dashed border-line p-8 text-center text-muted-foreground">No saved plans match this title.</p>
          : <SavedPlansPanel plans={filtered} clients={clients} activePlanId={editor?.template._id} selectedClientId={editor?.clientId} busy={busy}
            onSelectClient={(template, clientId) => chooseEditor({template, clientId, mode:'assign'})} onEditPlan={(template) => chooseEditor({template, clientId:'', mode:'template'})} />}
    </>}
    {editor && <div ref={editorRef} className="scroll-mt-24"><SavedDietEditor key={selectionKey} {...editor} clients={clients} onClose={() => chooseEditor(null)} onDirtyChange={setDirty} onBusyChange={setBusy}
      onSaved={(template) => { setDirty(false); setEditor((current) => current ? {...current, template} : null); }}
      onPublished={() => { setDirty(false); setBusy(false); setPendingSelection(null); setEditor(null); }} /></div>}
    <Dialog open={Boolean(pendingSelection)} onOpenChange={(open) => !open && setPendingSelection(null)}>
      <DialogContent className="sm:max-w-md"><DialogHeader><DialogTitle>Discard chart changes?</DialogTitle><DialogDescription>Your changes have not been saved or published. Keep editing, or discard them to continue.</DialogDescription></DialogHeader>
        <div className="flex flex-wrap justify-end gap-2"><Button variant="outline" onClick={() => setPendingSelection(null)}>Keep editing</Button><Button onClick={() => { setEditor(pendingSelection.next); setDirty(false); setPendingSelection(null); }}>Discard changes</Button></div>
      </DialogContent>
    </Dialog>
  </div>;
}
