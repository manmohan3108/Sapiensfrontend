import { useEffect, useId, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { DOCUMENT_ACCEPT } from '../../core/services/documentService';
import type { useDocumentAttachments } from '../../hooks/useDocumentAttachments';

export function DocumentAttachments({ draft, disabled, uploadBlocked }: {
  draft: ReturnType<typeof useDocumentAttachments>; disabled: boolean; uploadBlocked?: string;
}) {
  const [consent, setConsent] = useState(false);
  const [showConsentHint, setShowConsentHint] = useState(false);
  const checkbox = useRef<HTMLInputElement>(null);
  const helpId = useId();
  const needsConsent = !uploadBlocked && !consent && draft.rows.some(row => row.status === 'selected' || row.status === 'failed');
  const highlight = needsConsent && showConsentHint;
  const panel = useRef<HTMLElement>(null);
  useEffect(() => { panel.current?.focus(); }, []);
  const actionClass = 'min-h-10 shrink-0 rounded px-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50';
  return <section ref={panel} tabIndex={-1} aria-label="Message attachments"
    className="space-y-2 px-3 py-2 text-sm text-sp-ink focus-visible:outline-2 focus-visible:outline-offset-[-2px]">
    {uploadBlocked && <p role="status">{uploadBlocked}</p>}
    {!uploadBlocked && <>
      <label className="block space-y-1">
        <span>Attach files</span>
        <input type="file" multiple accept={DOCUMENT_ACCEPT} disabled={disabled || draft.rows.length >= 8}
          aria-describedby={helpId} className="block w-full min-w-0 rounded text-sm file:mr-2 file:rounded file:border-0 file:px-3 file:py-2 focus-visible:outline-2"
          onChange={event => { draft.add(Array.from(event.target.files ?? [])); event.target.value = ''; }} />
      </label>
      <p id={helpId} className="text-sp-muted">PDF, Word (.docx), Excel (.xlsx, .xls), CSV, TXT or Markdown. Up to 8 files; the server checks file size.</p>
    </>}
    {draft.rows.length > 0 && <ul className="max-h-52 space-y-2 overflow-y-auto">
      {draft.rows.map(row => <li key={row.id} className="rounded border border-sp-line px-2 py-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="min-w-24 flex-1 break-words">{row.attachment?.name ?? row.file?.name}</span>
          {!uploadBlocked && (row.status === 'selected' || row.status === 'failed') && <button type="button" className={`${actionClass} !bg-sp-action text-sp-on-action enabled:hover:underline`}
            disabled={disabled} onClick={() => {
              if (consent) return void draft.upload(row);
              setShowConsentHint(true);
              checkbox.current?.focus({ preventScroll: true });
              checkbox.current?.closest('label')?.scrollIntoView({ block: 'nearest' });
            }}>{row.status === 'failed' ? 'Retry upload' : 'Upload'}</button>}
          <button type="button" className={`${actionClass} text-sp-accent hover:bg-sp-accent/10`} disabled={disabled || row.status === 'uploading'}
            aria-label={`Remove ${row.attachment?.name ?? row.file?.name} from message`} onClick={() => draft.remove(row.id)}>Remove</button>
        </div>
        <p role="status" className="break-words text-sp-muted">
          {row.status === 'uploading' && <><Loader2 aria-hidden="true" className="mr-1 inline size-4 animate-spin motion-reduce:animate-none" />Uploading…</>}
          {row.status === 'ready' && 'Uploaded'}
          {row.status === 'failed' && 'Upload failed'}
          {row.status === 'selected' && !uploadBlocked && consent && 'Tap Upload to continue.'}
          {row.notice && ` — ${row.notice}`}
        </p>
      </li>)}
    </ul>}
    {!uploadBlocked && <label className={`flex cursor-pointer items-start gap-2 rounded-lg p-2 ${highlight ? 'bg-sp-accent/10 ring-2 ring-sp-accent' : ''}`}>
      <input ref={checkbox} type="checkbox" checked={consent} disabled={disabled}
        aria-invalid={highlight} className="mt-1 size-5 shrink-0"
        onChange={event => { setConsent(event.target.checked); setShowConsentHint(false); }} />
      <span>
        {needsConsent && <strong className="block text-sp-accent">Check this box before uploading.</strong>}
        Store these files with this Sapien. Read content may remain in its chat history and memory after a file is deleted.
      </span>
    </label>}
    {draft.rows.some(row => row.status === 'ready' || row.status === 'failed') && <p className="text-sp-muted">Removing an attachment only removes it from this message; any stored file remains with this Sapien.</p>}
    {draft.error && <p role="alert" className="text-sp-danger">{draft.error}</p>}
  </section>;
}
