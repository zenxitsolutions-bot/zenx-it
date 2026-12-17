import { Inbox, Users, TrendingUp, UserRound } from 'lucide-react';
import { StatCard } from '@/components/portal/shared/StatCard';

export function GrowthInsightSummary({ data, totalThisPeriod }) {
  return <section className="growth-insight-summary" aria-label="Growth at a glance">
    <StatCard label="Enquiries" value={totalThisPeriod} hint="Received in the last 8 weeks" icon={Inbox} />
    <StatCard label="Active clients" value={data.activeClients} hint="Current active client count" icon={Users} />
    <StatCard label="Conversion rate" value={data.conversionRate != null ? `${Number(data.conversionRate).toFixed(1)}%` : '—'} hint="From your enquiry pipeline" icon={TrendingUp} />
    <StatCard label="Dietitians" value={data.dietitianWorkload.length} hint="Included in the workload report" icon={UserRound} />
  </section>;
}
