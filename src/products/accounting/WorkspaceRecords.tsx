import { useEffect, useRef, useState } from 'react';
import { sapiensService } from '../../app/core/services/sapiensService';
import { deleteDocument, listDocuments, downloadDocument, type StoredDocument } from '../../app/core/services/documentService';
import { useNavigationMemory } from '../../app/components/navigation/NavigationState';
import type { ChatHistoryItem, StoredChatMessage } from '../../app/types/sapiensTypes';

const archivePageSize = 20;

export function Archive({ firm }: { firm: string }) {
  const [threads, setThreads] = useState<ChatHistoryItem[]>([]);
  const [offset, setOffset] = useState(0);
  const [nextOffset, setNextOffset] = useState<number | null>(null);
  const [thread, setThread] = useState('');
  const [messages, setMessages] = useState<StoredChatMessage[]>([]);
  const [before, setBefore] = useState<string | null>(null);
  const [cursor, setCursor] = useState('');
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setError(false); setLoading(true);
    async function read() {
      if (!thread) {
        const result = await sapiensService.getChatHistory(firm, archivePageSize, signal, offset);
        if (signal.aborted) return;
        setThreads(result.chats);
        setNextOffset(result.next_offset ?? null);
      } else {
        const detail = await sapiensService.getChatDetail(firm, thread, signal, cursor ? { before_message_id: cursor } : {});
        if (signal.aborted) return;
        if (detail.workspace_scope) throw new Error('Not an archived chat');
        setMessages(old => cursor ? [...detail.messages, ...old] : detail.messages);
        setBefore(detail.paging?.before_message_id || null);
      }
    }
    void read().catch(() => { if (!signal.aborted) setError(true); })
      .finally(() => { if (!signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [firm, thread, cursor, offset]);
  return <div className="case-pane">
    <p>Read-only · Earlier chats may cover several clients.</p>
    {thread && <button onClick={() => { setThread(''); setMessages([]); setCursor(''); setBefore(null); }}>Back to previous chats</button>}
    {error && <p role="alert">Could not open previous chats. Reopen the archive to retry.</p>}
    {loading && <p role="status">Loading…</p>}
    {!thread && !loading && !error && !threads.length && <p>No previous chats.</p>}
    {!thread && !loading && !error && <>
      {(offset > 0 || nextOffset !== null) && <nav aria-label="Previous chat pages" className="flex flex-wrap items-center gap-3">
        <button disabled={!offset} onClick={() => setOffset(Math.max(0, offset - archivePageSize))}>Newer chats</button>
        <span role="status">Page {offset / archivePageSize + 1}</span>
        <button disabled={nextOffset === null} onClick={() => nextOffset !== null && setOffset(nextOffset)}>Older chats</button>
      </nav>}
      {threads.map(t => <button className="file-link" key={t.thread_id} onClick={() => setThread(t.thread_id)}>{t.title}</button>)}
    </>}
    {thread && before && !loading && <button onClick={() => setCursor(before)}>Earlier messages</button>}
    {thread && messages.map(m => <article key={m.id} className="sapien-message"><strong>{m.role === 'user' ? 'You' : 'Sapien'}</strong><p>{m.content}</p></article>)}
  </div>;
}

export function Attachments({ firm, scope }: { firm: string; scope: string }) {
  const { chatDrafts } = useNavigationMemory();
  const [deleting, setDeleting] = useState('');
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<StoredDocument[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [error, setError] = useState('');
  const transfer = useRef<AbortController | null>(null);
  useEffect(() => () => transfer.current?.abort(), [scope]);
  useEffect(() => {
    const request = new AbortController();
    setLoading(true);
    void listDocuments(firm, cursor, request.signal, scope).then(page => {
      if (request.signal.aborted) return;
      setItems(old => cursor ? [...old, ...page.items] : page.items);
      setNext(page.next_before);
    }).catch(() => { if (!request.signal.aborted) setError('Could not load attachments.'); })
      .finally(() => { if (!request.signal.aborted) setLoading(false); });
    return () => request.abort();
  }, [firm, scope, cursor]);
  async function download(item: StoredDocument) {
    try {
      transfer.current?.abort();
      const controller = transfer.current = new AbortController();
      const blob = await downloadDocument(firm, item.reference.id, controller.signal, scope);
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = item.source.name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    } catch { setError('Could not download this attachment.'); }
  }
  async function remove(item: StoredDocument) {
    if (!window.confirm(`Delete “${item.source.name}” and its extracted contents permanently? Messages, prior results and learned information will remain.`)) return;
    const id = item.reference.id;
    setDeleting(id);
    setError('');
    try {
      await deleteDocument(firm, id, scope);
      setItems(old => old.filter(file => file.reference.id !== id));
      for (const [key, rows] of Object.entries(chatDrafts.getSnapshot())) {
        if (rows.some(row => row.attachment?.id === id)) {
          chatDrafts.update(key, current => current.filter(row => row.attachment?.id !== id));
        }
      }
    } catch {
      setError('Could not confirm deletion. Reopen the file list before trying again.');
    } finally {
      setDeleting('');
    }
  }
  return <section aria-label="Chat uploads">
    {error && <p role="alert">{error}</p>}
    {(!!items.length || !!next) && <details><summary>Chat uploads · All periods</summary>
      {items.map(item => <div className="file-link" key={item.reference.id}>
        <button disabled={deleting === item.reference.id} onClick={() => void download(item)}>Download {item.source.name}</button>
        <button aria-label={'Delete ' + item.source.name} disabled={!!deleting || loading} onClick={() => void remove(item)}>
          {deleting === item.reference.id ? 'Deleting…' : 'Delete'}
        </button>
      </div>)}
      {next && <button disabled={loading || !!deleting} onClick={() => setCursor(next)}>More files</button>}
    </details>}
  </section>;
}
