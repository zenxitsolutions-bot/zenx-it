# Architecture

## Overview

Nourishly is a monorepo with two independently run apps:

- **`client/`** — React 18 + Vite (JavaScript, no TS), Tailwind v4, shadcn/ui (radix base, Nova
  preset re-themed onto the legacy palette in `client/src/index.css`).
- **`server/`** — Node.js + Express (ESM), MySQL via `mysql2` (hand-written SQL, no ORM).

## Shared UI system (2026-12-15)

`client/src/index.css` owns the colour, typography and primitive theme tokens. `mobile.css`
retains phone-specific component layouts and viewport fixes. `experience.css`, imported last,
applies the common visual treatment across all three portal roles, public/auth controls,
forms/dialogs, dashboards, collection cards, the planner and scheduler. Its responsive rules
preserve the existing bottom tabs and touch targets; no new image assets or dependencies are used.

Sidebar search filters only the already permission-filtered `portalItemsFor(user)` list.
The desktop rail and phone drawer share that same search/navigation component. The header
uses the existing viewer timezone and route context; APIs, permissions and financial/planning
logic are independent of this presentation layer.

## Auth flow

- Access token: short-lived JWT, returned in the response body on login/register/refresh, held
  only in memory on the client (`client/src/api/tokenStore.js`) — never in `localStorage`.
- Refresh token: long-lived JWT in an `httpOnly` cookie scoped to `/api/auth`, set by the server,
  read by `POST /api/auth/refresh`. `sameSite` is `lax` in development (client/server share the
  same site — `localhost` — even on different ports) and `none` (+ `secure`) in production, since
  the deployed client (Netlify) and server (Render/Railway) are genuinely different sites.
- `client/src/context/AuthContext.jsx` silently calls `/auth/refresh` → `/auth/me` on mount to
  restore a session; `client/src/api/axiosClient.js`'s response interceptor retries a single
  401 by refreshing, then replays the original request.
- `server/src/middleware/authenticate.js` verifies the access token and loads `req.user`;
  `authorize(...roles)` gates by role; per-resource ownership checks live in each controller.

## Multi-tenancy (shared ZenX auth)

Nourishly (this app) is the customer SaaS side of a two-app pair: the sibling `admin-server`
repo (ZenX) is the source of truth for organizations ("companies") and their subscriptions, and
this app is where each subscribing company's own dietitians/clients live and work. A company's
contact reaches this app via SSO — `POST /api/auth/handoff` verifies a short-lived JWT admin-server
signs (`ZENX_HANDOFF_SECRET`, shared between the two deployments) and either links or creates the
local account, carrying that token's `company_id`/`company_slug`/role through onto `users`.

- Every `users` row has a `company_id` (admin-server's real `companies.id` — no FK, cross-service
  id, same trust model as `zenx_user_id`). A ZenX `'wellness_admin'` grant becomes this app's org
  `admin`; anything else becomes `dietitian`.
- `admin` is **org-scoped, not platform-scoped**: every list/find query filters by
  `req.user.companyId`, and `utils/scope.js#assertUserInCompany`/`assertDietitianOwnsClient` gate
  every by-id lookup the same way. There is no "see everything" role in this app — a ZenX platform
  admin only exists in admin-server's own `profiles` table, never here.
- Only `users`/`enquiries`/`program_plans` carry `company_id` directly; every other tenant-owned
  table (`recipes`, `plans`, `calls`, `messages`, ...) is scoped transitively through its owning
  user's `company_id` — same convention already used for child tables like `plan_meals`.
- Pre-multi-tenancy data (and local dev/seed data) lives under one real, ZenX-managed "Legacy
  Practice" company (`LEGACY_COMPANY_ID`) rather than an unscoped NULL — see `db/migrate.js`'s
  `backfillLegacyCompany` and `docs/worklog/2026-08-27.md`.
- An org `admin` creating a sub-user (`user.controller.js#createUser`) always stamps
  `companyId: req.user.companyId` — never client-supplied — so a company can only ever grow its
  own roster, matching "Wellness admins manage their own users."

## Request flow (server)

`routes/*.routes.js` → `middleware/validate.js` (zod) → `middleware/authenticate.js` /
`authorize.js` → `controllers/*.controller.js` (wrapped in `middleware/asyncHandler.js`) →
`models/*.js` (hand-written SQL over the `mysql2` pool in `db/pool.js`) →
`middleware/errorHandler.js` formats any thrown `utils/ApiError.js`.

`models/*.js` are plain data-access modules, not an ORM: each function runs its own
parameterized SQL and returns camelCase JS objects. `utils/serialize.js#toClientShape` renames a
row's `id` to `_id` (and strips internal-only fields like `passwordHash`) immediately before a
controller calls `res.json(...)` — this is the one place the pre-migration Mongoose-style `_id`
JSON contract is reconstructed, done deliberately so the client needed zero changes when the
database moved off MongoDB. See `server/src/db/schema.sql` for the relational schema.

## Client data flow

`components/` never call the API directly. `hooks/` (React Query) call `api/*.api.js`, which call
the shared `axiosClient`. Screens built before their endpoint exists use `mocks/` fixtures with a
`TODO(api):` comment (CLAUDE.md rule 5), never inline fake arrays.

## Folder structure

See `CLAUDE.md` §1 and the approved plan for the full `client/`/`server/` layout.

## Not yet implemented

The marketing site itself (the ported legacy homepage beyond the scaffold placeholder), the
dietitian-side Overview dashboard, admin usage of the weekly plan builder, and file storage
beyond local disk — see `docs/PROGRESS.md` for the full current-status summary.

### Durable report originals (2026-12-16)
Report metadata remains in reports. New validated PDF/PNG/JPEG/WebP bytes are stored separately in report_files (MEDIUMBLOB, cascading report foreign key), within the metadata transaction. Lists never select binary content; authorized file requests read the original only after company/ownership checks. Legacy disk reads remain compatible. PDF previews use a locally bundled PDF.js worker and canvas pages, avoiding sandboxed native PDF plugins; no PDF scripting layer is enabled. Client builds now require Node >=22.13 for the patched PDF.js dependency.

### Portal navigation loading (2026-12-17)
The router and navigation links share lazy module loaders in routes/portalPageModules.js. Pointer/focus/touch intent loads the destination code only, without API data or authorization changes. cachedModuleLoader deduplicates pending/resolved imports and resets rejected promises. Prefetch is skipped for save-data and 2G connections. PortalLayout provides an inner Suspense boundary so page chunk loading does not replace the sidebar/header with the app-wide spinner.

### Shared portal visual consistency (2026-12-17)
main.jsx loads portal-theme.css last for consistent portal heading typography, card radii, controls and modal primitives across admin/dietitian/client roles. Layouts remain screen-specific. CreationSection and creation-footer are reused by remaining enquiry, appointment, availability, assignment and account-preferences forms. See docs/THEME.md for coverage and conventions.

### Meal planner reliability (2026-12-18)
Meal categories are independent from the editor-only foodSource flag. toApiMeal sends only the active recipe or customTitle using the existing mutually exclusive API fields, including for named custom slots. Autosave acknowledges only the submitted snapshot and reconciles returned completion/swap flags without erasing later edits. Published edits resolve changed requested meals through the existing swap notification endpoint. Additional distinct foods use separate times; duplicate foods within the same date/category are rejected. Add/drop actions consistently offer date/time confirmation, with requested swap targets prioritized over surrounding add targets. Pointer drags require a pointer hit rather than falling back to adjacent rectangles. The planner and saved-plan reassignment show the selected client's membership from the existing scoped client record.

Enquiry list/count queries accept validated inclusive calendar-date bounds before pagination. Billing history applies payment-date bounds before its 500 row cap; separate grouped collection totals cover all matching non-voided receipts. Billing client balance rows use due-date bounds and remain current balances, not historical reconstructions. Company and dietitian assignment scopes are unchanged.
### Weekly planner workspace (2026-12-18)

`PlanPage` hosts `WeeklyPlannerWorkspace`: Planner, Saved plans and Client plans are URL-backed tabs. The editor stays mounted for ordinary tab changes; published editing requires save/cancel before browsing another plan. Existing `/app/saved-plans` links redirect to `/app/plan?tab=saved`. The summary-only `GET /plans/overview` supplies membership, latest weight and weekly assignment metadata without loading meal recipes or issuing a request per client. Existing plan mutations invalidate its React Query key. Scope remains company-wide for admin, assigned clients and authored plans for dietitians. Drag collision detection uses dnd-kit's collision descriptors (not an internal map), and droppable measurement remains enabled while dragging.
### Independent saved diets and publishing (2026-12-18)

`plan_templates` stores reusable meal and activity schedules independently of client-assigned `plans`. The template API retains legacy reusable assignments as read-compatible library entries; snapshots are captured once when saved and before replacing an unsnapshotted reusable source. A template's optimistic integer version protects concurrent edits. `SavedWeeklyPlansScreen` selects a client or template edit session; local drafts write only on Save weekly plan or Publish diet. Atomic client publication locks the client/overlapping plan, checks the reviewed plan ID, monotonic content revision and meal completion/swap snapshot, then writes the published plan, meals and linked activity assignments together. Each successful explicit publication queues revision-specific client notifications. Template saves never publish, notify or modify existing assigned client diets. Deployment requires the additive table and activity columns through the normal migration.
### Saved-plan calendar reuse (2026-12-18)

`SavedDietCalendar` wraps `WellnessPlanner` in its own dnd-kit context and maintains local food assignments through `useSavedDietCalendar`. Local movement drafts use `useSavedActivityDraft`; the optional shared planner `activityDraft` adapter replaces live assignment queries/mutations with local edit/remove callbacks. The ordinary planner keeps its existing immediate activity assignment behavior. Both libraries, Movement slots, multi-day target dialogs and responsive layouts are shared. Calendar controls and assignment dialogs sit outside the saved-diet form to avoid implicit publication. The saved library is removed from the visible editor while a calendar is open. New saved plans start without a client or persisted ID and POST to the template endpoint only on explicit save; client schedules use the separate atomic publication endpoint.

Saved activities are positional entries in `plan_templates.activities_json` with captured catalog metadata for display. Publication validates current shared/company catalog references and writes snapshots to `wellness_activity_assignments` with nullable `plan_id` provenance. Republishing replaces only activities linked to that plan; independent assignments survive; compatible activity/date/time/target/sets duplicates are reused without changing the existing row, while prescription differences roll back publication. Completion/feedback or removal of a linked activity locks client/plan/assignment rows and increments the plan revision, preventing a stale preview from overwriting client updates. Activity permissions are checked separately; omitted activity payloads preserve existing entries. Deleting a plan cascades linked activities and requires activity management permission. Ordinary plan PATCH cannot change the client/date range of a linked activity plan; the saved-plan publish path handles date remapping.

### Client meal state reconciliation (2026-12-18)

Saved-plan publication and ordinary meal replacement use the same server reconciliation helper under client/plan/meal row locks. Client completion, pending requests and resolution history follow unchanged food on its actual calendar date/category, independent of harmless time formatting, retiming, notes and array ordering. Changed requested food becomes resolved only when published. Ambiguous or removed pending requests reject the write instead of losing client intent. Plan revisions advance when clients update meal state, protecting saved previews from concurrent actions.

`plan_meals.swap_resolved_at` stores server-owned resolution history. Template copies strip this history; the staff editor acknowledges returned client state after publication, and client cards show swap badges separately from Eaten/Planned. Transaction-produced resolution events drive the existing notification channels with revision-aware deduplication; no fulfilment event is generated for unchanged food or for a repeated publication.

### Isolated swap review action (2026-12-18)

Pending published meals and dashboard Review links use MealSwapReviewDialog with local form state instead of the general ScheduleRow editor. useMealSwapReview freezes the reviewed meal index/revision and submits only food/portion/note fields to a staff-only POST endpoint. The server builds the rest of the client plan from current stored data and checks the revision while locked, so another draft meal cannot be saved by a single swap action. Existing reusable templates stay immutable; only unsnapshotted legacy sources require an original-content capture before the client edit.

The shared recipe dropdown now always mounts Radix SelectValue and uses bounded popper placement. Previously a selected recipe rendered a custom span without the value node required for item-aligned positioning, leaving replacement options unpositioned/offscreen.

### Compact client plan roster (2026-12-18)

ClientPlansTab keeps the scoped summary query and filters the loaded roster by existing name/membership/any-plan search and inclusive weekly overlap. Optional assignment-state filters include draft and published schedules, with counts computed before paging. Only 12 clients render per page; filter edits reset the page, and the derived page clamps when results shrink. The card grid adapts to its container with a 300px preferred minimum and no horizontal overflow on narrow screens. Membership/weight summaries stay visible; extra plans and date details expand on demand. Domain calculations, route identities and edit/publish permissions remain unchanged. Pagination reduces rendered content, not the summary API payload.

### Client-card saved assignment entry (2026-12-18)

ClientPlansTab shares one cached saved-template query across all rendered ClientSavedPlanPicker controls. Selecting and assigning opens ClientSavedPlanAssignment, which reuses SavedDietEditor in assignment mode with the selected client and validated week/today start date. Local drafts remain independent from their source templates. The workspace combines client-assignment and saved-library dirty/busy state through one route blocker, with local Back/discard handling and tab locking. Explicit Publish uses the existing atomic assignment endpoint and query invalidation; the roster focuses the published client's week when returning. No per-card API calls or new server contract are introduced.

### Membership defaults and enrollment pricing (2026-12-18)

`program_plans` stores nullable `amount` (INR major units) and `duration` (the existing supported month terms). Additive idempotent migrations leave legacy defaults null. The management dialog edits these defaults and cards summarize them. `useMembershipSelection` copies them into editable client-creation or enquiry-conversion fields only when the membership selection changes; query refreshes do not overwrite client-specific edits. Existing billing pricing validation derives the final fee after discount.

`membershipEnrollment` resolves omitted duration and billing defaults at new-account creation inside the existing transaction. An explicit duration or billing setup wins; explicit `billing: null` opts out. Automatic fee setup requires current `payments.manage` permission, and plan lookups remain company scoped. `createBillingSetup` keeps permission checks, receipt limits and atomic billing/audit writes. Editing membership defaults never updates existing enrollment terms or fees; already converted enquiries are not repriced on reactivation. Client/payment/overview queries refresh after creation or conversion.

### Full client setup during enquiry conversion (2026-12-18)

`EnquiryConvertedDialog` uses the Add client creation layout with separate account, billing, care and schedule sections. `useEnquiryConversion` initializes editable contact values from the selected enquiry once per open/lead ID, preserving changes across query refreshes. Shared membership selection and payment setup keep the same pricing and permission behavior. A hidden email/phone remains absent from the outgoing client block unless staff explicitly supply a replacement; the server reuses its original value without exposing it.

The conversion API accepts a strict optional `client` contact block using existing user-field validation. The transaction locks and re-reads the enquiry before creating an account, applies edited contact details only to the new client and carries existing calls/history/referrals over atomically. Full-form replays or concurrent initial conversions return a specific conflict rather than changing the already-created client's membership or billing. The selected normalized email is checked for duplication, including SQL unique-key races. Existing status-only reactivation stays separate from new-client editing.

### Staff rewards permission parity (2026-12-18)

Admin and dietitian roles use the same ReferralsPage and ReferralSettings component. `referrals.view` exposes programme settings as read-only with scoped balances/history; `referrals.manage` enables editing and saving for either staff role. Shared definitions group the two existing capabilities under Referrals & rewards in Team permissions, retain dietitian defaults off and preserve payment-management dependencies. No existing user receives an automatic grant.

The settings endpoint rechecks the current locked staff actor, company identity and management permission before writing that clinic's settings, recording the actual updating user. Referral/credit/balance queries and legacy credit adjustments retain dietitian-assignment and company boundaries. Existing permission updates invalidate selected staff sessions, and revocation is enforced on subsequent API calls. The client invitation/self-rewards experience is unchanged.
