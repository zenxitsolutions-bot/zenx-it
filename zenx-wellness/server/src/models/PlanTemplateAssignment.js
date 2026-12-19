import { withTransaction } from '../db/pool.js';
import { newId } from '../db/id.js';
import { insertMeals, findPlanById } from './Plan.js';
import { templateMeals } from '../lib/planTemplate.js';
import { ApiError } from '../utils/ApiError.js';
import { snapshotReusablePlan } from './PlanTemplate.js';
import { parseRecipeOverride } from '../lib/planMealRecipe.js';
import { replaceTemplateActivities, linkedTemplateActivities } from './PlanTemplateActivity.js';
import { reconcilePlanMealState, storedPlanMeal } from '../lib/planMealState.js';
import { loadMealRecipeCatalog } from './PlanMealState.js';
import { assertPlanPublicationDate } from '../services/planPublicationPolicy.js';

// One transaction performs overlap revalidation, plan writes and meal replacement. Client and
// plan-row locks serialize two concurrent publishers; no draft or live plan is written on preview.
export async function assignTemplatePlan(user, data) {
  const result = await withTransaction(async (conn) => {
    const [[client]] = await conn.query('SELECT id,role,company_id,assigned_dietitian_id,timezone,detected_timezone AS detectedTimezone FROM users WHERE id=? FOR UPDATE', [data.client]);
    if (!client || client.role !== 'client' || client.company_id !== user.companyId
      || (user.role === 'dietitian' && client.assigned_dietitian_id !== user.id)) throw ApiError.forbidden();
    const [existing] = await conn.query(`SELECT p.*,author.company_id AS author_company,
      DATE_FORMAT(p.week,'%Y-%m-%d') AS week_ymd,DATE_FORMAT(p.week_end,'%Y-%m-%d') AS end_ymd FROM plans p
      JOIN users author ON author.id=p.dietitian_id WHERE p.client_id=? AND p.week<=? AND p.week_end>=? FOR UPDATE`,
    [data.client, data.weekEnd, data.week]);
    if (existing.length > 1) throw ApiError.conflict('Several plans overlap these dates. Review their dates before publishing this diet.');
    const prior = existing[0];
    if ((prior?.id ?? null) !== data.expectedPlanId) throw ApiError.conflict('The client’s plan changed. Reload their plan before publishing.');
    if (prior && (prior.author_company !== user.companyId || (user.role === 'dietitian' && prior.dietitian_id !== user.id))) throw ApiError.forbidden();
    if (prior && new Date(prior.updated_at).getTime() !== Date.parse(data.expectedUpdatedAt)) throw ApiError.conflict('The client’s plan changed. Reload it before publishing.');
    assertPlanPublicationDate({ client,
      previous: prior ? { client: prior.client_id, week: prior.week_ymd, weekEnd: prior.end_ymd, published: Boolean(prior.published) } : undefined,
      next: { client: data.client, week: data.week, weekEnd: data.weekEnd, published: true },
    });
    const retainedActivities = data.activities === undefined && prior ? await linkedTemplateActivities(prior.id, user.companyId, conn) : [];
    if (retainedActivities.length && (data.week !== prior.week_ymd || data.weekEnd !== prior.end_ymd)) throw ApiError.badRequest('Include the activities when changing the dates of an assigned activity plan.');
    if (!data.meals.length && !(data.activities?.length || retainedActivities.length)) throw ApiError.badRequest('Add at least one meal or activity');
    let previousMeals = [];
    if (prior && data.expectedMealState) {
      const [current] = await conn.query('SELECT pm.*,r.title AS recipe_title FROM plan_meals pm LEFT JOIN recipes r ON r.id=pm.recipe_id WHERE pm.plan_id=? ORDER BY pm.idx FOR UPDATE', [prior.id]);
      previousMeals = current.map((row) => storedPlanMeal(row));
      const matches = current.length === data.expectedMealState.length && current.every((meal, index) => {
        const expected = data.expectedMealState[index];
        return meal.day === expected.day && meal.time === expected.time && !!meal.completed === expected.completed && !!meal.swap_requested === expected.swapRequested;
      });
      if (!matches) throw ApiError.conflict('The client checked off or requested a meal swap while you were editing. Reload before publishing.');
      // A legacy saved plan can also be the client's current assignment. Freeze its original
      // reusable content inside this transaction before replacing that live assignment.
      if (prior.reusable) await snapshotReusablePlan({
        id: prior.id, dietitian: prior.dietitian_id, title: prior.title, reusable: true,
        week: prior.week_ymd, weekEnd: prior.end_ymd,
        meals: current.map((meal) => ({ day: meal.day, time: meal.time, mealType: meal.meal_type,
          recipe: meal.recipe_id, customTitle: meal.custom_title, notes: meal.notes,
          servings: Number(meal.servings), recipeOverride: parseRecipeOverride(meal.recipe_override) })),
      }, user.companyId, conn);
    }
    const incoming = templateMeals(data.meals);
    const recipes = await loadMealRecipeCatalog(conn, [...previousMeals, ...incoming], user.companyId);
    const reconciled = reconcilePlanMealState({ previous: previousMeals, previousWeek: prior?.week_ymd,
      meals: incoming, week: data.week, recipes });
    const id = prior?.id ?? newId();
    let dietitian = prior?.dietitian_id;
    if (prior) {
      await conn.query('UPDATE plans SET title=?,week=?,week_end=?,published=1,updated_at=GREATEST(CURRENT_TIMESTAMP(3), DATE_ADD(updated_at, INTERVAL 1000 MICROSECOND)) WHERE id=?', [data.title, data.week, data.weekEnd, id]);
      await conn.query('DELETE FROM plan_meals WHERE plan_id=?', [id]);
    } else {
      const author = user.role === 'dietitian' ? user.id : data.dietitian || client.assigned_dietitian_id;
      dietitian = author;
      const [[staff]] = await conn.query('SELECT id,role,company_id FROM users WHERE id=?', [author || '']);
      if (!staff || staff.role !== 'dietitian' || staff.company_id !== user.companyId) throw ApiError.badRequest('Choose a dietitian in your company for this plan.');
      await conn.query('INSERT INTO plans (id,client_id,dietitian_id,title,week,week_end,published,reusable) VALUES (?,?,?,?,?,?,1,0)',
        [id, data.client, author, data.title, data.week, data.weekEnd]);
    }
    await insertMeals(conn, id, reconciled.meals);
    const activityAssignmentSummary = await replaceTemplateActivities(conn, user, data, id);
    const [[revision]] = await conn.query('SELECT updated_at FROM plans WHERE id=?', [id]);
    return { id, notify: !prior?.published, resolutions: reconciled.resolutions, activityAssignmentSummary,
      notificationPlan: { id, client: data.client, dietitian, title: data.title, week: data.week, weekEnd: data.weekEnd, updatedAt: revision.updated_at } };
  });
  return { plan: await findPlanById(result.id), notify: result.notify, resolutions: result.resolutions, notificationPlan: result.notificationPlan,
    activityAssignmentSummary: result.activityAssignmentSummary };
}
