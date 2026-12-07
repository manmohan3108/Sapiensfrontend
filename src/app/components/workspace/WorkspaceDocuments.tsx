import { useCallback, useEffect, useRef, useState } from 'react';
import { Files } from 'lucide-react';
import { downloadDocument, listDocuments, type StoredDocument } from '../../core/services/documentService';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '../ui/sheet';

const buttonClass = 'inline-flex min-h-9 items-center justify-center gap-2 rounded-md border border-sp-line px-3 text-sm text-sp-ink hover:bg-sp-ink/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sp-accent disabled:opacity-50';

function errorMessage(error: unknown): string {
  return error && typeof error === 'object' && 'message' in error && typeof error.message === 'string'
    ? error.message : 'Something went wrong. Please try again.';
}

function DocumentList({ sapienId }: { sapienId: string }) {
  const [items, setItems] = useState<StoredDocument[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [downloading, setDownloading] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<{ id: string; message: string } | null>(null);
  const [notice, setNotice] = useState('');
  const listing = useRef<AbortController | null>(null);
  const download = useRef<AbortController | null>(null);

  const load = useCallback(async (before: string | null) => {
    listing.current?.abort();
    const controller = new AbortController();
    listing.current = controller;
    setLoading(true);
    setError('');
    try {
      const page = await listDocuments(sapienId, before, controller.signal);
      controller.signal.throwIfAborted();
      setItems(previous => [...new Map((before ? [...previous, ...page.items] : page.items)
        .map(item => [item.reference.id, item])).values()]);
      setNext(page.next_before);
      setLoaded(true);
    } catch (failure) {
      if (!controller.signal.aborted) setError(errorMessage(failure));
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [sapienId]);

  useEffect(() => {
    void load(null);
    return () => { listing.current?.abort(); download.current?.abort(); };
  }, [load]);

  const save = async (item: StoredDocument) => {
    if (download.current) return;
    const controller = new AbortController();
    download.current = controller;
    setDownloading(item.reference.id);
    setDownloadError(null);
    setNotice('');
    try {
      const blob = await downloadDocument(sapienId, item.reference.id, controller.signal);
      controller.signal.throwIfAborted();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = item.source.name.replace(/[\\/\u0000-\u001f]/g, '_') || 'document';
      document.body.appendChild(anchor);
      try { anchor.click(); } finally {
        anchor.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
      setNotice('Download sent to your browser.');
    } catch (failure) {
      if (!controller.signal.aborted) setDownloadError({ id: item.reference.id, message: errorMessage(failure) });
    } finally {
      if (!controller.signal.aborted) setDownloading(null);
      if (download.current === controller) download.current = null;
    }
  };

  return <div className="min-h-0 overflow-y-auto overscroll-contain px-4 pb-6">
    <div className="mb-4 flex items-center justify-between gap-3">
      <p className="text-sm text-sp-muted" role="status">{loading ? 'Loading documents…' : notice}</p>
      <button type="button" className={buttonClass} disabled={loading} onClick={() => void load(null)}>Refresh</button>
    </div>
    {error && <p role="alert" className="mb-4 text-sm text-sp-ink">{error} Use Refresh to reload or Load more to retry the next page.</p>}
    {loaded && !loading && items.length === 0 && <p className="text-sm text-sp-muted">No documents yet. Upload a file in chat or ask your Sapien to create one.</p>}
    <ul className="divide-y divide-sp-line" aria-label="Saved document versions">
      {items.map(item => <li key={item.reference.id} className="py-4 [content-visibility:auto] [contain-intrinsic-size:auto_160px]">
        <p className="break-words font-medium text-sp-ink">{item.source.name}</p>
        <p className="mt-1 text-sm text-sp-muted">{item.source.creation ? 'Created by Sapien' : 'Imported'}
          {Number.isFinite(Date.parse(item.observed_at)) && <> · <time dateTime={item.observed_at}>{new Date(item.observed_at).toLocaleString()}</time></>}
        </p>
        {item.warnings.length > 0 && <details className="mt-2 text-sm text-sp-muted">
          <summary className="cursor-pointer focus-visible:outline focus-visible:outline-2">Document notes ({item.warnings.length})</summary>
          <ul className="mt-1 list-disc space-y-1 pl-5">{item.warnings.map((warning, index) => <li key={index} className="break-words">{warning}</li>)}</ul>
        </details>}
        <button type="button" className={`${buttonClass} mt-3`} disabled={downloading !== null}
          aria-label={`Download ${item.source.name}`} onClick={() => void save(item)}>
          {downloading === item.reference.id ? 'Downloading…' : 'Download'}
        </button>
        {downloadError?.id === item.reference.id && <p role="alert" className="mt-2 text-sm text-sp-ink">{downloadError.message}</p>}
      </li>)}
    </ul>
    {next && <button type="button" className={`${buttonClass} mt-4`} disabled={loading} onClick={() => void load(next)}>Load more</button>}
  </div>;
}

export function WorkspaceDocuments({ sapienId }: { sapienId: string }) {
  const [open, setOpen] = useState(false);
  return <Sheet open={open} onOpenChange={setOpen}>
    <SheetTrigger asChild><button type="button" className={buttonClass}><Files size={16} aria-hidden="true" />Documents</button></SheetTrigger>
    <SheetContent className="product-surface science-product-theme w-full border-sp-line bg-sp-panel text-sp-ink sm:max-w-md motion-reduce:animate-none motion-reduce:transition-none">
      <SheetHeader className="pr-12"><SheetTitle className="text-sp-ink">Documents</SheetTitle>
        <SheetDescription className="text-sp-muted">Uploaded and created files for this Sapien, across all chats. Each saved version has its own download.</SheetDescription>
      </SheetHeader>
      {open && <DocumentList key={sapienId} sapienId={sapienId} />}
    </SheetContent>
  </Sheet>;
}
