import { asyncHandler } from '../middleware/asyncHandler.js';
import { ApiError } from '../utils/ApiError.js';
import { findCompanyById } from '../models/Company.js';
import { preparePayments, writePayments, readPayments, publicPayments, syncPayments } from '../models/CompanyPayments.js';
import { withTransaction } from '../db/pool.js';
import { createAuditLog } from '../models/AuditLog.js';

export const saveCompanyPayments = asyncHandler(async (req, res) => {
  const company = await findCompanyById(req.params.id);
  if (!company) throw ApiError.notFound('Company not found');
  const settings = await withTransaction(async (conn) => {
    // Serialize even a first setup, including concurrent credential rotations.
    await conn.query('SELECT id FROM companies WHERE id=? FOR UPDATE', [company.id]);
    const prepared = await preparePayments(req.body, company.id, await readPayments(company.id, conn, true));
    await writePayments(company.id, prepared, conn);
    await createAuditLog({ adminId: req.staff.id, action: 'UPDATE_PAYMENT_SETUP', entityType: 'company', entityId: company.id,
      description: 'Updated company payment methods. Credentials omitted.' }, conn);
    return prepared.settings;
  });
  let result = { ...settings, syncPending: true };
  try {
    await syncPayments(company.id);
    result = publicPayments(await readPayments(company.id));
  } catch { /* Saved canonically; retry worker will mirror it later. */ }
  res.json(result);
});
