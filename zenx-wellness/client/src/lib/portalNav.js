import { LayoutDashboard, Utensils, LineChart, Phone, FileText, Users, CalendarRange, BookOpen, Inbox, BarChart3, UserCog, ClipboardList, MessageCircle, Mail, Building2, ShieldCheck } from 'lucide-react';
import { canAccessPortal } from './permissions';

// Single source of truth for the portal shell: who sees what, matching CLAUDE.md §5 exactly.
// Route guards in router.jsx derive their role lists from this via ROUTE_ROLES below, so the
// nav and the route guards can never drift apart.
export const NAV_BY_ROLE = {
  client: [
    { to: '/app/overview', label: 'Overview', icon: LayoutDashboard },
    { to: '/app/meals', label: "My daily plan", icon: Utensils },
    { to: '/app/progress', label: 'My progress', icon: LineChart },
    { to: '/app/calls', label: 'Calendar', icon: CalendarRange },
    { to: '/app/messages', label: 'Messages', icon: MessageCircle },
    { to: '/app/reports', label: 'Reports', icon: FileText },
    { to: '/app/payments', label: 'My payments', icon: FileText },
    { to: '/app/referrals', label: 'Invite a friend', icon: Users },
  ],
  dietitian: [
    { to: '/app/overview', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/app/clients', label: 'Clients', icon: Users },
    { to: '/app/payments', label: 'Payments', icon: FileText },
    { to: '/app/referrals', label: 'Referrals', icon: Users },
    { to: '/app/users', label: 'Manage clients', icon: UserCog },
    { to: '/app/plan', label: 'Weekly plan builder', icon: CalendarRange },
    { to: '/app/recipes', label: 'Recipe library', icon: BookOpen },
    { to: '/app/activities', label: 'Activity library', icon: BookOpen },
    { to: '/app/calls', label: 'Schedule calls', icon: Phone },
    { to: '/app/messages', label: 'Messages', icon: MessageCircle },
    { to: '/app/reports', label: 'Report reviews', icon: FileText },
  ],
  admin: [
    { to: '/app/payments', label: 'Payments', icon: FileText },
    { to: '/app/referrals', label: 'Referrals', icon: Users },
    { to: '/app/overview', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/app/enquiries', label: 'Enquiry pipeline', icon: Inbox },
    { to: '/app/calls', label: 'Calls', icon: Phone },
    { to: '/app/messages', label: 'Messages', icon: MessageCircle },
    { to: '/app/clients', label: 'Clients', icon: Users },
    { to: '/app/users', label: 'Manage users', icon: UserCog },
    { to: '/app/plans', label: 'Membership plans', icon: ClipboardList },
    { to: '/app/plan', label: 'Weekly plan builder', icon: CalendarRange },
    { to: '/app/recipes', label: 'Recipe library', icon: BookOpen },
    { to: '/app/activities', label: 'Activity library', icon: BookOpen },
    { to: '/app/reports', label: 'Report reviews', icon: FileText },
    { to: '/app/insights', label: 'Growth insights', icon: BarChart3 },
    // Not in CLAUDE.md §5's fixed admin screen list — added because the notification-engine work
    // (docs/worklog/2026-08-23.md) explicitly asked for an admin view of the email log.
    { to: '/app/email-log', label: 'Email log', icon: Mail },
    // Also outside §5's list: a read-only view of the ZenX-managed company details this portal is
    // branded with (name, URL, website) — see OrganisationScreen.jsx.
    { to: '/app/organisation', label: 'Your organisation', icon: Building2 },
    { to: '/app/permissions', label: 'Team permissions', icon: ShieldCheck },
  ],
};

export function portalItemsFor(user) {
  if (user?.billingRestricted) return NAV_BY_ROLE.client.filter(({ to }) => to === '/app/payments');
  return (NAV_BY_ROLE[user?.role] ?? []).filter(({ to }) => canAccessPortal(user, to));
}

// { overview: ['client','dietitian','admin'], meals: ['client'], calls: ['client','dietitian','admin'], ... }
export const ROUTE_ROLES = Object.entries(NAV_BY_ROLE).reduce((acc, [role, items]) => {
  for (const { to } of items) {
    const path = to.replace('/app/', '');
    acc[path] = acc[path] ? [...acc[path], role] : [role];
  }
  return acc;
}, {});
