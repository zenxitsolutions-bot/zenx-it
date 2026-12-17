import { ShieldCheck, CalendarDays } from 'lucide-react';
import { CarePageHero } from '@/components/portal/shared/CarePageHero';

export function AdminWorkspaceHero({ greeting, name, date, timezone }) {
  return <CarePageHero eyebrow="YOUR PRACTICE, CONNECTED" title={`${greeting}, ${name}.`} description="Keep your people, enquiries and daily operations moving forward." icon={ShieldCheck}>
    <span className="admin-hero-date"><CalendarDays size={18} aria-hidden="true" />{date}</span>
    <p>{timezone}</p><strong>Clarity for the day ahead.</strong>
  </CarePageHero>;
}
