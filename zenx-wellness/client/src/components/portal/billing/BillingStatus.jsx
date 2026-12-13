export function BillingStatus({ children, tone = 'neutral' }) {
  const colors = { neutral: 'bg-mist text-muted-foreground', success: 'bg-sage text-forest', warning: 'bg-amber-50 text-amber-900', paused: 'bg-rose-50 text-rose-900' };
  return <span className={'inline-flex rounded-lg px-2.5 py-1 text-xs font-medium '+colors[tone]}>{children}</span>;
}
