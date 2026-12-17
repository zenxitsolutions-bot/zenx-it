import { CarePageHero } from '@/components/portal/shared/CarePageHero';
import { FileText } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/portal/shared/EmptyState';
import { useReports } from '@/hooks/useReports';
import { ReportUploadCard } from './ReportUploadCard';
import { ReportCard } from './ReportCard';
import { usePagination } from '@/hooks/usePagination';
import { PaginationControls } from '@/components/portal/shared/PaginationControls';

export function ReportsScreen() {
  const { data, isLoading, isError, refetch } = useReports();
  const pagination = usePagination(data ?? [], { pageSize: 12 });

  return (
    <div className="portal-page portal-collection-page client-records-page">
      <CarePageHero eyebrow="YOUR HEALTH RECORDS" title="Your care, all together." description="Keep reports, photos and your dietitian's feedback in one place." icon={FileText}>
        <strong>A clearer picture of you.</strong><p>Upload a report, add a little context and revisit feedback whenever you need it.</p>
      </CarePageHero>

      <div className="records-workspace">
        <ReportUploadCard />
        <section className="records-library"><div className="care-section-heading"><div><h2>Your documents</h2><p>Reports and feedback from your care team</p></div></div>

        {isLoading ? (
          <div className="grid gap-3">
            <Skeleton className="h-28 w-full" />
            <Skeleton className="h-28 w-full" />
          </div>
        ) : isError ? (
          <EmptyState
            title="Couldn't load your reports"
            description="Something went wrong on our end."
            action={
              <button type="button" onClick={() => refetch()} className="text-sm font-semibold text-coral hover:underline">
                Try again
              </button>
            }
          />
        ) : data.length === 0 ? (
          <EmptyState icon={FileText} title="No reports yet" description="Anything you upload will show up here." />
        ) : (
          <div className="portal-collection">
            {pagination.pageItems.map((report) => (
              <ReportCard key={report._id} report={report} />
            ))}
          </div>
        )}
        <PaginationControls {...pagination} onPageChange={pagination.setPage} itemLabel="reports" />
        </section>
      </div>
    </div>
  );
}
