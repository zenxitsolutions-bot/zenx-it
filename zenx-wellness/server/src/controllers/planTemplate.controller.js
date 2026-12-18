import { asyncHandler } from '../middleware/asyncHandler.js';
import { listTemplates, findTemplate, createTemplate, updateTemplate, assertTemplateRecipes } from '../models/PlanTemplate.js';
import { assignTemplatePlan } from '../models/PlanTemplateAssignment.js';
import { findPlanById } from '../models/Plan.js';
import { assertUserInCompany } from '../utils/scope.js';
import { ApiError } from '../utils/ApiError.js';
import { toClientShape } from '../utils/serialize.js';
import { notifyPlanPublished, notifyMealSwapFulfilled } from '../services/planNotifications.js';
import { assertActivityTemplatePermission, resolveTemplateActivities } from '../models/PlanTemplateActivity.js';
import { validateTemplateActivities } from '../lib/planTemplateActivities.js';

function assertOwner(user, owner) {
  if (user.role !== 'admin' && user.id !== owner) throw ApiError.forbidden('Only the saved-plan author or an admin can edit it.');
}
export const getTemplates = asyncHandler(async (req, res) => res.json(await listTemplates(req.user.companyId)));
export const postTemplate = asyncHandler(async (req, res) => {
  let createdBy = req.user.id;
  if (req.body.sourcePlanId) {
    const source = await findPlanById(req.body.sourcePlanId);
    if (!source || !source.reusable) throw ApiError.notFound('Saved weekly plan not found');
    await assertUserInCompany(req, source.dietitian);
    assertOwner(req.user, source.dietitian);
    createdBy = source.dietitian;
  }
  await assertTemplateRecipes(req.body.meals, req.user.companyId);
  if (req.body.activities?.length) assertActivityTemplatePermission(req.user);
  const activities = await resolveTemplateActivities(req.body.activities || [], req.user.companyId);
  res.status(201).json(await createTemplate({ ...req.body, activities, companyId: req.user.companyId, createdBy }));
});
export const patchTemplate = asyncHandler(async (req, res) => {
  const current = await findTemplate(req.params.id, req.user.companyId);
  if (!current) throw ApiError.notFound('Saved weekly plan not found');
  assertOwner(req.user, current.createdBy);
  await assertTemplateRecipes(req.body.meals, req.user.companyId);
  const data = { ...req.body };
  if (data.activities === undefined && current.activities.length && (data.week !== current.week || data.weekEnd !== current.weekEnd)) throw ApiError.badRequest('Include the activities when changing the dates of a saved activity plan.');
  if (data.activities !== undefined) {
    if (data.activities.length || current.activities.length) assertActivityTemplatePermission(req.user);
    data.activities = await resolveTemplateActivities(data.activities, req.user.companyId);
  }
  const effective = data.activities ?? current.activities;
  if (!data.meals.length && !effective.length) throw ApiError.badRequest('Add at least one meal or activity');
  const issues = [];
  validateTemplateActivities({ ...data, activities: effective }, { addIssue: (issue) => issues.push(issue) });
  if (issues.length) throw ApiError.badRequest('Existing activities must remain inside the saved plan dates. Include revised activities when changing the range.');
  res.json(await updateTemplate(req.params.id, req.user.companyId, data));
});
export const assignTemplate = asyncHandler(async (req, res) => {
  await assertTemplateRecipes(req.body.meals, req.user.companyId);
  const { plan, resolutions, notificationPlan, activityAssignmentSummary } = await assignTemplatePlan(req.user, req.body);
  await notifyPlanPublished(notificationPlan, { revision: new Date(notificationPlan.updatedAt).toISOString(), inApp: true });
  for (const resolved of resolutions) await notifyMealSwapFulfilled(notificationPlan, resolved.previous, resolved.next, undefined, { revision: new Date(resolved.next.swapResolvedAt).toISOString() });
  res.json({ ...toClientShape(plan), activityAssignmentSummary });
});
