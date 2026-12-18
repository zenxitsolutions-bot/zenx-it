import { pool } from '../db/pool.js';
import { newId } from '../db/id.js';
import { listPlans } from './Plan.js';
import { templateMeals, templateDayCount } from '../lib/planTemplate.js';
import { ApiError } from '../utils/ApiError.js';
import { templateActivities } from '../lib/planTemplateActivities.js';
import { linkedTemplateActivities, linkedActivitiesByPlan } from './PlanTemplateActivity.js';

const SELECT = `SELECT *, DATE_FORMAT(week,'%Y-%m-%d') AS week_ymd, DATE_FORMAT(week_end,'%Y-%m-%d') AS end_ymd FROM plan_templates`;
function map(row) {
  return { _id: row.id, title: row.title, week: row.week_ymd, weekEnd: row.end_ymd,
    dayCount: templateDayCount(row.week_ymd, row.end_ymd),
    meals: templateMeals(typeof row.meals_json === 'string' ? JSON.parse(row.meals_json) : row.meals_json),
    activities: templateActivities((typeof row.activities_json === 'string' ? JSON.parse(row.activities_json) : row.activities_json) || []),
    createdBy: row.created_by, sourcePlanId: row.source_plan_id, version: row.version,
    createdAt: row.created_at, updatedAt: row.updated_at, legacy: false };
}
export async function findTemplate(id, companyId) {
  const [rows] = await pool.query(`${SELECT} WHERE id=? AND company_id=?`, [id, companyId]);
  return rows[0] ? map(rows[0]) : null;
}
export async function listTemplates(companyId) {
  const [rows] = await pool.query(`${SELECT} WHERE company_id=? ORDER BY updated_at DESC,id`, [companyId]);
  const snapshots = rows.map(map), sources = new Set(rows.map((row) => row.source_plan_id));
  const legacy = (await listPlans({ companyId, reusable: true })).filter((plan) => !sources.has(plan.id));
  const activities = await linkedActivitiesByPlan(legacy.map((plan) => plan.id), companyId);
  return [...snapshots, ...legacy.map((plan) => ({ _id: plan.id, title: plan.title, week: plan.week, weekEnd: plan.weekEnd,
    dayCount: templateDayCount(plan.week, plan.weekEnd), meals: templateMeals(plan.meals),
    activities: activities.get(plan.id) || [],
    createdBy: plan.dietitian, sourcePlanId: plan.id, version: 0, legacy: true,
    createdAt: plan.createdAt, updatedAt: plan.updatedAt }))];
}
export async function createTemplate({ companyId, createdBy, sourcePlanId = null, title, week, weekEnd, meals, activities = [] }) {
  if (!meals.length && !activities.length) throw ApiError.badRequest('Add at least one meal or activity');
  const id = newId();
  try {
    await pool.query('INSERT INTO plan_templates (id,company_id,created_by,source_plan_id,title,week,week_end,meals_json,activities_json) VALUES (?,?,?,?,?,?,?,?,?)',
      [id, companyId, createdBy, sourcePlanId, title, week, weekEnd, JSON.stringify(templateMeals(meals)), JSON.stringify(templateActivities(activities))]);
  } catch (error) { if (error.code === 'ER_DUP_ENTRY') throw ApiError.conflict('This saved plan already has a newer saved version. Reload it before editing.'); throw error; }
  return findTemplate(id, companyId);
}
export async function updateTemplate(id, companyId, data) {
  const activityChange = data.activities !== undefined;
  const [result] = await pool.query(`UPDATE plan_templates SET title=?,week=?,week_end=?,meals_json=?,
    activities_json=IF(?, ?, activities_json),version=version+1 WHERE id=? AND company_id=? AND version=?`,
    [data.title, data.week, data.weekEnd, JSON.stringify(templateMeals(data.meals)), activityChange,
      activityChange ? JSON.stringify(templateActivities(data.activities)) : null, id, companyId, data.expectedVersion]);
  if (!result.affectedRows) throw ApiError.conflict('This saved plan changed while you were editing. Reload it before saving.');
  return findTemplate(id, companyId);
}
export async function snapshotReusablePlan(plan, companyId, connection = pool) {
  if (!plan?.reusable) return;
  const activities = await linkedTemplateActivities(plan.id, companyId, connection);
  await connection.query('INSERT IGNORE INTO plan_templates (id,company_id,created_by,source_plan_id,title,week,week_end,meals_json,activities_json) VALUES (?,?,?,?,?,?,?,?,?)',
    [newId(), companyId, plan.dietitian, plan.id, plan.title, plan.week, plan.weekEnd, JSON.stringify(templateMeals(plan.meals)), JSON.stringify(activities)]);
}

export async function assertTemplateRecipes(meals, companyId) {
  const ids = [...new Set(meals.map((meal) => meal.recipe).filter(Boolean))];
  if (!ids.length) return;
  const [rows] = await pool.query(`SELECT r.id FROM recipes r LEFT JOIN users u ON u.id=r.created_by WHERE r.id IN (${ids.map(() => '?').join(',')}) AND (r.visibility='shared' OR u.company_id=?)`, [...ids, companyId]);
  if (rows.length !== ids.length) throw ApiError.forbidden('One or more recipes are not available to your company.');
}
