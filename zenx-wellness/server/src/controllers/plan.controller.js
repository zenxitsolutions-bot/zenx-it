import {
  listPlans as queryPlans,
  findPlanById,
  createPlan as createPlanRecord,
  updatePlanById,
  deletePlanById,
  updatePlanMealByIndex,
  hasPendingSwapRequestsForClient,
} from '../models/Plan.js';
import { findUserById } from '../models/User.js';
import { findCompanyById } from '../models/Company.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { assertPermission } from '../middleware/permissions.js';
import { hasPermission } from '../../../shared/permissions.js';
import { ApiError } from '../utils/ApiError.js';
import { assertDietitianOwnsClient, assertUserInCompany } from '../utils/scope.js';
import { toClientShape } from '../utils/serialize.js';
import {
  notifyPlanPublished,
  notifyMealSwapRequested,
  notifyMealSwapFulfilled,
  requestedSwapResolutions,
} from '../services/planNotifications.js';
import { markNotificationsReadByType } from '../models/Notification.js';
import { planPdfFileName, renderPlanPdf } from '../services/planPdf.js';
import { dateForWeekdaySlot, todayCalendarDate } from '../utils/calendarDate.js';
import { redactContactDetails } from '../utils/contactPrivacy.js';
import { clientPlanOverview } from '../models/ClientPlanOverview.js';
import { snapshotReusablePlan } from '../models/PlanTemplate.js';

export const getClientPlanOverview = asyncHandler(async (req, res) => {
  res.json(await clientPlanOverview({
    companyId: req.user.companyId,
    dietitianId: req.user.role === 'dietitian' ? req.user.id : undefined,
  }));
});

function scopeToOwner(req, filter = {}) {
  if (req.user.role === 'client') filter.client = req.user.id;
  else if (req.user.role === 'dietitian') filter.dietitian = req.user.id;
  return filter;
}

function contentDispositionAttachment(fileName) {
  const asciiFallback = fileName.replace(/[^\x20-\x7E]/g, '_').replace(/"/g, "'");
  return `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encodeURIComponent(fileName)}`;
}

async function assertPlanAccess(req, plan) {
  if (!plan) throw ApiError.notFound('Plan not found');
  await assertUserInCompany(req, plan.dietitian);
  const owns =
    req.user.role === 'admin' ||
    (req.user.role === 'client' && String(plan.client) === req.user.id) ||
    (req.user.role === 'dietitian' && String(plan.dietitian) === req.user.id);
  if (!owns) throw ApiError.forbidden();
}

export const listPlans = asyncHandler(async (req, res) => {
  const wantsReusable = req.query.reusable === 'true' || req.query.reusable === '1';
  // Reusable weeks are practice templates — any dietitian/admin in the company can copy them
  // onto a client they manage. Regular plan lists stay owner-scoped.
  const filter = wantsReusable && req.user.role !== 'client'
    ? { companyId: req.user.companyId, reusable: true }
    : scopeToOwner(req, { companyId: req.user.companyId });
  if (req.query.client && req.user.role !== 'client') filter.client = req.query.client;
  if (req.query.week) filter.week = String(req.query.week).slice(0, 10);
  if (wantsReusable && req.user.role === 'client') filter.reusable = true;
  const plans = await queryPlans(filter);
  res.json(plans.map((p) => toClientShape(p)));
});

export const getPlan = asyncHandler(async (req, res) => {
  const plan = await findPlanById(req.params.id);
  await assertPlanAccess(req, plan);
  res.json(toClientShape(plan));
});

export const downloadPlanPdf = asyncHandler(async (req, res) => {
  const plan = await findPlanById(req.params.id);
  await assertPlanAccess(req, plan);

  const [client, dietitian, company] = await Promise.all([
    findUserById(plan.client),
    findUserById(plan.dietitian),
    findCompanyById(req.user.companyId),
  ]);
  const buffer = await renderPlanPdf(redactContactDetails({ plan, client, dietitian, company }, req.user));
  const fileName = planPdfFileName({ plan, client });

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', contentDispositionAttachment(fileName));
  res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  res.send(buffer);
});

export const createPlan = asyncHandler(async (req, res) => {
  let { client, dietitian, ...rest } = req.body;
  if (rest.published) assertPermission(req, 'diet_plans.publish');

  if (req.user.role === 'dietitian') {
    // A dietitian can only ever author a plan as themselves, for one of their own clients —
    // never submit an arbitrary `dietitian` field or a client they aren't assigned to.
    dietitian = req.user.id;
    await assertDietitianOwnsClient(req, client);
  } else {
    // Admin picking an arbitrary client/dietitian pair: both must be real accounts inside the
    // admin's own org — never trusted from the request body otherwise (a cross-org pairing would
    // leak one org's plan into another's dietitian workload/client view).
    await assertUserInCompany(req, client);
    await assertUserInCompany(req, dietitian);
  }

  const plan = await createPlanRecord({ client, dietitian, ...rest });
  if (plan.reusable) await snapshotReusablePlan(plan, req.user.companyId);
  // Unusual (the builder always creates a plan as a draft, then publishes via a separate PATCH —
  // see updatePlan below) but handled for correctness: a plan created already-published still
  // needs the notification.
  if (plan.published) await notifyPlanPublished(plan);
  res.status(201).json(toClientShape(plan));
});

export const updatePlan = asyncHandler(async (req, res) => {
  const publicationOnly = Object.keys(req.body).length === 1 && typeof req.body.published === 'boolean';
  if (!publicationOnly) assertPermission(req, 'diet_plans.edit');
  if (publicationOnly) assertPermission(req, 'diet_plans.publish');
  const existing = await findPlanById(req.params.id);
  if (!existing) throw ApiError.notFound('Plan not found');
  await assertUserInCompany(req, existing.dietitian);
  if (req.user.role === 'dietitian' && String(existing.dietitian) !== req.user.id) throw ApiError.forbidden();

  // Editing or withdrawing a live plan changes what the client sees, just as publishing does.
  if (existing.published || req.body.published === true || req.body.notifySwaps) {
    assertPermission(req, 'diet_plans.publish');
  }

  // A genuine publish (false/undefined → true) — not every autosave, and not a repeat "publish" of
  // an already-published plan. See docs/API.md for why this is what "published" means here.
  const isPublishing = req.body.published === true && !existing.published;
  const { notifySwaps, swapResolutions, ...patch } = req.body;
  let effectiveSwapResolutions = swapResolutions;

  if (patch.client && String(patch.client) !== String(existing.client)) {
    if (req.user.role === 'dietitian') await assertDietitianOwnsClient(req, patch.client);
    else await assertUserInCompany(req, patch.client);
  }

  // A swap notification is the client-facing update — publish so they see the new recipe, not
  // an older overlapping published week still sitting in pickCurrentPlan.
  if (notifySwaps) {
    effectiveSwapResolutions = requestedSwapResolutions(existing.meals, swapResolutions);
    patch.published = true;
  }

  const { plan, resolutions, notificationPlan } = await updatePlanById(req.params.id, patch, {
    allowPublished: hasPermission(req.user, 'diet_plans.publish'), returnChanges: true,
    requiredSwapResolutions: notifySwaps ? effectiveSwapResolutions : undefined, companyId: req.user.companyId,
  });
  if (plan.reusable) await snapshotReusablePlan(plan, req.user.companyId);
  if (isPublishing || (notifySwaps && !existing.published)) await notifyPlanPublished(notificationPlan);
  if (resolutions.length) {
    const dietitianId = existing.dietitian?._id ?? existing.dietitian;
    const clientId = existing.client?._id ?? existing.client;
    if (!plan.meals.some((meal) => meal.swapRequested) && !await hasPendingSwapRequestsForClient(clientId)) await markNotificationsReadByType(dietitianId, 'meal-swap-requested', `/app/clients/${clientId}`);
    for (const resolved of resolutions) await notifyMealSwapFulfilled(notificationPlan, resolved.previous, resolved.next, undefined, { revision: new Date(resolved.next.swapResolvedAt).toISOString() });
  }

  res.json(toClientShape(plan));
});

export const deletePlan = asyncHandler(async (req, res) => {
  const existing = await findPlanById(req.params.id);
  if (!existing) throw ApiError.notFound('Plan not found');
  await assertUserInCompany(req, existing.dietitian);
  if (req.user.role === 'dietitian' && String(existing.dietitian) !== req.user.id) throw ApiError.forbidden();
  if (existing.published) assertPermission(req, 'diet_plans.publish');

  await deletePlanById(req.params.id, { allowPublished: hasPermission(req.user, 'diet_plans.publish'), allowActivities: hasPermission(req.user, 'activity_plans.manage') });
  res.status(204).send();
});

// Client-only, narrowly scoped: can flip their own meal's completed/swapRequested flags, never
// the meal's content (day/time/mealType/recipe) — that stays dietitian/admin territory above.
export const updateMealStatus = asyncHandler(async (req, res) => {
  const existing = await findPlanById(req.params.id);
  if (!existing) throw ApiError.notFound('Plan not found');
  if (String(existing.client) !== req.user.id) throw ApiError.forbidden();

  const mealIndex = Number(req.params.index);
  const meal = existing.meals[mealIndex];
  if (!meal) throw ApiError.notFound('Meal not found');

  const turningSwapOn = req.body.swapRequested === true && !meal.swapRequested;
  const mealDate = dateForWeekdaySlot(existing.week, meal.day);
  if (turningSwapOn && mealDate && mealDate < todayCalendarDate()) {
    throw ApiError.badRequest('Swap requests are only available for today and upcoming meals');
  }

  const plan = await updatePlanMealByIndex(req.params.id, mealIndex, {
    completed: req.body.completed,
    swapRequested: req.body.swapRequested,
  }, { expectedRevision: existing.updatedAt });
  if (!plan) throw ApiError.conflict('This meal changed while you were updating it. Refresh the plan and try again.');
  if (turningSwapOn) await notifyMealSwapRequested(existing, mealIndex);
  res.json(toClientShape(plan));
});
