import { cachedModuleLoader } from '../lib/cachedModuleLoader.js';

// Code only: this never fetches user records or bypasses route permissions.
export const portalPageModules = {
  OverviewPage: cachedModuleLoader(() => import('@/pages/app/OverviewPage')),
  MealsPage: cachedModuleLoader(() => import('@/pages/app/MealsPage')),
  PaymentsPage: cachedModuleLoader(() => import('@/pages/app/PaymentsPage')),
  ReferralsPage: cachedModuleLoader(() => import('@/pages/app/ReferralsPage')),
  ProgressPage: cachedModuleLoader(() => import('@/pages/app/ProgressPage')),
  CallsPage: cachedModuleLoader(() => import('@/pages/app/CallsPage')),
  MessagesPage: cachedModuleLoader(() => import('@/pages/app/MessagesPage')),
  ReportsPage: cachedModuleLoader(() => import('@/pages/app/ReportsPage')),
  ClientsPage: cachedModuleLoader(() => import('@/pages/app/ClientsPage')),
  ClientProfilePage: cachedModuleLoader(() => import('@/pages/app/ClientProfilePage')),
  UsersPage: cachedModuleLoader(() => import('@/pages/app/UsersPage')),
  DietitianProfilePage: cachedModuleLoader(() => import('@/pages/app/DietitianProfilePage')),
  PlanPage: cachedModuleLoader(() => import('@/pages/app/PlanPage')),
  SavedWeeklyPlansPage: cachedModuleLoader(() => import('@/pages/app/SavedWeeklyPlansPage')),
  PlansPage: cachedModuleLoader(() => import('@/pages/app/PlansPage')),
  ActivitiesPage: cachedModuleLoader(() => import('@/pages/app/ActivitiesPage')),
  RecipesPage: cachedModuleLoader(() => import('@/pages/app/RecipesPage')),
  RecipeDetailPage: cachedModuleLoader(() => import('@/pages/app/RecipeDetailPage')),
  EnquiriesPage: cachedModuleLoader(() => import('@/pages/app/EnquiriesPage')),
  InsightsPage: cachedModuleLoader(() => import('@/pages/app/InsightsPage')),
  EmailLogPage: cachedModuleLoader(() => import('@/pages/app/EmailLogPage')),
  OrganisationPage: cachedModuleLoader(() => import('@/pages/app/OrganisationPage')),
  SupportPage: cachedModuleLoader(() => import('@/pages/app/SupportPage')),
  PermissionsPage: cachedModuleLoader(() => import('@/pages/app/PermissionsPage')),
};

const navigationModules = {
  "overview": "OverviewPage",
  "meals": "MealsPage",
  "payments": "PaymentsPage",
  "referrals": "ReferralsPage",
  "progress": "ProgressPage",
  "calls": "CallsPage",
  "messages": "MessagesPage",
  "reports": "ReportsPage",
  "clients": "ClientsPage",
  "users": "UsersPage",
  "plan": "PlanPage",
  "saved-plans": "SavedWeeklyPlansPage",
  "plans": "PlansPage",
  "activities": "ActivitiesPage",
  "recipes": "RecipesPage",
  "enquiries": "EnquiriesPage",
  "insights": "InsightsPage",
  "email-log": "EmailLogPage",
  "organisation": "OrganisationPage",
  "support": "SupportPage",
  "permissions": "PermissionsPage"
};

export function prefetchPortalPage(to) {
  const connection = globalThis.navigator?.connection;
  if (connection?.saveData || /(^|-)2g$/.test(connection?.effectiveType ?? "")) return;
  const route = to.split("/app/")[1]?.split(/[/?#]/)[0];
  const name = navigationModules[route];
  if (name) void portalPageModules[name]().catch(() => {});
}
