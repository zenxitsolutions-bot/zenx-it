import { useEffect } from 'react';
import { Save, Send, ArrowLeft, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Form } from '@/components/ui/form';
import { useSavedDietEditor } from '@/hooks/useSavedDietEditor';
import { SavedDietCalendar } from './SavedDietCalendar';
import { SavedDietFields } from './SavedDietFields';
import { SavedDietConflict } from './SavedDietConflict';
import { SavedDietAssigned } from './SavedDietAssigned';
import { SavedActivityConflictNotice } from './SavedActivityConflictNotice';
import { PlanPublicationDateNotice } from './PlanPublicationDateNotice';

export function SavedDietEditor({ template, clientId, mode, clients, initialStartDate, backLabel = 'Back to saved plans', onClose, onSaved, onPublished, onDirtyChange, onBusyChange }) {
  const editor = useSavedDietEditor({ template, clientId, mode, clients, initialStartDate, onSaved, onPublished, onDirtyChange });
  const isTemplate = mode === 'template';
  useEffect(() => { onBusyChange?.(editor.busy); }, [editor.busy, onBusyChange]);
  const publishBlocked = editor.assignmentComplete || !editor.canPublish || editor.activityPublishBlocked || editor.publicationDate.blocked || editor.clientPlansQuery.isLoading || editor.clientPlansQuery.isFetching || editor.clientPlansQuery.isError || editor.conflicts.length > 1 || (editor.conflict && !editor.replaceConfirmed);
  const blocked = editor.busy || !editor.canEdit || editor.outsideMeals.length > 0 || editor.outsideActivities.length > 0 || (!isTemplate && publishBlocked);
  const submit = isTemplate ? editor.saveTemplate : editor.publishDiet;
  const actionLabel = editor.busy ? (isTemplate ? 'Saving…' : 'Publishing…') : isTemplate ? 'Save weekly plan' : editor.assignmentComplete ? 'Assigned' : 'Publish diet';
  const ActionIcon = isTemplate ? Save : editor.assignmentComplete ? CheckCircle2 : Send;
  return <section className="min-w-0 space-y-5" aria-label={isTemplate ? 'Edit saved weekly plan' : 'Prepare client diet'}>
    <header className="flex flex-wrap items-start justify-between gap-4 rounded-card border border-line bg-card p-5">
      <div className="min-w-0"><p className="text-xs font-semibold uppercase tracking-wide text-brand-strong">{isTemplate ? template.isNew ? 'Build reusable plan' : 'Edit reusable plan' : `Diet for ${editor.client?.name || 'selected client'}`}</p><h2 className="mt-1 break-words text-xl font-semibold text-forest">{template.isNew ? 'Build saved plan' : template.title}</h2><p className="mt-2 max-w-2xl text-sm text-muted-foreground">{isTemplate ? 'Drag food and activities into the calendar, adjust the details and save this plan for future clients.' : 'Edit this client’s meals and activities in the calendar, then publish. The saved plan stays unchanged.'}</p></div>
      <div className="flex flex-wrap gap-2"><Button type="button" variant="outline" size="sm" disabled={editor.busy} onClick={onClose}><ArrowLeft className="size-4" />{backLabel}</Button><Button type="button" size="sm" disabled={blocked} onClick={submit}><ActionIcon className="size-4" />{actionLabel}</Button></div>
    </header>
    <Form {...editor.form}><form onSubmit={submit} noValidate><SavedDietFields editor={editor} isTemplate={isTemplate} /></form></Form>
    {!isTemplate && !editor.clientPlansQuery.isLoading && <PlanPublicationDateNotice status={editor.publicationDate} />}
    {!isTemplate && (editor.assignmentComplete ? <SavedDietAssigned editor={editor} clientId={clientId} /> : <SavedDietConflict editor={editor} />)}
    {!isTemplate && <SavedActivityConflictNotice conflict={editor.activityConflict} disabled={editor.busy || !editor.canEditActivities} onKeepExisting={editor.keepExistingActivity} />}
    {editor.outsideMeals.length > 0 && <p role="alert" className="rounded-xl border border-line bg-card p-4 text-sm text-destructive">{editor.outsideMeals.length} meals fall after the selected duration. Increase the number of days, or remove those meals before shortening this plan.</p>}
    {editor.outsideActivities.length > 0 && <p role="alert" className="rounded-xl border border-line bg-card p-4 text-sm text-destructive">{editor.outsideActivities.length} activities fall after the selected duration. Increase the number of days, or remove those activities before shortening this plan.</p>}
    {/* Calendar and meal dialogs live outside the form: calendar buttons never publish a diet. */}
    <SavedDietCalendar relativeDays={isTemplate} meals={editor.meals} activities={editor.activities} onActivitiesChange={editor.changeActivities} activitiesEditable={editor.canEditActivities}
      recipes={editor.recipesQuery.data ?? []} week={editor.week} weekEnd={editor.weekEnd} onChange={editor.changeMeals} disabled={editor.busy || !editor.canEdit}
      recipesLoading={editor.recipesQuery.isLoading} recipesError={editor.recipesQuery.isError} onRetryRecipes={() => editor.recipesQuery.refetch()} />
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-card p-4">
      <p className="max-w-lg text-xs leading-relaxed text-muted-foreground">{isTemplate ? 'Save this calendar to keep your reusable plan. Existing client diets stay unchanged.' : editor.assignmentComplete ? 'This calendar is published. Make an edit before publishing further changes.' : 'The client sees the updated calendar only after you publish.'}</p>
      <Button type="button" disabled={blocked} onClick={submit}><ActionIcon className="size-4" />{actionLabel}</Button>
    </div>
    {!isTemplate && !editor.canPublish && <p className="text-sm text-muted-foreground">Publishing permission is required to assign this diet to the client.</p>}
    {editor.activityPublishBlocked && <p role="alert" className="text-sm text-destructive">Activity library and activity management permissions are required to publish this plan with its activities.</p>}
  </section>;
}
