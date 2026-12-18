import { Skeleton } from '@/components/ui/skeleton';

export function PortalPageLoading() {
  return <div className="portal-page" role="status" aria-label="Loading page">
    <span className="sr-only">Loading page...</span>
    <Skeleton className="h-9 w-56" />
    <Skeleton className="mt-3 h-4 w-72 max-w-full" />
    <div className="mt-6 grid gap-4 sm:grid-cols-3" aria-hidden="true">{[1, 2, 3].map((key) => <Skeleton key={key} className="h-28 rounded-card" />)}</div>
    <Skeleton className="mt-5 h-64 w-full rounded-card" aria-hidden="true" />
  </div>;
}
