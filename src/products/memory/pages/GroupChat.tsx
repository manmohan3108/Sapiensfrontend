import { CompanionOrb } from '../CompanionOrb';
import { ReplyWait } from '../ReplyWait';
import { pendingTurn } from '../../../app/core/services/chatMessages';
import type { ChatTurnStatus } from '../../../app/types/sapiensTypes';
import { useState, useSyncExternalStore } from 'react';
import { useNavigationMemory } from '../../../app/components/navigation/NavigationState';
import { AttachmentPrivacy, useAttachmentPrivacy } from '../../../app/components/workspace/AttachmentPrivacy';
import { AttachmentStrip, DocumentAttachments } from '../../../app/components/workspace/DocumentAttachments';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../../../app/components/ui/dialog';
import { DOCUMENT_ACCEPT } from '../../../app/core/services/documentService';
import { Download, Mic, Paperclip, Send, Square } from 'lucide-react';
import { apiClient } from '../../../app/core/api/apiClient';
import { authenticatedFetch } from '../../../app/core/auth/authSession';
import { apiConfig } from '../../../app/core/config/apiConfig';
import { useVoiceInput } from '../../../app/hooks/useVoiceInput';

type Attachment = { id: string; name: string };
export type Message = {
  id: string; text: string; time: string; sender: string; mine: boolean; assistant: boolean;
  status: ChatTurnStatus | null; files: Attachment[];
};

function DownloadFile({ path, file }: { path: string; file: Attachment }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  async function download() {
    setBusy(true);
    setError(false);
    try {
      const response = await authenticatedFetch(apiConfig.baseUrl + path + '/files/' + encodeURIComponent(file.id));
      if (!response.ok) throw new Error();
      const link = document.createElement('a');
      link.href = URL.createObjectURL(await response.blob());
      link.download = file.name;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    } catch { setError(true); }
    finally { setBusy(false); }
  }
  return <><button disabled={busy} onClick={() => void download()}><Download size={16} />{file.name}</button>
    {error && <p role="alert">Download unavailable.</p>}</>;
}

export function GroupChat({ path, id, messages, older, refreshFailed, refresh }: {
  path: string; id: string; messages: Message[]; older: boolean; refreshFailed: boolean; refresh: () => void;
}) {
  const pendingReply = !older && !refreshFailed ? messages.find(message => pendingTurn(message.status)) : undefined;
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
  const voice = useVoiceInput(id, path, !older && !sending, text => {
    const current = chatDrafts.getGroupDraft(path);
    if (!current?.sending) chatDrafts.setGroupDraft(path, {
      text: [current?.text, text].filter(Boolean).join(' '), file: current?.file,
    });
  }, path + '/speech');
  const disabled = older || sending || voice.busy || draft.length > 16000 || (!draft.trim() && !file);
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
  return <>
    {!messages.length && !older && <div className="cg-empty">
      <CompanionOrb compact />
      <h2>Welcome to your shared chat</h2>
      <p>Say hello or ask a question. Everyone here can see what you share.</p>
    </div>}
    <div role="log" aria-label="Shared messages">
      {messages.map(message => <article key={message.id} className={message.mine ? 'cg-mine' : message.assistant ? 'cg-assistant' : ''}>
        <small><strong>{message.sender}{message.mine && ' (you)'}</strong> · {new Date(message.time).toLocaleString()}</small>
        {message.text}
        {message.files.map(item => <DownloadFile key={item.id} path={path} file={item} />)}
        {message.status === 'failed' && <small>Companion could not respond.</small>}
        {message.status === 'deferred' && <small>Reply deferred.</small>}
      </article>)}
    </div>
    {pendingReply && pendingTurn(pendingReply.status) &&
      <ReplyWait key={pendingReply.id} timestamp={pendingReply.time} status={pendingReply.status} />}
    <Dialog open={picker && !older} onOpenChange={setPicker}>
      <DialogContent className="product-surface science-product-theme product-dialog max-h-[85dvh] w-[94vw] grid-cols-1 overflow-auto border-sp-line bg-sp-panel p-4 text-sp-ink">
        <DialogTitle>Add to group message</DialogTitle>
        <DialogDescription className="text-sp-muted">Choose one photo or document.</DialogDescription>
        <button type="button" className="min-h-11 text-left text-sm font-semibold text-sp-accent underline focus-visible:outline-2"
          onClick={() => { setPicker(false); privacy.review(); }}>Attachment privacy</button>
        <DocumentAttachments single disabled={sending || voice.busy} add={files => { if (files[0]) attach(files[0]); }} />
      </DialogContent>
    </Dialog>
    <AttachmentPrivacy group privacy={privacy} disabled={older || sending || voice.busy} onConfirm={() => void send(true)} />
    <form className="cg-compose" hidden={older} onSubmit={event => { event.preventDefault(); void send(); }}>
      {file && <AttachmentStrip rows={[{ id: path, file, status: sending ? 'uploading' : 'selected' }]}
        disabled={sending} remove={() => attach()} review={privacy.review} retry={() => void send()} />}
      <textarea name="message" rows={2} maxLength={16000} aria-label="Message the group" placeholder="Message the group…"
        disabled={sending} value={draft} onChange={event => edit(event.target.value)} />
      {draft.length > 16000 && <p role="alert">Shorten your message to 16,000 characters.</p>}
      <div className="cg-actions">
        <button disabled={sending || voice.busy} type="button" aria-label={file ? 'Replace attachment' : 'Attach a file'}
          onClick={() => setPicker(true)}><Paperclip size={19} /></button>
        {voice.phase === 'recording' ? <button type="button" onClick={voice.stop}><Square size={16} />Stop {voice.seconds}s</button>
          : <button type="button" aria-label="Dictate a message" disabled={sending || voice.busy || voice.retrySeconds > 0} onClick={() => void voice.start()}><Mic size={19} /></button>}
        {voice.busy && <button type="button" onClick={voice.cancel}>Cancel</button>}
        <button className="cg-primary" disabled={disabled}><Send size={17} />{sending ? 'Sending…' : error && saved?.requestId ? 'Retry send' : 'Send'}</button>
      </div>
      {(voice.notice || voice.phase === 'transcribing') && <small role="status">{voice.phase === 'transcribing' ? 'Transcribing…' : voice.notice}</small>}
      {error && <p role="alert">{error}</p>}
    </form>
  </>;
}
