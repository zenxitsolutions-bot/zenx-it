import { FileText, Clock3, CheckCircle2 } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const FILTERS = [
  { label: 'All', icon: FileText },
  { label: 'Pending', icon: Clock3 },
  { label: 'Reviewed', icon: CheckCircle2 },
];

export function ReportReviewToolbar({ clients, clientId, onClientChange, filter, onFilterChange, reports, loading, error }) {
  return (
    <section className="record-review-toolbar" aria-label="Filter client records">
      <div className="record-client-picker">
        <div><span className="section-kicker">CLIENT RECORDS</span><h2>Whose records are you reviewing?</h2></div>
        <div><label htmlFor="record-client">Choose a client</label><Select value={clientId} onValueChange={onClientChange}>
          <SelectTrigger id="record-client" className="w-full"><SelectValue placeholder="Select a client" /></SelectTrigger>
          <SelectContent>{clients.map((client) => <SelectItem key={client._id} value={client._id}>{client.name}</SelectItem>)}</SelectContent>
        </Select></div>
      </div>
      <div className="record-status-filters" role="group" aria-label="Record status">
        {FILTERS.map(({ label, icon: Icon }) => (
          <button key={label} type="button" aria-pressed={filter === label} onClick={() => onFilterChange(label)}>
            <Icon size={17} aria-hidden="true" /><span>{label === 'All' ? 'All records' : label}</span>
            <strong>{loading || error ? '—' : label === 'All' ? reports.length : reports.filter((report) => report.status === label.toLowerCase()).length}</strong>
          </button>
        ))}
      </div>
    </section>
  );
}
