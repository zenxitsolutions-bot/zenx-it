import { lazy, Suspense, useEffect, useState } from 'react';
import { CalendarDays, FolderHeart, Users } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Skeleton } from '@/components/ui/skeleton';
import { PlanBuilderScreen } from './PlanBuilderScreen';
import { SavedDietLeaveGuard } from './SavedDietLeaveGuard';

const SavedPlans = lazy(() => import('./SavedWeeklyPlansScreen').then((module) => ({ default: module.SavedWeeklyPlansScreen })));
const ClientPlans = lazy(() => import('./ClientPlansTab').then((module) => ({ default: module.ClientPlansTab })));

export function WeeklyPlannerWorkspace() {
  const [params, setParams] = useSearchParams();
  const [editingPublished, setEditingPublished] = useState(false);
  const [editingSaved, setEditingSaved] = useState(false);
  const [savingSaved, setSavingSaved] = useState(false);
  const [savedSession, setSavedSession] = useState(0);
  const [editingClient, setEditingClient] = useState(false);
  const [savingClient, setSavingClient] = useState(false);
  const [clientSession, setClientSession] = useState(0);
  const requestedTab = ['saved', 'clients'].includes(params.get('tab')) ? params.get('tab') : 'planner';
  const tab = editingSaved ? 'saved' : editingClient ? 'clients' : editingPublished ? 'planner' : requestedTab;
  const [savedVisited, setSavedVisited] = useState(requestedTab === 'saved');
  const [clientsVisited, setClientsVisited] = useState(requestedTab === 'clients');
  useEffect(() => { if (requestedTab === 'saved') setSavedVisited(true); }, [requestedTab]);
  useEffect(() => { if (requestedTab === 'clients') setClientsVisited(true); }, [requestedTab]);
  function selectTab(value) {
    if (editingPublished && value !== 'planner') return;
    if (editingSaved && value !== 'saved') return;
    if (editingClient && value !== 'clients') return;
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (value === 'planner') next.delete('tab');
      else next.set('tab', value);
      return next;
    });
  }
  return (
    <div className="portal-page">
      <header className="portal-page-heading">
        <div>
        <p className="text-sm text-muted-foreground">Meals, movement &amp; continuity of care</p>
        <h1 className="mt-1 text-3xl text-forest">Weekly planner</h1>
        <p className="mt-2 text-sm text-muted-foreground">Build a week, reuse a saved plan, or see each client's assigned weeks and membership.</p>
        </div>
      </header>
      <Tabs value={tab} onValueChange={selectTab} className="gap-5">
        <TabsList aria-label="Weekly planner sections" className="grid w-full grid-cols-3 min-[650px]:max-w-xl">
          <TabsTrigger value="planner" disabled={editingSaved || editingClient} className="min-h-11 gap-2 px-2"><CalendarDays className="hidden size-4 min-[400px]:block" />Planner</TabsTrigger>
          <TabsTrigger value="saved" disabled={editingPublished || editingClient} className="min-h-11 gap-2 px-2"><FolderHeart className="hidden size-4 min-[400px]:block" />Saved plans</TabsTrigger>
          <TabsTrigger value="clients" disabled={editingPublished || editingSaved} className="min-h-11 gap-2 px-2"><Users className="hidden size-4 min-[400px]:block" />Client plans</TabsTrigger>
        </TabsList>
        {/* Keep the editor mounted: changing tabs must not discard pending draft or published edits. */}
        <TabsContent value="planner" forceMount className={tab !== 'planner' ? 'hidden' : ''}>
          <PlanBuilderScreen embedded onOpenSaved={() => selectTab('saved')} onPublishedEditingChange={setEditingPublished} />
        </TabsContent>
        <TabsContent value="saved" forceMount className={tab !== 'saved' ? 'hidden' : ''}>{(savedVisited || tab === 'saved') && <Suspense fallback={<Skeleton className="h-64 w-full" />}><SavedPlans key={savedSession} embedded onEditingChange={setEditingSaved} onBusyChange={setSavingSaved} /></Suspense>}</TabsContent>
        <TabsContent value="clients" forceMount className={tab !== 'clients' ? 'hidden' : ''}>{(clientsVisited || tab === 'clients') && <Suspense fallback={<Skeleton className="h-64 w-full" />}><ClientPlans key={clientSession} onEditingChange={setEditingClient} onBusyChange={setSavingClient} /></Suspense>}</TabsContent>
      </Tabs>
      <SavedDietLeaveGuard dirty={editingSaved || editingClient} busy={savingSaved || savingClient} onDiscard={() => {
        if (editingSaved) setSavedSession((current) => current + 1);
        if (editingClient) setClientSession((current) => current + 1);
        setEditingSaved(false); setSavingSaved(false); setEditingClient(false); setSavingClient(false);
      }} />
    </div>
  );
}
