import { AdminChatButton } from '../dietitian/AdminChatButton';
import { hasPermission } from '@/lib/permissions';
import { getPortalHome } from '@/lib/portalHome';
import { Link, useLocation } from 'react-router-dom';
import { Menu, PanelLeftClose, PanelLeftOpen, CalendarDays } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { portalItemsFor } from '@/lib/portalNav';
import { useViewerTimezone } from '@/hooks/useViewerTimezone';

export function PortalHeader({ onOpenMobileNav, sidebarCollapsed = false, onToggleSidebar }) {

  const { user } = useAuth();
  const { timezone } = useViewerTimezone();
  const location = useLocation();
  const current = portalItemsFor(user).find((item) => location.pathname === `/${user.companySlug}${item.to}` || location.pathname.startsWith(`/${user.companySlug}${item.to}/`));
  const roleLabel = user.isMainAdmin ? 'Main admin' : user.role[0].toUpperCase() + user.role.slice(1);

  return (
    <header className="workspace-header sticky top-0 z-30 flex h-18 items-center justify-between border-b border-line bg-white/90 px-5 py-3 backdrop-blur min-[1050px]:px-9">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileNav}
          className="grid size-10 shrink-0 place-items-center rounded-lg text-forest transition-colors hover:bg-cream min-[1050px]:hidden"
          aria-label="Open menu"
        >
          <Menu className="size-5" aria-hidden="true" />
        </button>
        <button type="button" onClick={onToggleSidebar} aria-label={sidebarCollapsed ? 'Expand side menu' : 'Collapse side menu'} aria-expanded={!sidebarCollapsed} aria-controls="desktop-navigation" title={sidebarCollapsed ? 'Expand menu' : 'Collapse menu'} className="hidden size-10 shrink-0 place-items-center rounded-lg text-forest transition-colors hover:bg-cream focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand min-[1050px]:grid">
          {sidebarCollapsed ? <PanelLeftOpen className="size-5" aria-hidden="true" /> : <PanelLeftClose className="size-5" aria-hidden="true" />}
        </button>
        <Link to={getPortalHome(user.role, user.companySlug)} aria-label="Go to dashboard" className="phone-brand min-w-0 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"><strong>ZenX</strong><span className="max-w-20 truncate">{(roleLabel)}</span></Link>
        {/* Page context, not a page title: the screen below already carries its own <h1>, so this
            stays a quiet breadcrumb rather than competing with it. */}
        <div className="min-w-0 phone-header-context">
          <p className="text-sm font-semibold text-forest">
            <span className="text-sm font-medium text-muted-foreground">{(roleLabel)} portal</span>
            {current && (
              <>
                <span aria-hidden="true" className="px-1.5 text-sm text-dim">
                  /
                </span>
                <span>{(current.label)}</span>
              </>
            )}
          </p>
          <p className="break-words text-[11px] text-muted-foreground">Local time: {timezone} · automatic</p>
        </div>
      </div>

      <div className="ml-2 flex shrink-0 items-center gap-3">
        {['admin', 'dietitian'].includes(user.role) && hasPermission(user, 'messages.use') && <AdminChatButton inline />}
        <div className="workspace-date ml-4 hidden items-center gap-2 text-sm text-muted-foreground min-[850px]:flex">
          <CalendarDays className="size-4 text-brand" aria-hidden="true" />
          <time dateTime={new Date().toISOString()}>{new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric', timeZone: timezone }).format(new Date())}</time>
        </div>
      </div>
    </header>
  );
}
