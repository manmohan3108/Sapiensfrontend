import { useCallback } from 'react';
import { useNavigationMemory } from '../components/navigation/NavigationState';
import { useSapiensStore } from '../core/state/sapiensStore';
import type { ChatDetail } from '../types/sapiensTypes';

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
        || submission.workspaceScope !== (detail.workspace_scope ?? undefined)
        || (submission.sessionId !== null && submission.sessionId !== detail.thread_id)) continue;
      store.confirmSubmission(key, submission, memory.views);
    }
    state.applyChatDetail(detail, replace);
  }, [memory]);
}
