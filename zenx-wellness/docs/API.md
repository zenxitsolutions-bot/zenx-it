# API reference

Base URL: `http://localhost:4000/api` (`VITE_API_URL` in `client/.env`).

Auth column: **Public** / **Auth** (any logged-in role) / role names = only those roles. "Own"
means the controller filters to resources owned by / assigned to the caller.

## Auth — `server/src/routes/auth.routes.js`

**ZenX main-admin handoff (2026-09-24):** `POST /auth/handoff` accepts `{token, companySlug?}`
and returns `{accessToken, user}` plus a refresh cookie. The token must be a valid, short-lived,
single-use ZenX-signed JWT. Ownership additionally requires `iss: 'zenx-admin'`,
`aud: 'zenx-dietitian'`, `role: 'wellness_admin'`, and `main_admin_user_id === sub`, with the
exact source company ID and an active, linked local admin. Successful initialization returns
`user.isMainAdmin: true` and all 29 effective permissions. It never replaces an existing owner.
Ownership, its audit and the one-use session are atomic; failed/replayed redemption emits no cookie.
Legacy tokens without ownership proof still permit ordinary SSO; explicit wrong issuer/audience
is rejected. Body-supplied owner flags, local admin role and email alone never establish ownership;
email linking cannot replace a different ZenX identity or use a reused slug to take over an old account.
The ZenX issuer records new owners at provisioning and recognizes a sole unambiguous active legacy
Wellness admin on trusted login/handoff. Multiple candidate admins require operator selection.
Deploy both APIs and migrate the admin `companies.main_admin_user_id` column before activation;
see `../PERMISSIONS.md` for rollout and manual fallback.

Self-registration does not exist — there is no public account-creation endpoint. Every account is
created by an admin (`POST /users`, below).

| Method | Path | Auth | Payload → Response |
|---|---|---|---|
| POST | `/auth/login` | Public | `{email, password}` → `{accessToken, user}` + refresh cookie |
| POST | `/auth/forgot-password` | Public, rate-limited (5 / 15 min / IP) | `{email}` → `{message}` — always the same generic response whether or not the email is registered; if it is, emails a reset link via Resend (`server/src/utils/email.js`) |
| POST | `/auth/reset-password` | Public | `{token, password}` → `204` — validates the emailed token (hashed, unused, unexpired), sets the new password, invalidates the token, and bumps `refreshTokenVersion` (any existing session is logged out). Does **not** touch `mustChangePassword` — a still-set forced-change flag is enforced separately on the caller's next request |
| POST | `/auth/refresh` | Public (cookie) | — → `{accessToken}` |
| POST | `/auth/logout` | Auth | — → clears refresh cookie |
| GET | `/auth/me` | Auth | — → `{user}` |
| POST | `/auth/change-password` | Auth (incl. a caller whose `mustChangePassword` is still `true` — the one exception to the block below) | `{currentPassword, newPassword}` → `{accessToken, user}` + refresh cookie — verifies `currentPassword`, sets `newPassword`, clears `mustChangePassword`, reissues tokens |

Every route below except the ones above requires `mustChangePassword: false` on the caller —
`403` otherwise (`blockIfMustChangePassword` middleware, mounted right after `authenticate` on
every other router). The `user` object returned by `/auth/login`, `/auth/me`, and the `/users`
routes now includes `mustChangePassword`.

**Account status (added 2026-08-23, `docs/specs/2026-round2-fixes.md` item 2):** `users.accountStatus`
is one of `active`/`inactive`/`suspended` (default `active`). `suspended` is enforced in two places
so it can never be bypassed by an already-issued token: `POST /auth/login` rejects it with `403`
before issuing any token, and the `authenticate` middleware rejects it with `403` on every
subsequent request from a caller who was already logged in when they got suspended — the very next
request they make fails, not just their next login. `inactive` has no login effect at all; it's a
soft flag with no enforced behavior beyond what's visible in the admin UI.

## Users — `user.routes.js`

| Method | Path | Auth | Payload → Response |
|---|---|---|---|
| GET | `/users` | admin, dietitian, client | `?role=&assignedDietitian=` → `[user]` — dietitian is forced to own clients; client is forced to `role=dietitian` (directory browse only, ignores other filters) |
| GET | `/users/:id` | admin, dietitian(own), self | → `{user}` |
| PATCH | `/users/me` | Auth | `{name?, phone?, assignedDietitian?, timezone?}` → `{user}` — `assignedDietitian` settable only by clients, and only to a real `role:dietitian` id (`400` otherwise); `timezone` must be a real IANA zone name (validated via `Intl.DateTimeFormat`, `400` otherwise) |
| PATCH | `/users/:id` | admin, dietitian(own client, restricted) | admin: `{role?, email?, phone?, address?, qualifications?, accountStatus?, assignedDietitian?, programPlan?, planDuration?, ...}` → `{user}`; dietitian: same endpoint, but caller must be the `assignedDietitian` of a `role:client` target (`403` otherwise) and the payload is allowlisted to exactly `{email?, phone?}` (`403` on any other key, even ones the caller could set on themselves via `/users/me`) — see the Clients note below | `email` (either caller) is checked for uniqueness against every other account (`409` with the same shape as `POST /users`'s conflict); `assignedDietitian` validated against a real `role:dietitian` id; `programPlan`/`planDuration` only applied when `role:client` (cleared if the patch changes role away from client) |
| POST | `/users` | admin | `{name, email, password, role, phone?, address?, qualifications?, assignedDietitian?, programPlan?, planDuration?}` → `{user}` — `phone`/`address` are **required** when `role:'dietitian'` (`400` with a field-level message otherwise; optional and format-validated only when present for `role:'client'`/`'admin'`); `qualifications` only meaningful for `role:'dietitian'`; `assignedDietitian`/`programPlan`/`planDuration` only applied when `role:client`; `assignedDietitian` validated against a real `role:dietitian` id; `email` uniqueness enforced (`409` on a duplicate, same check `PATCH` uses); `mustChangePassword` is always set `true` (forces a change on the new account's first login); `role:'client'` also queues a `client-welcome` email (2026-08-23, see below) |

**Client-account-created email (added 2026-08-23)**: queued (never for `role:'dietitian'`/`'admin'`)
from both places a client account gets created — here, and `enquiry.controller.js`'s Converted
transition (see the Enquiries section above) — via the shared
`server/src/services/accountNotifications.js#notifyClientAccountCreated`. Contains the temp
password (the plaintext only ever exists transiently in the creating request — a `passwordHash` is
all that's ever stored, so this is the only place it can be captured for the email), the assigned
`programPlan`'s name and a computed "duration (start – end)" string (start = the account's own
`createdAt`; there's no explicit enrollment-start-date column in the schema, so this is a judgment
call, not a stored fact — see the function's own comment), and a plain login URL
(`CLIENT_ORIGIN/login`). **Integrates with the forced-password-change flow with no extra code**:
`client/src/routes/ProtectedRoute.jsx` already force-redirects any `mustChangePassword` account to
`/change-password` regardless of which URL they land on post-login, so the email doesn't need to
link anywhere special.

Every `user` object now includes `programPlan` (`null`, or `{_id, name}` populated via a join when
set — see Program Plans below) and `planDuration` (a free string from a fixed client-side list —
`1 month`/`3 months`/`6 months`/`12 months` — not itself a validated enum server-side beyond that
list). Both are only meaningful for `role: 'client'`.

`timezone` (added 2026-08-23, fixing the availability timezone bug — see the Availability section
below) is an IANA zone name (e.g. `"Asia/Kolkata"`), defaulting to `"UTC"` for every account until a
dietitian explicitly sets their own via `PATCH /users/me`. Only meaningful for `role: 'dietitian'`.

**Added 2026-08-23 (`docs/specs/2026-round2-fixes.md` items 2/3) — `address`, `qualifications`,
`accountStatus`:** `address` (free text, ≤255 chars) and `qualifications` (free text, ≤2000 chars,
e.g. "Registered Dietitian, MS in Clinical Nutrition") are both nullable on every role but only
*required* (and only shown as a field) for `role:'dietitian'`. `accountStatus` is
`'active'`/`'inactive'`/`'suspended'` (default `'active'`) — see the Auth section above for its
login-blocking effect; nothing in the `users`/`calls`/`plans` tables is filtered, hidden, or
reassigned based on it (see the Calls note below for what that means for a suspended/inactive
dietitian's existing appointments).

**Editing a client's email/phone (item 3):** both the admin edit dialog and a dietitian editing
their own assigned client go through this same `PATCH /users/:id` — a dietitian is just restricted
to the `{email, phone}` allowlist above. **Email-as-login-identifier**: nothing about changing
`users.email` invalidates an existing session. Both the access and refresh JWTs sign only
`{sub: user.id, ...}` — never the email — and `authenticate` looks the user up by that id on every
request, so a client who's mid-session when their email is changed stays logged in exactly as
before; only the credential they need to present *the next time they log in* changes. No extra
handling was needed beyond the uniqueness check itself (`409` if the new email is already taken by
a different account, surfaced as a field-level error on `email`).

**Deactivating/suspending a dietitian and their upcoming appointments:** nothing does, or ever did,
cascade from `accountStatus` (or any prior status concept — there wasn't one before this change)
into `calls`, `assigned_dietitian_id`, or `plans`. Setting a dietitian to `inactive` or `suspended`
only affects login (see the Auth section); their existing clients stay assigned, their existing
calls/plans are untouched, and nothing about them is hidden from an already-assigned client's own
views. This was a deliberate design choice, not an oversight: it means deactivating a dietitian is
guaranteed not to silently orphan anything, but it also means it does **not** currently stop a
suspended dietitian's calls from showing as normal on a client's Calls tab, and does **not** remove
them from the dietitian-picker a new/unassigned client sees (`GET /users?role=dietitian`, used by
both the client's self-service picker and the admin's Add Client assignment field) — a client could
still pick or already see a suspended dietitian as if nothing had changed. Filtering that picker
was considered and deliberately deferred: the same endpoint is also used to resolve a dietitian's
*name* for an already-assigned client in a few read-only display contexts, so adding
exclusion-by-status would need a new query-param distinction threaded through ~4 call sites rather
than a one-line change — flagging this as a real, open gap rather than solving it silently.

## Program Plans — `programPlan.routes.js`

A named service/program a client can be enrolled in (e.g. "Weight Loss") — entirely separate from
the `plans`/`plan_meals` weekly meal-plan tables below. Automatically visible to every dietitian
(no per-dietitian ownership). Admin can create/edit/activate-deactivate — no delete endpoint.

| Method | Path | Auth | Payload → Response |
|---|---|---|---|
| GET | `/program-plans` | admin, dietitian | `?activeOnly=true` (admin only — dietitian requests are always forced active-only server-side) → `[{_id, name, description, active, amount, duration}]` |
| POST | `/program-plans` | admin | `{name, description?, amount?, duration?}` → `{plan}` (`active` defaults `true`) |
| PATCH | `/program-plans/:id` | admin | `{name?, description?, active?, amount?, duration?}` → `{plan}` |

Membership `amount` is an INR major-unit number, 0–10,000,000 with at most two decimal places; `duration` is `1 month`, `3 months`, `6 months` or `12 months`. Both are nullable and optional for legacy API compatibility. Existing memberships have null defaults until edited; omitted PATCH fields stay unchanged. The management UI requires both when saving a membership.

For new client creation (`POST /users`) and a first enquiry conversion (`PATCH /enquiries/:id`, `status: converted`), omitted `planDuration` adopts the selected membership's duration. When billing is omitted, a configured membership amount also creates an INR, zero-discount bill only if the actor has `payments.manage`. Explicit `billing: null` skips fee setup; a supplied billing setup and duration take precedence over defaults. Both creation paths permit no membership and an explicit null duration; legacy memberships without configured defaults do not invent a duration or fee.

The client-creation and enquiry-conversion forms copy membership defaults on selection, leaving duration, plan amount and discount editable. The resulting final fee is saved in client billing and appears in staff/client Payments. Defaults are copied once: changing a membership later or reactivating an already converted enquiry never reprices existing clients or changes their enrolled duration. Normal client edits and payment adjustments remain explicit, permission-controlled actions.

## Enquiries — `enquiry.routes.js`

| Method | Path | Auth | Payload → Response |
|---|---|---|---|
| POST | `/enquiries` | Public, rate-limited (5 / 15 min / IP) | `{goal, name, email, phone, preferredSlot?, note?}` → `{enquiry}` — queues an `enquiry-acknowledgment` email to the enquiry's own address (2026-08-23) |
| GET | `/enquiries` | admin | `?status=&page=&limit=` → `{enquiries[], total, page, pages}` |
| GET | `/enquiries/:id` | admin | → `{enquiry}` |
| GET | `/enquiries/:id/history` | admin | → `[{status, note, call, createdAt}]` — the full, immutable, append-only timeline (never paginated); `call` is only set on a `follow-up` entry that booked a real call |
| PATCH | `/enquiries/:id` | admin | Body shape depends on `status` (a zod discriminated union — see below) → `{enquiry}`. Every transition appends one `enquiry_history` row; nothing is ever overwritten except the enquiry's own single `note` column, which always reflects the *latest* note |
| DELETE | `/enquiries/:id` | admin | → `204` |

Authorised staff list, detail and update responses include `referrerName: string | null`, taken from the enquiry's recorded referral in the same company. The name appears as “Referred by …” in the enquiry list, grid and detail drawer; enquiries without a valid referral have no attribution label. This uses the existing enquiry access checks and does not require rewards-management access. No referrer contact or reward details are included, and public enquiry submission responses do not expose the name.

**Rewritten 2026-08-23 (`docs/specs/2026-round2-fixes.md` item 1) — account creation moved from
Follow-up to Converted.** Each `enquiry` has `convertedUserId` (`null` until the lead gets a real
client account). `PATCH /enquiries/:id`'s payload by `status`:
- `'new'` — no extra fields.
- `'contacted'` — `{note}` (required — the conversation summary).
- `'closed'` (labelled **"Unsuccessful"** in the UI — no separate enum value) — `{note}` (required — the reason).
- `'follow-up'` — `{dietitian, scheduledAt, note?}`. Books a real call through
  `server/src/services/callService.js#bookCall` — the **same** function `POST /calls` itself calls
  (availability check, transaction, and the booking-email notification to both the dietitian and
  this contact's own email — see the Calls section below). Before 2026-08-23 this called the
  `models/Call.js` insert directly, which silently skipped the booking email for every Follow-up
  call; fixed by routing both entry points through the one shared service. Held directly against
  the **enquiry**, not a client account, since none exists yet — the call's `client` is `null` and
  `enquiry` is set to `{_id, name, phone, email}`; a client account is never created at this step,
  no matter how many times Follow-up is used.
- `'converted'` (labelled **"Successfully Converted / Won"** in the UI) — accepts `{client?, planId?, planDuration?, password?, assignedDietitian?, dietPreference?, allergies?, billing?}`. New accounts require a temporary password; membership and duration are optional like Add client. A selected membership supplies omitted defaults as described in Program Plans.
  Optional `client: {name?, email?, phone?, address?, timezone?}` overrides the new client's details; omitted contact values reuse the locked original enquiry. Phone/address may be explicitly blank to clear them. Email is trimmed/lowercased, validated and checked for uniqueness (`409`, including a concurrent email collision). The nested object rejects role, company and other unknown fields; the created account is always a client in the enquiry's company with `mustChangePassword: true`. The original enquiry contacts stay unchanged.
  Conversion re-reads the enquiry under a transaction row lock, so simultaneous requests with different edited emails create only one linked client. A stale initial conversion or full client-form replay returns `409` with `details.code: ENQUIRY_ALREADY_CONVERTED`; a duplicate client email returns `409` with `details.code: CLIENT_EMAIL_EXISTS` and `field: email`. Legacy reactivation without nested `client` requires client-edit permission and reactivates the linked account without applying new contact/billing details. The form mirrors Add client, including editable contact, membership, fee/discount, care and optional consultation scheduling fields, subject to existing permissions. Redacted original email/phone fields stay hidden: leaving those inputs blank omits them from the payload and reuses the server-held enquiry values.
  In the same transaction: every
  call still holding `enquiry_id = this enquiry` is re-pointed onto the new `client_id` (the same
  row, same history — not a copy), and the enquiry's full `enquiry_history` is copied into a
  `client_notes` entry per row (`[<Status label>] <note>`) so the new client isn't a blank slate.
  **After** the transaction commits (2026-08-23), a `client-welcome` email is queued to the new
  account — see the Users section below for what it contains; never queued from inside the
  transaction itself, so a conversion that ends up rolling back can never have already sent one.

## Plans — `plan.routes.js`

| Method | Path | Auth | Payload → Response |
|---|---|---|---|
| GET | `/plans` | Auth (own) | `?client=&week=` → `[plan]` (meals populate `recipe`) |
| GET | `/plans/:id` | Auth (own) | → `{plan}` |
| GET | `/plans/:id/pdf` | Auth (own) | → PDF of the full week + every meal's recipe (ingredients, method, notes) |
| POST | `/plans` | dietitian(own client only, `403` otherwise — `dietitian` derived from caller), admin(explicit `dietitian`) | `{client, dietitian?, title?, week, weekEnd, meals[]}` → `{plan}` |
| PATCH | `/plans/:id` | dietitian(own plan only, `403` otherwise), admin | `{title?, meals?, published?}` → `{plan}` — a genuine `published` transition (`false`/unset → `true`) queues a `plan-published` email to the client (2026-08-23, see below); a repeat `published: true` on an already-published plan (or any other field changing) does not |
| PATCH | `/plans/:id/meals/:index` | client (own) | `{completed?, swapRequested?}` → `{plan}` — client can mark a meal eaten or flag it for a swap; cannot change what the meal is |
| DELETE | `/plans/:id` | dietitian, admin | → `204` |

Each meal slot: `{day, time, mealType, recipe, customTitle, completed, swapRequested, swapResolvedAt, notes}`. `swapResolvedAt` is a server-owned ISO timestamp or null; write payloads cannot set it.

New diet publication requires `week` to be today or later in the client's effective timezone (valid `detectedTimezone`, then saved `timezone`, then UTC). This applies to `POST /plans` with optional `published: true`, draft publication/re-publication, published client/date changes and saved-plan assignment. The transactional check returns HTTP 400 with `details: { code: 'PLAN_START_IN_PAST', field: 'week', earliestDate, timezone }` before writing or notifying. An already published plan remains editable when its client, start and end dates stay unchanged, preserving ongoing meal and swap updates. Draft storage, reusable-template editing, history and unpublishing remain available. The planner roster includes `timezone` and `detectedTimezone` for client-local defaults and validation; new assignment dates default no earlier than that client's today.

New client swap requests are allowed only before the meal's scheduled date and time in the client's effective timezone (valid `detectedTimezone`, then saved `timezone`, then UTC). At or after that instant the API returns 400 with `Swap requests are only available before the meal's scheduled time`. The server's own calendar date does not determine this cutoff. Missing/invalid meal times and nonexistent local DST times cannot accept new requests. The client disables each expired meal's swap control automatically, including an existing pending request's cancellation control, while keeping the pending request visible for the dietitian. API cancellation and meal completion keep their existing behavior. Requesting again after a resolved swap clears its resolved timestamp. The status request body is unchanged.

`notes` (added 2026-08-22, spec §6) is optional free text on the meal itself — captured in the plan
builder, shown on the client profile's Meal plans tab (last 15 days) alongside date/time/recipe.

**`mealType`/`customTitle` (added 2026-08-23, `docs/specs/2026-round2-fixes.md` item 4):**
`mealType` is free text, not the old fixed 4-value enum — the plan builder's dropdown still offers
exactly Breakfast/Lunch/Snack/Dinner plus a client-only "Custom" option that reveals a free-text
input; whatever's typed there is what's actually saved as `mealType` (whether a saved meal is
"custom" is derived by checking it isn't one of the 4 fixed values, not a separate flag — same
convention `recipes.meal_type`'s own Custom category already uses). `customTitle` is a manually
typed recipe name, used instead of `recipe` when a slot's food isn't from the catalog. `recipe` and
`customTitle` are mutually exclusive — enforced by a DB `CHECK` on `plan_meals`
(`recipe_id IS NULL OR custom_title IS NULL`), not just validated in the request schema — a slot can
reference a catalog recipe, a manually typed one, or neither (still unfilled), but never both.
Every display surface (the client's Meals screen, the client Overview's next-meal card, and the
client profile's last-15-days table) resolves a meal's shown name as
`recipe?.title ?? customTitle ?? "<mealType> — recipe TBD"`.

`week`/`weekEnd` (2026-08-22): Week Start Date and Week End Date, captured once when the weekly diet
is assigned. `weekEnd` must be exactly 6 days after `week` (enforced server-side, `400` otherwise) —
the client auto-computes and locks it in the UI, so a dietitian never picks it independently. Both
are immutable after creation (`updatePlanSchema` has no `week`/`weekEnd` field). Existing rows from
before this change were backfilled with `weekEnd = week + 6 days`.

**"Published" — what it means for the email trigger (added 2026-08-23)**: purely the `published`
column's own `false`→`true` transition, detected in the controller
(`req.body.published === true && !existing.published`) — the same "genuine change, not every
autosave" idiom already used for a call's reschedule/cancellation detection. There's no revision
counter (unlike calls' `icsSequence`): an un-publish-then-republish of the same plan would only
notify once, ever, per plan id — not a supported UI flow today (no "Unpublish" action exists), so
this is a known, low-priority limitation rather than something actively handled. **Note**:
`published` does not currently gate a client's ability to *see* the plan at all — `GET /plans`
returns a plan regardless of its `published` value, so a client can already view a draft today. The
email's "ready to view" framing assumes otherwise; fixing that visibility gap is a separate,
pre-existing issue, out of scope for wiring the email trigger — see Known gaps.

## Recipes — `recipe.routes.js`

**Catalog image compatibility (2026-09-24):** recipe responses, including recipes
nested in diet plans, normalize allowlisted legacy `/images/recipe-catalog/*.png`
paths to the matching `.webp` asset without changing stored database rows. Copies
and meal-specific titles keep their original image mapping. Remote/custom/upload
paths are unchanged. Authenticated `GET /recipes/:id/image` retains its existing
tenant-access checks and redirects known catalog images to the configured
`CLIENT_ORIGIN`; private uploaded images still use the protected file response.
See [image hosting](RECIPE_IMAGE_HOSTING.md) before deploying the new assets.

| Method | Path | Auth | Payload → Response |
|---|---|---|---|
| GET | `/recipes` | dietitian, admin | `?mealType=&search=` → `[recipe]` |
| GET | `/recipes/:id` | dietitian, admin | → `{recipe}` |
| POST | `/recipes` | dietitian, admin | `{title, emoji?, mealType, prepTime, tags?, kcal?, protein?, ingredients, instructions}` → `{recipe}` |
| PATCH | `/recipes/:id` | dietitian, admin | partial fields → `{recipe}` |
| DELETE | `/recipes/:id` | dietitian, admin | → `204` |

`mealType` (labelled **"Category"** in the Create/Edit Recipe form) is free text, not a fixed enum
— the form offers Breakfast/Lunch/Dinner/Snack plus a "Custom" option that reveals a text input;
whatever value results is saved here as-is and appears as its own filter tab in the Recipe
Library (dynamically derived from whatever categories are actually in use, alongside the 4 fixed
ones). This is independent of `plan_meals`' own `mealType` — the weekly plan builder's slot-type
label — which stays the original fixed 4-value enum; a recipe's category has never constrained
which slot it can be dropped into.

## Calls — `call.routes.js`

**Staff calendar booking (2026-12-18):** Admin and dietitian calendars expose booking from a date header, an empty half-hour slot, month-cell space or a mobile date tap, under `calls.manage`. Both use the shared staff booking form. Admin chooses a same-company client and active dietitian (defaulting to the client's assigned dietitian); dietitian selects only assigned clients and the server derives self as host. The clicked instant and date prefill the form. Client/host changes clear stale time selections. These entry points use the existing availability-checked `POST /calls` without `force`; no new API or schema is introduced. Admin's organisation calendar offers booking without dietitian-only block actions.

| Method | Path | Auth | Payload → Response |
|---|---|---|---|
| GET | `/calls` | Auth (own) | `?client=&from=&to=` (`client` further narrows a dietitian/admin's own results) → `[call]` (`dietitian`/`client` populated to `{_id, name}`) |
| GET | `/calls/available-slots` | client, dietitian, admin | `?date=YYYY-MM-DD&dietitian=&excludeCallId=` (client/dietitian: `dietitian` is derived, ignoring the query param; admin: `dietitian` required) → `{slots: [isoString]}` — every bookable 30-minute start on that UTC calendar day, computed live from the dietitian's availability (weekly hours + exceptions + existing calls). Pass `excludeCallId` when rescheduling so the call's own current slot doesn't count against itself. Purely informational — the real booking decision (and its 409) still happens on `POST`/`PATCH` |
| POST | `/calls` | client, dietitian, admin | client: `{scheduledAt, notes?, reminderMinutesBefore?}` (server derives `client`/`dietitian` from the caller's `assignedDietitian`, `400` if none set); dietitian: `{client, scheduledAt, notes?, reminderMinutesBefore?, force?}` (server sets `dietitian` to self); admin: `{client, dietitian, scheduledAt, notes?, reminderMinutesBefore?, force?}` → `{call}`. Validated against the dietitian's availability (see `/availability` below) — `409` on a conflict. `force: true` (dietitian/admin only, ignored for a client) bypasses the check |
| PATCH | `/calls/:id` | dietitian(own), admin, client(own) | client may only send `{scheduledAt?}` (reschedule), `{status: 'cancelled'}` (cancel), or `{reminderMinutesBefore?}` on a still-`scheduled` call — `403`/`400` otherwise; dietitian/admin → `{scheduledAt?, status?, notes?, reminderMinutesBefore?, force?}` → `{call}`. A `scheduledAt` change re-runs the same availability check as `POST` (same `force` rule) — cancelling, completing, or editing notes/reminders doesn't |
| DELETE | `/calls/:id` | dietitian, admin | → `204` |

**Booking/reschedule/cancellation email + calendar invite (added 2026-08-23, both-parties fix
2026-08-23)**: `POST /calls`, a genuine reschedule (`scheduledAt` actually changing), and a
cancellation (`PATCH {status: 'cancelled'}` on a not-already-cancelled call) each queue **two
separate emails — one to the client (or, for a not-yet-converted follow-up, the enquiry's contact),
one to the dietitian — never one email addressed or CC'd to both.** Each side has its own template
(`call-scheduled`/`call-rescheduled`/`call-cancelled` for the client; the same names with a
`-dietitian` suffix for the dietitian — see `server/src/services/callNotifications.js`), both
carrying the same `.ics` calendar attachment via `server/src/emails/ics.js`. The UID is
deterministic (`call-<callId>@nourishly.app`) and **stable for the appointment's entire life** — a
reschedule and a cancellation reuse it with `calls.ics_sequence` incremented, so a calendar client
updates or removes the one event it already imported instead of creating a second one. Booking/
reschedule send `METHOD:REQUEST`; cancellation sends `METHOD:CANCEL` + `STATUS:CANCELLED`. The
reschedule email also carries `previous_meeting_time` (the slot being moved *from*).

**Fires from the service layer, not the controller (2026-08-23)** — the actual bug this fixed:
`server/src/services/callService.js#bookCall`/`#applyCallUpdate` do the availability check,
transaction, `.ics` sequence bump, and notification; both `call.controller.js` (`POST`/`PATCH
/calls`) **and** `enquiry.controller.js`'s Follow-up transition call the *same* `bookCall(...)`.
Before this, Follow-up called the model directly and silently skipped the booking email entirely —
found while reading the trigger table against the actual code, not hypothesized. All sends go
through the same non-blocking path as every other email (see "Email notifications" below) — a
lookup failure, a template bug, or the mail provider being down can never fail the
booking/reschedule/cancel request itself, and one recipient's send failing never suppresses the
other's. The email's "meeting link" and the `.ics` `URL` both point back into the app
(`CLIENT_ORIGIN/app/calls`) — there is no real video-call/meeting-link feature in this app, so no
link is fabricated; the displayed meeting time is shown in the dietitian's own timezone (the only
IANA zone this app tracks — clients have none) for *both* recipients, explicitly labelled. Not
verified against a live database or a real calendar client this session — see
`docs/worklog/2026-08-23.md` Sessions 8–9.

Each call: `{client, enquiry, dietitian, scheduledAt, status, notes, reminderMinutesBefore,
icsSequence, consultationScheduleId, originalScheduledAt, rescheduledAt}`. `consultationScheduleId`
(added 2026-08-24, see the Consultation Schedule section below) is set only for a call generated
by a consultation schedule — `null` for every ad-hoc, manually booked one; `GET /calls` accepts it
as an optional filter, alongside a new optional `status` filter. **Exactly one of `client`/`enquiry` is ever set** (added
2026-08-23, `docs/specs/2026-round2-fixes.md` item 1) — `client` is `null` and `enquiry` populated
to `{_id, name, phone, email}` for a Follow-up call booked before the lead has a real account; the
reverse once converted. Only the enquiry pipeline (`PATCH /enquiries/:id` with `status:
'follow-up'`) ever creates an enquiry-linked call — the generic `POST /calls` here always requires
a real `client`, never an `enquiry`. The last two of the fields above (added 2026-08-22, spec §6)
are server-set, never client-supplied: a
reschedule updates the same row's `scheduledAt` in place rather than creating a new record, so
without them there'd be no trace a call was ever moved. `PATCH /calls/:id` stamps `rescheduledAt`
to "now" and, the first time only, copies the call's prior `scheduledAt` into
`originalScheduledAt`, whenever the new `scheduledAt` genuinely differs from the current one. The
client profile's Calls tab uses `rescheduledAt != null` to show a "Rescheduled" badge alongside
whichever of Upcoming/Previous/Completed/Cancelled the call currently falls into. `reminderMinutesBefore` (minutes,
or `null` for no reminder) drives an in-app pop-up reminder — see
`client/src/hooks/useCallReminders.js`, which polls the caller's own calls client-side and fires a
Sonner toast once per call when "now" enters its reminder window. No push notifications, no real
telephony integration — see "Known gaps" below. `useCalls()` (the main calls-list query) also polls
every 20s so a booking/reschedule by one party becomes visible to the other without a manual reload.

The recurring "Repeat call" auto-scheduling feature (`frequency`/`recurrenceParentId` columns,
`server/src/jobs/callScheduler.js`) was removed completely on 2026-08-22 — every call is one-off.
Booking now goes through a slot picker (`GET /calls/available-slots`) instead of a free-form
date/time input, so a doomed time can no longer be submitted in the first place. **Recurrence
returned 2026-08-24 in a deliberately different shape** — see the Consultation Schedule section
below for why (the old feature generated occurrences blind and lazily; the new one generates an
explicit, bounded, availability-checked batch instead).

**`server/src/services/callService.js` (added 2026-08-23, extended 2026-08-24)** is now the *only*
place a call is booked/rescheduled/cancelled — `bookCall`/`applyCallUpdate` — called by both
`call.controller.js` and `enquiry.controller.js`'s Follow-up transition (and, as of 2026-08-24,
`consultationScheduleService.js`'s occurrence generation/cancellation). `bookCall` accepts an
optional `consultationScheduleId`, threaded through to tag the created call.

**Availability validation (added 2026-08-22)**: `POST /calls` and `PATCH /calls/:id` (on a
`scheduledAt` change) run a fixed-30-minute-slot check — `server/src/services/availability.js`
(pure conflict logic) + `server/src/services/availabilityGuard.js` (fetches the dietitian's real
rows and takes a concurrency-safe row lock) — against, in order: any `kind: 'closed'` exception
covering the slot (`409`, "blocked"), the weekly template or a covering `kind: 'open'` exception
(`409`, "outside working hours" — skipped entirely if the dietitian has never configured any
weekly-hours rows, so this never silently locks out an existing dietitian), and any other
still-`scheduled` call for that dietitian overlapping the slot (`409`, "overlap" — back-to-back
appointments, where one ends exactly when the next starts, are allowed). The concurrent-booking
race (two requests for the same/overlapping slot at once) is closed with a real `SELECT ... FOR
UPDATE` range lock inside a transaction, not just an application-level check — see the comment in
`availabilityGuard.js` for the InnoDB locking details.

## Consultation Schedule — `consultationSchedule.routes.js` (added 2026-08-24)

A recurring "consultation schedule" per client — frequency, preferred day/time, start date, an
active/paused flag — stored as its own record (`consultation_schedules`, one row per client, NOT
loose fields on `users`) rather than the removed "Repeat Call" columns' approach. **One endpoint
pair, shared by the Admin Dashboard and the Dietitian Portal alike** — role checks
(`assertDietitianOwnsClient`, the same rule `plan.controller.js` already uses) happen inside the
controller, not via two separate route files or two separate frontend implementations. The
dietitian is deliberately **never stored on the schedule** — always read live from the client's
current `assignedDietitian`, so reassigning a client to a different dietitian is picked up
automatically rather than needing the schedule edited too.

| Method | Path | Auth | Payload → Response |
|---|---|---|---|
| GET | `/consultation-schedule?client=` | admin, dietitian(own client) | → `{schedule, gaps[]}` — `schedule` is `null` if none exists yet |
| PUT | `/consultation-schedule` | admin, dietitian(own client) | `{client, frequencyDays, preferredWeekday, preferredTime, startDate, active, regenerateFutureCalls?}` → `{schedule, dietitianAssigned, warning, generated[], gaps[], cancelled[]}` |

`frequencyDays` collapses the UI's "Every 7 days / Every 14 days / Custom N days" into one integer
(1–90) — there's no separate "which preset" column. `preferredWeekday` is `0`=Sunday..`6`=Saturday,
the same convention `dietitian_weekly_hours.weekday` already uses. `preferredTime` is wall-clock in
the dietitian's own timezone (same convention as `dietitian_weekly_hours.start_time`/`end_time`),
not a raw UTC time. `active: false` is the paused flag.

**No dietitian assigned yet**: saving is still allowed (`dietitianAssigned: false` in the
response) — the config stores, but nothing is validated or generated until a dietitian exists. The
common enquiry-conversion path never assigns one at creation time, so this is a real, expected
state, not an edge case.

**The working-hours warning** (`warning`, a string or `null`) is a **soft** check, computed at save
time by reusing `server/src/services/availability.js#checkAvailability` directly against a
synthetic "next occurrence of this weekday/time" instant, with no exceptions/existing calls passed
in — the only possible non-ok reason left is `outside_hours`, which becomes this warning. It never
blocks the save; the **real**, per-occurrence hard check is `assertSlotAvailable` inside `bookCall`
when an occurrence actually gets generated (which can still reject an individual date for a reason
the general warning can't see, e.g. a specific-date exception or an overlap — see `skipped` below).

**Generation: a rolling 60-day window, kept topped up by a recurring job (added 2026-08-24) — the
direct opposite of how "Repeat Call" actually failed.** "Repeat Call"
(`docs/worklog/2026-08-22.md`) generated occurrences *lazily*, one at a time, only after the
previous one's time had already passed, with **zero availability checking** (it predates the whole
working-hours system) — there was never a real, inspectable list of "upcoming calls from this
schedule." This feature's whole point is that there now is one
(`calls.consultation_schedule_id`), and generation is the opposite of lazy/blind:
`server/src/services/consultationScheduleService.js#generateForSchedule` computes every occurrence
instant from the schedule's pattern out to `now + 60 days` (`ROLLING_WINDOW_DAYS`), and for each one
not already accounted for, books it through the real, availability-checked
`callService.js#bookCall` — never a blind insert. A real scheduling conflict (blocked date, outside
hours, overlap) is recorded as a **gap** (`consultation_schedule_gaps`, a durable row — see below)
rather than aborting the rest of the run; a non-scheduling error is not swallowed as a gap, it
propagates.

**Idempotent by construction, using an existing column — no run-tracking table needed.** An
occurrence's identity is `COALESCE(calls.original_scheduled_at, calls.scheduled_at)` — the *first*
instant that row was ever scheduled for, which `original_scheduled_at` already preserves across any
later reschedule. Before generating instant `D`, the generator checks whether any call for this
schedule (**any** status — scheduled, rescheduled away, cancelled, completed) already claims `D`,
or a gap already does. Either way, `D` is skipped — already handled. This is what makes rerunning
the job safe (no duplicates, ever), and what makes an individual reschedule or cancellation via the
normal `PATCH /calls/:id` permanent: that call keeps `consultation_schedule_id` set, so its instant
stays claimed forever and the next run never re-fills it. **`regenerateFutureCalls` is the one
deliberate exception**: cancelling for a regenerate also *detaches* each call
(`consultation_schedule_id → NULL`) — otherwise a regenerate that lands back on a date the old
pattern also used (e.g. switching 7-day → 14-day, which shares every other date) would find that
date still "claimed" by the now-cancelled row and silently fail to refill it. `updateCallSchema` has
no `consultationScheduleId` field at all, so this detachment is only ever reachable from the
regenerate path, never from an ordinary call edit.

**Notification batching**: a run producing more than one new call (the initial window fill, or
right after a regenerate) sends **one** summary email (`consultation-schedule-generated`/
`-dietitian`) instead of a burst — the dietitian's copy also names the new gap count, if any. A run
producing exactly **one** new call (the normal steady-state top-up as the window rolls forward) gets
the ordinary `call-scheduled` email as if it had been booked directly — indistinguishable from any
other single booking.

**The job**: `server/src/services/consultationScheduleJob.js#startConsultationScheduleJob`, an
in-process `setInterval` (no new dependency — the same pattern as the email queue worker,
`server/src/emails/worker.js`), default every 24h (`CONSULTATION_SCHEDULE_JOB_INTERVAL_MS`), plus
one run immediately at server startup. It iterates every `active` schedule, resolves the client's
*current* `assignedDietitian` (skips if none), and calls `generateForSchedule` — one schedule's
failure is caught and logged, never aborting the rest of the run.

**Occurrence math**: the first occurrence anchors to the next date ≥ `startDate` that falls on
`preferredWeekday`; every occurrence after that is simply `+ frequencyDays` from the previous one —
**not** re-anchored to `preferredWeekday` each time. For 7/14-day frequencies (multiples of 7) this
keeps every occurrence on the same weekday forever. A custom, non-multiple-of-7 frequency will
drift across weekdays over time — the mathematically honest result of "every N days" when N isn't a
week-multiple, not masked by silently re-snapping to the weekday. Verified directly (not just
reasoned about): a 10-day frequency over a 60-day window correctly cycles through every weekday.

**Editing and `regenerateFutureCalls`**: a save with `regenerateFutureCalls: true` — or the
schedule's very first save — cancels+detaches every still-`scheduled`, still-future call this
schedule already produced (via the real `applyCallUpdate` cancellation path, so a real cancellation
email/`.ics` fires for each) and immediately refills the rolling window from the new pattern, unless
the schedule is paused (`active: false`), which cancels but generates nothing. **Without** that
flag, an edit changes only the stored config — already-booked future calls are left completely
alone. The client is expected to show the currently-affected calls
(`GET /calls?client=&consultationScheduleId=&status=scheduled`) and ask before setting the flag,
rather than deciding silently — see `client/src/components/portal/shared/ConsultationScheduleTab.jsx`.

**`consultation_schedule_gaps` (new table)**: `{id, consultationSchedule, occurrenceAt, reason,
createdAt}` — one durable row per occurrence a generation run couldn't place. Read via the `gaps`
array in `GET /consultation-schedule`'s response (joined by schedule, not a separate endpoint).
This — together with the "Upcoming series" list — is the "admin view of a client's upcoming
generated series and any occurrences that couldn't be placed," rendered by
`ConsultationScheduleSeriesLists.jsx` inside the same shared Settings tab.

**One shared component, two entry points into it**: `client/src/components/portal/shared/
ConsultationScheduleTab.jsx` is rendered as a new "Settings" tab on `ClientProfileScreen.jsx` —
already the one shared client-detail screen both the Admin Dashboard and the Dietitian Portal land
on (no second screen needed). The same underlying fields
(`ConsultationScheduleFields.jsx`) are also embedded directly in both client-creation flows
(`UserFormDialog.jsx`'s admin Add User dialog, and `EnquiryConvertedDialog.jsx`'s Convert flow),
behind a "Set up a consultation schedule now" checkbox, so the very first save can happen at
creation time — a follow-up `PUT` after the account itself is created, non-blocking (the account
exists either way; a schedule-save failure only surfaces its own toast).

## Availability — `availability.routes.js`

Weekly hours now has an admin-on-behalf-of path (added 2026-08-23,
`docs/specs/2026-round2-fixes.md` item 2 — the new Edit Dietitian page's Working hours tab).
Exceptions remain dietitian self-service only, deliberately not extended to admin.

| Method | Path | Auth | Payload → Response |
|---|---|---|---|
| GET | `/availability/weekly-hours` | dietitian, admin | dietitian: → the caller's own template; admin: `?dietitian=<id>` (required, `400` if missing or not a real `role:dietitian` id) → that dietitian's template — `[{weekday, startTime, endTime}]`, one row per open weekday (0=Sunday..6=Saturday); no rows at all means "never configured," not "closed every day" (see the Calls note above) |
| PUT | `/availability/weekly-hours` | dietitian, admin | dietitian: `{days: [{weekday, startTime, endTime}]}`; admin: `{dietitian, days: [...]}` (whole-template replace — delete all + reinsert, max 7 rows, no duplicate weekday, `endTime > startTime`) → `[{weekday, startTime, endTime}]` |
| GET | `/availability/exceptions` | dietitian | `?from=&to=` → `[{startAt, endAt, kind, note}]` — `kind` is `'closed'` (blocks a date, a time within a day, or a multi-day holiday/personal period — all the same shape at different spans) or `'open'` (grants hours outside/instead of the weekly template, e.g. an extra Saturday) |
| POST | `/availability/exceptions` | dietitian | `{startAt, endAt, kind, note?}` (`endAt > startAt`) → `{exception}` |
| DELETE | `/availability/exceptions/:id` | dietitian | → `204` — no update endpoint; the client deletes and recreates a row instead of editing one in place |

The admin path reads/writes through the exact same `dietitian_weekly_hours` table and the same
model functions (`listWeeklyHours`/`replaceWeeklyHours`) the dietitian's own self-service form and
the booking engine's own availability check (`server/src/services/availability.js`) already use —
there is no second copy of this data or logic; the client's `WeeklyHoursForm.jsx` component itself
is reused unmodified for both the dietitian's own Availability screen and the admin's Edit
Dietitian page, just given a different `dietitianId` prop.

**Timezone rule (fixed 2026-08-23 — see `docs/specs/2026-round2-fixes.md` item 7 for the bug):**
`weekly-hours[].startTime`/`endTime` are wall-clock values in the dietitian's own `users.timezone`
(IANA name, e.g. `"Asia/Kolkata"`) — exactly what they typed into the time picker, with no UTC
conversion applied at rest. `exceptions[].startAt`/`endAt` and every `calls.scheduled_at` are, and
have always been, real UTC instants (unambiguous — comparing two instants needs no timezone). The
bug was that `checkAvailability` (`server/src/services/availability.js`) compared a candidate
slot's *UTC* hour directly against the raw `startTime`/`endTime` strings, silently treating
dietitian-local wall-clock input as if it were already UTC — a client would see slots shifted by
exactly the dietitian's UTC offset (e.g. a 9-5 schedule appearing as ~4:00 AM-11:30 AM for a
dietitian in a UTC-5 zone). Fixed by converting exactly once, via `date-fns-tz`'s
`toZonedTime`/`fromZonedTime` (DST-aware — no manual offset arithmetic anywhere), at the one point
that actually needs a timezone: turning a candidate UTC instant into "what wall-clock time/weekday
is this in the dietitian's zone." `GET /calls/available-slots?date=` now means the dietitian's
local calendar date (not a UTC one) — `listAvailableSlots` resolves that date's real UTC start/end
via `fromZonedTime` rather than a fixed `+24h`, so DST-transition days aren't silently truncated.
Every existing dietitian defaults to `timezone: "UTC"` (see the Users section above) — until they
set their real zone, behavior is byte-for-byte identical to before this fix, so introducing the
column never retroactively relocates anyone. Client-side, `SlotPicker.jsx` labels the browser's own
timezone next to the slot grid (`client/src/lib/timezone.js`) — the one display-boundary
conversion (UTC instant → viewer's local time via `toLocaleTimeString`) was already correct before
this fix; only the write-side comparison was wrong.

## Progress — `progress.routes.js`

| Method | Path | Auth | Payload → Response |
|---|---|---|---|
| GET | `/progress` | Auth (own) | `?client=` (dietitian: only their assigned client, `403` otherwise; admin: any) → `[progress]` |
| POST | `/progress` | client | `{date, weight, waist?, hip?, thigh?, upperArm?, energy?, adherence?}` → `{progress}` |
| PATCH | `/progress/:id` | client(own), admin | → `{progress}` |
| DELETE | `/progress/:id` | client(own), admin | → `204` |

`waist`/`hip`/`thigh`/`upperArm` (cm) are all optional per entry, independent of each other and of
`weight` — a client can log any subset. History is append-only in the UI (no edit affordance on
past entries); `PATCH`/`DELETE` exist for admin correction only.

## Client Notes — `clientNote.routes.js` (added 2026-08-22)

Free-standing notes about a client — spec §6 item 6, deliberately separate from `calls.notes`
(tied to one call) and `reports.note` (tied to one report). Every route requires role `dietitian`
or `admin`; a dietitian is scoped to their own assigned clients (`403` otherwise via
`assertDietitianOwnsClient`, same helper `/progress` and `/plans` already use), admin can access
any client's notes.

| Method | Path | Auth | Payload → Response |
|---|---|---|---|
| GET | `/client-notes` | dietitian(own client), admin | `?client=` (required) → `[note]`, newest first |
| POST | `/client-notes` | dietitian(own client), admin | `{client, body}` → `{note}` (`author` set to the caller) |
| PATCH | `/client-notes/:id` | author, admin | `{body}` → `{note}` — `403` for any other dietitian, even one assigned to the client |
| DELETE | `/client-notes/:id` | author, admin | → `204` |

Each note: `{client, author, authorName, body, createdAt, updatedAt}`.

## Messages — `message.routes.js` (added 2026-08-22)

Client <-> assigned dietitian messaging (spec §1.5). Every route requires role `client` or
`dietitian` — **admin is excluded entirely** (`403`), since admin isn't a party to any
conversation. Conversation identity is the `(client, dietitian)` pair itself — there is no
separate conversations resource — and it is always re-derived server-side from the *current*
`assignedDietitian` relationship, never trusted from a request param: a client caller can never
specify who they're messaging (always their own assigned dietitian, `400` if none set), and a
dietitian caller must specify `client`, and can only ever address one they're currently assigned
to (`403` via `assertDietitianOwnsClient` otherwise — the one enforcement point every route below
shares, so there's exactly one place this check can be gotten wrong, not five). If a client is
later reassigned to a different dietitian, the old thread becomes inaccessible to both the old
dietitian (no longer owns the client) and the client (their own lookup now resolves to the new
dietitian) — a conversation is scoped to the relationship, not preserved as a historical record.

| Method | Path | Auth | Payload → Response |
|---|---|---|---|
| GET | `/messages` | client(own), dietitian(own client) | client: none; dietitian: `?client=` (required) → `[message]`, oldest first (chat order) |
| POST | `/messages` | client(own), dietitian(own client) | client: `{body}`; dietitian: `{client, body}` → `{message}`, `201` |
| POST | `/messages/read` | client(own), dietitian(own client) | client: `{}`; dietitian: `{client}` → `204` — marks every message in the conversation not sent by the caller as read; call when a thread is opened |
| GET | `/messages/unread-count` | client, dietitian | → `{count}` — client: unread in their one conversation; dietitian: total across every conversation (see `/conversations` for the per-conversation breakdown) |
| GET | `/messages/conversations` | dietitian only | → `[{client: {_id, name}, lastMessage: {body, sender, createdAt} \| null, unreadCount}]` — one row per currently-assigned client (even with zero messages, so a dietitian can start one), ordered most-recently-active first then alphabetically |

Each message: `{client, dietitian, sender, body, readAt, createdAt}`. `readAt` is a single
timestamp (not per-party) since a 1:1 thread's each message has exactly one possible reader — the
sender never needs to "read" their own message. No edit/delete — a chat history is immutable.
Polling only (`refetchInterval`, 15s on the thread/conversation list, matching the cadence already
used for calls/reminders) — no websocket infrastructure was added, per the spec's explicit steer.

## Reports — `report.routes.js`

| Method | Path | Auth | Payload → Response |
|---|---|---|---|
| GET | `/reports` | Auth (own) | `?client=` (dietitian: only their assigned client, `403` otherwise; no `?client=` defaults to all of the dietitian's own clients; admin: any/all) → `[report]` (`client` populated to `{_id, name}`, each has a `feedback[]` thread) |
| POST | `/reports` | client | `multipart/form-data {file, note?}` → `{report}` (status `pending`) |
| GET | `/reports/:id/file` | client(own), dietitian(own client), admin | → the uploaded file's raw bytes, `Content-Type` from validated stored MIME (extension fallback for legacy uploads), `Content-Disposition: inline` — same per-role ownership rule as `GET /reports` (`403` otherwise), `404` if the report or the original file is missing |
| POST | `/reports/:id/feedback` | dietitian, admin | `{message, status?}` → `{report}` — appends one entry to `feedback[]` and sets `status` (default `reviewed`) |
| DELETE | `/reports/:id` | client(own), admin | → `204` |

Each report: `{client, fileName, filePath, note, status, feedback: [{author, authorName, message, createdAt}]}`.

**File serving (fixed 2026-08-23, `docs/specs/2026-round2-fixes.md` item 6):** uploaded files used
to be served by a plain `express.static` mount at `/uploads` — reachable by anyone with the URL,
with no authentication or ownership check at all. That mount is gone; every file now goes through
`GET /reports/:id/file` above, sitting behind the same `authenticate`/`blockIfMustChangePassword`
stack and the same per-role ownership rule as the rest of this router. The response also sets
`Cross-Origin-Resource-Policy: cross-origin` (overriding helmet's app-wide `same-origin` default
for this one route) — without it, the browser blocks the client app from loading the file at all
whenever client and server are on different origins (Netlify vs. Render in production), even
though CORS itself allows the request through; this is a distinct browser mechanism from both CORS
and CSP, and was the real cause behind "documents fail to load" in a cross-origin deployment. The
client never points an `<img>`/`<iframe>` directly at this URL — it fetches the file as an
authenticated blob (`axiosClient`, `responseType: 'blob'`) and renders a local `blob:` URL instead,
so no unauthenticated or cross-origin-unfriendly direct link is ever exposed. `filePath` is stored
as a server-generated on-disk filename only (never trust-worthy as a public path); `upload.js` also
now runs the client-supplied original filename through `path.basename` before using it to name the
saved file, closing a latent path-traversal write that existed alongside the same bug (an
`originalname` containing `../` could otherwise have written outside the uploads directory).

## Email notifications — `emailLog.routes.js` (added 2026-08-23)

`server/src/emails/sendEmail.js` is the one entry point
(`sendEmail(to, templateKey, params, {idempotencyKey?, relatedEntity?})`); it only enqueues a row
in `email_log` and returns — an in-process worker (`server/src/emails/worker.js`, started from
`server.js`, polling every `EMAIL_QUEUE_POLL_INTERVAL_MS`ms) claims and actually sends, retrying
with exponential backoff up to `EMAIL_MAX_ATTEMPTS` before marking a row `failed`. Templates live as
files under `server/src/emails/templates/<key>/`, each with
`subject.txt`/`body.html`/`body.text.txt`; every interpolated value is HTML-escaped in `body.html`.
Transport is Resend in production (`RESEND_API_KEY` required, checked at boot) and the console/file
transport (`server/.local/emails/`) by default everywhere else. Development can opt in to real
sending with `EMAIL_TRANSPORT=resend` (still requires `RESEND_API_KEY`); `NODE_ENV=test` refuses any
transport but `console` at startup, so a test run can never reach a mail provider. Manual test
tool: `node src/scripts/sendTestEmail.js <templateKey> <to>` (`npm run test:email`).

**Every trigger is wired up as of 2026-08-23** (see the Enquiries/Users/Plans/Calls sections above
for each one's own details): enquiry submitted, client account created, plan published, call
booked/rescheduled/cancelled (the last three as two separate emails, client + dietitian). All 9
templates: `enquiry-acknowledgment`, `client-welcome`, `plan-published`,
`call-scheduled`/`call-rescheduled`/`call-cancelled` (client-facing) and their `-dietitian`
counterparts. The 6 call templates each carry a `.ics` calendar-invite attachment, built by
`server/src/emails/ics.js` (via `ical-generator`) from an `ics` sub-object nested in the template's
`params` — see the Calls section above for the UID-stability/SEQUENCE rules that make a
reschedule/cancellation update the same calendar event instead of duplicating it, and for why
booking/reschedule/cancel fire from a `services/*.js` layer shared across controllers rather than
being inlined per-controller. The attachment's content-type carries `method=REQUEST`/
`method=CANCEL` and is a real named `.ics` file at the same time, so one attachment (not two
representations) is what Gmail's invite-detection and Outlook's plain-attachment expectation both
key off.

Idempotency keys always include enough to distinguish one legitimate send from the next
(recipient role for calls, the plan/enquiry/user id for the single-recipient ones) — see each
trigger's own section above for its exact key shape. Every notifier function
(`server/src/services/*Notifications.js`) is entirely wrapped in try/catch and only ever called
after its underlying action has already succeeded in the database — a notification failure can
never undo or block the enquiry/account/plan/call action itself, only get logged
(`console.error`) and left visible in the log below.

| Method | Path | Auth | Response |
|---|---|---|---|
| GET | `/emails` | admin | `?status=queued\|sending\|sent\|failed` → `[emailLog]` |
| GET | `/emails/:id` | admin | → `{emailLog}` (includes `error`, `attempts`, `providerMessageId`) |
| POST | `/emails/:id/resend` | admin | → `{emailLog}` — `400` unless the row is currently `failed` (a queued/sending row is already going to be picked up on its own; resending a `sent` row would be a real duplicate delivery). Resets `attempts` to `0` (a fresh budget) and drains the queue immediately rather than waiting for the next poll interval. Added 2026-08-23 alongside a new admin **Email log** screen (`/app/email-log` — not in CLAUDE.md §5's fixed admin screen list, added because this was explicitly asked for) |

## Company — `company.routes.js` (added 2026-08-28)

The tenant's own company record, as **mirrored from ZenX admin-server** on each SSO handoff
(`auth.controller.js#handoff` → `models/Company.js#upsertCompanyFromHandoff`). Read-only here by
design: ZenX owns company identity, so there is no create/update/delete endpoint — an edit made
here would be overwritten on the org's next sign-in. `website` arrives already normalised to
include a scheme (admin-server's `provisioning.controller.js#normalizeWebsite`).

| Method | Path | Auth | Payload → Response |
|---|---|---|---|
| GET | `/company/me` | any role | → `{company: {id, name, slug, website, logoUrl} \| null}` — scoped to `req.user.companyId`, never a client-supplied id. `null` (not 404) for an account whose company was never mirrored, so the UI falls back to default Nourishly branding instead of erroring |
| GET | `/company/public/:slug` | **Public** | → `{company: {name, slug, logoUrl} \| null}` — branding for a slug-scoped login page (`/:companySlug/login`). Deliberately omits `website` and every contact field; returns `null` rather than 404 for an unknown slug so it can't be used to enumerate which slugs exist |

## Insights — `insights.routes.js`

| Method | Path | Auth | Response |
|---|---|---|---|
| GET | `/insights/admin-overview` | admin | `{newEnquiries, followUpsToday, conversionRate, activeClients, growthSeries: [{week, enquiries}] (last 8 weeks, real aggregation, zero-filled), dietitianWorkload: [{dietitian, clients}], statusBreakdown: [{status, count}]}` |
| GET | `/insights/dietitian-overview` | dietitian | `{todaysAppointments[], attentionItems[], clientMomentum, stats: {clients: {total, changePct, addedThisWindow, addedPrevWindow, windowDays}, appointmentsToday: {total, changePct, sameDayLastWeek}, activePlans: {total, changePct, publishedThisWindow, publishedPrevWindow, windowDays}}, progressSeries: [{date, logs}] (last 7 days, zero-filled), planBreakdown: {active, completed, draft}}`. Every `changePct` is `null` when its baseline is zero — an account with no history shows no trend rather than an invented one. `planBreakdown` is derived from `published` + whether the plan's week has ended (`plans` has no status column), so the three buckets are exhaustive and mutually exclusive |

## Known gaps (flagged, not silently decided)

- Consultation schedule (2026-08-24, generation rewritten from a fixed 6-call batch to a rolling
  60-day window + recurring job — see the section above): a gap
  (`consultation_schedule_gaps`) is a permanent record once created — nothing currently re-attempts
  a flagged date automatically if the underlying conflict later clears (e.g. an exception is
  removed), and there's no "resolve"/dismiss action on a gap, only visibility. A custom,
  non-multiple-of-7 frequency drifts across weekdays over time by design, not a bug. Pausing/editing
  never touches already-booked calls unless `regenerateFutureCalls` is explicitly set — including a
  genuine pause, which by itself changes nothing about existing calls. The job interval (default
  24h) means a brand-new schedule's initial fill happens immediately (triggered synchronously by
  the save itself, and once more at server startup), but an already-existing schedule's window only
  gets topped up on the job's own cadence, not instantly as time passes.
- `Report` file storage is local disk (`server/uploads/`) for now — swap for S3 when decided.
- `attentionItems` on `/insights/dietitian-overview` still returns an empty placeholder — nothing
  populates or consumes it. The rest of that response (stat cards with change figures, the 7-day
  progress series, and the plan breakdown) is real aggregation, rendered by
  `DietitianOverviewScreen.jsx`. `admin-overview`'s `growthSeries` is real as of Phase 8.
- `/insights/dietitian-overview`'s day boundaries come from the server's own clock
  (`startOfDay`/`endOfDay`), not the dietitian's stored `timezone` — so "today's appointments" and
  the progress series' last bucket follow the server's day, not the viewer's. Consistent with
  `admin-overview`, which has the same limitation; a per-user timezone version would need both
  endpoints changed together.
- Call reminders (2026-08-19) are still explicitly a testing-stage feature: client-side polling +
  an in-app toast only, not a push notification or an actual phone call. (The recurring
  "Repeat call" auto-scheduling half of that 2026-08-19 work was removed completely on 2026-08-22
  — see the Calls section above.)
- Availability (2026-08-22): a requested slot must fit entirely inside one continuous window — the
  weekly template's window for that day, or one covering `open` exception — they aren't merged, so
  e.g. a template ending at noon plus a same-day `open` exception starting at noon wouldn't be
  treated as one continuous window for a slot straddling noon. `start_time`/`end_time`/`start_at`/
  `end_at` are UTC wall-clock, the same convention `calls.scheduled_at` already uses. Weekly hours
  gained an admin-on-behalf-of path 2026-08-23 (see the Availability section above); exceptions are
  still dietitian self-service only.
- No repo-wide automated test suite — `server/tests/` (added 2026-08-22, `node --test`) covers only
  the new availability service: `npm run test:unit` is pure-logic and DB-free, `npm test` also runs
  a real-MySQL integration test for the concurrent-booking race and needs a local database matching
  `server/.env`.
- Program Plans (2026-08-22) has no admin-on-behalf-of-a-dietitian editing concept and no delete
  endpoint — matches the spec's literal "create, edit, activate/deactivate" scope.
- `accountStatus` (2026-08-23): `inactive`/`suspended` block nothing except login (see the Users
  section above for the full explanation) — a suspended/inactive dietitian's existing clients,
  calls, and plans are untouched, and they still appear in the dietitian picker
  (`GET /users?role=dietitian`) a new/unassigned client uses to self-assign. Filtering that picker
  by status was deliberately deferred, not solved silently.
- Email notifications (2026-08-23): all 6 triggers are wired up (enquiry submitted, client account
  created, plan published, call booked/rescheduled/cancelled). Admin resend exists now
  (`POST /emails/:id/resend`, only from `failed`) via a new **Email log** admin screen. Not real
  end-to-end verified against a live database, a real mail send, or an actual calendar client any
  session so far — see the Email notifications/Enquiries/Users/Plans/Calls sections above and
  `docs/worklog/2026-08-23.md` Sessions 7–9.
- Meeting link (2026-08-23): there is no real video-call/meeting-link feature in this app. The call
  emails' "meeting link" and the `.ics` `URL` both point back at `CLIENT_ORIGIN/app/calls` (the
  Calls list, not a per-call deep link — none exists) rather than a fabricated video-call URL.
  `meeting_time` is shown in the dietitian's own timezone, explicitly labelled — clients have no
  timezone of their own in this app's data model.
- Plan-published visibility (2026-08-23): `published` on a `plans` row does not currently gate
  `GET /plans` at all — a client can already see a draft plan today, so the new `plan-published`
  email's "ready to view" framing is aspirational rather than strictly accurate. This is a
  pre-existing gap, not introduced by the email trigger and not fixed here — see the Plans section
  above.
- Plan-published re-publish (2026-08-23): the `plan-published` email's idempotency key has no
  revision counter (unlike calls' `icsSequence`) — an un-publish-then-republish of the same plan
  (not a supported UI flow today; there's no "Unpublish" action) would not trigger a second email.
- Enquiry pipeline (2026-08-22): a client created via "Converted" (not "Follow-up") gets no
  dietitian assignment — they self-assign one after first login via the existing
  `DietitianPickerDialog`, same as any other admin-created, unassigned client. The weekly plan
  builder's own slot-type dropdown (Breakfast/Lunch/Snack/Dinner) is intentionally unrelated to a
  recipe's (now free-text) category, and stays a fixed 4-value enum.

## Client profile photos

All routes below require the existing client authentication and forced-password-change guards.
They operate only on the signed-in user; no user ID or tenant override is accepted.

| Method | Path | Behavior |
|---|---|---|
| GET | /api/users/me/photo | Image bytes with their validated content type; 204 if no photo |
| PUT | /api/users/me/photo | Multipart `photo` field: JPG, PNG or WebP, maximum 2 MB; atomically replaces the saved photo |
| DELETE | /api/users/me/photo | Removes the signed-in client's photo; 204 |

Images are stored in the private `user_photos` table, with a foreign key to users.
Responses are private/no-store and are not exposed as public upload URLs.
For an existing installation, run `node src/db/migrateUserPhotos.js` from server/.
Fresh installs include this additive table in schema.sql.

## API request limits

Dashboard GET/HEAD requests have a separate allowance of 120 requests per minute per verified signed-in user; anonymous or invalid-token reads share an IP allowance. POST/PUT/PATCH/DELETE retain the existing 300 requests per 15 minutes per IP. Background reads no longer consume the login/write allowance. Existing stricter enquiry and password-reset limits are unchanged. Limited responses return HTTP 429 with Retry-After and standard rate-limit headers.

Profile photo endpoints GET/PUT/DELETE /api/users/me/photo also support dietitians. Images remain private to the authenticated owner; the existing 2 MB JPEG/PNG/WebP validation applies. Dietitian phone updates use existing PATCH /api/users/me validation.


## Exercise and yoga activities (2026-12-08)

All routes use /api/activities and require authentication and an active, password-ready account.
Company identity always comes from the session. Staff require the listed capability; clients can only read or update their own assignments.

| Method / path | Access | Behaviour |
|---|---|---|
| GET / | Staff: activities.view | Shared starters and this company's custom library |
| POST / | Staff: activities.manage | Create a company-owned reusable activity |
| PUT /:id | Staff: activities.manage | Edit this company's custom activity; shared/cross-company IDs return 404 |
| GET /assignments?client=&from=&to= | Staff: activity_plans.view; client self-service | Date range <= 366 days; dietitians restricted to assigned clients; client query parameter ignored for client callers |
| POST /assignments | Staff: activities.view and activity_plans.manage | Assign activityId to client on 1?90 dates with time, target, sets, notes; duplicate assignments skipped atomically |
| PATCH /assignments/:id/status | Owning client only | planned, completed, skipped or uncomfortable, with optional feedback |
| DELETE /assignments/:id | Staff: activity_plans.manage | Remove a scoped client's assignment |

Activity fields: name, category (Exercise/Yoga/Stretching/Breathing/Weights/Gym Training/Stress Relief), difficulty, instructions,
equipment, precautions, alternatives, optional HTTPS imageUrl/videoUrl, targetType
(minutes/repetitions/seconds), target (1?1440) and sets (1?20).
Assignments preserve activity snapshots plus client-specific targets; edits to library entries leave existing assignments unchanged.
Activity dates and times describe the client's local daily routine. Saving an assignment makes it visible immediately and is separate from meal-plan publication.
Run npm run db:migrate in server before deploying the API. This creates wellness_activities and wellness_activity_assignments and synchronizes 55 shared activities idempotently.

Activity library taxonomy: optional focus array (Muscle building, Mobility, Stress relief, General fitness) and muscleGroups array (Full body, Upper body, Lower body, Chest, Back, Shoulders, Arms, Legs, Core). These are stored with the definition and assignment snapshot.

## Client billing (2026-12-08)

Amounts use integer minor units (INR 125.50 = 12550). Supported currencies: INR, USD, GBP, EUR, AED.
Authenticated clients can GET /api/billing/me. Staff use /api/billing/clients/:clientId and must belong to the same company; dietitians can access only assigned clients.

| Method | Path suffix | Capability | Purpose |
| --- | --- | --- | --- |
| GET | /clients/:clientId | payments.view | Fee, balance, status, history and access settings |
| PUT | /clients/:clientId | payments.manage | totalMinor, currency, dueDate (YYYY-MM-DD or null), timezone, paymentLink (HTTPS or empty), staffNote, clientNote |
| POST | /clients/:clientId/receipts | payments.manage | amountMinor, method (UPI/Card/Bank transfer/Cash/Other), paidOn, reference, note |
| POST | /clients/:clientId/receipts/:receiptId/void | payments.manage | Required reason; preserves original receipt |
| PATCH | /clients/:clientId/automation | payments.automation | autoDeactivate, graceDays (0-365); enabling requires dueDate |
| PATCH | /clients/:clientId/access | payments.access | override (active/inactive/null), until (date/null), required private reason |

All suffixes above are under /api/billing. All four staff permissions default off for dietitians and are configurable through Team permissions. Mutations recheck current actor permissions and client ownership under account transaction locks. Receipts serialize against the balance; overpayment, totals below paid amount and currency changes after any receipt are rejected. Config, receipt, void and access changes are audited.

POST /api/users and first-time enquiry conversion accept optional billing: {config, automation?, initialPayment?} for client creation, or null to skip setup. It is saved in the same transaction as the account; unauthorized or invalid explicit setup rolls everything back. Config and receipt fields match the endpoints above. With billing omitted, permitted staff inherit a configured selected membership amount as described in Program Plans.

Status is Pending, Partially paid or Paid. Automatic restriction applies only to a positive remaining balance after the whole due date plus grace days ends in the configured billing timezone. An active override wins through its optional end date (inclusive); no end date means until staff change it. A manual inactive override remains paused even after payment. Billing never overrides suspension or program expiry.

Billing access is evaluated on authenticated requests and live-message delivery/heartbeats; it does not rewrite users.account_status. Restricted clients can sign in, refresh, change password, sign out, GET /auth/me and GET /billing/me; other authenticated APIs return 403 with details.code PAYMENT_REQUIRED. Their UI displays only payments and sign-out. Client responses omit staff notes, receipt references/private notes, void reasons and access-override details.

Payment links open an external checkout; there is no provider webhook. Staff record confirmed receipts manually. Marking paid restores payment access unless a manual inactive override or another account restriction applies.

### Staff payment overview
GET /api/billing/overview requires payments.view and a staff role. Returns clients (including those without billing setup) and the latest 500 receipts. Admin scope is the current company; dietitian scope is assigned clients only. No private notes/references are included. pastDue uses the due date in the billing timezone, independently of grace days or manual access overrides. Individual client endpoints retain full payment history.
# Client referrals and plan credits (2026-12-15)

- `GET /api/referrals`: clients receive their persistent referral code, programme terms, their own rewards, `balances` and anonymous invitation statuses. Staff need `referrals.view`; dietitians see only assigned referred clients and balances belonging to their assigned clients. Lists return the latest 200 referrals / 500 credits; balances aggregate the complete ledger, not only the limited history.
- `PUT /api/referrals/settings`: admin or dietitian with `referrals.manage`; body `{enabled,currency,referrerMinor,friendMinor,minimumMinor}`. Rechecks the fresh actor's role, company and permission inside the account-access transaction; settings apply to that clinic only and record the updating staff member. Amounts are integer minor units; minimum must be positive. Disabled/zero rewards by default. Existing invitations keep their original terms.
- `POST /api/enquiries`: optional `referralCode`, with the existing `companySlug`. The shared URL is `/:companySlug/enquiry?ref=CODE`. Code and identity checks and enquiry creation commit together. Invalid/paused/wrong-clinic codes, existing accounts, self-referrals and duplicate referred emails are rejected. Ordinary enquiries without a code keep working.
- Enquiry conversion links the referral to the new client inside the existing conversion transaction.
- Automatic rewards: recording a qualifying first payment credits both accounts in the same database transaction, without any referral permission/approval step beyond permission to record that payment. Rewards retain the snapshotted minimum/currency/amounts. A locked referral row and unique reward key prevent duplicate credits. Conversion alone does not issue rewards without a qualifying payment. History status is `Rewards added`. The former `POST /api/referrals/:id/approve` endpoint has been removed.
- `GET /api/billing/me` also returns `rewardBalances`, including when fees are not configured, so clients can see their rewards in My payments. Each balance includes `currency`, `earnedMinor`, `usedMinor`, `availableMinor`, and `heldMinor`. Earning rewards does not reduce a fee or create a cash receipt.
- `POST /api/referrals/credits/:id/apply` remains a permission-gated legacy reward adjustment API (`referrals.manage` plus `payments.manage`); normal reward screens have no Apply/Approve buttons. It consumes only available credit against same-currency unpaid fees, preserving cash receipts and billing audit. Dietitians remain assigned-client scoped.
- Voiding the qualifying receipt puts unused rewards on hold. Already-applied discounts remain audited and are not silently clawed back; administrators can review fee adjustments through existing payment controls. There are no cash payouts or automated payment-provider transactions.
- Permission/tenant/assignment checks repeat inside account-access transactions. No real referrals, rewards or programme settings are seeded during migration.
- Team permissions → Referrals & rewards provides separate view/manage grants. Dietitian defaults remain off; manage retains its required referral-view and payment-management dependencies. Both staff roles use the same rewards page: view-only staff see disabled programme settings plus their permitted balances/history; managers can edit/save programme settings. Saving staff permissions retains the existing sign-out/re-login behavior. No permission grant is automatically written by this change.
- Existing real-company referrals are not retroactively credited by migration. The explicitly scoped local demo updater only accepts the exact `referral-demo` company with its dummy-data name. No all-company reward backfill runs on start or migration.

## Record payment with rewards (2026-12-15)

- Staff billing responses now include the selected client's `rewardBalances` and `rewardUses`. Clients receive their own reward-use history through `/api/billing/me`; private cash notes/references remain omitted.
- `POST /api/billing/clients/:clientId/receipts` accepts optional `rewardsMinor` (default 0) with existing receipt fields. `amountMinor` is actual money received, and may be 0 only when rewards are used. Money plus rewards must be positive and must not exceed the unpaid balance.
- Requires `payments.manage`, same company, and dietitian assignment. Uses only this client's unheld rewards in the billing currency; no separate referral-management grant is required for payment recording.
- Reward use, fee reduction, cash receipt, reward ledger/payment link and audit commit atomically. FIFO credits are locked so concurrent submissions cannot overspend. Only the actual money received creates a UPI/card/bank/cash receipt; rewards remain separate history entries. Rewards-only settlement creates no zero-value cash receipt.
- Example: INR 2,000 due, `rewardsMinor:20000`, `amountMinor:180000`, `method:'UPI'` fully settles the account with INR 200 rewards and INR 1,800 received. Rewards reduce the fee and the cash receipt covers the resulting net amount.
- Voiding a cash receipt restores its linked reward uses and fee deduction in the same transaction. `POST /api/billing/clients/:clientId/reward-uses/:useId/void` with `{reason}` restores an unlinked reward-only entry. Repeated restoration fails; linked uses must be corrected by voiding the cash receipt. All original entries remain in history.
- Migration adds `payment_id`, `paid_on`, `reversed_at` and `reverse_reason` to `referral_credit_uses`; it does not issue or spend rewards.

## Company payment methods and online checkout (2026-12-16)

- ZenX admin `POST /api/companies/provision` accepts optional `paymentSettings`: `enabled`, `upiId`, `receiverName`, `hostedUrl`, `keyId`, `keySecret`, `webhookSecret`. Company creation and canonical settings commit together. `GET /api/companies/:id` returns safe `paymentSettings`, including `gatewayVerified` and `syncPending`, never secrets.
- ZenX admin `PUT /api/companies/:id/payments` replaces payment setup. Requires active staff with Super Admin / Admin role. Blank secrets retain saved values for the same key ID; `clearGateway:true` disconnects the gateway. Changing key ID requires both secrets again. Credential verification is read-only. Canonical revisions retry mirroring to the exact wellness company UUID every 30 seconds; failed sync is visible and does not lose configuration or undo company creation.
- `GET /api/billing/me` includes `companyPayments` when enabled and a payable bill exists: optional `upiId`, `receiverName`, `upiUrl`, locally generated `qr`, `hostedUrl`, `razorpay` and `mode`. UPI is INR only. Per-client payment links override the company hosted link. Links and UPI require manual staff receipt confirmation.
- `POST /api/billing/checkout/order`: authenticated client only. Optional integer `amountMinor` selects a positive partial amount no greater than the current unpaid balance, checked again under the billing transaction lock. Omitted means full balance. Browser tenant IDs are ignored. Creates or reuses a recent Razorpay order for the selected amount. Returns public key ID, order ID, amount, currency, mode and prefill. Requires enabled company gateway credentials and the existing gateway minimum. Billing-restricted clients may access order/verification/options routes to settle their bill.
- `POST /api/billing/checkout/options`: authenticated client only; optional `amountMinor` has the same positive/balance bounds. Returns safe company payment options and a locally generated QR with the selected amount. Real INR UPI QR/URI use the saved company receiver. Demo mode returns a QR containing labelled non-payment text and selected amount, never a UPI payment URI. No receipt or order is created by this endpoint. Hosted payment links may require entering the selected amount separately on the provider's page.
- `POST /api/billing/checkout/verify`: own client only, accepts `razorpay_order_id`, `razorpay_payment_id`, `razorpay_signature`. Server verifies HMAC using stored order credentials, then independently checks payment/order amount, currency, IDs and captured/paid status. Returns `paid`, `pending`, `review` or `test_paid`. Test captures never create actual receipts or referral rewards.
- `POST /api/payments/razorpay/webhook/:companyId`: raw JSON body, exact-body `x-razorpay-signature` HMAC required. Handles `payment.captured` and `order.paid` payment entities; independently verifies via the company's gateway API. No browser session required. Dedicated rate/size limits apply. Duplicate webhooks/callbacks create one receipt under shared billing transaction locks and unique provider identifiers.
- A captured payment whose bill changed is retained with `review` status. `onlinePayments` on client and staff billing responses includes paid/review order summaries. `POST /api/billing/clients/:clientId/online-reconcile` accepts `{orderId}` and requires `payments.manage`, tenant scope and dietitian assignment. It links an exact existing receipt reference/amount or creates a receipt only when the same-currency outstanding balance can accept it. Repeated reconciliation is idempotent. Refunds/disputes are reconciled manually through the merchant dashboard; they are not automated.
- New tables: `company_payment_settings` in both databases; `online_payment_orders` in wellness. Gateway credentials are encrypted with the shared `COMPANY_PAYMENTS_ENCRYPTION_KEY`, bound to company UUID. See [company payment setup](COMPANY-PAYMENTS.md) for deployment and merchant onboarding.
- Staff client billing responses also include safe `companyPaymentDefaults` (UPI receiver, hosted link, gateway availability/mode), or `null` when disabled/unconfigured. These use the existing `payments.view`/assigned-client scope and never include credential ciphertext or secrets. Manual receipt recording remains available with `payments.manage` regardless of online method configuration.
- Gateway-verified `netbanking` captures now store the receipt method `Netbanking`. Manual staff receipt requests continue sending `method:'Bank transfer'`, displayed as Manual bank transfer in the recording dropdown. Existing `payments.manage`, company and assigned-dietitian checks apply; no client manual-confirmation endpoint exists. Netbanking-only display configuration is a checkout UI choice, not a replacement for server payment verification.

## Gateway-only collection update (2026-12-16, replaces earlier static UPI/link flow)

- Client `companyPayments` now exposes verified gateway availability/mode and selected amount only. Static UPI IDs/URIs, locally generated payable QR images and pasted external links are no longer client payment choices. The isolated development demo retains a labelled non-payment preview QR.
- Enabling company collection in ZenX Admin requires verified gateway credentials; static UPI/link setup fields have been removed. Historical values are retained in storage but ignored for client collection. Manual authorised staff receipts remain supported.
- `POST /api/billing/checkout/request` accepts `{kind:'qr'|'link',amountMinor}`. Client only, own company; positive bounded amount is rechecked under account/billing locks. Minimum 100 minor units; QR requires INR. Creates/reuses a recent gateway request and returns `{id,kind,amountMinor,currency,status,url,expiresAt,mode}`. QR is created via Razorpay `/payments/qr_codes` as single-use/fixed-amount; payment links via `/payment_links` with `accept_partial:false` and the local UUID as reference. Expiry is requested at 20 minutes. Remote cancelled/expired requests are not reused. No gateway customer SMS/email notifications are requested.
- `POST /api/billing/checkout/status` accepts `{id}`; only the owning client/company can check it. Queries the provider for associated payments, independently verifies the captured payment/resource membership and amount/currency, then uses the same atomic settlement routine as card/netbanking. Reports pending/paid/test_paid/review/expired. The UI checks every eight seconds while open and supports manual refresh. Merely opening a QR/link or returning to the page never marks paid.
- Signed webhooks additionally handle `qr_code.credited` and `payment_link.paid`. QR confirmation verifies its single-use/fixed amount and membership in the provider QR payments collection. Link confirmation verifies reference, amount/currency, paid amount and payment membership from the provider API. Replays across callback, poll and webhook cannot create duplicate receipts. Test captures never reduce actual bills or issue rewards; changed bills still require review.
- SQL adds `instrument_kind` (default order for historical checkout rows) and `instrument_json` to `online_payment_orders`; encrypted credential snapshots and unique provider/payment identifiers apply to all instrument types. The company webhook must subscribe to payment.captured, order.paid, qr_code.credited and payment_link.paid.

### Client fee discounts (2026-12-16)

`POST /users` optional `billing.config`, and `PUT /billing/clients/:clientId`, now accept optional `pricing: { baseMinor, discountMinor }`. Amounts are integer minor units (0..1,000,000,000); discount cannot exceed base and `totalMinor` must equal `baseMinor - discountMinor`. Legacy requests without pricing remain valid. Billing responses include the saved pricing breakdown; public client responses expose only this fee breakdown, not staff notes. Existing receipt/reward limits use the discounted `totalMinor`.

The idempotent migration adds nullable `client_billing.pricing_details` JSON. Run the normal database migration before deploying the API. Existing bills keep their total; their edit form starts with that total as the base and zero discount. Fee setup/discount editing requires `payments.manage`; automation remains separately permission-gated.

Report image storage optimisation: new uploads of at least 128 KiB may be encoded as lossless WebP before persistence. The response filename/MIME matches the stored format. No resizing or lossy quality setting is used. The original is retained unless savings reach 5% and decoded dimensions/pixels match exactly. PDFs, animated/high-bit-depth/profiled images, oversized pixel dimensions and compression failures keep their original bytes. Compression changes database storage size, not the incoming 10 MB upload limit or network transfer size.

### Date range filters 2026-12-18

- `GET /enquiries?from=YYYY-MM-DD&to=YYYY-MM-DD`: optional inclusive received-date bounds. The end bound includes the full end day. Filtering is applied to both records and total before pagination. Existing status/page/limit parameters and admin/company access checks remain unchanged.
- `GET /billing/overview?from=YYYY-MM-DD&to=YYYY-MM-DD`: optional inclusive date bounds. Client balance rows filter by due date, while receipt history filters by paid date before the most-recent-500 cap. Balances are current values for the selected due dates, not historical balances.
- Billing overview additionally returns `collectionTotals: [{ clientId, name, currency, paidMinor }]`, aggregating all matching non-voided receipts by client/currency independently of the history cap and due-date list. This allows accurate collected totals and client search. Receipt history can contain clients whose due dates are outside the range; opening those receipts still retrieves the authorized client's billing panel.
- Either bound may be omitted. Malformed, impossible or reversed date ranges return HTTP 400. Payments retain `payments.view` and company/dietitian assignment scoping. No database migration is required for these filters.

Meal editor `foodSource` is client-only; plan APIs still receive the existing mutually exclusive `recipe`/`customTitle` fields. Named custom categories may reference a recipe. Swap resolution keeps the existing `notifySwaps` and `swapResolutions` contract.

### Weekly planner client overview 2026-12-18

`GET /plans/overview` returns a lightweight planning roster for staff with `diet_plans.view` (including its `clients.view` dependency). Clients cannot use this endpoint. Admins see their company's clients; dietitians see their currently assigned clients and only plans authored by themselves. Both client and author companies are checked for plan summaries.

Each row contains `{ _id, name, accountStatus, assignedDietitian, programPlan, planDuration, planStartedOn, planEndDate, latestWeight, plans }`. `programPlan` is `{ _id, name }` or null. `planEndDate` uses the existing membership duration calculation. `latestWeight` is `{ weight, date }` for the most recent recorded weight, or null. `plans` contains `{ _id, client, dietitian, title, week, weekEnd, published, reusable, createdAt, updatedAt }`, sorted by week descending. This summary omits recipe/meal payloads, credentials, contacts and payment details. Clients without assigned weeks remain in the roster with an empty `plans` array. Dates use calendar `YYYY-MM-DD` strings. Two SQL requests load the roster and plan summaries, regardless of client count. No database migration is required.
### Saved weekly plan templates (2026-12-18)

Reusable schedules are independent snapshots in `plan_templates`. Run the normal server migration before deploying; `schema.sql` creates the additive table. Legacy `plans.reusable=true` schedules appear as fallback records until materialized as a snapshot. Published or newly saved reusable plans capture a snapshot once; later edits to the client's assigned plan do not rewrite it. Deleting the source assignment leaves the template available.

- `GET /plan-templates`: staff with `diet_plans.view` receive their company's saved schedules. Rows contain `{_id,title,week,weekEnd,dayCount,meals,activities,createdBy,sourcePlanId,version,legacy,createdAt,updatedAt}`. Meals use the existing API representation (`recipe` ID or `customTitle`, timing, category, notes, portions and optional recipe override), with completion and swap-request flags reset. `legacy=true` rows have `version=0` and `_id=sourcePlanId`.
- `POST /plan-templates`: `{title,week,weekEnd,meals,sourcePlanId?}` creates an independent template; importing a legacy source requires its author or an admin. Ordinary creation without a source is owned by the caller. Requires `diet_plans.edit`, with view dependencies. Saving changes no client assignment and needs no publishing permission.
- `PATCH /plan-templates/:id`: full `{title,week,weekEnd,meals,expectedVersion}` replaces a snapshot for its author/admin. Stale versions return 409; versions increment on success. Other companies cannot read or modify the row.
- `POST /plan-templates/assign`: explicit publish action with `{client,dietitian?,title,week,weekEnd,meals,expectedPlanId,expectedUpdatedAt?,expectedMealState?}`. Requires both edit and publish permissions. `expectedPlanId=null` means the reviewed range has no overlapping assigned diet. Replacing one existing assignment requires its ID, ISO `updatedAt`, and the existing `{day,time,completed,swapRequested}` snapshot for every meal. More than one overlap, changed identity/content/state or stale preview returns 409. Company/current-client-assignment and existing plan-author rules apply. An admin chooses a real dietitian in the same company for a new assignment; the assigned dietitian is the default. The transaction locks and rechecks the client and overlapping plans, then writes a published copy while preserving completion and pending swaps for unchanged meals and resolving published replacements for requested food. Existing author is retained for a replacement. Nothing is written when merely selecting a client or previewing the diet. Every explicit Publish diet queues a revision-keyed email plus an in-app notification (and push when enabled), including replacement of an already-published diet. Stale retries are rejected before writing or queueing again. Ordinary plan publishing uses the same meal-state reconciliation and swap-fulfilment rules described below.

Template writes and assignment validate a real 1–90 day range, valid 12/24-hour meal times, meal dates inside the range, nonblank foods and unique date/time pairs (including equivalent clock formats). The same food may not repeat within the same date and meal category at another time; different foods at different times are allowed. Recipe references must exist in the shared catalog or caller's company. Missing or foreign recipes return 403 and must be replaced before saving.

All three write endpoints also accept optional `activities: [{day,activityId,time,target,sets,notes}]` (maximum 2,000). Activity time is 24-hour `HH:mm`, target is an integer 1–1440, sets is an integer 1–20 and notes are at most 2,000 characters. Days use meal positional weekday slots or in-range `YYYY-MM-DD` dates. Duplicate activity/date/time combinations are rejected. At least one meal or activity must remain; activity-only schedules are supported. Responses include a captured `activity` catalog object on each activity for library display. Older meal-only templates return `activities: []`.

Creating or changing activity content additionally requires `activity_plans.manage` and `activities.view`. Empty `activities: []` explicitly removes activity content and requires the same permissions when existing activity content is present. Omission on PATCH preserves existing snapshots, so a staff member who can only edit meals can safely save meal changes. Changing an activity plan's date range requires the revised activities to be included. Referenced activities must exist in the shared library or the caller's company.

Publication inserts activity assignments in the same transaction as the client meal plan, with fresh catalog snapshots and `status=planned`. Assignment responses retain the ordinary plan representation; load the date range with `GET /activities/assignments` for published activities, which now include nullable `planId`. Republishing with activities replaces only assignments linked to that plan. Omission preserves linked activities and their statuses; `[]` removes them. Independent/manual activities are preserved. A matching activity/date/time with the same target and sets reuses the existing assignment without changing its notes, snapshot, progress or provenance; a different target or sets returns structured HTTP 409 and rolls back the complete publication. Client status/feedback and staff removal of linked activities increment the plan revision; stale `expectedUpdatedAt` then returns 409. Deleting a plan with linked activities requires activity management permission in addition to the existing diet permissions. Ordinary `PATCH /plans/:id` returns 409 for client/date changes when activities are linked; use the saved-plan calendar publication endpoint to remap both together. Reusable snapshots capture only activities linked to their source plan, never unrelated client activities.

Deployment: run `npm run db:migrate` from `zenx-wellness/server` before releasing this API. The idempotent additive migration adds nullable `plan_templates.activities_json`, nullable `wellness_activity_assignments.plan_id`, its index, and its foreign key to plans with `ON DELETE CASCADE`. Existing JSON templates and independently assigned activities remain unchanged.

### Preserving client meal state on plan replacement (2026-12-18)

This supersedes the earlier blanket reset description for replacement publication. Reusable template snapshots still contain no client completion or swap history; assigning a genuinely new plan starts with fresh state.

For `POST /plan-templates/assign` and ordinary `PATCH /plans/:id` meal replacement, the server reconciles the client's locked current meal rows against the submitted food. An unchanged food on the same actual calendar date and meal category keeps `completed`, `swapRequested` and `swapResolvedAt`. Equivalent 12/24-hour clocks, row reordering, notes-only edits and harmless retiming do not fulfil a food swap. Food comparison includes portions and recipe customization; decorative emoji changes are ignored.

Publishing a real replacement for a requested meal clears its pending flag, sets server-owned `swapResolvedAt`, and sends the existing meal-swap fulfilment notification through email, in-app and configured push channels. Repeating the same publication preserves the resolved timestamp and does not send another swap notification. A new client swap request clears the old resolution marker. Client responses show completion and swap status separately.

A pending request that cannot be matched to an unchanged food or a safe replacement on the same date/category causes HTTP 409; it is never silently discarded or matched to another week. Changing a requested meal in a draft requires publication so its original identity is not lost during autosave. Existing optimistic checks remain; client meal status changes advance the plan revision. Legacy `notifySwaps` remains accepted for real replacements and does not send a second fulfilment notice alongside automatic published replacement handling.

Deployment also requires the idempotent additive migration for nullable `plan_meals.swap_resolved_at` before releasing the updated API. Run `npm run db:migrate` in `zenx-wellness/server`.

### Focused client meal swap review (2026-12-18)

`POST /plans/:id/meals/:index/swap` is the dedicated staff review action. It requires `diet_plans.view`, `diet_plans.edit` and `diet_plans.publish`, the owning dietitian/current client assignment or a company administrator, and a pending request in a published client plan. Body: `{expectedUpdatedAt, recipe?, customTitle?, recipeOverride?, servings, notes?}`. Supply exactly one catalog recipe ID or nonblank manual food name; servings must be positive and at most 50, notes at most 4,000 characters. `expectedUpdatedAt` is the reviewed plan's ISO revision. Unknown fields, including dates, categories, client IDs, other meals, completion and template fields, are rejected.

The server constructs the replacement from the current client plan and changes only the chosen meal's food, portions and optional note. It validates recipe scope and rechecks the revision under client/plan locks. An unchanged food/portion returns 400; a stale or already handled request returns 409. The response is the ordinary updated plan, with `swapRequested=false` and server-owned `swapResolvedAt` on the resolved meal. One fulfilment notification is queued through the existing client channels. Other client meals, completion, pending requests, activity assignments, recipe catalog and reusable templates remain unchanged. For an unsnapshotted legacy reusable assignment, its original content is captured once inside the transaction before editing its client copy.

The dashboard Review link and pending meal cards open a separate local replacement form, with an anchored searchable recipe list, manual food option and explicit Replace meal & notify client action. Choosing or cancelling does not write the plan. Dropping a recipe on a pending request opens this same review with that recipe selected. Saved-plan building and assignment retain their own editors; reviewing a client's swap never saves those drafts. No database migration is required for this endpoint.

### Compatible activity reuse during saved-plan publication (2026-12-18)

An activity already assigned to the same client/company with the same activity ID, actual date, time, target and sets is retained when a saved plan is published. Its ID, notes, catalog snapshot, status, feedback and plan linkage are unchanged. Existing notes win when template notes differ, and the assignment UI reports the retained activities and notes/progress. The rest of the new client plan is published atomically; an existing activity alone does not mark an uncommitted meal plan as assigned.

The assignment response adds transient `activityAssignmentSummary: {created,reused,retainedNotes}`. `retainedNotes` counts reused activities whose template note differed from the preserved client note. This summary is not persisted in plans or templates. Reused rows remain independent or linked to their original plan; publishing does not take ownership, and deleting the new diet does not remove them.

A different target or sets returns HTTP 409 with `details: {code:'ACTIVITY_ASSIGNMENT_CONFLICT',assignmentId,activityId,activityName,date,time,existing:{target,sets,notes,status},incoming:{target,sets,notes}}`. The client editor displays these differences and offers Keep client's existing activity, which adjusts only that unpublished copy's matching target/sets/notes. The next Publish can reuse it; no live record or saved template is edited by that action. This conflict no longer resets meal replacement confirmation. Another activity ID at the same clock time remains allowed. No migration is required.
