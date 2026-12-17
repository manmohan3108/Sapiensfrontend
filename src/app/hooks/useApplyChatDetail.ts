import { useCallback } from 'react';
import { useNavigationMemory } from '../components/navigation/NavigationState';
import { useSapiensStore } from '../core/state/sapiensStore';
import type { ChatDetail, ChatQuote } from '../types/sapiensTypes';

/** Every history path reconciles saved acceptance before presenting its messages. */
export function useApplyChatDetail() {
  const memory = useNavigationMemory();
  return useCallback((detail: ChatDetail, replace = false) => {
    const state = useSapiensStore.getState();
    const sapienId = String(detail.sapien_id);
    if (state.currentSapiens?.id !== sapienId || (!replace && state.chatSessionId !== detail.thread_id)) return;
    const acceptedIds = new Set((detail.turns ?? []).map(turn => turn.request_id).filter(Boolean));
    const store = memory.chatDrafts;
    for (const [key, submission] of store.pendingSubmissions) {
      if (submission.sapienId !== sapienId || !acceptedIds.has(submission.id)
        || (submission.sessionId !== null && submission.sessionId !== detail.thread_id)) continue;
      store.pendingSubmissions.delete(key);
      const scope = JSON.stringify([sapienId, submission.sessionId]);
      const textKey = `conversation:${sapienId}:${submission.sessionId}:draft`;
      const draftText = memory.views.get(textKey);
      const replyKey = `conversation:${sapienId}:${submission.sessionId}:reply`;
      const reply = memory.views.get(replyKey) as ChatQuote | null;
      const rows = store.getSnapshot()[scope] ?? [];
      // Leave a newer or edited draft intact; confirmation belongs to the exact submission.
      if (typeof draftText === 'string' && draftText.trim() === submission.text
        && reply?.id === submission.replyId
        && rows.length === submission.attachmentIds.length
        && rows.every((row, index) => row.attachment?.id === submission.attachmentIds[index])) {
        memory.views.set(textKey, '');
        memory.views.set(replyKey, null);
        store.update(scope, () => []);
      }
    }
    state.applyChatDetail(detail, replace);
  }, [memory]);
}
