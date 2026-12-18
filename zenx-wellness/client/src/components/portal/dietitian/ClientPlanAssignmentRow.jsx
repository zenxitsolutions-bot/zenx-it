import { CalendarDays, Pencil, ArrowUpRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { formatCalendarDate } from '@/lib/calendarDate';
import { plannerAssignmentHref } from '@/lib/clientPlanOverview';
import { hasPermission } from '@/lib/permissions';

export function ClientPlanAssignmentRow({ plan, clientId, companySlug, user }) {
  const author = plan.dietitian?._id ?? plan.dietitian;
  const canEdit = hasPermission(user, 'diet_plans.edit') && (user.role === 'admin' || author === user._id)
    && (!plan.published || hasPermission(user, 'diet_plans.publish'));
  return <li className="min-w-0 rounded-xl border border-line bg-card p-3">
    <div className="flex items-start justify-between gap-2">
      <h4 className="line-clamp-2 min-h-10 min-w-0 break-words text-xs font-semibold leading-5 text-forest" title={plan.title || 'Untitled weekly plan'}>{plan.title || 'Untitled weekly plan'}</h4>
      <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${plan.published ? 'bg-sage text-brand-strong' : 'bg-mist text-muted-foreground'}`}>{plan.published ? 'Published' : 'Draft'}</span>
    </div>
    <p className="mt-1.5 flex min-h-8 items-start gap-1 text-[11px] leading-relaxed text-muted-foreground"><CalendarDays aria-hidden="true" className="mt-0.5 size-3 shrink-0" /><span>{formatCalendarDate(plan.week)} – {formatCalendarDate(plan.weekEnd || plan.week)}</span></p>
    <div className="mt-2 flex justify-end gap-1.5">
      <Button asChild variant="outline" size="sm" className="min-h-10 px-2.5 text-xs min-[650px]:min-h-8"><Link aria-label={`Open ${plan.title || 'weekly plan'}`} to={plannerAssignmentHref(companySlug, clientId, plan)}>Open<ArrowUpRight aria-hidden="true" /></Link></Button>
      {canEdit && <Button asChild size="sm" className="min-h-10 px-2.5 text-xs min-[650px]:min-h-8"><Link aria-label={`Edit ${plan.title || 'weekly plan'}`} to={plannerAssignmentHref(companySlug, clientId, plan, true)}><Pencil aria-hidden="true" />Edit</Link></Button>}
    </div>
  </li>;
}
