import { UserRound } from 'lucide-react';
import { cn } from '@/lib/utils';

export function EnquiryReferral({ enquiry, className }) {
  if (!enquiry.referrerName) return null;
  return <span className={cn('flex min-w-0 items-start gap-1.5 text-xs font-normal leading-relaxed text-brand-strong', className)}>
    <UserRound className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
    <span className="min-w-0 [overflow-wrap:anywhere]">Referred by <strong className="font-semibold">{enquiry.referrerName}</strong></span>
  </span>;
}
