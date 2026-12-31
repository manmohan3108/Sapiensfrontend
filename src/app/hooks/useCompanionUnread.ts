import { createContext, useEffect, type RefObject } from 'react';
import { apiClient } from '../core/api/apiClient';
import { useAuth } from '../contexts/AuthContext';

export type Inbox = { counts: Record<string, number>; publicKey: string };
export const BadgeCounts = createContext<Inbox>({ counts: {}, publicKey: '' });
export const INBOX_CHANGED = 'companion-inbox-changed';

export function useCompanionRead(viewport: RefObject<HTMLDivElement | null>, thread: string | null,
  position: number | undefined) {
  const { user } = useAuth();
  useEffect(() => {
    const el = viewport.current;
    if (!el || !user || !thread || !position) return;
    let sent = false;
    let retry: number | undefined;
    let disposed = false;
    const mark = async () => {
      if (sent || document.hidden || !el.clientHeight || el.scrollHeight - el.scrollTop - el.clientHeight > 2) return;
      sent = true;
      try {
        // Use the last displayed position, never the server's possibly newer end of thread.
        await apiClient.post('/companion/unread', { thread, position }, { keepalive: true });
        window.dispatchEvent(new Event(INBOX_CHANGED));
      } catch {
        if (!disposed) {
          sent = false;
          if (retry === undefined) retry = window.setTimeout(mark, 5000);
        }
      }
    };
    void mark();
    el.addEventListener('scroll', mark, { passive: true });
    window.addEventListener('online', mark);
    document.addEventListener('visibilitychange', mark);
    return () => {
      disposed = true;
      window.clearTimeout(retry);
      el.removeEventListener('scroll', mark);
      window.removeEventListener('online', mark);
      document.removeEventListener('visibilitychange', mark);
    };
  }, [viewport, user?.user_id, thread, position]);
}
