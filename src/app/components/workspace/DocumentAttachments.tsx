import { useEffect, useId, useRef, useState } from 'react';
import { CameraAttachment } from './CameraAttachment';
import { ChatPhoto, isPhoto } from './ChatPhoto';
import { FileText, ImageIcon, Loader2 } from 'lucide-react';
import { DOCUMENT_ACCEPT, MAX_CHAT_ATTACHMENTS } from '../../core/services/documentService';
import type { useDocumentAttachments } from '../../hooks/useDocumentAttachments';

export function DocumentAttachments({ draft, disabled, uploadBlocked }: {
  draft: ReturnType<typeof useDocumentAttachments>; disabled: boolean; uploadBlocked?: string;
}) {
  const [consent, setConsent] = useState(false);
  const [showConsentHint, setShowConsentHint] = useState(false);
  const checkbox = useRef<HTMLInputElement>(null);
  const helpId = useId();
  const gallery = useRef<HTMLInputElement>(null);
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
  const previousCount = useRef(draft.rows.length);
  useEffect(() => {
    if (draft.rows.length > previousCount.current) checkbox.current?.focus();
    previousCount.current = draft.rows.length;
  }, [draft.rows.length]);
  const panel = useRef<HTMLElement>(null);
  useEffect(() => { panel.current?.focus(); }, []);
  const actionClass = 'min-h-11 shrink-0 rounded-lg px-3 text-base focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50';
  const pickerDisabled = disabled || draft.rows.length >= MAX_CHAT_ATTACHMENTS;
  const pickerClass = 'flex min-h-14 w-full items-center gap-3 rounded-xl px-3 text-left text-base font-semibold text-sp-ink hover:bg-sp-accent/10 focus-visible:outline-2 focus-visible:outline-offset-[-2px] disabled:opacity-50';
  const choices = <div className="grid gap-1">
    <input ref={gallery} hidden type="file" multiple accept="image/jpeg,image/png,image/webp" disabled={pickerDisabled}
      onChange={event => { draft.add(Array.from(event.target.files ?? [])); event.target.value = ''; }} />
    <input ref={picker} hidden type="file" multiple accept={DOCUMENT_ACCEPT} disabled={pickerDisabled}
      onChange={event => { draft.add(Array.from(event.target.files ?? [])); event.target.value = ''; }} />
    <div className="divide-y divide-sp-line rounded-xl border border-sp-line">
      <CameraAttachment className={pickerClass} disabled={pickerDisabled} attach={file => draft.add([file])} />
      <button type="button" className={pickerClass} disabled={pickerDisabled} aria-describedby={helpId}
        onClick={() => gallery.current?.click()}>
        <ImageIcon aria-hidden="true" className="shrink-0 text-sp-accent" size={23} />Choose from gallery
      </button>
      <button type="button" className={pickerClass} disabled={pickerDisabled} aria-describedby={helpId}
        onClick={() => picker.current?.click()}>
        <FileText aria-hidden="true" className="shrink-0 text-sp-accent" size={23} />Choose a document
      </button>
    </div>
    <details className="text-sp-muted">
      <summary className="min-h-11 cursor-pointer py-3 focus-visible:outline-2">Supported files · Up to {MAX_CHAT_ATTACHMENTS}</summary>
      <p id={helpId}>Photos (JPEG, PNG, WebP), PDF, Word (DOCX), Excel (XLSX, XLS), CSV, TXT and MD.</p>
    </details>
  </div>;
  return <section ref={panel} tabIndex={-1} aria-label="Message attachments"
    className="space-y-2 px-3 py-2 text-sm text-sp-ink focus-visible:outline-2 focus-visible:outline-offset-[-2px]">
    {uploadBlocked && <p role="status">{uploadBlocked}</p>}
    {!uploadBlocked && (draft.rows.length ? <details key={draft.rows.length}>
      <summary className="min-h-11 cursor-pointer py-3 text-base font-semibold text-sp-accent focus-visible:outline-2">
        {pickerDisabled ? 'Attachment options' : 'Add more files'} · {draft.rows.length} of {MAX_CHAT_ATTACHMENTS}
      </summary>
      {choices}
    </details> : choices)}
    {!uploadBlocked && hasPendingFiles && <label className={`flex cursor-pointer items-start gap-3 rounded-lg p-2 text-base ${highlight ? 'bg-sp-accent/10 ring-2 ring-sp-accent' : ''}`}>
      <input ref={checkbox} type="checkbox" checked={consent} disabled={disabled}
        aria-invalid={highlight} className="mt-1 size-5 shrink-0"
        onChange={event => { setConsent(event.target.checked); setShowConsentHint(false); }} />
      <span>
        {highlight && <strong className="block text-sp-accent">Check this box before uploading.</strong>}
        I agree to store these files with this Sapien. Images, PDF pages and Excel range previews may be sent to OpenAI for visual reading. Content may remain in chat history and memory after deletion.
      </span>
    </label>}
    {draft.rows.length > 0 && <ul className="space-y-2">
      {draft.rows.map(row => <li key={row.id} className="rounded border border-sp-line px-2 py-1">
        <div className="flex flex-wrap items-center gap-2">
          {row.file && isPhoto(row.file.name)
            ? <ChatPhoto file={row.file} name={row.file.name} />
            : <span className="min-w-24 flex-1 break-words">{row.attachment?.name ?? row.file?.name}</span>}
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
    {draft.rows.some(row => row.status === 'ready' || row.status === 'failed') && <p className="text-sp-muted">Remove only detaches the file from this message.</p>}
    {draft.error && <p role="alert" className="text-sp-danger">{draft.error}</p>}
  </section>;
}
