import { prefetchPortalPage } from '@/routes/portalPageModules';
import { NavLink } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { useUnreadMessageCount } from '@/hooks/useMessages';
import { useSupportUnreadCount } from '@/hooks/useSupportMessages';
import { portalItemsFor } from '@/lib/portalNav';
import { hasPermission } from '@/lib/permissions';

// Bottom tab bar for phones, below the 1050px sidebar breakpoint.
//
// It is a second view of NAV_BY_ROLE, never its own list: the first five entries of whatever the
// signed-in role already sees, in the order that file defines. So it can't offer a screen the
// sidebar doesn't, or survive a nav change the sidebar picked up. Anything past the fifth entry
// stays reachable through the existing hamburger + drawer, which is unchanged.
const MAX_TABS = 5;

export function MobileNav() {

  const { user } = useAuth();
  const items = portalItemsFor(user).slice(0, MAX_TABS);
  const canMessage = user.role === 'client' || hasPermission(user, 'messages.use');
  const { data: unread } = useUnreadMessageCount(canMessage && (user.role === 'client' || user.role === 'dietitian'));
  const { data: supportUnread } = useSupportUnreadCount(canMessage && (user.role === 'dietitian' || user.role === 'admin'));
  const unreadCount =
    user.role === 'admin' ? (supportUnread?.count ?? 0) : (unread?.count ?? 0);

  if (items.length === 0) return null;

  return (
    <nav
      aria-label="Primary"
      // pb-[env(safe-area-inset-bottom)] keeps the tabs above the home indicator on iOS rather
      // than under it, where the bottom row of targets is unreachable.
      className="sticky bottom-0 z-30 border-t border-line bg-white/90 pb-[env(safe-area-inset-bottom)] backdrop-blur min-[1050px]:hidden"
    >
      <ul className="flex items-stretch justify-around">
        {items.map(({ to, label, icon: Icon }) => (
          <li key={to} className="flex-1">
            <NavLink onPointerEnter={() => prefetchPortalPage(to)} onFocus={() => prefetchPortalPage(to)} onTouchStart={() => prefetchPortalPage(to)}
              to={`/${user.companySlug}${to}`}
              className={({ isActive }) =>
                `flex h-15 flex-col items-center justify-center gap-1 px-1 text-[11px] transition-colors ${
                  isActive ? 'font-semibold text-coral' : 'text-muted-foreground'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <span
                    className={`relative grid h-7 w-12 place-items-center rounded-lg transition-colors ${
                      isActive ? 'bg-coral text-white shadow-sm' : 'text-muted-foreground'
                    }`}
                  >
                    <Icon className="size-5" aria-hidden="true" />
                    {to === '/app/messages' && unreadCount > 0 && (
                      <span
                        className="absolute top-0 right-2.5 size-2 rounded-full bg-coral ring-2 ring-white"
                        aria-hidden="true"
                      />
                    )}
                  </span>
                  {/* The label is truncated to the tab width rather than wrapped: a two-line tab
                      would make the bar taller than its neighbours on a 360px screen. */}
                  <span className="w-full truncate text-center">{(label)}</span>
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
