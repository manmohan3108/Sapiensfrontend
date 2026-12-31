import { useEffect, useRef, useState } from 'react';
import { ImageIcon } from 'lucide-react';
import { downloadDocument } from '../../core/services/documentService';
import { useSapiensStore } from '../../core/state/sapiensStore';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '../ui/dialog';

export function isPhoto(name?: string) {
  return !!name && /\.(jpe?g|png|webp)$/i.test(name);
}

export function ChatPhoto({ file, reference, scope, name, loadPhoto }: {
  file?: File; reference?: string; scope?: string; name: string; loadPhoto?: (signal: AbortSignal) => Promise<Blob>;
}) {
  const sapien = useSapiensStore(state => state.currentSapiens?.id);
  const holder = useRef<HTMLDivElement>(null);
  const [url, setUrl] = useState('');
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const target = holder.current;
    if (!target) return;
    const controller = new AbortController();
    let objectUrl = '';
    setFailed(false);
    setUrl('');
    setOpen(false);
    const load = async () => {
      try {
        const blob = file ?? (loadPhoto ? await loadPhoto(controller.signal) : sapien && reference
          ? await downloadDocument(sapien, reference, controller.signal, scope) : undefined);
        if (controller.signal.aborted) return;
        if (!blob || !/^image\/(jpeg|png|webp)$/i.test(blob.type)) return setFailed(true);
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    };
    // Avoid downloading every original image when opening a long conversation.
    const observer = !file && typeof IntersectionObserver !== 'undefined'
      ? new IntersectionObserver(entries => {
          if (!entries.some(entry => entry.isIntersecting)) return;
          observer?.disconnect();
          void load();
        }) : undefined;
    if (observer) observer.observe(target);
    else void load();
    return () => {
      controller.abort();
      observer?.disconnect();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [file, reference, sapien, scope, loadPhoto]);

  return <div ref={holder} className="min-w-0 max-w-full">
    {failed ? <span className="break-words text-sm">{name} · Preview unavailable</span>
      : <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>
          <button type="button" disabled={!url} aria-label={`View photo · ${name}`}
            className={`grid max-w-full place-items-center overflow-hidden rounded-xl border border-sp-line focus-visible:outline-2 focus-visible:outline-offset-2 ${file ? 'size-16' : 'h-32 w-44'}`}>
            {url ? <img src={url} alt="Attached photo" onError={() => setFailed(true)} className="size-full min-h-0 object-cover" />
              : <ImageIcon aria-hidden="true" className="text-sp-muted" />}
          </button>
        </DialogTrigger>
        <DialogContent className="product-surface science-product-theme product-dialog [&>button:last-child]:size-11 [&>button:last-child]:grid [&>button:last-child]:place-items-center [&>button:last-child]:top-1 [&>button:last-child]:right-1 max-h-[92dvh] w-[94vw] grid-cols-1 overflow-auto border-sp-line bg-sp-panel p-4 text-sp-ink sm:max-w-3xl"
          onKeyDown={event => { if (event.key === 'Escape') event.stopPropagation(); }}>
          <DialogTitle>Photo</DialogTitle>
          <DialogDescription className="break-words text-sp-muted">{name}</DialogDescription>
          {url && <img src={url} alt="Attached photo" className="max-h-[62dvh] w-full object-contain" />}
          <div className="grid"><button type="button" onClick={() => setOpen(false)} className="min-h-12 rounded-xl bg-sp-action font-semibold text-sp-on-action focus-visible:outline-2">Close photo</button></div>
        </DialogContent>
      </Dialog>}
  </div>;
}
