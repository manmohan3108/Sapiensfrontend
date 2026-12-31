import { createContext, useContext, useEffect, useRef, useState, type RefObject } from 'react';
import { apiClient } from '../core/api/apiClient';
import { sapiensService } from '../core/services/sapiensService';
import { useAuth } from '../contexts/AuthContext';
import type { Sapiens } from '../types/sapiensTypes';

export const BadgeCounts = createContext<Record<string, number>>({});

export function companionCount(id: string, group: boolean, key: string, signal: AbortSignal) {
  return (group ? groupCount : privateCount)(id, key, signal);
}

export function readKey(user: string, id: string, group: boolean) {
  return `companion.read.v1:${user}:${id}:${group ? 'group' : 'private'}`;
}

// Use append positions for private chats. Edits can appear beside much older messages.
async function privateCount(id: string, key: string, signal: AbortSignal) {
  const initial = localStorage.getItem(key) === null;
  // Count only the first page available in Chat history.
  const page = await sapiensService.getChatHistory(id, undefined, signal);
  if (signal.aborted || String(page.sapien_id) !== id) return 0;
  let count = 0;
  for (const chat of page.chats) {
    const cursor = key + ':' + chat.thread_id;
    const saved = localStorage.getItem(cursor);
    if (initial && saved === null) {
      localStorage.setItem(cursor, String(chat.message_count));
      continue;
    }
    const read = Number(saved);
    if (read >= chat.message_count) continue;
    let before: string | undefined;
    do {
      const detail = await sapiensService.getChatDetail(id, chat.thread_id, signal,
        before ? { before_message_id: before } : {});
      if (signal.aborted) return 0;
      for (const message of detail.messages) {
        if (message.role === 'assistant' && (message.position ?? -1) >= read) count++;
      }
      const next = detail.paging?.before_message_id;
      if (!next || next === before || (detail.messages[0]?.position ?? 0) <= read) break;
      before = next;
    } while (count < 100);
    if (count >= 100) return count;
  }
  if (initial) localStorage.setItem(key, 'ready');
  return count;
}

type GroupPage = { id: number; messages: { time: string; mine: boolean }[]; before: string | null };

async function groupCount(id: string, key: string, signal: AbortSignal) {
  const read = localStorage.getItem(key);
  let count = 0;
  let before = '';
  do {
    const query = before ? '?before=' + encodeURIComponent(before) : '';
    const { data } = await apiClient.get<GroupPage>('/companion/groups/' + id + query, { signal });
    if (signal.aborted || String(data.id) !== id) return 0;
    if (read === null) {
      if (localStorage.getItem(key) === null) localStorage.setItem(key, data.messages.at(-1)?.time ?? '');
      return 0;
    }
    count += data.messages.filter(message => !message.mine && message.time > read).length;
    if (!data.before || data.before === before || (data.messages[0]?.time ?? '') <= read) break;
    before = data.before;
  } while (count < 100);
  return count;
}

export function useCompanionUnread(item: Sapiens | undefined) {
  const { user } = useAuth();
  const row = useRef<HTMLElement>(null);
  const [result, setResult] = useState({ key: '', count: 0 });
  const id = item?.id;
  const group = !!item?.memberChat;
  const key = user && id ? readKey(user.user_id, id, group) : '';
  const sharedCount = useContext(BadgeCounts)[key];
  useEffect(() => {
    if (!key || !id || !row.current || sharedCount !== undefined) return;
    let visible = false;
    let timer: number | undefined;
    let request: AbortController | undefined;
    async function refresh() {
      window.clearTimeout(timer);
      request?.abort();
      if (!visible || document.hidden || !id) return;
      const controller = new AbortController();
      request = controller;
      try {
        const count = await companionCount(id, group, key, controller.signal);
        if (!controller.signal.aborted) setResult({ key, count });
      } catch { /* Keep the last count when storage or the network is unavailable. */ }
      if (!controller.signal.aborted) timer = window.setTimeout(refresh, 60000);
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      void refresh();
    });
    observer.observe(row.current);
    const onStorage = (event: StorageEvent) => {
      if (event.key !== key && !event.key?.startsWith(key + ':')) return;
      // A first visit in another tab can initialize many threads at once.
      window.clearTimeout(timer);
      timer = window.setTimeout(refresh, 150);
    };
    window.addEventListener('storage', onStorage);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      observer.disconnect();
      visible = false;
      request?.abort();
      window.clearTimeout(timer);
      window.removeEventListener('storage', onStorage);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [key, id, group, sharedCount]);
  return { row, count: sharedCount ?? (result.key === key ? result.count : 0) };
}

export function useCompanionRead(viewport: RefObject<HTMLDivElement | null>, id: string | undefined,
  thread: string | null, cursor: number | string | undefined) {
  const { user } = useAuth();
  const key = user && id ? readKey(user.user_id, id, thread === null) : '';
  useEffect(() => {
    const el = viewport.current;
    if (!el || !key || cursor === undefined) return;
    const mark = () => {
      if (document.hidden || !el.clientHeight || el.scrollHeight - el.scrollTop - el.clientHeight > 2) return;
      try {
        if (thread && typeof cursor === 'number') {
          const name = key + ':' + thread;
          const saved = localStorage.getItem(name);
          if (saved !== null && cursor <= Number(saved)) return;
          localStorage.setItem(name, String(cursor));
        } else if (typeof cursor === 'string') {
          const saved = localStorage.getItem(key);
          if (saved !== null && cursor <= saved) return;
          localStorage.setItem(key, cursor);
        } else return;
        window.dispatchEvent(new Event('companion-read'));
      } catch { /* Private browsing may block storage. */ }
    };
    mark();
    el.addEventListener('scroll', mark, { passive: true });
    document.addEventListener('visibilitychange', mark);
    return () => {
      el.removeEventListener('scroll', mark);
      document.removeEventListener('visibilitychange', mark);
    };
  }, [viewport, key, thread, cursor]);
}
