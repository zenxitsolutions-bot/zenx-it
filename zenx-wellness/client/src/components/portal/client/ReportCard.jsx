import { useState } from 'react';
import { FileText, MessageCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ReportFileViewer } from '@/components/portal/shared/ReportFileViewer';
import { formatDate } from '@/lib/format';

export function ReportCard({ report }) {
  const [viewerOpen, setViewerOpen] = useState(false);

  return (
    <article className="health-record-card rounded-card border border-line bg-white p-5 shadow-soft">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="grid size-11 shrink-0 place-items-center rounded-2xl bg-sage text-brand-strong">
            <FileText className="size-5" aria-hidden="true" />
          </div>
          <div>
            <button type="button" onClick={() => setViewerOpen(true)} className="block break-all text-left text-sm font-semibold text-forest hover:underline">
              {report.fileName}
            </button>
            <span className="text-xs text-muted-foreground">Uploaded {formatDate(report.createdAt)}</span>
            {report.note && <p className="mt-1 text-sm text-forest">{report.note}</p>}
          </div>
        </div>
        <Badge variant={report.status === 'reviewed' ? 'secondary' : 'outline'} className="capitalize">
          {report.status}
        </Badge>
      </div>

      <Button type="button" variant="outline" className="record-open-button" onClick={() => setViewerOpen(true)}><FileText size={16} aria-hidden="true" />Open document</Button>
      <div className="record-feedback mt-4 border-t border-line pt-4">
        <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          <MessageCircle className="size-3.5" aria-hidden="true" /> Dietitian feedback
        </p>
        {report.feedback.length === 0 ? (
          <p className="text-sm text-muted-foreground">Your dietitian hasn't reviewed this yet.</p>
        ) : (
          <div className="grid gap-3">
            {report.feedback.map((entry) => (
              <div key={entry._id} className="rounded-card border border-sage bg-cream p-3.5">
                <div className="flex items-center justify-between">
                  <strong className="text-sm text-forest">{entry.authorName}</strong>
                  <span className="text-xs text-muted-foreground">{formatDate(entry.createdAt)}</span>
                </div>
                <p className="mt-1 text-sm text-forest">{entry.message}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      <ReportFileViewer report={report} open={viewerOpen} onOpenChange={setViewerOpen} />
    </article>
  );
}
