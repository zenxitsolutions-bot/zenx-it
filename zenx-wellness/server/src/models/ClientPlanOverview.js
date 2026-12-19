import { pool } from '../db/pool.js';
import { planEndDate } from '../constants/planDurations.js';

// A light planning roster: no recipe payloads, contacts, credentials or per-client requests.
// Author scope is retained for plans as well as the current client assignment scope.
export async function clientPlanOverview({ companyId, dietitianId }) {
  if (!companyId) throw new Error('clientPlanOverview: companyId is required');
  const where = ["u.company_id = ?", "u.role = 'client'"];
  const params = [companyId];
  if (dietitianId) { where.push('u.assigned_dietitian_id = ?'); params.push(dietitianId); }
  const [clients] = await pool.query(
    `SELECT u.id, u.name, u.account_status, u.assigned_dietitian_id, u.timezone, u.detected_timezone,
       u.program_plan_id, pp.name AS program_plan_name, u.plan_duration,
       DATE_FORMAT(u.plan_started_on, '%Y-%m-%d') AS plan_started_on,
       latest.weight, DATE_FORMAT(latest.date, '%Y-%m-%d') AS weight_date
     FROM users u
     LEFT JOIN program_plans pp ON pp.id = u.program_plan_id AND pp.company_id = u.company_id
     LEFT JOIN progress latest ON latest.id = (
       SELECT pg.id FROM progress pg WHERE pg.client_id = u.id AND pg.weight IS NOT NULL
       ORDER BY pg.date DESC, pg.updated_at DESC, pg.id DESC LIMIT 1
     )
     WHERE ${where.join(' AND ')} ORDER BY u.name, u.id`, params
  );
  const planWhere = [...where, 'author.company_id = ?'];
  const planParams = [...params, companyId];
  if (dietitianId) { planWhere.push('p.dietitian_id = ?'); planParams.push(dietitianId); }
  const [plans] = await pool.query(
    `SELECT p.id, p.client_id, p.dietitian_id, p.title, p.published, p.reusable,
       DATE_FORMAT(p.week, '%Y-%m-%d') AS week,
       DATE_FORMAT(p.week_end, '%Y-%m-%d') AS week_end, p.created_at, p.updated_at
     FROM plans p JOIN users u ON u.id = p.client_id
     JOIN users author ON author.id = p.dietitian_id
     WHERE ${planWhere.join(' AND ')} ORDER BY p.week DESC, p.updated_at DESC, p.id`, planParams
  );
  const byClient = new Map();
  for (const plan of plans) {
    if (!byClient.has(plan.client_id)) byClient.set(plan.client_id, []);
    byClient.get(plan.client_id).push({
      _id: plan.id, client: plan.client_id, dietitian: plan.dietitian_id,
      title: plan.title, week: plan.week, weekEnd: plan.week_end,
      published: Boolean(plan.published), reusable: Boolean(plan.reusable),
      createdAt: plan.created_at, updatedAt: plan.updated_at,
    });
  }
  return clients.map((client) => ({
    _id: client.id, name: client.name, accountStatus: client.account_status,
    assignedDietitian: client.assigned_dietitian_id,
    timezone: client.timezone, detectedTimezone: client.detected_timezone ?? null,
    programPlan: client.program_plan_id ? { _id: client.program_plan_id, name: client.program_plan_name } : null,
    planDuration: client.plan_duration, planStartedOn: client.plan_started_on,
    planEndDate: planEndDate(client.plan_started_on, client.plan_duration),
    latestWeight: client.weight == null ? null : { weight: Number(client.weight), date: client.weight_date },
    plans: byClient.get(client.id) ?? [],
  }));
}
