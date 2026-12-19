import { WellnessPlanner } from '@/components/portal/planner/WellnessPlanner';
import { AssignActivityDialog } from '@/components/portal/activities/AssignActivityDialog';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { assignPlannerFood, plannerFoodExists, nextPlannerTime, plannerTimeOccupied } from '@/lib/wellnessPlanner';
import { mealSwapResolutions } from '@/lib/mealFood';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MeasuringStrategy,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/portal/shared/EmptyState';
import { useAuth } from '@/hooks/useAuth';
import { useClients, useDietitians } from '@/hooks/useClients';
import { useRecipes } from '@/hooks/useRecipes';
import { useClientPlans, useCreatePlan, useDeletePlan, useUpdatePlan } from '@/hooks/usePlans';
import { createBlankMeal, defaultWeekStart, endOfWeek, hasSwapReplacement, toApiMeal, toLocalMeal } from '@/lib/planBuilder';
import { addCalendarDays, dateForMealDay, dayValueForDate, MAX_PLAN_DAYS, planRangeDates } from '@/lib/calendarDate';
import { cn } from '@/lib/utils';
import { ScheduleRow } from './ScheduleRow';
import { CustomMealDialog } from './CustomMealDialog';
import { MultiDateMealDialog } from './MultiDateMealDialog';
import { RecipeDragPreview } from './RecipeRailCard';
import { DownloadPlanPdfButton } from '@/components/portal/shared/DownloadPlanPdfButton';
import { PublishReuseDialog } from './PublishReuseDialog';
import { PlanMealRecipeDialog } from './PlanMealRecipeDialog';
import { mealDisplayTitle } from '@/lib/planMealRecipe';
import { DeletePlanDialog } from '@/components/portal/shared/DeletePlanDialog';
import { hasPermission } from '@/lib/permissions';
import { capturePlanSave, hasNewPlanEdits, acknowledgeMealStates } from '@/lib/planSaveState';
import { plannerCollisionDetection as collisionDetection } from '@/lib/plannerCollision';
import { useMealSwapReview } from '@/hooks/useMealSwapReview';
import { MealSwapReviewDialog } from './MealSwapReviewDialog';
import { plannerReturnHref } from '@/lib/clientPlanOverview';
import { usePlanPublicationDate } from '@/hooks/usePlanPublicationDate';
import { PlanPublicationDateNotice } from './PlanPublicationDateNotice';
import { newDietStartDate } from '@/lib/planPublicationDate';

const SAVE_LABEL = { idle: '', saving: 'Saving…', saved: 'Saved', error: "Couldn't save" };

function snapCenterToCursor({ activatorEvent, draggingNodeRect, transform }) {
  if (!draggingNodeRect || !activatorEvent) return transform;
  const point = activatorEvent.touches?.[0] ?? activatorEvent;
  if (point.clientX == null || point.clientY == null) return transform;
  return {
    ...transform,
    x: transform.x + (point.clientX - draggingNodeRect.left) - draggingNodeRect.width / 2,
    y: transform.y + (point.clientY - draggingNodeRect.top) - draggingNodeRect.height / 2,
  };
}

export function PlanBuilderScreen({ embedded = false, onOpenSaved, onPublishedEditingChange }) {
  const { user } = useAuth();
  const isAdmin = user.role === 'admin';
  const [searchParams] = useSearchParams();
  const { companySlug } = useParams();
  const navigate = useNavigate();
  const clientsQuery = useClients();
  const recipesQuery = useRecipes(undefined, hasPermission(user, 'recipes.view'));
  const dietitiansQuery = useDietitians(isAdmin);

  const [clientId, setClientId] = useState(() => searchParams.get('client') ?? '');
  const [week, setWeek] = useState(() => searchParams.get('week') || defaultWeekStart());
  const [weekEnd, setWeekEnd] = useState(() => {
    const weekFromUrl = searchParams.get('week') || defaultWeekStart();
    return searchParams.get('weekEnd') || endOfWeek(weekFromUrl);
  });
  const [title, setTitle] = useState('');
  const [titleFocused, setTitleFocused] = useState(false);
  const [meals, setMeals] = useState([]);
  const [planId, setPlanId] = useState(null);
  const [dietitianId, setDietitianId] = useState('');
  const [saveState, setSaveState] = useState('idle');
  const [publishOpen, setPublishOpen] = useState(false);
  const [editingMealId, setEditingMealId] = useState(null);
  const [draggingRecipe, setDraggingRecipe] = useState(null);
  const [activityDrop, setActivityDrop] = useState(null);
  const [gridMealId, setGridMealId] = useState(null);
  const [customMealDate, setCustomMealDate] = useState(null);
  const [foodAssignment, setFoodAssignment] = useState(null);
  useEffect(() => { setActivityDrop(null); setGridMealId(null); setCustomMealDate(null); setFoodAssignment(null); }, [clientId,week,weekEnd]);
  const [selectedDay, setSelectedDay] = useState(() => searchParams.get('week') ?? '');
  const [notifyingId, setNotifyingId] = useState(null);
  const [planToDelete, setPlanToDelete] = useState(null);
  const confirmingDelete = Boolean(planToDelete);

  const dirtyRef = useRef(false);
  const saveTimerRef = useRef(null);
  // Guards against the autosave race where the old value reappears: saveInFlightRef/pendingSaveRef
  // serialize saves so at most one PATCH is ever outstanding (a second edit during an in-flight
  // save queues a follow-up instead of firing an overlapping request); mealsRef/titleRef/planIdRef
  // mirror state so an async save always reads the truly-latest values, not a stale closure;
  // lastSavedRef tracks the acknowledged snapshot; lastHydratedKeyRef distinguishes "the same
  // plan query re-resolved in the background" (must not clobber in-progress edits) from "the user
  // switched client/week" (must re-seed regardless of dirty state).
  const saveInFlightRef = useRef(false);
  const pendingSaveRef = useRef(null);
  const deletingRef = useRef(false);
  const saveWaitersRef = useRef([]);
  const mealsRef = useRef(meals);
  const titleRef = useRef(title);
  const planIdRef = useRef(planId);
  const lastSavedRef = useRef({ title: '', meals: [], weekEnd: '' });
  const expectedMealStateRef = useRef([]);
  const weekRef = useRef(week);
  const weekEndRef = useRef(weekEnd);
  const lastHydratedKeyRef = useRef(null);
  const didScrollHighlightRef = useRef(false);
  mealsRef.current = meals;
  titleRef.current = title;
  weekRef.current = week;
  weekEndRef.current = weekEnd;
  const clientPlansQuery = useClientPlans(clientId || null);
  const linkedPlanId = searchParams.get('plan');
  const selectionRef = useRef('');
  selectionRef.current = `${clientId}|${week}|${weekEnd}|${linkedPlanId ?? ''}`;
  const selectionReady = Boolean(clientId && week && weekEnd);
  const linkedSelectionActive = Boolean(linkedPlanId && searchParams.get('client') === clientId
    && searchParams.get('week') === week
    && (!searchParams.get('weekEnd') || searchParams.get('weekEnd') === weekEnd));
  const visiblePlan = useMemo(() => {
    const plans = clientPlansQuery.data ?? [];
    if (linkedSelectionActive) {
      // A deleted/stale link must never silently select a different plan for the same dates.
      return plans.find((plan) => String(plan._id) === linkedPlanId) ?? null;
    }
    if (!selectionReady) return null;
    const exactPublished = plans.find(
      (plan) => plan.published && plan.week === week && (plan.weekEnd || plan.week) === weekEnd
    );
    if (exactPublished) return exactPublished;
    const exact = plans.find((plan) => plan.week === week && (plan.weekEnd || plan.week) === weekEnd);
    if (exact) return exact;
    return (
      plans.find(
        (plan) => plan.published && plan.week && plan.weekEnd && plan.week <= week && weekEnd <= plan.weekEnd
      ) ?? null
    );
  }, [clientPlansQuery.data, linkedPlanId, linkedSelectionActive, selectionReady, week, weekEnd]);
  const missingLinkedPlan = linkedSelectionActive && !clientPlansQuery.isLoading && !visiblePlan;
  const isPublished = Boolean(visiblePlan?.published);
  const authorId = visiblePlan?.dietitian?._id ?? visiblePlan?.dietitian;
  const ownsPlan = !missingLinkedPlan && (!visiblePlan || isAdmin || (user.role === 'dietitian' && authorId === user._id));
  const canPublish = hasPermission(user, 'diet_plans.publish');
  const canManagePlan = ownsPlan && hasPermission(user, 'diet_plans.edit') && (!isPublished || canPublish);
  const isEditingPublished = Boolean(isPublished && canManagePlan && searchParams.get('edit') === '1'
    && linkedPlanId === visiblePlan?._id && planId === visiblePlan?._id);
  useEffect(() => { onPublishedEditingChange?.(isEditingPublished); }, [isEditingPublished, onPublishedEditingChange]);
  const publishedReadOnly = !canManagePlan || (isPublished && !isEditingPublished);
  const canDeleteSelectedPlan = Boolean(ownsPlan && hasPermission(user, 'diet_plans.delete') && (!isPublished || canPublish) && selectionReady && (planId || meals.length > 0 || title.trim()));
  const hasOpenSwap = meals.some((meal) => meal.swapRequested);
  const createPlan = useCreatePlan();
  const updatePlan = useUpdatePlan();
  const deletePlan = useDeletePlan();

  const clients = clientsQuery.data ?? [];
  const recipes = recipesQuery.data ?? [];
  const selectedClient = clients.find((c) => c._id === clientId);
  const publicationDate = usePlanPublicationDate({ client: selectedClient, week, weekEnd,
    existing: visiblePlan?._id === planId ? visiblePlan : null });
  const swapReview = useMealSwapReview({ clientName: selectedClient?.name, selectionKey: selectionRef.current });
  const openSwapReview = swapReview.open;
  const editorBusy = deletePlan.isPending || Boolean(notifyingId) || swapReview.busy || (isEditingPublished && saveState === 'saving');
  // Admin must pick a dietitian to author a brand-new plan as (the server derives it
  // automatically for a dietitian caller, but requires it explicitly from admin — see
  // plan.controller.js#createPlan). Once a plan exists its dietitian is fixed, not editable here.
  const needsDietitianChoice = isAdmin && !planId && !dietitianId;

  // Review from the dashboard names a client/week in the URL. Apply once per URL change so
  // the dietitian can still switch client afterwards without being yanked back.
  const urlClient = searchParams.get('client');
  const urlWeek = searchParams.get('week');
  const urlWeekEnd = searchParams.get('weekEnd');
  useEffect(() => {
    if (deletingRef.current) return;
    const fromUrl = urlClient;
    const weekFromUrl = urlWeek;
    if (fromUrl) setClientId(fromUrl);
    if (weekFromUrl) {
      setWeek(weekFromUrl);
      setWeekEnd(urlWeekEnd || endOfWeek(weekFromUrl));
      setSelectedDay(weekFromUrl);
    }
    didScrollHighlightRef.current = false;
  }, [urlClient, urlWeek, urlWeekEnd]);

  // Hydrate local editable state whenever the loaded plan (or selected client/week) changes.
  // A background refetch of the SAME client/week (triggered by the save mutation's own
  // invalidateQueries) must never clobber edits made since the last successful save — only a
  // genuine switch to a different client/week re-seeds while dirty/in-flight.
  useEffect(() => {
    if (deletingRef.current) return;
    if (!selectionReady) {
      setPlanId(null);
      planIdRef.current = null;
      lastHydratedKeyRef.current = null;
      setTitle('');
      titleRef.current = '';
      setMeals([]);
      mealsRef.current = [];
      setDietitianId('');
      setSaveState('idle');
      return;
    }
    if (clientPlansQuery.isLoading) return;
    const selectionKey = `${clientId}|${week}|${weekEnd}|${linkedPlanId ?? ''}`;
    const isSameSelection = lastHydratedKeyRef.current === selectionKey;
    if (isSameSelection && (dirtyRef.current || saveInFlightRef.current)) return;
    lastHydratedKeyRef.current = selectionKey;
    dirtyRef.current = false;

    let nextTitle;
    let nextMeals;
    if (visiblePlan) {
      expectedMealStateRef.current = visiblePlan.meals.map(({ day, time, completed, swapRequested }) => ({
        day, time, completed: !!completed, swapRequested: !!swapRequested,
      }));
      setPlanId(visiblePlan._id);
      planIdRef.current = visiblePlan._id;
      nextTitle = visiblePlan.title;
      nextMeals = visiblePlan.meals.map((meal) => {
        const local = toLocalMeal(meal);
        if (!isSameSelection) return local;
        const prev = mealsRef.current.find((m) => m.day === meal.day && m.time === meal.time);
        if (prev) local.localId = prev.localId;
        if (prev?.swapOriginalTitle == null && prev?.swapOriginalRecipeId === undefined && !prev?.pendingNotify) {
          return local;
        }
        return {
          ...local,
          pendingNotify: prev.pendingNotify,
          swapOriginalRecipeId: prev.swapOriginalRecipeId,
          swapOriginalCustomTitle: prev.swapOriginalCustomTitle,
          swapOriginalOverride: prev.swapOriginalOverride,
          swapOriginalTitle: prev.swapOriginalTitle,
        };
      });
      setTitle(nextTitle);
      setMeals(nextMeals);
      setDietitianId(visiblePlan.dietitian ?? '');
      if (!isSameSelection) {
        const nextEnd = visiblePlan.weekEnd || endOfWeek(visiblePlan.week);
        setWeekEnd(nextEnd);
        weekEndRef.current = nextEnd;
      }
      if (visiblePlan.week && visiblePlan.week !== week) setWeek(visiblePlan.week);
    } else {
      setPlanId(null);
      planIdRef.current = null;
      nextTitle = isSameSelection ? titleRef.current.trim() : '';
      nextMeals = [];
      setTitle(nextTitle);
      setMeals(nextMeals);
      // Default to the client's own assigned dietitian, if they have one — admin can still change it.
      setDietitianId(selectedClient?.assignedDietitian ?? '');
    }
    lastSavedRef.current = { title: nextTitle, meals: nextMeals, weekEnd: weekEndRef.current };
    setSaveState('idle');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visiblePlan, clientId, week, weekEnd, linkedPlanId, selectionReady, clientPlansQuery.isLoading]);

  // Serialized, awaited autosave: at most one PATCH/POST is ever in flight. An edit that arrives
  // while a save is already outstanding is queued (pendingSaveRef) and re-sent — with the latest
  // meals/title, read via refs — the moment the in-flight one finishes, instead of firing a second
  // overlapping request that could land at the DB out of order and silently overwrite the newer edit.
  async function save(extra = {}) {
    if ((extra.published || extra.notifySwaps) && !canPublish) return false;
    if (extra.published || extra.notifySwaps) {
      const dateStatus = publicationDate.check({ week: weekRef.current, weekEnd: weekEndRef.current });
      if (dateStatus.blocked) { toast.error(dateStatus.reason); return false; }
    }
    if (deletingRef.current || !canManagePlan || !selectionReady || (publishedReadOnly && !extra.notifySwaps)) return false;
    if (!planIdRef.current && mealsRef.current.length === 0 && extra.published !== true) {
      lastSavedRef.current = { title: titleRef.current, meals: mealsRef.current, weekEnd: weekEndRef.current };
      dirtyRef.current = false;
      setSaveState('idle');
      return true;
    }
    if (!titleRef.current.trim()) {
      toast.error('Give this plan a title first.');
      setSaveState('error');
      return false;
    }
    clearTimeout(saveTimerRef.current);

    if (saveInFlightRef.current) {
      pendingSaveRef.current = { ...(pendingSaveRef.current || {}), ...extra };
      return new Promise((resolve) => {
        saveWaitersRef.current.push(resolve);
      });
    }

    saveInFlightRef.current = true;
    setSaveState('saving');
    const savingSelection = selectionRef.current;
    const snapshot = capturePlanSave(titleRef.current, mealsRef.current, weekEndRef.current);
    const payload = {
      title: snapshot.title.trim(),
      meals: snapshot.meals.map(toApiMeal),
      week: weekRef.current,
      weekEnd: snapshot.weekEnd,
      ...extra,
    };

    let succeeded = false;
    try {
      let savedPlan;
      if (planIdRef.current) {
        savedPlan = await updatePlan.mutateAsync({ planId: planIdRef.current, ...payload });
      } else {
        const plan = await createPlan.mutateAsync({
          client: clientId,
          dietitian: isAdmin ? dietitianId : undefined,
          ...payload,
        });
        savedPlan = plan;
        if (selectionRef.current !== savingSelection) return false;
        setPlanId(plan._id);
        planIdRef.current = plan._id;
      }
      if (selectionRef.current !== savingSelection) return false;
      dirtyRef.current = hasNewPlanEdits(snapshot, titleRef.current, mealsRef.current, weekEndRef.current);
      const acknowledgedMeals = acknowledgeMealStates(snapshot.meals, savedPlan.meals);
      lastSavedRef.current = { ...snapshot, meals: acknowledgedMeals };
      if (!dirtyRef.current) {
        mealsRef.current = acknowledgedMeals;
        setMeals(acknowledgedMeals);
      }
      expectedMealStateRef.current = savedPlan.meals.map(({day,time,completed,swapRequested}) => ({day,time,completed:!!completed,swapRequested:!!swapRequested}));
      if (dirtyRef.current) pendingSaveRef.current = pendingSaveRef.current ?? {};
      setSaveState('saved');
      succeeded = true;
      return true;
    } catch (error) {
      if (selectionRef.current !== savingSelection) return false;
      if (isEditingPublished && error?.response?.status === 409) {
        // Client progress may have changed while this editor was open. Reload for review
        // instead of retrying a stale snapshot or overwriting their completion/swap state.
        dirtyRef.current = false;
        pendingSaveRef.current = null;
        saveInFlightRef.current = false;
        setSaveState('error');
        finishPublishedEditing();
        await clientPlansQuery.refetch();
        toast.error(error.response.data?.error || 'This plan changed. Please review it and edit again.');
        return false;
      }
      // Retain the user's food choices and custom text on a failed request so Retry can save
      // them. Rolling back here used to erase edits made while the previous save was running.
      pendingSaveRef.current = null;
      dirtyRef.current = true;
      setSaveState('error');
      toast.error(error?.response?.data?.error || "Couldn't save your changes. They are still here; use Retry save.");
      return false;
    } finally {
      saveInFlightRef.current = false;
      if (selectionRef.current !== savingSelection) pendingSaveRef.current = null;
      if (pendingSaveRef.current !== null) {
        const queuedExtra = pendingSaveRef.current;
        pendingSaveRef.current = null;
        const result = await save(queuedExtra);
        saveWaitersRef.current.splice(0).forEach((resolve) => resolve(result));
      } else {
        saveWaitersRef.current.splice(0).forEach((resolve) => resolve(succeeded));
      }
    }
  }

  function markDirty(nextMeals) {
    if (deletingRef.current || editorBusy) return;
    dirtyRef.current = true;
    mealsRef.current = nextMeals;
    setMeals(nextMeals);
  }

  // Autosave: debounce 800ms after the last edit. Skipped (silently, not an error toast) while
  // admin hasn't picked a dietitian yet for a brand-new plan — save() would 400 without one.
  useEffect(() => {
    if (!dirtyRef.current || needsDietitianChoice || isPublished || titleFocused || confirmingDelete || deletingRef.current) return;
    saveTimerRef.current = setTimeout(() => save(), 800);
    return () => clearTimeout(saveTimerRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title, meals, weekEnd, needsDietitianChoice, titleFocused, confirmingDelete, isPublished]);

  function updateMeal(localId, patch) {
    markDirty(
      mealsRef.current.map((m) => {
        if (m.localId !== localId) return m;
        if (
          publishedReadOnly &&
          (!m.swapRequested || Object.keys(patch).some((key) => !['recipeId', 'customTitle', 'foodSource', 'recipeOverride'].includes(key)))
        ) {
          return m;
        }
        const recipeChanged = patch.recipeId !== undefined && patch.recipeId !== m.recipeId;
        const titleChanged = patch.customTitle !== undefined && patch.customTitle !== m.customTitle;
        const overrideChanged = patch.recipeOverride !== undefined && patch.recipeOverride !== m.recipeOverride;
        const sourceChanged = patch.foodSource !== undefined && patch.foodSource !== m.foodSource;
        const next = { ...m, ...patch };
        if (recipeChanged && patch.recipeOverride === undefined) next.recipeOverride = null;
        const hadMeal = Boolean(m.recipeId || (m.customTitle ?? '').trim() || m.recipeOverride);
        if ((recipeChanged || titleChanged || overrideChanged || sourceChanged) && hadMeal && m.swapRequested) {
          if (next.swapOriginalTitle == null) {
            next.swapOriginalRecipeId = m.recipeId;
            next.swapOriginalCustomTitle = m.customTitle ?? '';
            next.swapOriginalOverride = m.recipeOverride ?? null;
            next.swapOriginalTitle = mealDisplayTitle(m, recipes);
          }
          next.pendingNotify = hasSwapReplacement(next);
        } else if ((recipeChanged || titleChanged || overrideChanged || sourceChanged) && !m.swapRequested) {
          // Ordinary plan editing (including a copied reusable week) is not a swap workflow.
          // Only a request initiated by the client may expose the "Notify client" action.
          next.pendingNotify = false;
          next.swapOriginalRecipeId = undefined;
          next.swapOriginalCustomTitle = undefined;
          next.swapOriginalOverride = undefined;
          next.swapOriginalTitle = undefined;
        }
        return next;
      })
    );
  }

  async function notifySwap(localId) {
    if (isEditingPublished || deletingRef.current || editorBusy) return;
    const meal = mealsRef.current.find((m) => m.localId === localId);
    if (!meal?.swapRequested) return;
    if (!hasSwapReplacement(meal)) {
      toast.error('Choose a replacement recipe first, then notify the client.');
      return;
    }
    const nextMeals = mealsRef.current.map((m) =>
      m.localId === localId ? { ...m, swapRequested: false, pendingNotify: false } : m
    );
    mealsRef.current = nextMeals;
    setMeals(nextMeals);
    dirtyRef.current = true;
    setNotifyingId(localId);
    const saved = await save({
      published: true,
      notifySwaps: true,
      swapResolutions: [
        {
          day: meal.day,
          time: meal.time,
          previousMeal: meal.swapOriginalTitle || mealDisplayTitle(meal, recipes),
        },
      ],
    });
    setNotifyingId(null);
    if (!saved) {
      const restored = mealsRef.current.map((m) =>
        m.localId === localId
          ? {
              ...m,
              swapRequested: meal.swapRequested,
              pendingNotify: meal.pendingNotify,
              swapOriginalRecipeId: meal.swapOriginalRecipeId,
              swapOriginalCustomTitle: meal.swapOriginalCustomTitle,
              swapOriginalOverride: meal.swapOriginalOverride,
              swapOriginalTitle: meal.swapOriginalTitle,
            }
          : m
      );
      mealsRef.current = restored;
      setMeals(restored);
      return;
    }
    setGridMealId(null);
    toast.success('Meal swapped. The client update has been queued.');
  }

  function resetBuilder() {
    clearTimeout(saveTimerRef.current);
    dirtyRef.current = false;
    pendingSaveRef.current = null;
    lastHydratedKeyRef.current = null;
    setClientId('');
    setWeek('');
    weekRef.current = '';
    setWeekEnd('');
    weekEndRef.current = '';
    setTitle('');
    titleRef.current = '';
    setMeals([]);
    mealsRef.current = [];
    setPlanId(null);
    planIdRef.current = null;
    setDietitianId('');
    setSelectedDay('');
    setSaveState('idle');
    setPlanToDelete(null);
    deletingRef.current = false;
    navigate(`/${companySlug}/app/plan`, { replace: true });
  }

  async function deleteSelectedPlan() {
    if (!planToDelete || deletingRef.current || saveInFlightRef.current) return;
    const targetId = planToDelete._id;
    const wasDirty = dirtyRef.current;
    deletingRef.current = true;
    clearTimeout(saveTimerRef.current);
    pendingSaveRef.current = null;
    dirtyRef.current = false;
    try {
      if (targetId) await deletePlan.mutateAsync(targetId);
      toast.success(planToDelete.published ? 'Published plan deleted.' : 'Draft deleted.');
      resetBuilder();
    } catch (error) {
      deletingRef.current = false;
      dirtyRef.current = wasDirty;
      toast.error(error?.response?.data?.error || "Couldn't delete that plan. Nothing was removed.");
    }
  }

  function openPlan(plan, edit = false) {
    const params = new URLSearchParams({ plan: plan._id, client: clientId, week: plan.week,
      weekEnd: plan.weekEnd || plan.week });
    if (edit) params.set('edit', '1');
    if (plannerReturnHref(companySlug, searchParams)) params.set('returnTo', searchParams.get('returnTo'));
    navigate(`/${companySlug}/app/plan?${params}`);
  }

  function returnToSourcePlans() {
    const href = plannerReturnHref(companySlug, searchParams);
    if (!href) return false;
    onPublishedEditingChange?.(false);
    navigate(href, { replace: true });
    return true;
  }

  function finishPublishedEditing() {
    const params = new URLSearchParams(searchParams);
    params.delete('edit');
    navigate(`/${companySlug}/app/plan?${params}`, { replace: true });
  }

  function cancelPublishedEditing() {
    if (editorBusy || !visiblePlan) return;
    clearTimeout(saveTimerRef.current);
    pendingSaveRef.current = null;
    dirtyRef.current = false;
    const restoredMeals = visiblePlan.meals.map(toLocalMeal);
    setTitle(visiblePlan.title);
    titleRef.current = visiblePlan.title;
    setMeals(restoredMeals);
    mealsRef.current = restoredMeals;
    lastSavedRef.current = { title: visiblePlan.title, meals: restoredMeals, weekEnd: weekEndRef.current };
    setEditingMealId(null);
    setSaveState('idle');
    finishPublishedEditing();
  }

  async function savePublishedChanges() {
    if (!isEditingPublished || editorBusy) return;
    if (!mealsRef.current.length) {
      toast.error('Keep at least one meal in a published plan, or use Delete plan.');
      return;
    }
    const swapResolutions = mealSwapResolutions(mealsRef.current, recipes);
    if (await save({ published: true, expectedMealState: expectedMealStateRef.current,
      ...(swapResolutions.length ? { notifySwaps: true, swapResolutions } : {}) })) {
      toast.success('Published plan updated. Your client can see the saved changes.');
      if (!returnToSourcePlans()) finishPublishedEditing();
    }
  }

  function clearLinkedSelection() {
    if (searchParams.size > 0) navigate(`/${companySlug}/app/plan`, { replace: true });
  }

  const planDates = useMemo(
    () => (selectionReady ? planRangeDates(week, weekEnd) : []),
    [selectionReady, week, weekEnd]
  );
  const activeDay = planDates.includes(selectedDay) ? selectedDay : (planDates[0] ?? '');
  const dayMeals = useMemo(
    () => meals.filter((meal) => dateForMealDay(week, meal.day) === activeDay),
    [meals, week, activeDay]
  );

  function addMeal(date = activeDay) {
    if (!planDates.includes(date) || publishedReadOnly || editorBusy || !canManagePlan) return;
    setCustomMealDate(date);
  }

  function createCustomMeal({ date, ...values }) {
    if (!planDates.includes(date) || publishedReadOnly || editorBusy || !canManagePlan) return;
    if (plannerFoodExists(mealsRef.current, week, date, values.customMealType, null, values.customTitle)) {
      toast.info('This food is already assigned to that meal and date.');
      return;
    }
    if (plannerTimeOccupied(mealsRef.current,week,date,values.time)) {
      toast.info('Choose a different time. The existing food at this time will be kept.');
      return;
    }
    const meal = { ...createBlankMeal(dayValueForDate(week, weekEnd, date)), ...values, mealType: 'Custom', foodSource: 'manual' };
    markDirty([...mealsRef.current, meal]);
    setCustomMealDate(null);
  }

  function removeMeal(localId) {
    if (publishedReadOnly || editorBusy) return;
    markDirty(mealsRef.current.filter((m) => m.localId !== localId));
  }

  function openMealDetails(localId, options) {
    const meal = mealsRef.current.find((item) => item.localId === localId);
    if (!meal || editorBusy) return;
    if (isPublished && meal.swapRequested && canManagePlan && !isEditingPublished) {
      if (dirtyRef.current) { toast.info('Save or cancel your planner edits before reviewing this swap.'); return; }
      swapReview.open(visiblePlan, meal, options);
    } else setGridMealId(localId);
  }

  function handleDragStart(event) {
    setDraggingRecipe(event.active.data.current?.preview ?? null);
  }

  function assignFoodDates({ recipeId, dates, mealType, time }) {
    if (!selectionReady || publishedReadOnly || !canManagePlan || editorBusy || deletingRef.current || clientPlansQuery.isLoading || clientPlansQuery.isError || missingLinkedPlan) return;
    if (!recipes.some((recipe) => recipe._id === recipeId)) return;
    const result = assignPlannerFood({ meals: mealsRef.current, dates, allowedDates: planDates, week, weekEnd, recipeId, mealType, time, createMeal: createBlankMeal });
    if (result.added) markDirty(result.meals);
    toast[result.added ? 'success' : 'info'](`Assigned to ${result.added} day(s).${result.skipped ? ' Duplicate foods or occupied times were kept. Choose another time for a different food.' : ''}`);
    return result;
  }

  function assignFood({ recipeId, date, mealType, localId, onAssigned }) {
    if (!selectionReady || !planDates.includes(date) || editorBusy || deletingRef.current || clientPlansQuery.isLoading || clientPlansQuery.isError || missingLinkedPlan || !canManagePlan) return;
    if (!recipes.some((recipe) => recipe._id === recipeId)) return;
    if (localId) {
      const target = mealsRef.current.find((meal) => meal.localId === localId);
      if (!target || dateForMealDay(week, target.day) !== date || (publishedReadOnly && !target.swapRequested)) return;
      if ((target.recipeId || target.customTitle?.trim() || target.recipeOverride) && !target.swapRequested) {
        toast.info('Food is already assigned. Open meal details to edit it.');
        return;
      }
      if (publishedReadOnly && target.swapRequested) {
        openMealDetails(localId, { initialRecipeId: recipeId, onAssigned });
        return;
      }
      updateMeal(localId, publishedReadOnly ? { recipeId, foodSource: 'recipe', recipeOverride: null } : { recipeId, foodSource: 'recipe', servings: 1, recipeOverride: null });
      return;
    }
    setFoodAssignment({ recipeId, date, mealType, time:nextPlannerTime(mealsRef.current,week,date,mealType), onAssigned });
  }

  function assignMovement(values) {
    if (!selectionReady || !planDates.includes(values.date) || editorBusy || !hasPermission(user,'activity_plans.manage') || !hasPermission(user,'activity_plans.view')) return;
    setActivityDrop({ ...values, selectionKey: clientId+'|'+week+'|'+weekEnd });
  }

  function handleDragEnd(event) {
    setDraggingRecipe(null);
    if (editorBusy || deletingRef.current || !event.over) return;
    const source = event.active.data.current;
    const target = event.over.data.current;
    if (source?.kind === 'activity') {
      if (target?.kind === 'planner-activity') assignMovement({ activity: source.activity, date: target.date });
      return;
    }
    if (!source?.recipeId) return;
    if (target?.kind === 'planner-food') { assignFood({ ...target, recipeId: source.recipeId }); return; }
    const localId = String(event.over.id).replace('row-', '');
    const meal = mealsRef.current.find((item) => item.localId === localId);
    if (meal) assignFood({ recipeId: source.recipeId, date: dateForMealDay(week,meal.day), mealType: meal.mealType, localId });
  }

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(KeyboardSensor));
  const highlightDay = searchParams.get('day');
  const highlightTime = searchParams.get('time');

  useEffect(() => {
    if (!highlightDay || !week) return;
    const ymd = /^\d{4}-\d{2}-\d{2}$/.test(highlightDay) ? highlightDay : dateForMealDay(week, highlightDay);
    if (ymd) setSelectedDay(ymd);
  }, [highlightDay, week]);

  useEffect(() => {
    if (didScrollHighlightRef.current || !dayMeals.length || !highlightDay) return;
    const meal = dayMeals.find((item) => item.time === highlightTime);
    if (meal) {
      if (isPublished && meal.swapRequested && canManagePlan && !isEditingPublished) openSwapReview(visiblePlan, meal);
      else setGridMealId(meal.localId);
      didScrollHighlightRef.current = true;
    }
  }, [dayMeals, highlightDay, highlightTime, isPublished, canManagePlan, isEditingPublished, visiblePlan, openSwapReview]);

  return (
    <div className={embedded ? 'min-w-0' : 'portal-page'}>
      <div className={cn('mb-6 flex flex-wrap items-start justify-between gap-4', !embedded && 'portal-page-heading')}>
        <div>
          {!embedded && <p className="text-muted-foreground">Weekly wellness schedule</p>}
          {embedded ? <h2 className="text-xl font-semibold text-forest">Build their week</h2> : <h1 className="mt-1 text-3xl text-forest">Plan meals &amp; movement</h1>}
          <p className="mt-1 text-muted-foreground">
            Choose a client, then drag food and activities into their week.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {saveState !== 'idle' && (
            <span className={saveState === 'error' ? 'text-sm text-destructive' : 'text-sm text-muted-foreground'}>
              {SAVE_LABEL[saveState]}
            </span>
          )}
          {saveState === 'error' && !publishedReadOnly && <Button type="button" variant="outline" size="sm" onClick={() => isEditingPublished ? savePublishedChanges() : save()}>Retry save</Button>}
          {onOpenSaved ? <Button type="button" variant="outline" size="sm" disabled={isEditingPublished} onClick={onOpenSaved}>Use a saved plan</Button> : <Button asChild variant="outline" size="sm">
            <Link to={`/${companySlug}/app/saved-plans`}>Copy / saved plans</Link>
          </Button>}
          <DownloadPlanPdfButton planId={planId} />
          {!isPublished && ownsPlan && canPublish && !hasPermission(user, 'diet_plans.edit') && planId && <Button
            disabled={updatePlan.isPending || publicationDate.blocked}
            onClick={() => {
              const dateStatus = publicationDate.check();
              if (dateStatus.blocked) { toast.error(dateStatus.reason); return; }
              updatePlan.mutate({ planId, published: true }, {
              onSuccess: () => { toast.success('Weekly plan published.'); returnToSourcePlans(); },
              onError: (error) => toast.error(error.response?.data?.error || 'Could not publish this plan.'),
              });
            }}
          >Publish existing draft</Button>}
          {canDeleteSelectedPlan && (
            <Button type="button" variant="outline" size="sm" disabled={saveState === 'saving' || editorBusy}
              onClick={() => setPlanToDelete(visiblePlan ?? { _id: planId, title: title || 'Untitled draft', week, weekEnd })}>
              {isPublished ? 'Delete published plan' : 'Delete draft'}
            </Button>
          )}
          {isPublished && canManagePlan && (isEditingPublished ? (
            <>
              <Button type="button" variant="outline" size="sm" disabled={editorBusy} onClick={cancelPublishedEditing}>
                Cancel editing
              </Button>
              <Button type="button" size="sm" disabled={editorBusy} onClick={savePublishedChanges}>
                {saveState === 'saving' ? 'Saving…' : 'Save changes'}
              </Button>
            </>
          ) : (
            <Button type="button" size="sm" disabled={editorBusy || saveState === 'saving'} onClick={() => openPlan(visiblePlan, true)}>
              Edit published plan
            </Button>
          ))}
          {!isPublished && canPublish && canManagePlan && (
            <Button
              onClick={() => {
                if (!clientId) {
                  toast.error('Select a client first.');
                  return;
                }
                if (!week || !weekEnd) {
                  toast.error('Select both the start and end dates first.');
                  return;
                }
                const dateStatus = publicationDate.check();
                if (dateStatus.blocked) { toast.error(dateStatus.reason); return; }
                if (meals.length === 0) {
                  toast.error('Add at least one meal first.');
                  return;
                }
                if (needsDietitianChoice) {
                  toast.error('Choose a dietitian for this plan first.');
                  return;
                }
                if (!titleRef.current.trim()) {
                  toast.error('Give this plan a title first.');
                  return;
                }
                setPublishOpen(true);
              }}
              disabled={!canManagePlan || !selectionReady || meals.length === 0 || needsDietitianChoice || editorBusy || publicationDate.blocked}
              className="rounded-full bg-coral text-white hover:bg-coral/90"
            >
              Review &amp; publish meals
            </Button>
          )}
        </div>
      </div>

      {clientsQuery.isLoading ? (
        <Skeleton className="h-96 w-full" />
      ) : clients.length === 0 ? (
        <EmptyState title="No clients yet" description="Once you have a client assigned, you can build their weekly plan here." />
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={collisionDetection}
          modifiers={[snapCenterToCursor]}
          // Tabs keep the editor mounted while hidden. Re-measure when a drag
          // starts and when targets resize, rather than freezing hidden/stale rects.
          measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
          autoScroll={{ threshold: { x: 0.15, y: 0.15 }, acceleration: 5 }}
          onDragStart={handleDragStart}
          onDragCancel={() => setDraggingRecipe(null)}
          onDragEnd={handleDragEnd}
        >
          <div className="space-y-5">
            <section className="rounded-card bg-white p-6 shadow-soft">
              {isEditingPublished && (
                <p role="status" className="mb-4 rounded-lg bg-sage p-3 text-sm text-forest">
                  Editing a published plan. Your client keeps seeing the existing version until you Save changes.
                  Cancel editing discards these changes.
                  Save or cancel before opening another plan or browsing the other tabs.
                </p>
              )}
              <div className={cn('grid grid-cols-1 gap-3 border-b border-line pb-5 min-[650px]:grid-cols-4', isAdmin && 'min-[900px]:grid-cols-5')}>
                <label className="block text-xs font-bold text-muted-foreground">
                  Client
                  <Select
                    value={clientId || undefined}
                    disabled={isEditingPublished || editorBusy || saveState === 'saving'}
                    onValueChange={(nextClientId) => {
                      clearLinkedSelection();
                      setClientId(nextClientId);
                      const start = newDietStartDate(clients.find((client) => client._id === nextClientId));
                      setWeek(start);
                      weekRef.current = start;
                      setWeekEnd(endOfWeek(start));
                      weekEndRef.current = endOfWeek(start);
                      setSelectedDay('');
                    }}
                  >
                    <SelectTrigger className="mt-1.5 w-full">
                      <SelectValue placeholder="Select a client" />
                    </SelectTrigger>
                    <SelectContent>
                      {clients.map((c) => (
                        <SelectItem key={c._id} value={c._id}>
                          {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </label>
                {isAdmin && (
                  <label className="block text-xs font-bold text-muted-foreground">
                    Dietitian
                    <Select value={dietitianId} onValueChange={setDietitianId} disabled={Boolean(planId) || saveState === 'saving'}>
                      <SelectTrigger className="mt-1.5 w-full">
                        <SelectValue placeholder="Choose a dietitian" />
                      </SelectTrigger>
                      <SelectContent>
                        {(dietitiansQuery.data ?? []).map((d) => (
                          <SelectItem key={d._id} value={d._id}>
                            {d.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </label>
                )}
                <label className="block text-xs font-bold text-muted-foreground">
                  Start date
                  <Input
                    type="date"
                    value={week}
                    disabled={isEditingPublished || editorBusy || saveState === 'saving'}
                    onChange={(e) => {
                      const next = e.target.value;
                      clearLinkedSelection();
                      setWeek(next);
                      setSelectedDay('');
                      setWeekEnd(endOfWeek(next));
                      weekEndRef.current = endOfWeek(next);
                    }}
                    className="mt-1.5"
                  />
                </label>
                <label className="block text-xs font-bold text-muted-foreground">
                  End date
                  <Input
                    type="date"
                    value={weekEnd}
                    disabled={isEditingPublished || editorBusy || saveState === 'saving'}
                    min={week}
                    max={week ? addCalendarDays(week, MAX_PLAN_DAYS - 1) : undefined}
                    onChange={(e) => {
                      const next = e.target.value;
                      if (!next || next < week) return;
                      clearLinkedSelection();
                      setWeekEnd(next);
                      weekEndRef.current = next;
                      setSelectedDay(week);
                    }}
                    className="mt-1.5"
                  />
                </label>
                <label className="block text-xs font-bold text-muted-foreground">
                  Plan title
                  <Input
                    value={title}
                    onFocus={() => setTitleFocused(true)}
                    onBlur={() => setTitleFocused(false)}
                    onChange={(e) => {
                      if (publishedReadOnly || !canManagePlan || editorBusy) return;
                      dirtyRef.current = true;
                      setTitle(e.target.value);
                    }}
                    readOnly={publishedReadOnly || !canManagePlan || editorBusy}
                    className="mt-1.5"
                    placeholder="e.g. High-protein week"
                  />
                  {isPublished ? (
                    <span className="mt-1.5 inline-flex rounded-full bg-sage px-2 py-0.5 text-[11px] font-semibold text-forest">
                      Published
                    </span>
                  ) : null}
                </label>
              </div>

            </section>
            {!clientPlansQuery.isLoading && <PlanPublicationDateNotice status={publicationDate} />}
            {clientPlansQuery.isError && <div role="alert" className="rounded-xl border border-line bg-card p-4 text-sm">Could not load this client's plans. <Button variant="outline" size="sm" onClick={() => clientPlansQuery.refetch()}>Try again</Button></div>}
            {missingLinkedPlan && !clientPlansQuery.isError && <p role="alert" className="rounded-xl border border-line bg-card p-4 text-sm">This plan is no longer available. Choose a client and new dates to continue.</p>}
            <WellnessPlanner client={clientId} dates={planDates} week={week} meals={meals} recipes={recipes} activeDay={activeDay}
              ready={selectionReady && !clientPlansQuery.isLoading && !clientPlansQuery.isError && !missingLinkedPlan}
              busy={editorBusy || clientPlansQuery.isLoading || clientPlansQuery.isError || missingLinkedPlan}
              recipesLoading={recipesQuery.isLoading} recipesError={recipesQuery.isError} onRetryRecipes={() => recipesQuery.refetch()}
              canAssignFood={canManagePlan && !publishedReadOnly} allowSwaps={canManagePlan && hasOpenSwap}
              onAssignFood={assignFood} onAssignFoodDates={assignFoodDates} onAssignActivity={assignMovement} onEditMeal={openMealDetails} onAddMeal={addMeal} />
          </div>
          <DragOverlay modifiers={[snapCenterToCursor]} dropAnimation={null} zIndex={80}>
            {draggingRecipe ? <RecipeDragPreview recipe={draggingRecipe} className="cursor-grabbing" /> : null}
          </DragOverlay>
        </DndContext>
      )}

      {activityDrop && activityDrop.selectionKey===clientId+'|'+week+'|'+weekEnd && <AssignActivityDialog
        activity={activityDrop.activity} client={clientId} dates={planDates} initialDate={activityDrop.date} initialDates={activityDrop.dates} onAssigned={activityDrop.onAssigned} onClose={() => setActivityDrop(null)} />}
      {customMealDate && <CustomMealDialog dates={planDates} initialDate={customMealDate} initialTime={nextPlannerTime(meals,week,customMealDate,'Custom','10:30 AM')} disabled={editorBusy || publishedReadOnly} onCreate={createCustomMeal} onClose={() => setCustomMealDate(null)} />}
      {foodAssignment && <MultiDateMealDialog key={`${foodAssignment.recipeId}|${foodAssignment.date}`} dates={planDates} initialDate={foodAssignment.date} recipeTitle={recipes.find((recipe) => recipe._id === foodAssignment.recipeId)?.title} mealType={foodAssignment.mealType} time={foodAssignment.time} disabled={editorBusy || publishedReadOnly} onClose={() => setFoodAssignment(null)} onApply={(dates,time) => {
        const result = assignFoodDates({ ...foodAssignment, dates, time });
        if (result?.added) { foodAssignment.onAssigned?.(); setFoodAssignment(null); }
      }} />}
      {swapReview.review && <MealSwapReviewDialog key={`${swapReview.review.planId}|${swapReview.review.mealIndex}|${swapReview.review.expectedUpdatedAt}|${swapReview.review.initialRecipeId || ''}`}
        review={swapReview.review} recipes={recipes} canBrowseRecipes={hasPermission(user, 'recipes.view')}
        loading={recipesQuery.isLoading} error={recipesQuery.isError} onRetry={() => recipesQuery.refetch()}
        busy={swapReview.busy} onClose={swapReview.close} onSubmit={swapReview.submit} />}
      <Dialog open={Boolean(gridMealId && meals.some((meal) => meal.localId===gridMealId))} onOpenChange={(open) => { if (!open) setGridMealId(null); }}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-4xl"><DialogHeader><DialogTitle>Meal details</DialogTitle><DialogDescription>Adjust timing, portions, notes and recipe choices for this meal.</DialogDescription></DialogHeader>
          {meals.filter((meal) => meal.localId===gridMealId).map((meal) => <ScheduleRow key={meal.localId} meal={meal} recipes={recipes} weekStart={week} weekEnd={weekEnd}
            onChange={(patch) => updateMeal(meal.localId,patch)} onRemove={() => { removeMeal(meal.localId); if(!publishedReadOnly)setGridMealId(null); }}
            onNotifySwap={isEditingPublished ? undefined : () => notifySwap(meal.localId)}
            onEditRecipe={() => { if (!editorBusy && canManagePlan && (!publishedReadOnly || meal.swapRequested)) setEditingMealId(meal.localId); }}
            notifyPending={notifyingId===meal.localId} readOnly={publishedReadOnly || !canManagePlan || editorBusy}
            allowRecipeSwap={publishedReadOnly && canManagePlan && !editorBusy && meal.swapRequested} />)}
        </DialogContent>
      </Dialog>

      <PublishReuseDialog
        open={publishOpen}
        onOpenChange={setPublishOpen}
        pending={saveState === 'saving'}
        publicationDate={publicationDate}
        onChoose={async (reusable) => {
          const saved = await save({ published: true, reusable });
          if (!saved) return;
          setPublishOpen(false);
          toast.success(
            reusable
              ? 'Weekly plan published and saved for reuse.'
              : 'Weekly plan published — your client can now see it.'
          );
          if (!returnToSourcePlans()) openPlan({ _id: planIdRef.current, week: weekRef.current, weekEnd: weekEndRef.current });
        }}
      />

      <DeletePlanDialog
        open={confirmingDelete}
        onOpenChange={(open) => { if (!open) setPlanToDelete(null); }}
        plan={planToDelete}
        clientName={selectedClient?.name}
        pending={deletePlan.isPending || saveState === 'saving'}
        onConfirm={deleteSelectedPlan}
      />

      <PlanMealRecipeDialog
        open={Boolean(editingMealId)}
        onOpenChange={(open) => {
          if (!open) setEditingMealId(null);
        }}
        recipe={recipes.find((recipe) => recipe._id === meals.find((meal) => meal.localId === editingMealId)?.recipeId) ?? null}
        override={meals.find((meal) => meal.localId === editingMealId)?.recipeOverride}
        onSave={(recipeOverride) => {
          if (!editingMealId) return;
          updateMeal(editingMealId, { recipeOverride });
          setEditingMealId(null);
          toast.success('Saved on this weekly plan — recipe library unchanged.');
        }}
      />
    </div>
  );
}
