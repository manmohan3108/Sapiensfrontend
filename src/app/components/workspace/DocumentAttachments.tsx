import { useEffect, useId, useRef } from 'react';
import { FileText, ImageIcon, Loader2, X } from 'lucide-react';
import { CameraAttachment } from './CameraAttachment';
import { ChatPhoto, isPhoto } from './ChatPhoto';
import { DOCUMENT_ACCEPT, MAX_CHAT_ATTACHMENTS } from '../../core/services/documentService';
import type { DraftDocument } from '../../core/state/chatDraftStore';

export function DocumentAttachments({ add, disabled, single = false }: {
  add: (files: File[]) => void; disabled: boolean; single?: boolean;
}) {
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => { panel.current?.focus(); }, []);
  const helpId = useId();
  const gallery = useRef<HTMLInputElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const pickerClass = 'flex min-h-14 w-full items-center gap-3 rounded-xl px-3 text-left text-base font-semibold text-sp-ink hover:bg-sp-accent/10 focus-visible:outline-2 focus-visible:outline-offset-[-2px] disabled:opacity-50';
  return <div ref={panel} tabIndex={-1} aria-label="Message attachments" role="group" className="grid gap-1 px-3 py-2 text-sm text-sp-ink focus-visible:outline-2">
    <input ref={gallery} hidden type="file" multiple={!single} accept="image/jpeg,image/png,image/webp" disabled={disabled}
      onChange={event => { add(Array.from(event.target.files ?? [])); event.target.value = ''; }} />
    <input ref={picker} hidden type="file" multiple={!single} accept={DOCUMENT_ACCEPT} disabled={disabled}
      onChange={event => { add(Array.from(event.target.files ?? [])); event.target.value = ''; }} />
    <div className="divide-y divide-sp-line rounded-xl border border-sp-line">
      <CameraAttachment className={pickerClass} disabled={disabled} attach={file => add([file])} />
      <button type="button" className={pickerClass} disabled={disabled} aria-describedby={helpId}
        onClick={() => gallery.current?.click()}>
        <ImageIcon aria-hidden="true" className="shrink-0 text-sp-accent" size={23} />Choose from gallery
      </button>
      <button type="button" className={pickerClass} disabled={disabled} aria-describedby={helpId}
        onClick={() => picker.current?.click()}>
        <FileText aria-hidden="true" className="shrink-0 text-sp-accent" size={23} />Choose a document
      </button>
    </div>
    <details className="text-sp-muted">
      <summary className="min-h-11 cursor-pointer py-3 focus-visible:outline-2">Supported files · {single ? '1 file' : `Up to ${MAX_CHAT_ATTACHMENTS}`}</summary>
      <p id={helpId}>Photos (JPEG, PNG, WebP), PDF, Word (DOCX), Excel (XLSX, XLS), CSV, TXT and MD.</p>
    </details>
  </div>;
}

export function AttachmentStrip({ rows, disabled, remove, review, retry }: {
  rows: DraftDocument[]; disabled: boolean; remove: (id: string) => void; review: () => void; retry: () => void;
}) {
  const active = rows.findIndex(row => row.status === 'uploading');
  const failed = rows.find(row => row.status === 'failed');
  const uploaded = rows.some(row => row.status === 'ready' && row.file);
  return <div className="min-w-0 max-h-[26dvh] overflow-y-auto text-sm text-sp-ink">
    <div className="flex items-center gap-2">
      <ul aria-label="Attachments" className="flex min-w-0 flex-1 gap-2 overflow-x-auto p-1">
        {rows.map(row => {
          const name = row.attachment?.name ?? row.file?.name ?? 'File';
          return <li key={row.id} className="flex max-w-full shrink-0 items-center rounded-xl border border-sp-line bg-sp-panel">
            {row.file && isPhoto(name) ? <ChatPhoto file={row.file} name={name} /> :
              <span className="flex min-w-0 items-center gap-2 pl-3">
                <FileText aria-hidden="true" size={19} className="shrink-0 text-sp-accent" />
                <span title={name} className="max-w-44 truncate">{name}</span>
              </span>}
            <button type="button" disabled={disabled} aria-label={`Remove ${name}`} onClick={() => remove(row.id)}
              className="grid size-11 shrink-0 place-items-center rounded-xl text-sp-accent focus-visible:outline-2 focus-visible:outline-offset-[-2px] disabled:opacity-50">
              <X aria-hidden="true" size={19} />
            </button>
          </li>;
        })}
      </ul>
      <button type="button" disabled={disabled} onClick={review}
        className="min-h-11 px-2 font-semibold text-sp-accent underline focus-visible:outline-2">Privacy</button>
    </div>
    {active >= 0 ? <p role="status" className="flex items-center gap-2 px-2">
      <Loader2 aria-hidden="true" size={16} className="animate-spin motion-reduce:animate-none" />
      Uploading {active + 1} of {rows.length}…
    </p> : failed ? <div className="flex items-center justify-between gap-2 px-2">
      <p role="alert" className="min-w-0 break-words text-sp-danger">{failed.file?.name} · {failed.notice || 'Upload failed.'}</p>
      <button type="button" disabled={disabled} onClick={retry} className="min-h-11 shrink-0 px-2 font-semibold text-sp-accent focus-visible:outline-2">Retry send</button>
    </div> : null}
    {uploaded && active < 0 && <p className="px-2 text-sp-muted">Uploaded files stay stored if removed from this draft.</p>}
    {rows.filter(row => row.status === 'ready' && (row.notice || row.warnings?.length)).map(row =>
      <details key={row.id} className="px-2 text-sp-muted">
        <summary className="cursor-pointer py-2">Reading limits · {row.attachment?.name}</summary>
        {row.notice && <p>{row.notice}</p>}
        {row.warnings?.map((warning, i) => <p key={i}>{warning}</p>)}
      </details>)}
  </div>;
}
