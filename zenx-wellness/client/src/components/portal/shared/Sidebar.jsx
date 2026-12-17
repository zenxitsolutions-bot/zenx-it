import { getPortalHome } from '@/lib/portalHome';
import { useState } from 'react';
import { NavigationSearch } from './NavigationSearch';
import { AdminSidebarGroups } from './AdminSidebarGroups';
import { SidebarNavItem } from './SidebarNavItem';
import { SidebarAccountFooter } from './SidebarAccountFooter';
import { Link } from 'react-router-dom';
import { ExternalLink } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useUnreadMessageCount } from '@/hooks/useMessages';
import { useSupportUnreadCount } from '@/hooks/useSupportMessages';
import { useMyCompany } from '@/hooks/useCompany';
import { portalItemsFor } from '@/lib/portalNav';
import { hasPermission } from '@/lib/permissions';

// The href always keeps its scheme (admin-server normalises it in on the way through), but showing
// 'https://acme.com/' in a 200px-wide sidebar wastes the space on characters nobody reads — the
// label drops the scheme and any trailing slash, the link itself is untouched.
function formatWebsiteLabel(website) {
  return website.replace(/^https?:\/\//i, '').replace(/\/$/, '');
}

// Rendered both as the fixed desktop aside and inside the mobile Sheet drawer — onNavigate lets
// the drawer close itself when a link is clicked.
export function Sidebar({ onNavigate }) {
  const { user } = useAuth();

  const [search, setSearch] = useState('');
  const items = portalItemsFor(user).filter((item) => item.label.toLowerCase().includes(search.trim().toLowerCase()));
  const navigate = () => { setSearch(''); onNavigate?.(); };
  const canCareMessage = user.role === 'client' || (user.role === 'dietitian' && hasPermission(user, 'messages.use'));
  const canSupportMessage = (user.role === 'dietitian' || user.role === 'admin') && hasPermission(user, 'messages.use');
  const { data: unread } = useUnreadMessageCount(canCareMessage);
  const { data: supportUnread } = useSupportUnreadCount(canSupportMessage);
  const unreadCount = unread?.count ?? 0;
  const supportUnreadCount = supportUnread?.count ?? 0;
  // Mirrored from ZenX on SSO handoff (server: models/Company.js). Undefined while loading and
  // null for an account whose company was never mirrored — both fall back to ZenX Dietitian's own
  // branding rather than flashing an empty header.
  const { data: company } = useMyCompany();

  return (
    <div className="wellness-sidebar flex h-full flex-col overflow-hidden border-r border-sidebar-line bg-sidebar-bg px-3 py-3 text-sidebar-text">
      <div className="mb-3 flex flex-col items-center text-center">
        <Link to={getPortalHome(user.role, user.companySlug)} onClick={onNavigate} aria-label="Go to dashboard" className="flex w-full flex-col items-center font-display tracking-wide text-forest">
          {company?.logoUrl ? (
            <img
              src={company.logoUrl}
              alt={company?.name || "Home"}
              className="h-16 w-full max-w-[140px] object-contain"
            />
          ) : (
            <span className="text-base font-semibold leading-snug text-forest">
              ZENX<span className="text-brand-2">.</span>
            </span>
          )}
        </Link>

        {company?.website && (
          <a
            href={company.website}
            target="_blank"
            rel="noreferrer noopener"
            className="mt-1.5 flex max-w-full items-center justify-center gap-1 text-xs text-sidebar-text hover:text-forest"
          >
            <span className="truncate">{formatWebsiteLabel(company.website)}</span>
            <ExternalLink className="size-3 shrink-0" aria-hidden="true" />
          </a>
        )}
      </div>

      <NavigationSearch value={search} onChange={setSearch} />
      <nav aria-label="Main navigation" className="grid min-h-0 flex-1 auto-rows-max gap-0.5 overflow-y-auto">
        {!items.length && <p role="status" className="px-3 py-5 text-sm text-muted-foreground">No matching pages. Try another name.</p>}
        {user.role === 'admin' ? <AdminSidebarGroups items={items} companySlug={user.companySlug} onNavigate={navigate} unreadCount={supportUnreadCount} /> : items.map((item)=><SidebarNavItem key={item.to} item={item} companySlug={user.companySlug} onNavigate={navigate} unreadCount={unreadCount} />)}
      </nav>

      <SidebarAccountFooter />
    </div>
  );
}
