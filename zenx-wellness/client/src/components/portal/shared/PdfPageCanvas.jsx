import { useEffect, useRef, useState } from 'react';

export function PdfPageCanvas({ document, pageNumber, zoom, fileName }) {
  const container = useRef(null);
  const [status, setStatus] = useState('loading');
  useEffect(() => {
    const host = container.current;
    let disposed = false;
    let renderTask;
    let page;
    // Each render owns a fresh canvas, so quick page/zoom changes cannot reuse an active one.
    const canvas = window.document.createElement('canvas');
    host.replaceChildren(canvas);
    const render = async () => {
      setStatus('loading');
      try {
        page = await document.getPage(pageNumber);
        if (disposed) return;
        const original = page.getViewport({ scale: 1 });
        const width = Math.max(200, host.clientWidth - 24);
        const scale = Math.min(width / original.width, 2) * zoom;
        const viewport = page.getViewport({ scale });
        const resolution = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(8000000 / (viewport.width * viewport.height)));
        canvas.width = Math.max(1, Math.floor(viewport.width * resolution));
        canvas.height = Math.max(1, Math.floor(viewport.height * resolution));
        canvas.style.width = `${viewport.width}px`;
        canvas.style.height = `${viewport.height}px`;
        canvas.setAttribute('role', 'img');
        canvas.setAttribute('aria-label', `${fileName}, page ${pageNumber}`);
        renderTask = page.render({ canvasContext: canvas.getContext('2d'), viewport, transform: resolution !== 1 ? [resolution, 0, 0, resolution, 0, 0] : null });
        await renderTask.promise;
        if (!disposed) setStatus('ready');
      } catch {
        if (!disposed) setStatus('error');
      }
    };
    render();
    return () => { disposed = true; renderTask?.cancel(); canvas.remove(); };
  }, [document, pageNumber, zoom, fileName]);
  return <div className="report-pdf-page">
    {status === 'loading' && <p role="status">Rendering page…</p>}
    {status === 'error' && <p role="alert">Could not render this page. Try another page or download the original.</p>}
    <div ref={container} className={status === 'error' ? 'hidden' : ''} />
  </div>;
}
