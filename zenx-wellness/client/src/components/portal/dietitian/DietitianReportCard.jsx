import { useState } from 'react';
import { toast } from 'sonner';
import { FileText, MessageCircle } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { ReportFileViewer } from '@/components/portal/shared/ReportFileViewer';
import { useAddReportFeedback } from '@/hooks/useReports';
import { formatDate } from '@/lib/format';
import { useAuth } from '@/hooks/useAuth';
import { hasPermission } from '@/lib/permissions';

export function DietitianReportCard({ report, draft, onDraftChange }) {
  const { user } = useAuth();
  const canReview = hasPermission(user, 'reports.review');
  const [localMessage, setLocalMessage] = useState('');
  const message = draft ?? localMessage;
  const setMessage = onDraftChange ?? setLocalMessage;
  const [viewerOpen, setViewerOpen] = useState(false);
  const addFeedback = useAddReportFeedback();

  function submit(event) {
    event.preventDefault();
    if (!message.trim() || !canReview) return;
    addFeedback.mutate(
      { reportId: report._id, message: message.trim() },
      {
        onSuccess: () => {
          toast.success('Feedback sent.');
          setMessage('');
        },
        onError: () => toast.error("We couldn't send that — please try again."),
      }
    );
  }

  // Status is otherwise only a side effect of leaving feedback (which always defaults to
  // "reviewed" — see report.schema.js), so there was never a way to flip a report back to
  // "pending", or to mark it reviewed without writing a message. This posts a short system-style
  // note through the same feedback endpoint, which both changes the status and leaves an audit
  // trail of who changed it and when, consistent with the rest of the feedback thread.
  function setStatus(status) {
    if (!canReview || status === report.status || addFeedback.isPending) return;
    addFeedback.mutate(
      { reportId: report._id, message: status === 'reviewed' ? 'Marked as reviewed.' : 'Marked as pending.', status },
      {
        onSuccess: () => toast.success(status === 'reviewed' ? 'Marked as reviewed.' : 'Marked as pending.'),
        onError: () => toast.error("We couldn't update the status — please try again."),
      }
    );
  }

  return (
    <article className="record-review-card rounded-card border border-line bg-white p-5 shadow-soft">
      <div className="record-review-card-heading flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="grid size-10 shrink-0 place-items-center rounded-full bg-cream text-forest">
            <FileText className="size-5" aria-hidden="true" />
          </div>
          <div>
            <strong className="block text-sm text-forest">{report.client?.name ?? 'Client'}</strong>
            <span className="text-xs text-muted-foreground">
              <button type="button" onClick={() => setViewerOpen(true)} className="break-all text-left font-semibold text-forest hover:underline">
                {report.fileName}
              </button>{' '}
              · Uploaded {formatDate(report.createdAt)}
            </span>
            {report.note && <p className="mt-1 text-sm text-forest">{report.note}</p>}
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5">
          <Badge variant={report.status === 'reviewed' ? 'secondary' : 'outline'} className="capitalize">
            {report.status}
          </Badge>
          {canReview && <div className="flex gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 rounded-full px-2.5 text-xs"
              disabled={report.status === 'pending' || addFeedback.isPending}
              onClick={() => setStatus('pending')}
            >
              Mark pending
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 rounded-full px-2.5 text-xs"
              disabled={report.status === 'reviewed' || addFeedback.isPending}
              onClick={() => setStatus('reviewed')}
            >
              Mark reviewed
            </Button>
          </div>}
        </div>
      </div>

      <Button type="button" variant="outline" className="record-open-button" onClick={() => setViewerOpen(true)}><FileText size={16} aria-hidden="true" />Open document</Button>

      {report.feedback.length === 0 && <div className="report-feedback-empty"><MessageCircle size={17} aria-hidden="true" /><div><strong>No feedback yet</strong><p>Review the document, then add feedback for the client.</p></div></div>}
      {report.feedback.length > 0 && (
        <div className="mt-4 grid gap-2 border-t border-line pt-4">
          <p className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            <MessageCircle className="size-3.5" aria-hidden="true" /> Feedback thread
          </p>
          {report.feedback.map((entry) => (
            <div key={entry._id} className="rounded-xl bg-sage/30 p-3">
              <div className="flex items-center justify-between">
                <strong className="text-sm text-forest">{entry.authorName}</strong>
                <span className="text-xs text-muted-foreground">{formatDate(entry.createdAt)}</span>
              </div>
              <p className="mt-1 text-sm text-forest">{entry.message}</p>
            </div>
          ))}
        </div>
      )}

      {canReview && <form onSubmit={submit} className="mt-4 flex gap-2 border-t border-line pt-4">
        <Textarea
          aria-label={`Feedback for ${report.fileName}`}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Add feedback for this client…"
          rows={1}
          className="min-h-9"
        />
        <Button type="submit" disabled={addFeedback.isPending || !message.trim()} className="shrink-0 rounded-full bg-coral text-white hover:bg-coral/90">
          {addFeedback.isPending ? 'Sending…' : 'Send'}
        </Button>
      </form>}

      <ReportFileViewer report={report} open={viewerOpen} onOpenChange={setViewerOpen} />
    </article>
  );
}
