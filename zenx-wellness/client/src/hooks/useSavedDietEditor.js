import { useEffect, useRef, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { addCalendarDays } from '@/lib/calendarDate';
import { copySavedDiet, dietOutsideRange, overlappingDiets, rebaseSavedDiet, savedDietDays, savedDietIsAssigned } from '@/lib/savedDiet';
import { savedDietEditorSchema } from '@/lib/savedDietValidation';
import { acknowledgeMealStates } from '@/lib/planSaveState';
import { copySavedActivities, rebaseSavedActivities, savedActivitiesOutsideRange } from '@/lib/savedPlanActivities';
import { hasPermission } from '@/lib/permissions';
import { useAuth } from './useAuth';
import { useClientPlans } from './usePlans';
import { useDietitians } from './useClients';
import { useRecipes } from './useRecipes';
import { useSavedDietActions } from './useSavedDietActions';
import { usePlanPublicationDate } from './usePlanPublicationDate';
import { newDietStartDate } from '../lib/planPublicationDate.js';

export function useSavedDietEditor({ template, clientId, mode, clients, initialStartDate, onSaved, onPublished, onDirtyChange }) {
  const { user } = useAuth();
  const isAdmin = user.role === 'admin';
  const client = clients.find((item) => item._id === clientId);
  const assignedDietitian = client?.assignedDietitian?._id ?? client?.assignedDietitian ?? '';
  const parsedInitialStart = savedDietEditorSchema.shape.start.safeParse(initialStartDate);
  const initialWeek = mode === 'template' ? template.week : newDietStartDate(client, parsedInitialStart.success ? parsedInitialStart.data : undefined);
  const [week, setWeek] = useState(initialWeek);
  const [meals, setMeals] = useState(() => copySavedDiet(template, initialWeek));
  const [mealDirty, setMealDirty] = useState(false);
  const [activities, setActivities] = useState(() => copySavedActivities(template, initialWeek));
  const [activityDirty, setActivityDirty] = useState(false);
  const [replaceConfirmed, setReplaceConfirmed] = useState(false);
  const [publishedPlan, setPublishedPlan] = useState(null);
  const templateRef = useRef(template);
  const form = useForm({ resolver: zodResolver(savedDietEditorSchema), defaultValues: {
    title: template.title ?? '', start: initialWeek, days: savedDietDays(template), dietitian: assignedDietitian,
  } });
  const values = useWatch({ control: form.control });
  const days = Number.isInteger(Number(values.days)) && Number(values.days) >= 1 && Number(values.days) <= 90 ? Number(values.days) : savedDietDays(template);
  const weekEnd = addCalendarDays(week, days - 1);
  const recipesQuery = useRecipes(undefined, hasPermission(user, 'recipes.view'));
  const dietitiansQuery = useDietitians(isAdmin && mode === 'assign');
  const clientPlansQuery = useClientPlans(mode === 'assign' ? clientId : null);
  const conflicts = overlappingDiets(clientPlansQuery.data ?? [], week, weekEnd);
  const conflict = conflicts.length === 1 ? conflicts[0] : null;
  const publicationDate = usePlanPublicationDate({ client, week, weekEnd, existing: conflict });
  const conflictRevision = JSON.stringify(conflicts.map((plan) => [plan._id, plan.updatedAt,
    (plan.meals ?? []).map(({day,time,completed,swapRequested}) => [day,time,!!completed,!!swapRequested]) ]));
  useEffect(() => { setReplaceConfirmed(false); }, [clientId, week, weekEnd, conflictRevision]);
  useEffect(() => { onDirtyChange?.(form.formState.isDirty || mealDirty || activityDirty); }, [form.formState.isDirty, mealDirty, activityDirty, onDirtyChange]);
  useEffect(() => {
    if (!isAdmin || mode !== 'assign' || form.getValues('dietitian')) return;
    const options = dietitiansQuery.data ?? [];
    const assigned = client?.assignedDietitian?._id ?? client?.assignedDietitian;
    const owner = template.createdBy?._id ?? template.createdBy;
    const candidate = options.find((item) => item._id === assigned) ?? options.find((item) => item._id === owner);
    if (candidate) form.setValue('dietitian', candidate._id);
  }, [isAdmin, mode, client?.assignedDietitian, dietitiansQuery.data, template.createdBy, form]);
  const ownsTemplate = isAdmin || (template.createdBy?._id ?? template.createdBy) === user._id;
  const canEdit = hasPermission(user, 'diet_plans.edit') && (mode !== 'template' || ownsTemplate);
  const canPublish = mode === 'assign' && canEdit && hasPermission(user, 'diet_plans.publish');
  const canEditActivities = canEdit && hasPermission(user, 'activities.view') && hasPermission(user, 'activity_plans.manage');
  const activityPublishBlocked = mode === 'assign' && activities.length > 0 && !canEditActivities;
  const outsideMeals = dietOutsideRange(meals, week, weekEnd);
  const outsideActivities = savedActivitiesOutsideRange(activities, week, weekEnd);
  const isDirty = form.formState.isDirty || mealDirty || activityDirty;
  const assignmentComplete = mode === 'assign' && !clientPlansQuery.isLoading && !clientPlansQuery.isError
    && savedDietIsAssigned({ publishedPlan, isDirty, clientId, week, weekEnd, conflicts });
  function changeMeals(next) {
    if (!canEdit) return;
    setMeals(next); setMealDirty(true); setPublishedPlan(null);
  }
  function changeActivities(next) {
    if (!canEditActivities) return;
    setActivities(next); setActivityDirty(true); setPublishedPlan(null);
  }
  function changeStartDate(next) {
    form.setValue('start', next, { shouldDirty: true, shouldValidate: true });
    const valid = savedDietEditorSchema.shape.start.safeParse(next);
    if (!valid.success || next === week) return;
    setMeals((current) => rebaseSavedDiet(current, week, next));
    setActivities((current) => rebaseSavedActivities(current, week, next));
    setWeek(next); setMealDirty(true); setPublishedPlan(null);
  }
  function acknowledge(published) {
    if (published?.meals) setMeals((current) => {
      if (current.length !== published.meals.length) return current;
      return acknowledgeMealStates(current, published.meals).map((meal, index) => {
        if (!meal.swapRequested) return meal;
        const saved = published.meals[index];
        // A reusable draft has no request history. Once published, retain the server's
        // original requested food so later local edits can identify a real replacement.
        return { ...meal,
          swapOriginalRecipeId: saved.recipe?._id ?? saved.recipe ?? null,
          swapOriginalCustomTitle: saved.customTitle ?? '',
          swapOriginalOverride: saved.recipeOverride ?? null,
          swapOriginalTitle: saved.recipe?.title ?? saved.customTitle ?? saved.mealType,
        };
      });
    });
    form.reset(form.getValues()); setMealDirty(false); setActivityDirty(false); onDirtyChange?.(false);
  }
  const actions = useSavedDietActions({ user, mode, clientId, templateRef, form, meals, activities, week,
    weekEnd, outsideMeals, outsideActivities, canEditActivities, activityPublishBlocked, clientPlansQuery, conflict, conflicts, replaceConfirmed,
    setReplaceConfirmed, canEdit, canPublish, assignmentComplete, dietitiansQuery, acknowledge, setPublishedPlan, changeActivities,
    onSaved, onPublished, publicationDate });
  return { form, meals, changeMeals, activities, changeActivities, canEditActivities, activityPublishBlocked,
    changeStartDate, week, weekEnd, days, outsideMeals, outsideActivities, isDirty, assignmentComplete,
    recipesQuery, dietitiansQuery, clientPlansQuery, conflicts, conflict, replaceConfirmed,
    setReplaceConfirmed, canEdit, canPublish, isAdmin, client,
    needsDietitian: isAdmin && mode === 'assign' && !conflict,
    publishedPlan, publicationDate, ...actions };
}
