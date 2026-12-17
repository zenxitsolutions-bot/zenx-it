import { useState } from 'react';
import { ChevronLeft, ChevronRight, Minus, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { usePdfDocument } from '@/hooks/usePdfDocument';
import { PdfPageCanvas } from './PdfPageCanvas';

export default function PdfReportPreview({ blob, fileName }) {
  const { document, error } = usePdfDocument(blob);
  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState(1);
  if (error) return <p role="alert" className="rounded-xl bg-cream p-5 text-sm">{error}</p>;
  if (!document) return <p role="status" className="p-8 text-center text-sm text-muted-foreground">Opening PDF…</p>;
  return <div className="report-pdf-preview">
    <div className="report-pdf-toolbar">
      <div><Button variant="outline" size="icon-sm" aria-label="Previous page" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}><ChevronLeft size={16} /></Button>
        <span aria-live="polite">Page {page} of {document.numPages}</span>
        <Button variant="outline" size="icon-sm" aria-label="Next page" disabled={page >= document.numPages} onClick={() => setPage((value) => value + 1)}><ChevronRight size={16} /></Button></div>
      <div><Button variant="outline" size="icon-sm" aria-label="Zoom out" disabled={zoom <= .75} onClick={() => setZoom((value) => Math.max(.75, value - .25))}><Minus size={16} /></Button>
        <span>{Math.round(zoom * 100)}%</span>
        <Button variant="outline" size="icon-sm" aria-label="Zoom in" disabled={zoom >= 2} onClick={() => setZoom((value) => Math.min(2, value + .25))}><Plus size={16} /></Button></div>
    </div>
    <PdfPageCanvas document={document} pageNumber={page} zoom={zoom} fileName={fileName} />
  </div>;
}
