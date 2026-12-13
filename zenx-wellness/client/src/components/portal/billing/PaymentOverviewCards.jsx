import { Coins, Clock3, CalendarDays } from 'lucide-react';
import { money } from '@/lib/billing';
export function PaymentOverviewCards({ clients }) {
  const currencies = [...new Set(clients.filter((c) => c.configured).map((c) => c.currency))];
  const metrics = [{ label: 'Total collected', key: 'paidMinor', icon: Coins }, { label: 'Pending', key: 'remainingMinor', icon: Clock3 }, { label: 'Past due', key: 'remainingMinor', overdue: true, icon: CalendarDays }];
  return <section aria-label="Payment totals for matching clients" className="phone-payment-totals grid gap-3 sm:grid-cols-3">{metrics.map(({ label, key, overdue, icon: Icon }) => <div key={label} className="flex items-center gap-4 rounded-card border border-line bg-card p-5 shadow-soft"><span className="grid size-11 shrink-0 place-items-center rounded-xl bg-sage/60 text-forest"><Icon className="size-5" /></span><div><p className="text-sm text-muted-foreground">{label}</p>{currencies.length ? currencies.map((currency) => <strong key={currency} className="block text-2xl text-forest">{money(clients.filter((c) => c.configured && c.currency === currency && (!overdue || c.pastDue)).reduce((sum,c) => sum+(c[key] ?? 0),0),currency)}</strong>) : <strong className="text-xl text-muted-foreground">?</strong>}</div></div>)}</section>;
}
