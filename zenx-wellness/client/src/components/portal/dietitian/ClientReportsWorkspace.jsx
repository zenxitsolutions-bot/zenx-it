import { useState } from 'react';
import { FileText, ChevronRight, MessageCircle, FolderOpen } from 'lucide-react';
import { useReports } from '@/hooks/useReports';
import { usePagination } from '@/hooks/usePagination';
import { formatDate } from '@/lib/format';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '../shared/EmptyState';
import { PaginationControls } from '../shared/PaginationControls';
import { DietitianReportCard } from './DietitianReportCard';

export function ClientReportsWorkspace({ clientId }) {
  const { data, isLoading, isError, refetch } = useReports(clientId || null);
  const [filter, setFilter] = useState('all');
  const [selectedId, setSelectedId] = useState(null);
  const [drafts, setDrafts] = useState({});
  const reports = data ?? [];
  const visible = reports.filter((report) => filter === 'all' || report.status === filter);
  const pagination = usePagination(visible, { pageSize: 10, resetKey: `${clientId}:${filter}` });
  const selected = pagination.pageItems.find((report) => report._id === selectedId) ?? pagination.pageItems[0];

  if (isLoading) return <Skeleton className="h-72 w-full" />;
  if (isError) return <EmptyState title="Couldn't load reports" description="Please try loading the client's documents again." action={<button type="button" onClick={() => refetch()} className="text-sm font-semibold text-brand">Try again</button>} />;
  return <div className="client-reports-workspace">
    <aside className="client-report-library" aria-label="Client documents">
      <header><span className="report-library-icon"><FolderOpen size={20} aria-hidden="true" /></span><div><h2>Document library</h2><p>{reports.length} {reports.length === 1 ? 'report' : 'reports'} uploaded by this client</p></div></header>
      <div className="client-report-filters" role="group" aria-label="Filter reports">{[['all','All'],['pending','Pending'],['reviewed','Reviewed']].map(([value,label]) => <button type="button" key={value} aria-pressed={filter === value} onClick={() => setFilter(value)}>{label}<span>{value === 'all' ? reports.length : reports.filter((report) => report.status === value).length}</span></button>)}</div>
      <div className="client-report-options" role="group" aria-label="Choose a report">{pagination.pageItems.map((report) => <button type="button" key={report._id} aria-pressed={selected?._id === report._id} onClick={() => setSelectedId(report._id)}>
        <span className="report-file-icon"><FileText size={19} aria-hidden="true" /><small>{report.fileName?.toLowerCase().endsWith('.pdf') ? 'PDF' : 'FILE'}</small></span>
        <span className="report-option-copy"><strong>{report.fileName}</strong><span>Uploaded {formatDate(report.createdAt)}</span><span className={`report-option-status ${report.status === 'reviewed' ? 'is-reviewed' : ''}`}>{report.status === 'reviewed' ? 'Reviewed' : 'Pending review'}</span></span><ChevronRight size={15} aria-hidden="true" />
      </button>)}</div>
      {!visible.length && <p className="report-library-empty">{reports.length ? 'No reports match this status.' : 'No documents uploaded yet.'}</p>}
      <PaginationControls {...pagination} onPageChange={pagination.setPage} itemLabel="reports" />
    </aside>
    <section className="client-report-review" aria-label="Selected report review">
      <div className="report-review-heading"><div><h2>Document & care feedback</h2><p>Open the original report and keep your review with the right document.</p></div><MessageCircle size={19} aria-hidden="true" /></div>
      {selected ? <DietitianReportCard key={selected._id} report={selected} draft={drafts[selected._id] ?? ''} onDraftChange={(value) => setDrafts((current) => ({ ...current, [selected._id]: value }))} /> : <EmptyState icon={FileText} title={reports.length ? 'No report selected' : 'Reports will appear here'} description={reports.length ? 'Choose another status to find a document to review.' : 'The client can upload PDFs or images from their Reports page. Once uploaded, select a document to view it and leave feedback.'} />}
    </section>
  </div>;
}
