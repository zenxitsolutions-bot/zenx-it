import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { portalItemsFor } from '@/lib/portalNav';

const paths = { client: ['meals', 'progress', 'calls', 'payments'], dietitian: ['clients', 'plan', 'calls', 'recipes'], admin: ['enquiries', 'clients', 'plan', 'calls'] };
export function DashboardShortcuts() {
  const { user } = useAuth();
  const allowed = portalItemsFor(user);
  const items = (paths[user.role] || []).map((path) => allowed.find((item) => item.to === `/app/${path}`)).filter(Boolean);
  if (!items.length) return null;
  return <nav className="dashboard-shortcuts" aria-label="Quick access">
    {items.map(({ to, label, icon: Icon }) => <Link key={to} to={`/${user.companySlug}${to}`} className="dashboard-shortcut">
      <span className="shortcut-icon"><Icon className="size-5" aria-hidden="true" /></span><span>{label}</span><ArrowUpRight className="ml-auto size-4 shrink-0 opacity-60" aria-hidden="true" />
    </Link>)}
  </nav>;
}
