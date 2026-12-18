import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { hasPermission } from '@/lib/permissions';
import { savedDietDays } from '@/lib/savedDiet';

export function ClientSavedPlanPicker({ client, week, user, savedPlans = [], savedPlansLoading = false,
  savedPlansError = false, onRetrySavedPlans, onAssignSavedPlan }) {
  const id = useId();
  const [selectedId, setSelectedId] = useState('');
  const selected = savedPlans.find((plan) => plan._id === selectedId);
  const canEdit = hasPermission(user, 'diet_plans.edit');
  const canPublish = hasPermission(user, 'diet_plans.publish');
  const canAssign = canEdit && canPublish;
  const disabled = !canAssign || savedPlansLoading || savedPlansError || !savedPlans.length;

  return <div className="mt-3 space-y-2 border-t border-line pt-3">
    <label htmlFor={id} className="block text-[11px] font-semibold text-muted-foreground">Assign saved plan</label>
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] gap-2">
      <Select value={selected?._id ?? ''} onValueChange={setSelectedId} disabled={disabled}>
        <SelectTrigger id={id} className="min-h-10 w-full min-w-0 text-xs min-[650px]:min-h-8" aria-label={`Saved plan for ${client.name}`}>
          <SelectValue placeholder={savedPlansLoading ? 'Loading plans…' : savedPlansError ? 'Plans unavailable' : savedPlans.length ? 'Select saved plan' : 'No saved plans'} />
        </SelectTrigger>
        <SelectContent position="popper" align="start" className="max-h-64 w-[var(--radix-select-trigger-width)] max-w-[calc(100vw-2rem)]">
          {savedPlans.map((plan) => <SelectItem key={plan._id} value={plan._id} textValue={`${plan.title || 'Untitled plan'} ${savedDietDays(plan)} days`} className="text-xs">
            <span className="block min-w-0 truncate">{plan.title || 'Untitled plan'} · {savedDietDays(plan)} days</span>
          </SelectItem>)}
        </SelectContent>
      </Select>
      <Button type="button" size="sm" className="min-h-10 px-3 text-xs min-[650px]:min-h-8" aria-label={`Assign saved plan to ${client.name}`}
        disabled={disabled || !selected || !onAssignSavedPlan} onClick={() => onAssignSavedPlan(selected, client._id, week)}>Assign</Button>
    </div>
    {savedPlansError ? <p role="alert" className="text-[11px] text-muted-foreground">Could not load saved plans. <button type="button" className="font-semibold text-brand-strong underline underline-offset-2" onClick={onRetrySavedPlans}>Retry</button></p>
      : !canEdit ? <p className="text-[11px] text-muted-foreground">Plan editing and publishing permissions are required to assign.</p>
        : !canPublish ? <p className="text-[11px] text-muted-foreground">Publishing permission is required to assign a saved plan.</p>
          : !savedPlansLoading && !savedPlans.length ? <p className="text-[11px] text-muted-foreground">Create a plan in Saved plans, then assign it here.</p>
            : <p className="text-[11px] text-muted-foreground">Review the dates and publish for this client.</p>}
  </div>;
}
