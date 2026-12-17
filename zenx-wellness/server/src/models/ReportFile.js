import { pool } from '../db/pool.js';

// Keep binary data out of report lists and load it only after report ownership checks.
export async function findReportFile(reportId, conn = pool) {
  const [rows] = await conn.execute('SELECT content, mime_type FROM report_files WHERE report_id=?', [reportId]);
  return rows[0] ? { buffer: rows[0].content, mimeType: rows[0].mime_type } : null;
}

export async function saveReportFile(reportId, buffer, mimeType, conn = pool) {
  await conn.execute('INSERT INTO report_files (report_id,content,mime_type) VALUES (?,?,?)', [reportId, buffer, mimeType]);
}
