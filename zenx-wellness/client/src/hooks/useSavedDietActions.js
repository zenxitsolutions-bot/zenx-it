import { toast } from 'sonner';
import { useEffect, useState } from 'react';
import { savedDietDays, savedDietPayload } from '@/lib/savedDiet';
import { addCalendarDays } from '@/lib/calendarDate';
import { validateSavedDietMeals } from '@/lib/savedDietValidation';
import { savedActivitiesPayload, validateSavedActivities } from '@/lib/savedPlanActivities';
import { useAssignSavedPlan, useSavePlanTemplate } from './usePlans';
import { savedActivityConflictFromError, keepExistingSavedActivity, savedActivityReuseMessage } from '@/lib/savedActivityConflicts';

export function useSavedDietActions({ user, mode, clientId, templateRef, form, meals, activities, week, weekEnd,
  outsideMeals, outsideActivities, canEditActivities, activityPublishBlocked, clientPlansQuery, conflict, conflicts, replaceConfirmed,
  setReplaceConfirmed, canEdit, canPublish, assignmentComplete, dietitiansQuery, acknowledge, setPublishedPlan, changeActivities,
  onSaved, onPublished, publicationDate }) {
  const save = useSavePlanTemplate();
  const assign = useAssignSavedPlan();
  const [activityConflict, setActivityConflict] = useState(null);
  const busy = save.isPending || assign.isPending;
  useEffect(() => { setActivityConflict(null); }, [clientId, week, weekEnd, activities]);
  function keepExistingActivity() {
    if (!canEditActivities || busy || !activityConflict) return;
    const result = keepExistingSavedActivity(activities, activityConflict, week);
    setActivityConflict(null);
    if (!result.matched) { toast.info('This activity changed. Review the current calendar before publishing.'); return; }
    changeActivities(result.activities);
    toast.success('The draft now matches the client’s existing activity. Publish to assign the rest of the plan.');
  }
  function payload(values) {
    const current = templateRef.current;
    if (mode === 'template' && activities.length && !canEditActivities
      && (values.start !== current.week || weekEnd !== addCalendarDays(current.week, savedDietDays(current) - 1))) {
      toast.error('Activity management permission is needed to change the dates or duration of a saved plan that contains activities.'); return null;
    }
    if (outsideMeals.length) { toast.error('Some meals are beyond the selected days. Increase the duration or remove those meals first.'); return null; }
    if (outsideActivities.length) { toast.error('Some activities are beyond the selected days. Increase the duration or remove those activities first.'); return null; }
    if (!meals.length && !activities.length) { toast.error('Add at least one meal or activity before saving this weekly plan.'); return null; }
    const problem = (meals.length ? validateSavedDietMeals(meals, week) : null) || validateSavedActivities(activities, week, weekEnd);
    if (problem) { toast.error(problem); return null; }
    return { ...savedDietPayload(values.title, values.start, values.days, meals),
      ...(canEditActivities ? { activities: savedActivitiesPayload(activities) } : {}),
    };
  }
  const saveTemplate = form.handleSubmit(async (values) => {
    if (mode !== 'template' || !canEdit || busy) return;
    const body = payload(values);
    if (!body) return;
    const current = templateRef.current;
    try {
      const result = await save.mutateAsync({ ...body,
        ...(current.isNew ? {} : current.legacy ? {sourcePlanId:current.sourcePlanId || current._id} : {templateId:current._id,expectedVersion:current.version}),
      });
      templateRef.current = result; acknowledge();
      toast.success(current.isNew ? 'Weekly plan saved. It is ready to assign to a client.' : 'Saved weekly plan updated. Existing client diets stay unchanged.');
      onSaved?.(result);
    } catch (error) { toast.error(error.response?.data?.error || 'Could not save this weekly plan. Your edits are still here.'); }
  });
  const publishDiet = form.handleSubmit(async (values) => {
    if (mode !== 'assign' || !canPublish || busy || !clientId || assignmentComplete) return;
    const dateStatus = publicationDate.check({ week: values.start, weekEnd });
    if (dateStatus.blocked) { toast.error(dateStatus.reason); return; }
    setActivityConflict(null);
    if (activityPublishBlocked) { toast.error('Activity management permission is needed to publish this plan with activities.'); return; }
    if (clientPlansQuery.isLoading || clientPlansQuery.isFetching || clientPlansQuery.isError) {
      toast.error('Wait for the client’s existing diets to load before publishing.'); return;
    }
    if (conflicts.length > 1) { toast.error('Several diets overlap these dates. Choose a different range or manage those diets in Client plans.'); return; }
    if (conflict && !replaceConfirmed) { toast.error('Review the existing diet and confirm replacement first.'); return; }
    const body = payload(values);
    if (!body) return;
    if (user.role === 'admin' && !conflict && !(dietitiansQuery.data ?? []).some((item) => item._id === values.dietitian)) {
      form.setError('dietitian', {message:'Choose a dietitian for this client diet.'}); return;
    }
    try {
      const result = await assign.mutateAsync({ ...body, client:clientId,
        ...(user.role === 'admin' && !conflict ? {dietitian:values.dietitian} : {}),
        expectedPlanId:conflict?._id ?? null,
        ...(conflict ? {expectedUpdatedAt:conflict.updatedAt,
          expectedMealState:(conflict.meals ?? []).map(({day,time,completed,swapRequested})=>({day,time,completed:!!completed,swapRequested:!!swapRequested}))} : {}),
      });
      acknowledge(result); setPublishedPlan(result); toast.success('Plan assigned to the client.');
      const reused = savedActivityReuseMessage(result.activityAssignmentSummary);
      if (reused) toast.info(reused);
      onPublished?.(result);
    } catch (error) {
      const activityIssue = savedActivityConflictFromError(error);
      if (activityIssue) {
        setActivityConflict(activityIssue);
        toast.error('An existing activity needs review. Your edits are still here.');
        return;
      }
      if (error.response?.status === 409) { setReplaceConfirmed(false); await clientPlansQuery.refetch(); }
      toast.error(error.response?.data?.error || 'Could not publish this diet. Your edits are still here.');
    }
  });
  return { busy, saveTemplate, publishDiet, activityConflict, keepExistingActivity };
}
