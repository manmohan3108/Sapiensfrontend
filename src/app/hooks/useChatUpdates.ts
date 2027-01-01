import { companionLive, RECONCILE_MS } from '../core/services/companionLive';
import type { ChatPageQuery } from '../types/sapiensTypes';
import { useCallback, useEffect, useRef, useState } from 'react';
import { resourceSession } from '../core/auth/authSession';
import { sapiensService } from '../core/services/sapiensService';
import { pendingTurn } from '../core/services/chatMessages';
import { useSapiensStore } from '../core/state/sapiensStore';
import { useApplyChatDetail } from './useApplyChatDetail';

type HistoryLoadFailure = { page: ChatPageQuery; beforeApply?: () => void };

/** Read-only polling follows saved work; losing a connection never resends a turn. */
export function useChatUpdates(companion = false) {
  const applyChatDetail = useApplyChatDetail();
  const sapienId = useSapiensStore(state => state.currentSapiens?.id);
  const threadId = useSapiensStore(state => state.chatSessionId);
  const posting = useSapiensStore(state => state.status === 'processing');
  const [error, setError] = useState<string | null>(null);
  const [historyFailure, setHistoryFailure] = useState<HistoryLoadFailure | null>(null);
  const [revision, setRevision] = useState(0);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const historyRequest = useRef<AbortController | null>(null);
  const pollRequest = useRef<AbortController | null>(null);

  useEffect(() => {
    setLoadingHistory(false);
    setHistoryFailure(null);
    return () => { historyRequest.current?.abort(); historyRequest.current = null; };
  }, [sapienId, threadId]);

  const loadPage = useCallback(async (page: ChatPageQuery, beforeApply?: () => void) => {
    if (!sapienId || !threadId || historyRequest.current) return false;
    const controller = new AbortController();
    historyRequest.current = controller;
    // History and polling must not apply overlapping status snapshots.
    pollRequest.current?.abort();
    const version = resourceSession.version;
    const current = () => !controller.signal.aborted && resourceSession.version === version
      && useSapiensStore.getState().currentSapiens?.id === sapienId
      && useSapiensStore.getState().chatSessionId === threadId;
    setLoadingHistory(true);
    try {
      const detail = await sapiensService.getChatDetail(sapienId, threadId,
        AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]), page);
      if (!current()) return false;
      beforeApply?.();
      applyChatDetail(detail);
      setHistoryFailure(null);
      return true;
    } catch {
      if (current()) setHistoryFailure({ page, beforeApply });
      return false;
    } finally {
      if (historyRequest.current === controller) {
        historyRequest.current = null;
        setLoadingHistory(false);
        setRevision(value => value + 1); // Resume with fresh status, including after a failed page read.
      }
    }
  }, [sapienId, threadId, applyChatDetail]);

  const loadBefore = useCallback((messageId: string, beforeApply?: () => void) =>
    loadPage({ before_message_id: messageId }, beforeApply), [loadPage]);
  const loadAround = useCallback((messageId: string) => loadPage({ around_message_id: messageId }), [loadPage]);
  const retryHistory = useCallback(() => {
    if (historyFailure) void loadPage(historyFailure.page, historyFailure.beforeApply);
  }, [historyFailure, loadPage]);
  const refresh = useCallback(() => setRevision(value => value + 1), []);

  useEffect(() => {
    setError(null);
    if (!sapienId || !threadId || posting || historyRequest.current) return;
    const version = resourceSession.version;
    const controller = new AbortController();
    pollRequest.current = controller;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let running = false;
    let again = false;
    const current = () => !controller.signal.aborted && resourceSession.version === version
      && useSapiensStore.getState().currentSapiens?.id === sapienId
      && useSapiensStore.getState().chatSessionId === threadId
      && useSapiensStore.getState().status !== 'processing' && !historyRequest.current;

    async function update() {
      if (!current() || document.visibilityState === 'hidden') return;
      if (running) { again = true; return; }
      again = false;
      clearTimeout(timer);
      running = true;
      let delay: number | undefined;
      try {
        const after = useSapiensStore.getState().chatAfter;
        const detail = await sapiensService.getChatDetail(sapienId!, threadId!,
          AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]),
          after ? { after_message_id: after } : {});
        if (!current()) return;
        applyChatDetail(detail);
        setError(null);
        if (detail.paging?.has_more_after) delay = 1;
        else if (detail.turns?.some(turn => pendingTurn(turn.status))) delay = 5000;
        else delay = companion && companionLive.online ? RECONCILE_MS : 60000; // Independent messages can arrive without a pending turn.
      } catch (failure) {
        if (!current()) return;
        const status = (failure as { status?: number }).status;
        setError(status === 403 || status === 404
          ? 'This conversation is no longer available. Check your selected Sapien.'
          : 'Couldn’t refresh the conversation. Your message has not been resent.');
        if (status !== 401 && status !== 403 && status !== 404) delay = 10000;
      } finally {
        running = false;
        if (delay && current()) timer = setTimeout(() => void update(), again ? 1 : delay);
      }
    }
    const unsubscribe = companion ? companionLive.subscribe(event => {
      if (event !== 'read') void update();
    }) : undefined;
    const onVisible = () => { if (document.visibilityState === 'visible') void update(); };
    void update();
    window.addEventListener('focus', onVisible);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      controller.abort();
      unsubscribe?.();
      if (pollRequest.current === controller) pollRequest.current = null;
      clearTimeout(timer);
      window.removeEventListener('focus', onVisible);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [sapienId, threadId, posting, revision, applyChatDetail, companion]);
  return { error, refresh, loadingHistory, loadBefore, loadAround, retryHistory,
    historyError: historyFailure ? 'Couldn’t load those messages. Your conversation is unchanged.' : null };
}
