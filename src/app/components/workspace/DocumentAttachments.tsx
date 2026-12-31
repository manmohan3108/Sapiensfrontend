import { useEffect, useId, useRef, useState } from 'react';
import { CameraAttachment } from './CameraAttachment';
import { Loader2 } from 'lucide-react';
import { DOCUMENT_ACCEPT, MAX_CHAT_ATTACHMENTS } from '../../core/services/documentService';
import type { useDocumentAttachments } from '../../hooks/useDocumentAttachments';

export function DocumentAttachments({ draft, disabled, uploadBlocked }: {
  draft: ReturnType<typeof useDocumentAttachments>; disabled: boolean; uploadBlocked?: string;
}) {
  const [consent, setConsent] = useState(false);
  const [showConsentHint, setShowConsentHint] = useState(false);
  const checkbox = useRef<HTMLInputElement>(null);
  const helpId = useId();
  const picker = useRef<HTMLInputElement>(null);
  const hasPendingFiles = draft.rows.some(row => row.status === 'selected' || row.status === 'failed');
  const uploading = draft.rows.some(row => row.status === 'uploading');
  const highlight = !consent && showConsentHint;
  useEffect(() => {
    if ((!hasPendingFiles && !uploading) || uploadBlocked) {
      setConsent(false);
      setShowConsentHint(false);
    }
  }, [hasPendingFiles, uploading, uploadBlocked]);
  const panel = useRef<HTMLElement>(null);
  useEffect(() => { panel.current?.focus(); }, []);
  const actionClass = 'min-h-10 shrink-0 rounded px-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50';
  const pickerDisabled = disabled || draft.rows.length >= MAX_CHAT_ATTACHMENTS;
  const pickerClass = `${actionClass} border border-sp-line text-sp-accent hover:bg-sp-accent/10`;
  return <section ref={panel} tabIndex={-1} aria-label="Message attachments"
    className="space-y-2 px-3 py-2 text-sm text-sp-ink focus-visible:outline-2 focus-visible:outline-offset-[-2px]">
    {uploadBlocked && <p role="status">{uploadBlocked}</p>}
    {!uploadBlocked && <>
      <input ref={picker} hidden type="file" multiple accept={DOCUMENT_ACCEPT} disabled={pickerDisabled}
        onChange={event => { draft.add(Array.from(event.target.files ?? [])); event.target.value = ''; }} />
      <div className="flex flex-wrap gap-2">
        <button type="button" className={pickerClass} disabled={pickerDisabled} aria-describedby={helpId}
          onClick={() => picker.current?.click()}>
          {draft.rows.length ? 'Add more files' : 'Choose files'}
        </button>
        <CameraAttachment className={pickerClass} disabled={pickerDisabled} attach={file => draft.add([file])} />
      </div>
      <p id={helpId} className="text-sp-muted">
        {draft.rows.length ? `${draft.rows.length} of ${MAX_CHAT_ATTACHMENTS} files` : `Up to ${MAX_CHAT_ATTACHMENTS} files · JPEG, PNG, WebP, PDF, DOCX, XLSX, XLS, CSV, TXT, MD`}
      </p>
    </>}
    {draft.rows.length > 0 && <ul className="space-y-2">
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
          {row.notice && ` — ${row.notice}`}
        </p>
        {!!row.warnings?.length && <details className="text-sp-muted">
          <summary className="cursor-pointer py-2 text-sp-accent focus-visible:outline-2">Reading limitations</summary>
          {row.warnings.map((warning, index) => <p key={index} className="mb-2 break-words">{warning}</p>)}
        </details>}
      </li>)}
    </ul>}
    {!uploadBlocked && hasPendingFiles && <label className={`flex cursor-pointer items-start gap-2 rounded-lg p-2 ${highlight ? 'bg-sp-accent/10 ring-2 ring-sp-accent' : ''}`}>
      <input ref={checkbox} type="checkbox" checked={consent} disabled={disabled}
        aria-invalid={highlight} className="mt-1 size-5 shrink-0"
        onChange={event => { setConsent(event.target.checked); setShowConsentHint(false); }} />
      <span>
        {highlight && <strong className="block text-sp-accent">Check this box before uploading.</strong>}
        Store these files with this Sapien. Images, PDF pages and Excel range previews may be sent to OpenAI for visual reading. Content may remain in chat history and memory after deletion.
      </span>
    </label>}
    {draft.rows.some(row => row.status === 'ready' || row.status === 'failed') && <p className="text-sp-muted">Remove only detaches the file from this message.</p>}
    {draft.error && <p role="alert" className="text-sp-danger">{draft.error}</p>}
  </section>;
}
