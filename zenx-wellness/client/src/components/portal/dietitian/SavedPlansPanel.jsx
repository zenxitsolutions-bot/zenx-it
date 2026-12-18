import { FolderHeart } from 'lucide-react';
import { SavedPlanCard } from './SavedPlanCard';

export function SavedPlansPanel({ plans, clients, activePlanId, selectedClientId, onSelectClient, onEditPlan, busy }) {
  if (!plans?.length) return <section className="rounded-card border border-dashed border-line bg-card p-10 text-center">
    <FolderHeart aria-hidden="true" className="mx-auto mb-3 size-8 text-brand" />
    <h3 className="font-semibold text-forest">Start your saved-plan library</h3>
    <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">Build a diet in Planner, publish it and choose Save for reuse. Its saved copy can be edited here and assigned to clients.</p>
  </section>;
  return <section aria-label="Saved weekly plans" className="grid gap-4 min-[700px]:grid-cols-2 min-[1200px]:grid-cols-3">
    {plans.map((plan) => <SavedPlanCard key={plan._id} plan={plan} clients={clients} active={activePlanId === plan._id} selectedClientId={selectedClientId} onSelectClient={onSelectClient} onEdit={onEditPlan} busy={busy} />)}
  </section>;
}
