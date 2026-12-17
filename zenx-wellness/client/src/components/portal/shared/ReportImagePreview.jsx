import { useState } from 'react';

export function ReportImagePreview({ url, fileName }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <p role="alert" className="rounded-xl bg-cream p-5 text-sm">This image could not be displayed. Download the original, or upload a new JPG, PNG or WebP copy.</p>;
  return <img src={url} alt={fileName} onError={() => setFailed(true)} className="report-image-preview" />;
}
