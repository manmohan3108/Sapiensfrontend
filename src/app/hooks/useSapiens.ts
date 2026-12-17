import { useCallback } from 'react';
import { useNavigationMemory } from '../components/navigation/NavigationState';
import { useApplyChatDetail } from './useApplyChatDetail';
import { useNavigate } from 'react-router';
import { useSapiensStore } from '../core/state/sapiensStore';
import { sapiensService } from '../core/services/sapiensService';
import {
  CreateSapiensRequest,
  ChatAttachment,
  ChatQuote,
  Sapiens,
  UserSignalType,
  UserSignalPayload,
} from '../types/sapiensTypes';
import { logger } from '../utils/logger';
import type { ApiError } from '../types/apiTypes';
import { resourceSession } from '../core/auth/authSession';
import { useAuth } from '../contexts/AuthContext';

export type ChatConfirmation = { runId: string; requestId: string; submissionKey: string };

export function useSapiens() {
  // Keep the receipt identity until acceptance is known, including manual retries.
  const { pendingSubmissions } = useNavigationMemory().chatDrafts;
  const applyChatDetail = useApplyChatDetail();
  const navigate = useNavigate();
  const { user } = useAuth();
  const {
    currentSapiens,
    chatSessionId,
    setCurrentSapiens,
    setStatus,
    addChatMessage,
    updateChatMessage,
    clearChatMessages,
    setChatSessionId,
    setLastMemoryUnits,
    setLastDebugInfo,
    reset,
  } = useSapiensStore();

  // ── Create ──────────────────────────────────────────────────────────────────
  const createSapiens = useCallback(
    async (request: CreateSapiensRequest) => {
      try {
        setStatus('loading');
        const response = await sapiensService.createSapiens(request);
        const newSapiens: Sapiens = {
          id: response.sapiensId,
          name: response.name,
          role: response.role,
          createdAt: response.createdAt,
          lastModified: response.createdAt,
          simulationEnabled: response.simulationEnabled,
        };
        setCurrentSapiens(newSapiens);
        setStatus('idle');
        navigate('/workspace');
        return newSapiens;
      } catch (error) {
        logger.error('Failed to create Sapiens', error);
        setStatus('error');
        throw error;
      }
    },
    [setStatus, setCurrentSapiens, navigate, user?.role]
  );

  // ── Load ────────────────────────────────────────────────────────────────────
  const loadSapiens = useCallback(
    async (sapiens: Sapiens) => {
      try {
        setStatus('loading');
        // Re-check the server-filtered list; a cached picker row is not authority.
        const available = await sapiensService.listSapiens();
        const selected = available.find(item => item.id === sapiens.id);
        if (!selected) { reset(); throw new Error('This Sapiens is no longer available to your account. Refresh the list.'); }
        setCurrentSapiens(selected, true);
        setStatus('idle');
        navigate('/workspace');
        return sapiens;
      } catch (error) {
        logger.error('Failed to load Sapiens', error);
        setStatus('error');
        throw error;
      }
    },
    [setStatus, setCurrentSapiens, navigate, user?.role, reset]
  );

  // ── Upload files ─────────────────────────────────────────────────────────────
  const uploadFiles = useCallback(
    async (files: File[]) => {
      if (!currentSapiens) {
        throw new Error('Select a Sapiens before uploading.');
      }
      const version = resourceSession.version;
      try {
        setStatus('processing');
        const result = await sapiensService.uploadFolder({ sapiensId: currentSapiens.id, files });
        setStatus('idle');
        return result;
      } catch (error) {
        logger.error('Failed to upload files', error);
        if (resourceSession.version === version) setStatus('error');
        throw error;
      }
    },
    [currentSapiens, setStatus]
  );

  // Acceptance and completion are separate: the chat window follows saved status.
  const sendTextInput = useCallback(async (text: string, attachments: ChatAttachment[] = [],
    confirmation?: ChatConfirmation, replyPreview?: ChatQuote) => {
    if (!currentSapiens || useSapiensStore.getState().status === 'processing') return false;
    const version = resourceSession.version;
    const sessionId = useSapiensStore.getState().chatSessionId;
    const replyId = replyPreview?.id;
    const submissionKey = JSON.stringify([currentSapiens.id, sessionId, text, attachments.map(item => item.id), replyId]);
    const previousRequest = pendingSubmissions.get(submissionKey);
    if (confirmation && confirmation.submissionKey !== submissionKey) return false;
    const requestId = previousRequest?.id ?? confirmation?.requestId ?? crypto.randomUUID();
    pendingSubmissions.set(submissionKey, { id: requestId, uncertain: true,
      sapienId: currentSapiens.id, sessionId, text, attachmentIds: attachments.map(item => item.id), replyId });
    const current = () => resourceSession.version === version
      && useSapiensStore.getState().currentSapiens?.id === currentSapiens.id
      && useSapiensStore.getState().chatSessionId === sessionId;
    if (useSapiensStore.getState().chatMessages.some(message => message.id === requestId)) {
      updateChatMessage(requestId, { turnStatus: 'sending', rejectionReason: undefined });
    } else if (!previousRequest) {
      addChatMessage({ id: requestId, role: 'user', content: text, attachments, replyPreview,
        timestamp: new Date().toISOString(), turnStatus: 'sending' });
    }
    setStatus('processing');
    try {
      const response = await sapiensService.sendTextInput({
        sapiensId: currentSapiens.id, text, sessionId, requestId, confirmedRunId: confirmation?.runId,
        attachments: attachments.map(item => item.id), inReplyToMessageId: replyId,
      });
      if (!current()) return false;
      if (response.status !== 'accepted' || !response.thread_id || !response.message_id) {
        throw new Error('Acceptance was not confirmed');
      }
      pendingSubmissions.delete(submissionKey);
      updateChatMessage(requestId, { id: response.message_id, sessionId: response.thread_id, turnStatus: 'queued' });
      setChatSessionId(response.thread_id);
      setLastDebugInfo({ latency: {}, engine_flow: [],
        raw_request: { sapien_id: Number(currentSapiens.id), session_id: sessionId,
          message: text, request_id: requestId, attachments: attachments.map(item => item.id),
          in_reply_to_message_id: replyId }, raw_response: response });
      setLastMemoryUnits([]);
      setStatus('idle');
      return true;
    } catch (error) {
      if (!current()) return false;
      const failure = error as ApiError;
      const code = failure?.status;
      if (!code || code >= 500 || previousRequest?.uncertain) {
        // Reconcile acceptance without automatically submitting another POST.
        const accepted = await sapiensService.findAcceptedTurn(currentSapiens.id, requestId).catch(() => null);
        if (!current()) return false;
        if (accepted?.message_id && accepted.thread_id) {
          pendingSubmissions.delete(submissionKey);
          updateChatMessage(requestId, { id: accepted.message_id, sessionId: accepted.thread_id, turnStatus: 'queued' });
          setChatSessionId(accepted.thread_id);
          setStatus('idle');
          return true;
        }
      }
      if (code === 409 && failure.code === 'evaluation_confirmation_required' && failure.runId) {
        pendingSubmissions.delete(submissionKey);
        const state = useSapiensStore.getState();
        state.setChatMessages(state.chatMessages.filter(message => message.id !== requestId));
        setStatus('idle');
        return { runId: failure.runId, requestId, submissionKey };
      }
      logger.error('Chat acceptance could not be confirmed', error);
      // A rejection of this retry cannot disprove acceptance of an earlier attempt.
      const rejected = !!code && code >= 400 && code < 500 && !previousRequest?.uncertain;
      if (rejected) pendingSubmissions.delete(submissionKey);
      const failureFields = {
        turnStatus: rejected ? 'rejected' as const : 'unknown' as const,
        rejectionReason: rejected && typeof failure?.message === 'string'
          ? failure.message.trim() || undefined : undefined,
      };
      if (useSapiensStore.getState().chatMessages.some(message => message.id === requestId)) {
        updateChatMessage(requestId, failureFields);
      } else {
        // History reloads replace local rows; keep a subsequent failure visible.
        addChatMessage({ id: requestId, role: 'user', content: text, attachments, replyPreview,
          timestamp: new Date().toISOString(), ...failureFields });
      }
      setStatus('error');
      return false;
    }
  }, [currentSapiens, addChatMessage, updateChatMessage, setChatSessionId, setStatus,
      setLastDebugInfo, setLastMemoryUnits, pendingSubmissions]);

  const editMessage = useCallback(async (messageId: string, text: string, requestId: string) => {
    const state = useSapiensStore.getState();
    if (!currentSapiens || !state.chatSessionId || state.status === 'processing') {
      throw new Error('Wait for the current submission before saving this edit.');
    }
    const version = resourceSession.version;
    const threadId = state.chatSessionId;
    const attachments = state.chatMessages.find(message => (message.latestMessageId ?? message.id) === messageId)?.attachments;
    const current = () => resourceSession.version === version
      && useSapiensStore.getState().currentSapiens?.id === currentSapiens.id
      && useSapiensStore.getState().chatSessionId === threadId;
    setStatus('processing');
    let acceptedMessageId: string | undefined;
    try {
      try {
        const receipt = await sapiensService.sendTextInput({ sapiensId: currentSapiens.id,
          text, sessionId: threadId, requestId, replacesMessageId: messageId,
          attachments: attachments?.map(item => item.id) });
        if (receipt.status !== 'accepted' || receipt.thread_id !== threadId || !receipt.message_id) {
          throw new Error('Edit acceptance was not confirmed.');
        }
        acceptedMessageId = receipt.message_id;
      } catch (failure) {
        const status = (failure as ApiError).status;
        if (status && status >= 400 && status < 500) throw failure;
        const accepted = await sapiensService.findAcceptedTurn(currentSapiens.id, requestId).catch(() => null);
        if (!accepted?.message_id || accepted.thread_id !== threadId) {
          throw new Error('Could not confirm the edit. Check history before changing it; saving the same edit again is safe.');
        }
        acceptedMessageId = accepted.message_id;
      }
      if (!current()) return;
      const detail = await sapiensService.getChatDetail(currentSapiens.id, threadId, undefined,
        { around_message_id: acceptedMessageId });
      if (current()) applyChatDetail(detail);
    } finally {
      if (current()) setStatus('idle');
    }
  }, [currentSapiens, setStatus, applyChatDetail]);

  // A null thread opens the latest authorized chat in one request.
  const loadChat = useCallback(async (threadId: string | null, signal?: AbortSignal) => {
    if (!currentSapiens) return;
    const version = resourceSession.version;
    const previousThread = useSapiensStore.getState().chatSessionId;
    const detail = threadId === null
      ? await sapiensService.getLatestChat(currentSapiens.id, signal)
      : await sapiensService.getChatDetail(currentSapiens.id, threadId, signal);
    if (!detail || signal?.aborted || resourceSession.version !== version || useSapiensStore.getState().chatSessionId !== previousThread) return;
    applyChatDetail(detail, true);
    setChatSessionId(detail.thread_id);
    setLastMemoryUnits([]);
    setLastDebugInfo(null);
    return detail;
  }, [currentSapiens, applyChatDetail, setChatSessionId, setLastMemoryUnits, setLastDebugInfo]);

  const startNewChat = useCallback(() => {
    clearChatMessages();
  }, [clearChatMessages]);

  // ── Send user signal ─────────────────────────────────────────────────────────
  const sendUserSignal = useCallback(
    async (messageId: string, signal: UserSignalType, content?: string) => {
      // Optimistically update message in store
      useSapiensStore.getState().updateChatMessage(messageId, {
        userSignal: signal,
        isImportant: signal === 'important' ? true : undefined,
      });

      const payload: UserSignalPayload = {
        session_id: useSapiensStore.getState().chatSessionId ?? undefined,
        message_id: messageId,
        signal,
        content,
        timestamp: new Date().toISOString(),
      };

      await sapiensService.sendUserSignal(payload);
    },
    []
  );

  // ── Run engine ───────────────────────────────────────────────────────────────
  const runEngine = useCallback(async () => {
    if (!currentSapiens) {
      logger.warn('No current Sapiens to run engine');
      return;
    }
    try {
      setStatus('processing');
      await sapiensService.runEngine(currentSapiens.id);
      setStatus('idle');
    } catch (error) {
      logger.error('Failed to run engine', error);
      setStatus('error');
      throw error;
    }
  }, [currentSapiens, setStatus]);

  return {
    currentSapiens,
    chatSessionId,
    createSapiens,
    loadSapiens,
    uploadFiles,
    sendTextInput,
    editMessage,
    sendUserSignal,
    loadChat,
    startNewChat,
    runEngine,
  };
}
