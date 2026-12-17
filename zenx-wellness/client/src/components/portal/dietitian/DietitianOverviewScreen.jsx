import { CarePageHero } from '@/components/portal/shared/CarePageHero';
import { CalendarCheck, ArrowRight } from 'lucide-react';
import { canAccessPortal } from '@/lib/permissions';
import { DashboardShortcuts } from '@/components/portal/shared/DashboardShortcuts';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import { StatCard } from '@/components/portal/shared/StatCard';
import { EmptyState } from '@/components/portal/shared/EmptyState';
import { UserAvatar } from '@/components/portal/shared/UserAvatar';
import { useAuth } from '@/hooks/useAuth';
import { useViewerTimezone } from '@/hooks/useViewerTimezone';
import { useDietitianOverview } from '@/hooks/useInsights';
import { useClients } from '@/hooks/useClients';
import { formatRelativeDay, formatTime } from '@/lib/format';
import { timezoneOffsetLabel } from '@/lib/timezone';
import { formatCalendarDate } from '@/lib/calendarDate';
import { ClientProgressChart } from './ClientProgressChart';
import { PlansOverviewChart } from './PlansOverviewChart';

const STATUS_VARIANT = { scheduled: 'default', completed: 'secondary', cancelled: 'outline' };

function SectionHeader({ title, subtitle, to, linkLabel }) {
  const { user } = useAuth();
  return (
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div>
        <h2 className="text-xl">{title}</h2>
        {subtitle && <p className="text-xs text-muted-foreground">{subtitle}</p>}
      </div>
      {to && canAccessPortal(user, to) && (
        <Link to={to} className="text-sm font-semibold text-forest hover:underline">
          {linkLabel ?? 'View all'} →
        </Link>
      )}
    </div>
  );
}

function PersonRow({ userId = null, name, meta, trailing }) {
  return (
    <div className="dietitian-person-row flex items-center gap-3 rounded-xl bg-cream p-3">
      <UserAvatar userId={userId} name={name} className="size-9 text-forest" />
      <div className="min-w-0 flex-1">
        <strong className="block truncate text-sm text-forest">{name}</strong>
        <span className="text-xs text-muted-foreground">{meta}</span>
      </div>
      {trailing}
    </div>
  );
}

export function DietitianOverviewScreen() {
  const { user } = useAuth();
  const { timezone } = useViewerTimezone();
  const { data, isLoading, isError, refetch } = useDietitianOverview();
  const clientsQuery = useClients();

  const appHref = (path) => `/${user.companySlug}/app/${path}`;

  // Sorted here rather than server-side: the clients list is already fetched for the roster count,
  // and a dietitian's own caseload is small enough that a second "recent clients" endpoint would
  // be pure overhead.
  const recentClients = [...(clientsQuery.data ?? [])]
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .slice(0, 4);

  return (
    <div className="portal-page portal-overview dietitian-dashboard">
      <CarePageHero eyebrow="YOUR PRACTICE AT A GLANCE" title={`Welcome back, ${user.name.split(' ')[0]}.`} description="A clear view of your clients, plans and the care that needs your attention today." icon={CalendarCheck} action={canAccessPortal(user, appHref('plan')) ? <Button asChild><Link to={appHref('plan')}>Open plan builder <ArrowRight size={16} aria-hidden="true" /></Link></Button> : null}><strong>Thoughtful care. Every day.</strong><p>Start with client requests, review your appointments and keep each plan moving forward.</p></CarePageHero>

      <DashboardShortcuts />
      {isLoading ? (
        <Skeleton className="h-96 w-full" />
      ) : isError ? (
        <EmptyState
          title="Couldn't load your dashboard"
          description="Something went wrong on our end."
          action={
            <button type="button" onClick={() => refetch()} className="text-sm font-semibold text-coral hover:underline">
              Try again
            </button>
          }
        />
      ) : (
        <div className="grid gap-3">
          <div className="phone-stats grid gap-3 min-[700px]:grid-cols-3">
            <StatCard
              label="Total clients"
              value={data.stats.clients.total}
              size="lg"
              delta={data.stats.clients.changePct}
              deltaHint={`Compared with ${data.stats.clients.windowDays} days ago`}
              hint={`${data.stats.clients.addedThisWindow} joined in the last ${data.stats.clients.windowDays} days`}
            />
            <StatCard
              label="Today's appointments"
              value={data.stats.appointmentsToday.total}
              size="lg"
              delta={data.stats.appointmentsToday.changePct}
              deltaHint="Compared with the same weekday last week"
              hint={`${data.stats.appointmentsToday.sameDayLastWeek} on this day last week`}
            />
            <StatCard
              label="Active plans"
              value={data.stats.activePlans.total}
              size="lg"
              delta={data.stats.activePlans.changePct}
              deltaHint={`Publishing volume vs the previous ${data.stats.activePlans.windowDays} days`}
              hint={`${data.stats.activePlans.publishedThisWindow} published in the last ${data.stats.activePlans.windowDays} days`}
            />
          </div>

          <div className="grid items-stretch gap-3 min-[1200px]:grid-cols-3">
          <section className="min-w-0 rounded-card border border-line bg-white p-5 shadow-soft">
            <SectionHeader
              title="Needs attention"
              subtitle="Meal swap requests from your clients"
              to={appHref('plan')}
              linkLabel="Open planner"
            />
            {(data.attentionItems ?? []).length === 0 ? (
              <div className="mt-4">
                <EmptyState title="All clear" description="No meal swap requests right now." />
              </div>
            ) : (
              <div className="mt-4 grid gap-2">
                {data.attentionItems.map((item, i) => {
                  const dateLabel = item.mealDate
                    ? formatCalendarDate(item.mealDate, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
                    : item.day;
                  return (
                    <PersonRow
                      key={`${item.planId}-${item.day}-${item.time}-${i}`}
                      userId={item.clientId ?? null}
                      name={item.clientName ?? 'Client'}
                      meta={`${item.mealTitle} · ${item.mealType} · ${dateLabel} · ${item.time}`}
                      trailing={
                        <Link
                          to={appHref(
                            `plan?plan=${item.planId}&client=${item.clientId}&week=${item.week}&day=${encodeURIComponent(item.day)}&time=${encodeURIComponent(item.time)}`
                          )}
                          className="shrink-0 text-sm font-semibold text-forest hover:underline"
                        >
                          Review →
                        </Link>
                      }
                    />
                  );
                })}
              </div>
            )}
          </section>

            <section className="min-w-0 rounded-card border border-line bg-white p-5 shadow-soft">
              <SectionHeader title="Today's appointments" to={appHref('calls')} />

              {data.todaysAppointments.length === 0 ? (
                <div className="mt-4">
                  <EmptyState title="No calls today" description="Enjoy the breathing room." />
                </div>
              ) : (
                <div className="mt-4 grid gap-2">
                  {data.todaysAppointments.map((call) => {
                    // A follow-up call booked directly against an enquiry (spec
                    // §2026-round2-fixes item 1) has no client yet — fall back to the enquiry's
                    // name rather than a generic "Client" placeholder.
                    const person = call.client ?? call.enquiry;
                    return (
                      <PersonRow
                        key={call._id}
                        userId={call.client?._id ?? null}
                        name={person?.name ?? 'Client'}
                        meta={`${formatTime(call.scheduledAt, timezone)} · Your local time (${timezone}, ${timezoneOffsetLabel(timezone, new Date(call.scheduledAt))})`}
                        trailing={
                          <Badge variant={STATUS_VARIANT[call.status]} className="capitalize">
                            {call.status}
                          </Badge>
                        }
                      />
                    );
                  })}
                </div>
              )}
            </section>

            <section className="min-w-0 rounded-card border border-line bg-white p-5 shadow-soft">
              <SectionHeader
                title="Client progress"
                subtitle="Entries your clients logged over the last 7 days"
                to={appHref('clients')}
                linkLabel="View clients"
              />
              <div className="mt-2">
                <ClientProgressChart data={data.progressSeries} height={150} />
              </div>
            </section>

          </div>
          <div className="grid gap-3 min-[900px]:grid-cols-2">
            <section className="rounded-card border border-line bg-white p-5 shadow-soft">
              <SectionHeader title="Recent clients" to={appHref('clients')} />

              {clientsQuery.isLoading ? (
                <Skeleton className="mt-4 h-20 w-full" />
              ) : recentClients.length === 0 ? (
                <div className="mt-4">
                  <EmptyState title="No clients yet" description="Clients assigned to you will show up here." />
                </div>
              ) : (
                <div className="mt-4 grid gap-2">
                  {recentClients.map((client) => (
                    <PersonRow
                      key={client._id}
                      userId={client._id ?? null}
                      name={client.name}
                      meta={client.email}
                      trailing={
                        <span className="shrink-0 text-xs text-muted-foreground">
                          {formatRelativeDay(client.createdAt)}
                        </span>
                      }
                    />
                  ))}
                </div>
              )}
            </section>

            <section className="min-w-0 rounded-card border border-line bg-white p-5 shadow-soft">
              <SectionHeader
                title="Plans overview"
                subtitle="Active covers this week onwards; completed weeks have ended"
                to={appHref('saved-plans')}
                linkLabel="View plans"
              />
              <div className="mt-4">
                <PlansOverviewChart breakdown={data.planBreakdown} />
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
