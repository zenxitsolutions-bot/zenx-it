import { BarChart3, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CarePageHero } from '@/components/portal/shared/CarePageHero';
import { GrowthInsightSummary } from './GrowthInsightSummary';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/portal/shared/EmptyState';
import { useAdminOverview } from '@/hooks/useInsights';
import { EnquiryGrowthChart } from './EnquiryGrowthChart';
import { DietitianWorkloadChart } from './DietitianWorkloadChart';
import { StatusBreakdownChart } from './StatusBreakdownChart';

export function GrowthInsightsScreen() {
  const { data, isLoading, isError, isFetching, refetch } = useAdminOverview();

  const totalThisPeriod = data?.growthSeries.reduce((sum, w) => sum + w.enquiries, 0) ?? 0;

  return (
    <div className="portal-page admin-growth-page">
      <CarePageHero eyebrow="GROWTH INSIGHTS" title="See the bigger picture." description="Understand enquiry trends, pipeline stages and how client care is shared across your team." icon={BarChart3} action={<Button variant="outline" disabled={isFetching} onClick={() => refetch()}><RefreshCw size={16} className={isFetching ? 'animate-spin' : ''} aria-hidden="true" />Refresh insights</Button>} />

      {isLoading ? (
        <Skeleton className="h-96 w-full" />
      ) : isError ? (
        <EmptyState
          title="Couldn't load insights"
          description="Something went wrong on our end."
          action={
            <button type="button" onClick={() => refetch()} className="text-sm font-semibold text-coral hover:underline">
              Try again
            </button>
          }
        />
      ) : (
        <div className="growth-insight-grid">
          <GrowthInsightSummary data={data} totalThisPeriod={totalThisPeriod} />
          <section className="rounded-card bg-white p-6 shadow-soft">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl">Enquiry volume</h2>
                <span className="text-xs text-muted-foreground">Last 8 weeks, by week received</span>
              </div>
              <strong className="text-sage-deep">{totalThisPeriod} total</strong>
            </div>
            <div className="mt-4">
              <EnquiryGrowthChart data={data.growthSeries} large />
            </div>
          </section>

          <section className="rounded-card bg-white p-6 shadow-soft">
            <h2 className="text-xl">Pipeline breakdown</h2>
            <span className="text-xs text-muted-foreground">Every enquiry, by current stage</span>
            <div className="mt-4">
              <StatusBreakdownChart data={data.statusBreakdown} />
            </div>
          </section>

          <section className="rounded-card bg-white p-6 shadow-soft">
            <div className="flex items-center justify-between">
              <h2 className="text-xl">Dietitian workload</h2>
              <span className="text-xs text-muted-foreground">{data.activeClients} active clients total</span>
            </div>
            {data.dietitianWorkload.length === 0 ? (
              <p className="mt-4 text-sm text-muted-foreground">No dietitians yet.</p>
            ) : (
              <div className="mt-4">
                <DietitianWorkloadChart data={data.dietitianWorkload} />
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
