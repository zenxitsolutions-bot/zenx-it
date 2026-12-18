import { pool } from '../db/pool.js';
import { newId } from '../db/id.js';
import { findActivity } from './Activity.js';
import { ApiError } from '../utils/ApiError.js';
import { dateForWeekdaySlot } from '../utils/calendarDate.js';
import { templateActivities } from '../lib/planTemplateActivities.js';
import { hasPermission } from '../../../shared/permissions.js';

export function assertActivityTemplatePermission(user) {
  if (!hasPermission(user, 'activity_plans.manage') || !hasPermission(user, 'activities.view')) throw ApiError.forbidden('You do not have permission to save or assign activities.');
}

export async function resolveTemplateActivities(items, companyId, connection = pool) {
  const catalog = new Map();
  for (const id of new Set(items.map((item) => item.activityId))) {
    const activity = await findActivity(id, companyId, connection);
    if (!activity) throw ApiError.forbidden('One or more activities are not available to your company.');
    catalog.set(id, activity);
  }
  return templateActivities(items).map((item) => ({ ...item, activity: catalog.get(item.activityId) }));
}

// Only activities explicitly published with this plan belong to its reusable snapshot.
export async function linkedTemplateActivities(planId, companyId, connection = pool) {
  return (await linkedActivitiesByPlan([planId], companyId, connection)).get(planId) || [];
}

export async function linkedActivitiesByPlan(planIds, companyId, connection = pool) {
  const grouped = new Map();
  if (!planIds.length) return grouped;
  const [rows] = await connection.query(`SELECT plan_id,activity_id,DATE_FORMAT(activity_date,'%Y-%m-%d') AS day,
    TIME_FORMAT(activity_time,'%H:%i') AS time,target,sets,notes,snapshot
    FROM wellness_activity_assignments WHERE plan_id IN (${planIds.map(() => '?').join(',')}) AND company_id=?
    ORDER BY activity_date,activity_time,id`, [...planIds, companyId]);
  for (const row of rows) {
    if (!grouped.has(row.plan_id)) grouped.set(row.plan_id, []);
    grouped.get(row.plan_id).push({ day: row.day, activityId: row.activity_id, time: row.time, target: row.target,
      sets: row.sets, notes: row.notes || '', activity: typeof row.snapshot === 'string' ? JSON.parse(row.snapshot) : row.snapshot });
  }
  return grouped;
}

export async function replaceTemplateActivities(connection, user, data, planId) {
  const summary = { created: 0, reused: 0, retainedNotes: 0 };
  if (data.activities === undefined) return summary;
  const [linked] = await connection.query('SELECT id FROM wellness_activity_assignments WHERE plan_id=? AND company_id=? FOR UPDATE', [planId, user.companyId]);
  if (data.activities.length || linked.length) assertActivityTemplatePermission(user);
  const activities = await resolveTemplateActivities(data.activities, user.companyId, connection);
  await connection.query('DELETE FROM wellness_activity_assignments WHERE plan_id=? AND company_id=?', [planId, user.companyId]);
  for (const item of activities) {
    const date = dateForWeekdaySlot(data.week, item.day);
    try {
      await connection.query(`INSERT INTO wellness_activity_assignments
        (id,company_id,client_id,assigned_by,plan_id,activity_id,activity_date,activity_time,snapshot,target,sets,notes)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`, [newId(), user.companyId, data.client, user.id, planId, item.activityId,
        date, item.time, JSON.stringify(item.activity), item.target, item.sets, item.notes]);
      summary.created++;
    } catch (error) {
      if (error.code !== 'ER_DUP_ENTRY') throw error;
      // A manual assignment can be inserted while publication is in progress. Re-read the
      // unique tuple under a lock rather than ignoring every duplicate or claiming its row.
      const [[existing]] = await connection.query(`SELECT id,target,sets,notes,status FROM wellness_activity_assignments
        WHERE company_id=? AND client_id=? AND activity_id=? AND activity_date=? AND activity_time=? FOR UPDATE`,
      [user.companyId, data.client, item.activityId, date, item.time]);
      if (!existing) throw error;
      if (Number(existing.target) === Number(item.target) && Number(existing.sets) === Number(item.sets)) {
        // The activity is already prescribed. Preserve its snapshot, completion, feedback,
        // notes and provenance; the response tells staff when incoming notes differed.
        summary.reused++;
        if (String(existing.notes ?? '').trim() !== String(item.notes ?? '').trim()) summary.retainedNotes++;
        continue;
      }
      const name = item.activity.name || 'Activity';
      throw new ApiError(409, `${name} is already assigned on ${date} at ${item.time} with a different target or number of sets. Review the existing activity or choose another time.`, {
        code: 'ACTIVITY_ASSIGNMENT_CONFLICT', assignmentId: existing.id, activityId: item.activityId,
        activityName: name, date, time: item.time,
        existing: { target: Number(existing.target), sets: Number(existing.sets), notes: existing.notes || '', status: existing.status },
        incoming: { target: Number(item.target), sets: Number(item.sets), notes: item.notes || '' },
      });
    }
  }
  return summary;
}
