import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';

export function DateRangeFilter({ value, onChange, description }) {
  const invalid = Boolean(value.from && value.to && value.from > value.to);
  return <section className="rounded-card border border-line bg-card p-4 shadow-soft" aria-label="Date range filter">
    <div className="flex flex-wrap items-end gap-3"><label className="min-w-36 flex-1 text-xs font-medium text-muted-foreground">From date<Input type="date" className="mt-1" value={value.from} max={value.to || undefined} onChange={(event) => onChange({...value,from:event.target.value})} /></label><label className="min-w-36 flex-1 text-xs font-medium text-muted-foreground">To date<Input type="date" className="mt-1" value={value.to} min={value.from || undefined} onChange={(event) => onChange({...value,to:event.target.value})} /></label><Button type="button" variant="outline" disabled={!value.from && !value.to} onClick={() => onChange({from:'',to:''})}>Clear dates</Button></div>
    <p className="mt-2 text-xs text-muted-foreground">{description}</p>
    {invalid && <p role="alert" className="mt-2 text-xs text-destructive">Choose an end date on or after the start date.</p>}
  </section>;
}
