import { useEffect, useRef, useState, type ReactNode } from 'react';
import { apiClient } from '../../core/api/apiClient';
import { resourceSession } from '../../core/auth/authSession';
import { downloadDocument, type StoredDocument } from '../../core/services/documentService';
import { useSapiensStore } from '../../core/state/sapiensStore';

/** Accept only the retained-document path returned by the Document Engine. */
export function documentLinkTarget(href: string): { sapienId: string; reference: string } | undefined {
  const match = /^\/api\/sapien\/([1-9][0-9]*)\/documents\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\?view=original$/i.exec(href);
  return match ? { sapienId: match[1], reference: match[2] } : undefined;
}

export function DocumentDownloadLink({ sapienId, reference, children }: {
  sapienId: string; reference: string; children: ReactNode;
}) {
  const selectedSapien = useSapiensStore(state => state.currentSapiens?.id);
  const request = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    setBusy(false);
    setError('');
    setNotice('');
    return () => { request.current?.abort(); request.current = null; };
  }, [sapienId, reference, selectedSapien]);

  const save = async () => {
    if (request.current) return;
    if (useSapiensStore.getState().currentSapiens?.id !== sapienId) {
      setError('Select the Sapien that owns this document before downloading.');
      return;
    }
    const controller = new AbortController();
    const version = resourceSession.version;
    request.current = controller;
    const current = () => !controller.signal.aborted && resourceSession.version === version
      && useSapiensStore.getState().currentSapiens?.id === sapienId;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      // Use the retained filename, never a model-written link label as a filename.
      const { data } = await apiClient.get<StoredDocument>(
        `/sapien/${sapienId}/documents/${reference}`,
        { signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]) },
      );
      if (!current()) return;
      if (!data.source?.name) throw new Error('Document details are unavailable. Try again.');
      const blob = await downloadDocument(sapienId, reference, controller.signal);
      if (!current()) return;
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = data.source.name.replace(/[\\/\u0000-\u001f]/g, '_') || 'document';
      document.body.appendChild(anchor);
      try { anchor.click(); } finally {
        anchor.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
      setNotice('Download sent to your browser.');
    } catch (failure) {
      if (current()) setError(failure instanceof Error ? failure.message : 'Download failed. Try again.');
    } finally {
      if (request.current === controller) {
        request.current = null;
        if (!controller.signal.aborted) setBusy(false);
      }
    }
  };

  return <span>
    <button type="button" onClick={() => void save()} disabled={busy} aria-busy={busy}
      className="cursor-pointer touch-manipulation break-words text-left underline underline-offset-4 hover:decoration-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-wait disabled:opacity-60">
      {children}
    </button>
    <span role="status" className="ml-1 text-sm">{busy ? 'Downloading…' : notice}</span>
    {error && <span role="alert" className="ml-1 text-sm">{error}</span>}
  </span>;
}
