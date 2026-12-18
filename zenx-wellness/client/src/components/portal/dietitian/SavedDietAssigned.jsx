import { Link, useParams, useSearchParams } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { formatCalendarDate } from '@/lib/calendarDate';
import { plannerAssignmentHref } from '@/lib/clientPlanOverview';

export function SavedDietAssigned({ editor, clientId }) {
  const { companySlug } = useParams();
  const [params] = useSearchParams();
  const reused = editor.publishedPlan.activityAssignmentSummary?.reused ?? 0;
  return <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-sage p-4">
    <div className="min-w-0">
      <p className="flex items-center gap-2 text-sm font-semibold text-brand-strong"><CheckCircle2 className="size-4 shrink-0" />Plan assigned to {editor.client?.name || 'the client'}</p>
      <p className="mt-1 text-xs text-brand-strong">{formatCalendarDate(editor.week)} – {formatCalendarDate(editor.weekEnd)} · Published</p>
      <p className="mt-2 text-xs text-brand-strong">The client can now see this calendar. You can edit it below and publish any further changes.</p>
      {reused > 0 && <p className="mt-2 text-xs text-brand-strong">{reused} existing {reused === 1 ? 'activity was' : 'activities were'} kept with current notes and progress.</p>}
    </div>
    <Button asChild variant="outline" size="sm"><Link to={plannerAssignmentHref(companySlug, clientId, editor.publishedPlan, false, '', params.get('tab'))}>Open published diet</Link></Button>
  </div>;
}
