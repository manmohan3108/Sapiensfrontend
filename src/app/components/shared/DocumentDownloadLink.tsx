import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { FileText } from 'lucide-react';
import { apiClient } from '../../core/api/apiClient';
import { resourceSession } from '../../core/auth/authSession';
import { downloadDocument, type StoredDocument } from '../../core/services/documentService';
import { useSapiensStore } from '../../core/state/sapiensStore';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '../ui/dialog';
import { canPreviewText } from './documentLinks';
export { documentLinkTarget } from './documentLinks';

export function DocumentDownloadLink({ sapienId, reference, children, preview = false }: {
  sapienId: string; reference: string; children: ReactNode; preview?: boolean | 'inline';
}) {
  const selectedSapien = useSapiensStore(state => state.currentSapiens?.id);
  const request = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const labelId = useId();
  const [open, setOpen] = useState(false);
  const [reader, setReader] = useState<{ name: string; text?: string }>();

  useEffect(() => {
    setOpen(false);
    setReader(undefined);
    setBusy(false);
    setError('');
    setNotice('');
    return () => { request.current?.abort(); request.current = null; };
  }, [sapienId, reference, selectedSapien]);

  const load = async (mode: 'open' | 'download') => {
    if (request.current) return;
    if (useSapiensStore.getState().currentSapiens?.id !== sapienId) {
      setError('Select the Sapien that owns this document to access it.');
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
      if (mode === 'open' && !canPreviewText(data.source.name)) {
        setReader({ name: data.source.name });
        return;
      }
      const blob = await downloadDocument(sapienId, reference, controller.signal);
      if (!current()) return;
      if (mode === 'open') {
        const text = blob.size <= 1024 * 1024 ? await blob.text() : undefined;
        if (current()) setReader({ name: data.source.name, text });
        return;
      }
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
      if (current()) setError(failure instanceof Error ? failure.message : 'Couldn’t access this document. Try again.');
    } finally {
      if (request.current === controller) {
        request.current = null;
        if (!controller.signal.aborted) setBusy(false);
      }
    }
  };

  if (preview) {
    const inline = preview === 'inline';
    const download = <button type="button" aria-describedby={labelId} disabled={busy} className="min-h-11 px-2 font-semibold text-sp-accent focus-visible:outline-2"
      onClick={() => void load('download')}>Download</button>;
    const status = <>
      <span role="status">{busy ? 'Loading…' : notice}</span>
      {error && <span role="alert" className="text-sp-danger">{error}</span>}
    </>;
    return <span className={inline ? 'companion-file-inline' : 'companion-file'}>
      {!inline && <>
        <FileText size={18} aria-hidden="true" />
        <span className="companion-file-label" id={labelId}>{children}</span>
      </>}
      <Dialog open={open} onOpenChange={value => {
        setOpen(value);
        if (value) void load('open');
        else {
          request.current?.abort();
          request.current = null;
          setReader(undefined);
          setBusy(false);
          setNotice('');
          setError('');
        }
      }}>
        <DialogTrigger asChild>
          {inline
            ? <button type="button" disabled={busy} id={labelId} title="Open document">{children}</button>
            : <button type="button" className="min-h-11 px-2 font-semibold text-sp-accent focus-visible:outline-2" aria-describedby={labelId} disabled={busy}>Open</button>}
        </DialogTrigger>
        <DialogContent className="product-surface science-product-theme product-dialog max-h-[85dvh] w-[94vw] grid-cols-1 overflow-auto border-sp-line bg-sp-panel text-sp-ink sm:max-w-2xl">
          <DialogTitle className="break-words pr-6">{reader?.name || 'Document'}</DialogTitle>
          <DialogDescription className="text-sp-muted">{reader?.text !== undefined ? 'Text preview' :
            reader ? 'Preview unavailable. Download the file to open it on your device.' : 'Document details'}</DialogDescription>
          {reader?.text !== undefined && <div tabIndex={0} className="max-h-[52dvh] overflow-auto whitespace-pre-wrap break-words leading-relaxed">{reader.text || 'This file is empty.'}</div>}
          {open && status}
          {error && !reader
            ? <button type="button" className="min-h-11 font-semibold text-sp-accent" onClick={() => void load('open')}>Try again</button>
            : reader && download}
        </DialogContent>
      </Dialog>
      {!inline && download}
      {!open && (busy || notice || error) && <span className="w-full text-sm">{status}</span>}
    </span>;
  }

  return <span>
    <button type="button" onClick={() => void load('download')} disabled={busy} aria-busy={busy}
      className="cursor-pointer touch-manipulation break-words text-left underline underline-offset-4 hover:decoration-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-wait disabled:opacity-60">
      {children}
    </button>
    <span role="status" className="ml-1 text-sm">{busy ? 'Downloading…' : notice}</span>
    {error && <span role="alert" className="ml-1 text-sm">{error}</span>}
  </span>;
}
