import { useRef, useState, type FormEvent } from 'react';
import { Download, Mic, Paperclip, Send, Square } from 'lucide-react';
import { apiClient } from '../../../app/core/api/apiClient';
import { authenticatedFetch } from '../../../app/core/auth/authSession';
import { apiConfig } from '../../../app/core/config/apiConfig';
import { useVoiceInput } from '../../../app/hooks/useVoiceInput';

type Attachment = { id: string; name: string };
export type Message = {
  id: string; text: string; time: string; sender: string; mine: boolean; assistant: boolean;
  status: string | null; files: Attachment[];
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

export function GroupChat({ path, id, messages, older, refresh }: {
  path: string; id: string; messages: Message[]; older: boolean; refresh: () => void;
}) {
  const [draft, setDraft] = useState('');
  const [file, setFile] = useState<File>();
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const request = useRef('');
  const picker = useRef<HTMLInputElement>(null);
  function edit(text: string) { request.current = ''; setDraft(text); }
  function attach(next?: File) {
    request.current = '';
    setFile(next);
    if (picker.current) picker.current.value = '';
  }
  const voice = useVoiceInput(id, path, !older, text => {
    request.current = '';
    setDraft(previous => [previous, text].filter(Boolean).join(' '));
  }, path + '/speech');
  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending || voice.busy || draft.length > 16000 || (!draft.trim() && !file)) return;
    const data = new FormData(event.currentTarget);
    request.current ||= crypto.randomUUID();
    data.set('request_id', request.current);
    if (file) data.set('file', file);
    setSending(true);
    setError('');
    try {
      await apiClient.postFormData(path + '/messages', data);
      edit('');
      attach();
      refresh();
    } catch (reason) {
      setError((reason as Error).message || 'Delivery unconfirmed. Retry this draft.');
    } finally { setSending(false); }
  }
  return <>
    {!messages.length && <p className="cg-empty">Start with a question, a story or a document.</p>}
    <div role="log" aria-label="Shared messages">
      {messages.map(message => <article key={message.id} className={message.mine ? 'cg-mine' : message.assistant ? 'cg-assistant' : ''}>
        <small><strong>{message.sender}{message.mine && ' (you)'}</strong> · {new Date(message.time).toLocaleString()}</small>
        {message.text}
        {message.files.map(item => <DownloadFile key={item.id} path={path} file={item} />)}
        {message.status && !['completed', 'no_reply'].includes(message.status) &&
          <small>{message.status === 'failed' ? 'Companion could not respond.' : 'Waiting for Companion…'}</small>}
      </article>)}
    </div>
    <form className="cg-compose" hidden={older} onSubmit={send}>
      <textarea name="message" rows={2} maxLength={16000} aria-label="Message the group" placeholder="Message the group…"
        disabled={sending} value={draft} onChange={event => edit(event.target.value)} />
      {file && <><button type="button" disabled={sending} onClick={() => attach()}>Remove {file.name}</button>
        <label className="cg-consent"><input required type="checkbox" name="retention" value="retained" key={file.name + file.lastModified} />
          Keep this file for all members. Its contents may remain in memory.</label></>}
      {draft.length > 16000 && <p role="alert">Shorten your message to 16,000 characters.</p>}
      <div className="cg-actions">
        <input ref={picker} type="file" hidden accept=".pdf,.docx,.xlsx,.xls,.csv,.txt,.md" onChange={event => attach(event.target.files?.[0])} />
        <button disabled={sending || voice.busy} type="button" aria-label="Attach document" onClick={() => picker.current?.click()}><Paperclip size={19} /></button>
        {voice.phase === 'recording' ? <button type="button" onClick={voice.stop}><Square size={16} />Stop {voice.seconds}s</button>
          : <button type="button" aria-label="Dictate a message" disabled={sending || voice.busy || voice.retrySeconds > 0} onClick={() => void voice.start()}><Mic size={19} /></button>}
        {voice.busy && <button type="button" onClick={voice.cancel}>Cancel</button>}
        <button className="cg-primary" disabled={sending || voice.busy || draft.length > 16000 || (!draft.trim() && !file)}><Send size={17} />{sending ? 'Sending…' : 'Send'}</button>
      </div>
      {(voice.notice || voice.phase === 'transcribing') && <small role="status">{voice.phase === 'transcribing' ? 'Transcribing…' : voice.notice}</small>}
      {error && <p role="alert">{error}</p>}
    </form>
  </>;
}
