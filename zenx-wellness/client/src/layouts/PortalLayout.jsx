import { PhoneNav } from '@/components/portal/shared/PhoneNav';
import { Suspense, useState } from 'react';
import { PortalPageLoading } from '@/components/PortalPageLoading';
import { Button } from '@/components/ui/button';
import { Outlet } from 'react-router-dom';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { Sidebar } from '@/components/portal/shared/Sidebar';
import { PortalHeader } from '@/components/portal/shared/PortalHeader';
import { MobileNav } from '@/components/portal/shared/MobileNav';
import { useAuth } from '@/hooks/useAuth';
import { useCallReminders } from '@/hooks/useCallReminders';
import { useInAppNotificationToasts } from '@/hooks/useNotifications';
import { useMessageLive } from '@/hooks/useMessageLive';
import { PresenceProvider } from '@/context/PresenceContext';
import { TimezoneMismatchBanner } from '@/components/shared/TimezoneMismatchBanner';
import { AdminChatButton } from '@/components/portal/dietitian/AdminChatButton';
import { WellnessFooter } from '@/components/portal/shared/WellnessFooter';
import { hasPermission } from '@/lib/permissions';

function PortalLive() {
  const { user } = useAuth();
  const canCareMessage = user.role === 'client' || (user.role === 'dietitian' && hasPermission(user, 'messages.use'));
  const canLiveMessage = canCareMessage || (user.role === 'admin' && hasPermission(user, 'messages.use'));
  // Admin is excluded: their "own calls" query is intentionally unscoped (every call on the
  // platform), which would fire a reminder for every client's call, not just theirs.
  useCallReminders(user.role === 'client' || (user.role === 'dietitian' && hasPermission(user, 'calls.view')));
  useInAppNotificationToasts(Boolean(user));
  useMessageLive(canLiveMessage);
  return null;
}

export function PortalLayout() {
  const { user, logout } = useAuth();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  if (user.billingRestricted) return <div className="min-h-screen bg-background"><header className="flex items-center justify-between border-b border-line bg-card p-5"><strong>{user.name} · Payments</strong><Button variant="outline" onClick={logout}>Sign out</Button></header><main><Suspense fallback={<PortalPageLoading />}><Outlet /></Suspense></main></div>;

  return (
    <PresenceProvider>
      <div className={`wellness-portal grid min-h-screen bg-background motion-safe:transition-[grid-template-columns] motion-safe:duration-200 ${sidebarCollapsed ? 'min-[1050px]:grid-cols-[0px_minmax(0,1fr)]' : 'min-[1050px]:grid-cols-[224px_minmax(0,1fr)]'}`}>
        <PortalLive />
        {/* sticky + h-screen pins the rail while the page scrolls. Without it the aside is an
            ordinary grid item as tall as the whole page, so the nav scrolled out of view with the
            content and the footer card sat at the very bottom of the document. */}
        <aside id="desktop-navigation" inert={sidebarCollapsed} aria-hidden={sidebarCollapsed} className="hidden min-w-0 overflow-hidden min-[1050px]:sticky min-[1050px]:top-0 min-[1050px]:block min-[1050px]:h-screen">
          <div className="h-full w-56"><Sidebar /></div>
        </aside>

        {/* No overflow-* here. An ancestor with overflow other than `visible` becomes the scroll
            container for any sticky descendant, so `overflow-auto` on this column silently broke
            the sticky header below it — the column never scrolls itself (it grows with content
            and the page scrolls), so the header had nothing to stick to. */}
        <div className="flex min-h-screen min-w-0 flex-col">
          <TimezoneMismatchBanner />
          <PortalHeader onOpenMobileNav={() => setMobileNavOpen(true)} sidebarCollapsed={sidebarCollapsed} onToggleSidebar={() => setSidebarCollapsed((collapsed) => !collapsed)} />
          <main className="flex-1">
            <Suspense fallback={<PortalPageLoading />}><Outlet /></Suspense>
          </main>
          <WellnessFooter />
          {/* Phone-only tab bar. The hamburger + drawer above it is untouched — it still reaches
              every nav entry, including the ones past the bar's first five. */}
          <div className="hidden min-[650px]:contents"><MobileNav /></div>
          <PhoneNav onMore={() => setMobileNavOpen(true)} />
          {(user.role === 'dietitian' || user.role === 'admin') && hasPermission(user, 'messages.use') && <AdminChatButton />}
        </div>

        <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
          <SheetContent side="left" showCloseButton={false} className="w-64 border-r border-sidebar-line bg-sidebar-bg p-0">
            <SheetTitle className="sr-only">Navigation</SheetTitle>
            <Sidebar onNavigate={() => setMobileNavOpen(false)} />
          </SheetContent>
        </Sheet>
      </div>
    </PresenceProvider>
  );
}
