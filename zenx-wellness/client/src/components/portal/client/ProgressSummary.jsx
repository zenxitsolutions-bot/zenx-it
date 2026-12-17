import { Activity, CalendarCheck, Scale, TrendingUp } from 'lucide-react';
import { StatCard } from '@/components/portal/shared/StatCard';

export function ProgressSummary({ stats }) {
  return (
    <section aria-label="Progress at a glance" className="progress-summary">
      <StatCard label="Latest weight" value={`${stats.latest.weight} kg`} hint="Your most recent check-in" icon={Scale} size="lg" />
      <StatCard label="Since you started" value={`${stats.weightChangeTotal > 0 ? '+' : ''}${stats.weightChangeTotal.toFixed(1)} kg`} hint="Change from your first entry" icon={TrendingUp} size="lg" />
      <StatCard label="Check-ins" value={stats.checkInsLast30Days} hint="In the last 30 days" icon={CalendarCheck} size="lg" />
      <StatCard label="Energy" value={stats.latest.energy != null ? `${stats.latest.energy} / 10` : '—'} hint="From your latest entry" icon={Activity} size="lg" />
    </section>
  );
}
