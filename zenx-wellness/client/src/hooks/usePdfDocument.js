import { useEffect, useState } from 'react';
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

GlobalWorkerOptions.workerSrc = workerUrl;

export function usePdfDocument(blob) {
  const [state, setState] = useState({ document: null, error: null });
  useEffect(() => {
    let disposed = false;
    let task;
    setState({ document: null, error: null });
    blob.arrayBuffer().then((buffer) => {
      if (disposed) return;
      // Render pages only: no scripting manager, active document DOM or external URL fetch.
      task = getDocument({ data: new Uint8Array(buffer), isEvalSupported: false, enableXfa: false, useWasm: false, useSystemFonts: true });
      return task.promise;
    }).then((document) => {
      if (!disposed && document) setState({ document, error: null });
    }).catch((error) => {
      if (!disposed) setState({ document: null, error: error.name === 'PasswordException'
        ? 'This PDF needs a password. Download it and open it in your PDF reader.'
        : 'This PDF could not be rendered. Download the original to open it in your PDF reader.' });
    });
    return () => { disposed = true; task?.destroy().catch(() => {}); };
  }, [blob]);
  return state;
}
