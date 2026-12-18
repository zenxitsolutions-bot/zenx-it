import { asyncHandler } from '../middleware/asyncHandler.js';
import { ApiError } from '../utils/ApiError.js';
import { assertUserInCompany, assertDietitianOwnsClient } from '../utils/scope.js';
import { toClientShape } from '../utils/serialize.js';
import { findPlanById, updatePlanById, hasPendingSwapRequestsForClient } from '../models/Plan.js';
import { assertTemplateRecipes } from '../models/PlanTemplate.js';
import { markNotificationsReadByType } from '../models/Notification.js';
import { notifyMealSwapFulfilled } from '../services/planNotifications.js';

export const resolvePlanMealSwap = asyncHandler(async (req, res) => {
  const existing = await findPlanById(req.params.id);
  if (!existing) throw ApiError.notFound('Plan not found');
  await assertUserInCompany(req, existing.dietitian);
  await assertUserInCompany(req, existing.client);
  if (req.user.role === 'dietitian') {
    if (String(existing.dietitian) !== req.user.id) throw ApiError.forbidden();
    await assertDietitianOwnsClient(req, existing.client);
  }
  const index = /^\d+$/.test(req.params.index) ? Number(req.params.index) : NaN;
  if (!Number.isSafeInteger(index)) throw ApiError.badRequest('Use a valid meal index.');
  const target = existing.meals[index];
  if (!target) throw ApiError.notFound('Meal not found');
  if (!existing.published || !target.swapRequested) throw ApiError.conflict('This meal no longer has a pending swap request in a published client plan.');
  if (new Date(existing.updatedAt).getTime() !== Date.parse(req.body.expectedUpdatedAt)) throw ApiError.conflict('This client meal changed while you were reviewing it. Reload the request before choosing a replacement.');
  await assertTemplateRecipes([{ recipe: req.body.recipe ?? null }], req.user.companyId);
  const meals = existing.meals.map((meal, mealIndex) => ({ ...meal,
    recipe: meal.recipe?._id ?? meal.recipe ?? null,
    ...(mealIndex === index ? {
      recipe: req.body.recipe ?? null, customTitle: req.body.customTitle ?? null,
      recipeOverride: req.body.recipe ? req.body.recipeOverride ?? null : null,
      servings: req.body.servings,
      ...(req.body.notes !== undefined ? { notes: req.body.notes } : {}),
    } : {}),
  }));
  const change = await updatePlanById(existing.id, { meals }, {
    returnChanges: true, expectedRevision: req.body.expectedUpdatedAt, companyId: req.user.companyId, captureReusableSource: true,
    requiredSwapResolutions: [{ day: target.day, time: target.time }],
  });
  if (!change) throw ApiError.conflict('This client meal plan is no longer available. Reload the request before trying again.');
  const { plan, resolutions, notificationPlan } = change;
  // Existing reusable templates are never edited. A legacy unsnapshotted source is frozen
  // once, inside the write transaction, before changing this client's assigned food.
  if (!await hasPendingSwapRequestsForClient(existing.client)) await markNotificationsReadByType(existing.dietitian, 'meal-swap-requested', `/app/clients/${existing.client}`);
  for (const resolved of resolutions) await notifyMealSwapFulfilled(notificationPlan, resolved.previous, resolved.next, undefined,
    { revision: new Date(resolved.next.swapResolvedAt).toISOString() });
  res.json(toClientShape(plan));
});
