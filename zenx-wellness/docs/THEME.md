# Portal theme

The admin, dietitian and client portals share the existing oat/sage colour tokens in client/src/index.css. The final consistency rules live in client/src/portal-theme.css, imported after mobile.css and experience.css by main.jsx.

Use the shared primitives rather than introducing page-specific fonts, borders or action colours. Status colours remain semantic (pending, reviewed, destructive actions) and layouts remain appropriate to their task.

## Page families

- Dashboard, client directory/profile and staff management: shared heading typography, card radii, inputs and buttons.
- Payments, referrals, membership and organisation: shared controls and tables; keep their existing financial summaries and status colours.
- Planner, recipes and activities: shared page headings and creation sections; preserve the existing mobile assignment flows.
- Calls/calendar and availability: shared form sections and action footer; existing date/time widgets and validation remain intact.
- Reports/reviews and messages: shared headers, cards and controls; document review and conversation layouts remain distinct.
- Enquiries, follow-ups and outcomes: consistent section cards with Cancel/Save action bars.
- My account for all roles: profile/contact and display-preferences sections, with one-column compact layout when only preferences apply.

## Form patterns

Use CreationSection, creation-dialog, creation-form and creation-footer for create/edit forms. Compact forms use compact-creation-dialog and creation-single-column. Keep schemas, queries, mutation payloads, permissions and calculations independent of layout. Preserve specialist viewers, confirmation dialogs and payment workspaces; they share visual primitives without forcing an unsuitable form grid.

## Verification scope, 2026-12-17

Source audit covered portal route/page families and dialog declarations. Production build and lint checks cover the full client bundle. Native Chrome visual checks covered representative admin enquiry, dietitian availability and client account dialogs, a narrow viewport via zoom, and the real logged-in dietitian dashboard. These checks are representative, not an exhaustive interaction test of every page and role. No form was submitted or persistent sample record created during this styling pass.
