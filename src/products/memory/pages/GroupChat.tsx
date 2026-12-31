import { CompanionOrb } from '../CompanionOrb';
import { ReplyWait } from '../ReplyWait';
import { pendingTurn } from '../../../app/core/services/chatMessages';
import type { ChatTurnStatus } from '../../../app/types/sapiensTypes';
import { VoiceInputButton, VoiceInputStatus } from '../../../app/components/workspace/VoiceInput';
import { FormattedText } from '../../../app/components/shared/FormattedText';
import { chatDate } from '../../../app/utils/chatDates';
import { ChatPhoto, isPhoto } from '../../../app/components/workspace/ChatPhoto';
import { Fragment, useCallback, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useNavigationMemory } from '../../../app/components/navigation/NavigationState';
import { AttachmentPrivacy, useAttachmentPrivacy } from '../../../app/components/workspace/AttachmentPrivacy';
import { AttachmentStrip, DocumentAttachments } from '../../../app/components/workspace/DocumentAttachments';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../../../app/components/ui/dialog';
import { DOCUMENT_ACCEPT } from '../../../app/core/services/documentService';
import { Download, Loader2, Paperclip, Send } from 'lucide-react';
import { apiClient } from '../../../app/core/api/apiClient';
import { authenticatedFetch } from '../../../app/core/auth/authSession';
import { apiConfig } from '../../../app/core/config/apiConfig';
import { useVoiceInput } from '../../../app/hooks/useVoiceInput';

type Attachment = { id: string; name: string };
export type Message = {
  id: string; text: string; time: string; sender: string; mine: boolean; assistant: boolean;
  status: ChatTurnStatus | null; files: Attachment[];
};

function GroupAttachment({ path, file }: { path: string; file: Attachment }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const loadFile = useCallback(async (signal?: AbortSignal) => {
    const response = await authenticatedFetch(apiConfig.baseUrl + path + '/files/' + encodeURIComponent(file.id), { signal });
    if (!response.ok) throw new Error();
    return response.blob();
  }, [path, file.id]);
  async function download() {
    setBusy(true);
    setError(false);
    try {
      const link = document.createElement('a');
      link.href = URL.createObjectURL(await loadFile());
      link.download = file.name;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    } catch { setError(true); }
    finally { setBusy(false); }
  }
  return <>
    {isPhoto(file.name) && <ChatPhoto name={file.name} loadPhoto={loadFile} />}
    <button className="cg-download" disabled={busy} onClick={() => void download()}><Download size={16} />{file.name}</button>
    {error && <p role="alert">Download unavailable.</p>}</>;
}

export function GroupMessages({ path, name, messages, live }: {
  path: string; name: string; messages: Message[]; live: boolean;
}) {
  const pendingReply = live ? messages.find(message => pendingTurn(message.status)) : undefined;
  const today = new Date();
  let previousDay: string | undefined;
  if (!messages.length && !live) return <p className="py-4 text-center text-sp-muted">No messages here.</p>;
  if (!messages.length) return <div className="companion-welcome">
    <CompanionOrb compact />
    <h2>Chat with {name}</h2>
    <p>Everyone in this shared chat can see your messages and files.</p>
  </div>;
  return <>
    <div role="log" aria-label="Shared messages" className="space-y-2">
      {messages.map(message => {
        const date = chatDate(message.time, today);
        const separator = date && date.key !== previousDay;
        previousDay = date?.key;
        return <Fragment key={message.id}>
          {separator && <div role="separator" className="flex" aria-label={date.exact}>
            <span className="text-sm text-sp-muted">{date.label}</span>
          </div>}
          <article data-companion-role={message.mine ? 'user' : 'assistant'} className="flex">
            <div data-message-content="" className={message.mine ? 'ml-auto' : ''}>
              <div data-message-body="" className={message.mine ? 'companion-user-row' : ''}>
                <strong className={message.assistant ? 'text-sp-action' : 'text-sp-accent'}>
                  {message.assistant ? name + ' · Companion' : message.sender + (message.mine ? ' (you)' : '')}
                </strong>
                {message.text && (message.assistant
                  ? <FormattedText text={message.text} className="w-full" previewFiles />
                  : <span className="w-full whitespace-pre-wrap">{message.text}</span>)}
                {message.files.map(item => <div className="companion-file" key={item.id}>
                  <GroupAttachment path={path} file={item} />
                </div>)}
                {message.status === 'failed' && <small>Companion could not respond.</small>}
                {message.status === 'deferred' && <small>Reply deferred.</small>}
                {date && <time className="ml-auto text-[13px] text-sp-muted" dateTime={message.time}>{new Date(message.time).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</time>}
              </div>
            </div>
          </article>
        </Fragment>;
      })}
    </div>
    {pendingReply && pendingTurn(pendingReply.status) &&
      <ReplyWait key={pendingReply.id} timestamp={pendingReply.time} status={pendingReply.status} />}
  </>;
}

export function GroupComposer({ path, id, refresh }: {
  path: string; id: string; refresh: () => void;
}) {
  const { chatDrafts } = useNavigationMemory();
  const saved = useSyncExternalStore(chatDrafts.subscribe, () => chatDrafts.getGroupDraft(path));
  const { text: draft, file, sending = false, error } = saved ?? { text: '' };
  const [picker, setPicker] = useState(false);
  const privacy = useAttachmentPrivacy(path, path);
  function edit(text: string) {
    chatDrafts.setGroupDraft(path, { text, file });
  }
  function attach(next?: File) {
    if (next && !DOCUMENT_ACCEPT.split(',').some(ext => next.name.toLowerCase().endsWith(ext))) {
      chatDrafts.setGroupDraft(path, { ...saved, text: draft, error: 'Choose a supported photo or document.' });
    } else chatDrafts.setGroupDraft(path, { text: draft, file: next });
    setPicker(false);
  }
  const voice = useVoiceInput(id, path, !sending, text => {
    const current = chatDrafts.getGroupDraft(path);
    if (!current?.sending) chatDrafts.setGroupDraft(path, {
      text: [current?.text, text].filter(Boolean).join(' '), file: current?.file,
    });
  }, path + '/speech');
  const disabled = sending || voice.busy || draft.length > 16000 || (!draft.trim() && !file);
  async function send(consent = false) {
    if (disabled || chatDrafts.getGroupDraft(path) !== saved) return;
    if (file && !consent && !privacy.request()) return;
    const requestId = saved?.requestId ?? crypto.randomUUID();
    const data = new FormData();
    data.set('message', draft);
    data.set('request_id', requestId);
    if (file) {
      data.set('file', file);
      data.set('retention', 'retained');
    }
    chatDrafts.setGroupDraft(path, { text: draft, file, requestId, sending: true });
    try {
      await apiClient.postFormData(path + '/messages', data);
    } catch (reason) {
      chatDrafts.setGroupDraft(path, { text: draft, file, requestId,
        error: (reason as Error).message || 'Delivery unconfirmed. Retry this draft.' });
      return;
    }
    chatDrafts.setGroupDraft(path);
    refresh();
  }
  const input = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    if (!input.current) return;
    input.current.style.height = 'auto';
    input.current.style.height = input.current.scrollHeight + 'px';
  }, [draft]);
  const sendLabel = sending ? 'Sending…' : error && saved?.requestId ? 'Retry send' : 'Send message';
  return <>
    <Dialog open={picker} onOpenChange={setPicker}>
      <DialogContent className="product-surface science-product-theme product-dialog max-h-[85dvh] w-[94vw] grid-cols-1 overflow-auto border-sp-line bg-sp-panel p-4 text-sp-ink">
        <DialogTitle>Add to group message</DialogTitle>
        <DialogDescription className="text-sp-muted">Choose one photo or document.</DialogDescription>
        <button type="button" className="min-h-11 text-left text-sm font-semibold text-sp-accent underline focus-visible:outline-2"
          onClick={() => { setPicker(false); privacy.review(); }}>Attachment privacy</button>
        <DocumentAttachments single disabled={sending || voice.busy} add={files => { if (files[0]) attach(files[0]); }} />
      </DialogContent>
    </Dialog>
    <AttachmentPrivacy group privacy={privacy} disabled={sending || voice.busy} onConfirm={() => void send(true)} />
    <form className="workspace-composer" onSubmit={event => { event.preventDefault(); void send(); }}>
      {file && <AttachmentStrip rows={[{ id: path, file, status: sending ? 'uploading' : 'selected' }]}
        disabled={sending} remove={() => attach()} review={privacy.review} retry={() => void send()} />}
      <div className="flex items-end" data-companion-composer={(draft.trim() || file) && !voice.busy ? 'send' : 'voice'}>
        <button disabled={sending || voice.busy} type="button" aria-label={file ? 'Replace attachment' : 'Attach a photo or file'}
          aria-expanded={picker} className="grid shrink-0 place-items-center" onClick={() => setPicker(true)}><Paperclip /></button>
        <textarea ref={input} name="message" rows={1} maxLength={16000} aria-label="Message everyone" placeholder="Message everyone…"
          className="min-w-0 flex-1 resize-none overflow-y-auto bg-transparent placeholder:text-sp-muted"
          disabled={sending} value={draft} onChange={event => edit(event.target.value)} />
        <VoiceInputButton voice={voice} disabled={sending} />
        <button data-companion-send="" className="grid shrink-0 place-items-center" disabled={disabled} title={sendLabel} aria-label={sendLabel}>
          {sending ? <Loader2 className="motion-safe:animate-spin" /> : <Send />}
        </button>
      </div>
      <VoiceInputStatus voice={voice} />
      {draft.length > 16000 && <p role="alert">Shorten your message to 16,000 characters.</p>}
      {error && <p role="alert">{error}</p>}
    </form>
  </>;
}
