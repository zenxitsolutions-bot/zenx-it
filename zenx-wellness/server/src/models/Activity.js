import { pool, withTransaction } from '../db/pool.js';
import { newId } from '../db/id.js';

const decode = (value) => typeof value === 'string' ? JSON.parse(value) : value;
export const mapActivity = (row) => ({ _id: row.id, ...decode(row.details), shared: row.company_id == null });
export const mapAssignment = (row) => ({ _id: row.id, client: row.client_id, assignedBy: row.assigned_by, activityId: row.activity_id,
  date: String(row.activity_date).slice(0, 10), time: row.activity_time.slice(0, 5), activity: decode(row.snapshot),
  target: row.target, sets: row.sets, notes: row.notes, status: row.status, feedback: row.feedback });

export async function listActivities(companyId) {
  const [rows] = await pool.query('SELECT * FROM wellness_activities WHERE company_id IS NULL OR company_id = ? ORDER BY name', [companyId]);
  return rows.map(mapActivity);
}
export async function findActivity(id, companyId, conn = pool) {
  const [rows] = await conn.query('SELECT * FROM wellness_activities WHERE id = ? AND (company_id IS NULL OR company_id = ?)', [id, companyId]);
  return rows[0] ? mapActivity(rows[0]) : null;
}
export async function saveActivity(id, companyId, createdBy, details) {
  if (id) {
    const [result] = await pool.query('UPDATE wellness_activities SET name = ?, details = ? WHERE id = ? AND company_id = ?', [details.name, JSON.stringify(details), id, companyId]);
    if (!result.affectedRows) return null;
  } else {
    id = newId();
    await pool.query('INSERT INTO wellness_activities (id,company_id,created_by,name,details) VALUES (?,?,?,?,?)', [id,companyId,createdBy,details.name,JSON.stringify(details)]);
  }
  return findActivity(id, companyId);
}
export async function listActivityAssignments(companyId, clientId, from, to) {
  const [rows] = await pool.query('SELECT *, CAST(activity_date AS CHAR) AS activity_date FROM wellness_activity_assignments WHERE company_id = ? AND client_id = ? AND activity_date BETWEEN ? AND ? ORDER BY activity_date, activity_time', [companyId,clientId,from,to]);
  return rows.map(mapAssignment);
}
export async function assignActivity(companyId, assignedBy, activity, values) {
  return withTransaction(async (conn) => {
    let added = 0;
    for (const day of new Set(values.dates)) {
      const [result] = await conn.query(`INSERT IGNORE INTO wellness_activity_assignments
        (id,company_id,client_id,assigned_by,activity_id,activity_date,activity_time,snapshot,target,sets,notes)
        VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
      [newId(),companyId,values.client,assignedBy,activity._id,day,values.time,JSON.stringify(activity),values.target,values.sets,values.notes]);
      if (result.affectedRows === 1) added++;
    }
    return { added, skipped: new Set(values.dates).size - added };
  });
}
export async function findAssignment(id, companyId) {
  const [rows] = await pool.query('SELECT *, CAST(activity_date AS CHAR) AS activity_date FROM wellness_activity_assignments WHERE id = ? AND company_id = ?', [id,companyId]);
  return rows[0] ? mapAssignment(rows[0]) : null;
}
export async function updateActivityStatus(id, companyId, clientId, status, feedback) {
  await pool.query('UPDATE wellness_activity_assignments SET status = ?, feedback = ? WHERE id = ? AND company_id = ? AND client_id = ?', [status,feedback,id,companyId,clientId]);
}
export async function removeActivityAssignment(id, companyId) {
  await pool.query('DELETE FROM wellness_activity_assignments WHERE id = ? AND company_id = ?', [id,companyId]);
}
