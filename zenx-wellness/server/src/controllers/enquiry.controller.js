import { safeErrorMeta } from '../utils/safeError.js';
import { captureReferral, convertReferral } from '../models/Referral.js';
import {
  createEnquiry as createEnquiryRecord,
  listEnquiries as queryEnquiries,
  countEnquiries,
  findEnquiryById,
  updateEnquiryById,
  deleteEnquiryById,
  withEnquiryReferrerNames,
} from '../models/Enquiry.js';
import { listByEnquiryId, createHistoryEntry } from '../models/EnquiryHistory.js';
import { findUserByEmail, findUserById, createUser as createUserRecord, updateUser as updateUserRecord } from '../models/User.js';
import { findCompanyById, findCompanyBySlug } from '../models/Company.js';
import { findProgramPlanById } from '../models/ProgramPlan.js';
import { reassignEnquiryCallsToClient } from '../models/Call.js';
import { createClientNote } from '../models/ClientNote.js';
import { hashPassword } from '../utils/password.js';
import { withTransaction } from '../db/pool.js';
import { bookCall } from '../services/callService.js';
import { notifyEnquirySubmitted } from '../services/enquiryNotifications.js';
import { notifyClientAccountCreated } from '../services/accountNotifications.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { assertPermission } from '../middleware/permissions.js';
import { ApiError } from '../utils/ApiError.js';
import { toClientShape } from '../utils/serialize.js';
import { env } from '../config/env.js';
import { todayCalendarDate } from '../utils/calendarDate.js';
import { hasPermission } from '../../../shared/permissions.js';
import { membershipEnrollment } from '../lib/membershipEnrollment.js';
import { createBillingSetup } from '../services/billingService.js';
import { convertedClientSchema } from '../schemas/enquiry.schema.js';

// Duplicated from client/src/lib/enquiryStatus.js's STATUS_LABEL — this monorepo has no package
// shared between client/ and server/ (see similar duplication comments elsewhere, e.g.
// client/src/lib/availability.js#CALL_DURATION_MINUTES). Only used to prefix a carried-over
// enquiry_history note (below) with something readable, not shown anywhere else server-side.
const STATUS_NOTE_LABEL = {
  new: 'New enquiry',
  contacted: 'Contacted',
  'follow-up': 'Follow-up',
  converted: 'Converted',
  closed: 'Unsuccessful',
};

// Only ever called for the 'converted' transition (spec §2026-round2-fixes item 1 — Follow-up must
// never create an account; only an explicit Converted/Won does). Reuses the exact create-user path
// user.controller.js#createUser already uses (hash the temp password, force a change on first
// login). Must run inside the caller's transaction (conn) so account creation and everything that
// gets carried over onto it either all commit together or none do.
async function createConvertedAccount(enquiry, { client = {}, planId, planDuration, password, assignedDietitian, dietPreference, allergies }, conn) {
  if (!password) {
    throw ApiError.badRequest('A temporary password is required to create the client account');
  }
  const selected = convertedClientSchema.safeParse({ name: enquiry.name, email: enquiry.email, phone: enquiry.phone ?? '', ...client });
  if (!selected.success) throw ApiError.badRequest('Review the client contact details before converting', { issues: selected.error.issues });
  const details = selected.data;
  if (await findUserByEmail(details.email, conn)) {
    throw new ApiError(409, 'A user with this email is already registered', { code: 'CLIENT_EMAIL_EXISTS', field: 'email' });
  }

  if (assignedDietitian) {
    const dietitian = await findUserById(assignedDietitian, conn);
    if (!dietitian || dietitian.role !== 'dietitian' || dietitian.companyId !== enquiry.companyId) {
      throw ApiError.badRequest('Invalid dietitian');
    }
    if (dietitian.accountStatus && dietitian.accountStatus !== 'active') {
      throw ApiError.badRequest('That dietitian is not active');
    }
  }

  const company = await findCompanyById(enquiry.companyId, conn);

  return createUserRecord(
    {
      name: details.name,
      email: details.email,
      phone: details.phone || null,
      address: details.address || null,
      timezone: details.timezone,
      passwordHash: await hashPassword(password),
      role: 'client',
      programPlan: planId,
      planDuration,
      planStartedOn: planDuration || planId ? todayCalendarDate() : null,
      dietPreference: dietPreference || null,
      allergies: allergies || null,
      assignedDietitian: assignedDietitian || null,
      mustChangePassword: true,
      companyId: enquiry.companyId,
      companySlug: company?.slug ?? null,
    },
    conn
  ).catch((error) => {
    // A concurrent account can win the email check above. Keep that a conflict,
    // without turning unrelated SQL failures into misleading duplicate messages.
    if (error.code === 'ER_DUP_ENTRY' && String(error.message).includes('uq_users_email')) {
      throw new ApiError(409, 'A user with this email is already registered', { code: 'CLIENT_EMAIL_EXISTS', field: 'email' });
    }
    throw error;
  });
}

// Which company a public enquiry belongs to. The slug comes from the funnel's own URL
// (/:companySlug/enquiry) and is the ONLY thing that decides which admin pipeline the lead lands
// in — every read path is already scoped by company (listEnquiries, assertOwnEnquiry), so getting
// this right here is what keeps one tenant's leads out of another's board.
//
// An unknown slug is a 404, never a fall back to the default company: silently re-homing a lead
// would put a real person's contact details on the wrong company's screen, which is worse than
// asking them to retry. The no-slug case is the pre-existing bare funnel and keeps its old
// behaviour, so links that predate per-company URLs are unaffected.
async function resolveEnquiryCompanyId(companySlug) {
  if (!companySlug) {
    if (!env.legacyCompanyId) throw new Error('LEGACY_COMPANY_ID is not configured');
    return env.legacyCompanyId;
  }
  const company = await findCompanyBySlug(companySlug);
  if (!company) throw ApiError.notFound('Unknown company');
  // A non-ACTIVE company blocks login and authentication everywhere else (auth.controller.js,
  // middleware/authenticate.js), so its admins cannot reach the pipeline at all. Accepting leads
  // into a board nobody can open would strand a real person's contact details, so the public
  // funnel closes with them.
  if (company.status !== 'ACTIVE') {
    throw ApiError.notFound('This clinic is not accepting enquiries right now');
  }
  return company.id;
}

// Public, unauthenticated. `companySlug` is stripped from the payload rather than passed through —
// the enquiries table stores a company_id, and the slug is only ever an addressing detail.
export const createEnquiry = asyncHandler(async (req, res) => {
  const { companySlug, referralCode, ...payload } = req.body;
  const companyId = await resolveEnquiryCompanyId(companySlug);
  const enquiry = await withTransaction(async (conn) => {
    const created = await createEnquiryRecord({ ...payload, companyId }, conn);
    await captureReferral(created, referralCode, conn);
    return created;
  });
  await notifyEnquirySubmitted(enquiry);
  res.status(201).json(toClientShape(enquiry));
});

export const listEnquiries = asyncHandler(async (req, res) => {
  const filter = { companyId: req.user.companyId };
  if (req.query.status) filter.status = req.query.status;
  if (req.query.from) filter.from = req.query.from;
  if (req.query.to) filter.to = req.query.to;

  const page = req.query.page ?? 1;
  const limit = req.query.limit ?? 20;
  const skip = (page - 1) * limit;

  const [enquiries, total] = await Promise.all([
    queryEnquiries(filter, { skip, limit }),
    countEnquiries(filter),
  ]);
  const attributed = await withEnquiryReferrerNames(enquiries, req.user.companyId);

  res.json({
    enquiries: attributed.map((e) => toClientShape(e)),
    total,
    page,
    pages: Math.max(1, Math.ceil(total / limit)),
  });
});

// findEnquiryById is a bare by-id lookup (also used mid-transaction elsewhere), so every
// controller entry point re-checks company ownership here — a 404, not 403, so a wrong-company id
// doesn't reveal that the enquiry exists at all.
function assertOwnEnquiry(req, enquiry) {
  if (!enquiry || enquiry.companyId !== req.user.companyId) throw ApiError.notFound('Enquiry not found');
}

async function staffEnquiryShape(enquiry, companyId) {
  const [attributed] = await withEnquiryReferrerNames([enquiry], companyId);
  return toClientShape(attributed);
}

export const getEnquiry = asyncHandler(async (req, res) => {
  const enquiry = await findEnquiryById(req.params.id);
  assertOwnEnquiry(req, enquiry);
  res.json(await staffEnquiryShape(enquiry, req.user.companyId));
});

// Every transition appends one enquiry_history row (status + note, immutable) — see
// server/src/schemas/enquiry.schema.js for which statuses require a note and why.
//
// 'follow-up' books a real call directly against the ENQUIRY (no client account exists yet — spec
// §2026-round2-fixes item 1). 'converted' — the only transition that ever creates an account — then
// carries that call, and the enquiry's whole history, over onto the new client so they don't start
// with a blank slate. 'new'/'contacted'/'closed' are plain status/note transitions with no side
// effects, same as before.
export const updateEnquiry = asyncHandler(async (req, res) => {
  const existing = await findEnquiryById(req.params.id);
  assertOwnEnquiry(req, existing);

  const { status, note } = req.body;

  if (status === 'follow-up') {
    assertPermission(req, 'calls.view');
    assertPermission(req, 'calls.manage');
    const { scheduledAt, assignedTo, dietitian } = req.body;
    const hostId = assignedTo || dietitian || req.user.id;
    const host = await findUserById(hostId);
    if (!host || host.role !== 'admin' || host.companyId !== existing.companyId) {
      throw ApiError.badRequest('Follow-up must be assigned to an admin in this organisation');
    }
    if (host.accountStatus && host.accountStatus !== 'active') {
      throw ApiError.badRequest('That admin account is not active');
    }
    // Hosts are admins, who typically have no weekly hours — skip dietitian-slot availability.
    // Still goes through bookCall so the booking email fires to the admin and the enquiry contact.
    // `enquiry`, not `client`: no account exists to attach this call to yet.
    const call = await bookCall({
      enquiry: existing.id,
      dietitian: hostId,
      scheduledAt,
      notes: note,
      force: true,
    });
    await createHistoryEntry({ enquiryId: existing.id, status, note: note ?? null, callId: call.id });
    const enquiry = await updateEnquiryById(req.params.id, { status, note });
    return res.json(await staffEnquiryShape(enquiry, req.user.companyId));
  }

  if (status === 'converted') {
    assertPermission(req, 'clients.create');
    if (req.body.planId) assertPermission(req, 'program_plans.view');
    if (existing.convertedUserId) assertPermission(req, 'clients.edit');
    const { client, planId, planDuration, password, assignedDietitian, dietPreference, allergies } = req.body;
    // Captured from inside the transaction, but only ever notified about after it commits (below)
    // — never from inside the transaction body itself, so a conversion that ends up rolling back
    // (e.g. the note-copying loop throws) can never have already queued a welcome email for an
    // account that doesn't actually exist.
    let newUser = null;

    // One transaction for the whole conversion: account creation, re-pointing any enquiry-linked
    // calls onto it, copying the enquiry's history into client notes, and the status/history update
    // itself either all happen together or (on any failure) none do — no partial "account exists
    // but its history didn't carry over" state to ever get stuck in or need to detect on retry.
    const enquiry = await withTransaction(async (conn) => {
      // withTransaction may retry after a deadlock; never notify a rolled-back attempt.
      newUser = null;
      let programPlan = null;
      if (planId) {
        programPlan = await findProgramPlanById(planId, conn);
        if (!programPlan || programPlan.companyId !== req.user.companyId) throw ApiError.badRequest('Invalid program package');
      }
      // Editable email means duplicate-email protection no longer serializes two
      // conversions of one lead. Decide new/reactivation only under this row lock.
      const current = await findEnquiryById(existing.id, conn, { forUpdate: true });
      assertOwnEnquiry(req, current);
      let convertedUserId = current.convertedUserId;
      if (convertedUserId) assertPermission(req, 'clients.edit');
      if (convertedUserId && (!existing.convertedUserId || client !== undefined)) {
        throw new ApiError(409, 'This enquiry is already converted. Open the existing client to make changes.', { code: 'ENQUIRY_ALREADY_CONVERTED' });
      }

      if (!convertedUserId) {
        const enrollment = membershipEnrollment(programPlan, { planDuration, billing: req.body.billing,
          canManagePayments: hasPermission(req.user, 'payments.manage') });
        const user = await createConvertedAccount(current, { client, planId, planDuration: enrollment.planDuration, password, assignedDietitian, dietPreference, allergies }, conn);
        await createBillingSetup(req, user, enrollment.billing, conn);
        convertedUserId = user.id;
        newUser = user;
        await convertReferral(existing.id, user, conn);

        await reassignEnquiryCallsToClient(existing.id, convertedUserId, conn);

        const history = await listByEnquiryId(existing.id, conn);
        for (const entry of history) {
          const label = STATUS_NOTE_LABEL[entry.status] ?? entry.status;
          await createClientNote(
            { client: convertedUserId, author: req.user.id, body: entry.note ? `[${label}] ${entry.note}` : `[${label}]` },
            conn
          );
        }
      } else {
        // Re-selecting Converted after a later Unsuccessful: restore the client that conversion created.
        await updateUserRecord(
          convertedUserId,
          {
            accountStatus: 'active',
            ...(planId ? { programPlan: planId } : {}),
            ...(planDuration ? { planDuration } : {}),
            ...((planId || planDuration) ? { planStartedOn: todayCalendarDate() } : {}),
          },
          conn
        );
      }

      await createHistoryEntry({ enquiryId: existing.id, status, note: note ?? null }, conn);
      return updateEnquiryById(req.params.id, { status, note, convertedUserId }, conn);
    });

    if (newUser) await notifyClientAccountCreated(newUser);

    return res.json(await staffEnquiryShape(enquiry, req.user.companyId));
  }

  // Check before the status/history writes, not only before deactivation below.
  if (status === 'closed' && existing.convertedUserId) assertPermission(req, 'clients.edit');
  if (status !== 'new') {
    await createHistoryEntry({ enquiryId: existing.id, status, note: note ?? null });
  }
  const enquiry = await updateEnquiryById(req.params.id, { status, note });

  // Converted → Unsuccessful (closed): deactivate the client that conversion created so they
  // don't stay Active after the lead was marked lost.
  if (status === 'closed' && existing.convertedUserId) {
    try {
      await updateUserRecord(existing.convertedUserId, { accountStatus: 'inactive' });
    } catch (err) {
      console.error(`[updateEnquiry] failed to deactivate converted client ${existing.convertedUserId}:`, safeErrorMeta(err));
    }
  }

  res.json(await staffEnquiryShape(enquiry, req.user.companyId));
});

// Admin-only sub-resource — mirrors report.controller.js's feedback pattern. Returns the full,
// immutable timeline for one enquiry (never paginated — a single lead's history stays small).
export const getEnquiryHistory = asyncHandler(async (req, res) => {
  const enquiry = await findEnquiryById(req.params.id);
  assertOwnEnquiry(req, enquiry);
  const history = await listByEnquiryId(req.params.id);
  res.json(history.map((entry) => toClientShape(entry)));
});

export const deleteEnquiry = asyncHandler(async (req, res) => {
  const existing = await findEnquiryById(req.params.id);
  assertOwnEnquiry(req, existing);
  const enquiry = await deleteEnquiryById(req.params.id);
  if (!enquiry) throw ApiError.notFound('Enquiry not found');
  res.status(204).send();
});
