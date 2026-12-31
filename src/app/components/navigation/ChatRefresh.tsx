import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { hasUnsentChat, useNavigationMemory } from './NavigationState';

export function ChatRefresh() {
  const memory = useNavigationMemory();
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    if (!refreshing) return;
    // Let the icon paint before navigation. Check drafts at the last possible moment.
    const timer = window.setTimeout(() => {
      if (hasUnsentChat(memory) && !window.confirm(
        'Refresh the app? You may lose unsent messages, attachments, edits or recordings in your chats.',
      )) {
        setRefreshing(false);
        return;
      }
      // The user already answered here. Avoid a second browser unload prompt.
      memory.reloadApproved = true;
      window.setTimeout(() => {
        memory.reloadApproved = false;
        setRefreshing(false);
      }, 3000);
      window.location.reload();
    }, 150);
    return () => window.clearTimeout(timer);
  }, [memory, refreshing]);

  return <button type="button" className="chat-refresh grid size-11 !p-0 shrink-0 place-items-center rounded-full text-sp-ink focus-visible:outline-2"
    title="Refresh app" aria-label="Refresh app" aria-busy={refreshing} disabled={refreshing}
    onClick={() => setRefreshing(true)}>
    <RefreshCw size={20} aria-hidden="true" className={refreshing ? 'motion-safe:animate-spin' : undefined} />
  </button>;
}
