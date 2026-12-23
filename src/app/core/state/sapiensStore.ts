import { chatMessages, mergeChatMessages } from '../services/chatMessages';
import { create } from 'zustand';
import { selectionStorage } from '../auth/selectionStorage';
import { resourceSession } from '../auth/authSession';
import {
  Sapiens, SapienActivity, ChatMessage, ChatDetail,
  MemoryUnit, DebugInfo,
} from '../../types/sapiensTypes';

interface SapiensStore {
  // ── Core state ────────────────────────────────────────────────────────────
  currentSapiens: Sapiens | null;
  chatEpoch: number;
  chatMessages: ChatMessage[];
  chatSessionId: string | null;
  chatBefore: string | null;
  chatAfter: string | null;
  status: 'idle' | 'loading' | 'processing' | 'error';

  // ── Observability state ───────────────────────────────────────────────────
  /** Memory units from the most recent chat response */
  lastMemoryUnits: MemoryUnit[];
  /** Debug info (+ raw request/response) from the most recent response */
  lastDebugInfo: DebugInfo | null;
  /** Memory unit IDs the user has pinned for reference */
  pinnedMemoryIds: string[];
  /** Memory unit IDs the user has dismissed as irrelevant */
  ignoredMemoryIds: string[];

  // ── Orchestrator / overload state ────────────────────────────────────────
  /** True when the sapien's background queue is over its threshold */
  isOverloaded: boolean;

  // ── UI panel visibility ───────────────────────────────────────────────────
  showDebugPanel: boolean;
  showMemoryTimeline: boolean;
  /** When set, ChatWindow will scroll to + briefly highlight this message */
  jumpToMessageId: string | null;

  // ── Core actions ──────────────────────────────────────────────────────────
  setCurrentSapiens: (sapiens: Sapiens | null, accessVerified?: boolean) => void;
  updateActivity: (sapienId: string, activity: SapienActivity) => void;
  setStatus: (status: 'idle' | 'loading' | 'processing' | 'error') => void;

  // ── Chat actions ──────────────────────────────────────────────────────────
  addChatMessage: (msg: ChatMessage) => void;
  updateChatMessage: (id: string, partial: Partial<ChatMessage>) => void;
  clearChatMessages: () => void;
  setChatMessages: (messages: ChatMessage[]) => void;
  applyChatDetail: (detail: ChatDetail, replace?: boolean) => void;
  setChatSessionId: (id: string | null) => void;

  // ── Observability actions ─────────────────────────────────────────────────
  setLastMemoryUnits: (units: MemoryUnit[]) => void;
  setLastDebugInfo: (info: DebugInfo | null) => void;
  togglePinnedMemory: (id: string) => void;
  toggleIgnoredMemory: (id: string) => void;
  clearIgnoredMemories: () => void;

  // ── Orchestrator actions ──────────────────────────────────────────────────
  setOverloaded: (overloaded: boolean) => void;

  // ── UI panel actions ──────────────────────────────────────────────────────
  setShowDebugPanel: (show: boolean) => void;
  toggleDebugPanel: () => void;
  setShowMemoryTimeline: (show: boolean) => void;
  setJumpToMessageId: (id: string | null) => void;

  reset: () => void;
}

export const useSapiensStore = create<SapiensStore>((set) => ({
  // ── Initial state ─────────────────────────────────────────────────────────
  currentSapiens: null,
  chatEpoch: 0,
  chatMessages: [],
  chatSessionId: null, chatBefore: null, chatAfter: null,
  status: 'idle',

  lastMemoryUnits: [],
  lastDebugInfo: null,
  pinnedMemoryIds: [],
  ignoredMemoryIds: [],

  isOverloaded: false,

  showDebugPanel: false,
  showMemoryTimeline: false,
  jumpToMessageId: null,

  // ── Core actions ──────────────────────────────────────────────────────────
  setCurrentSapiens: (sapiens, accessVerified = false) => {
    resourceSession.select(sapiens?.id ?? null);
    if (sapiens && accessVerified) resourceSession.confirm(sapiens.id);
    selectionStorage.save(sapiens?.id ?? null);
    set({ currentSapiens: sapiens, chatMessages: [], chatSessionId: null, chatBefore: null, chatAfter: null,
      lastMemoryUnits: [], lastDebugInfo: null, pinnedMemoryIds: [], ignoredMemoryIds: [],
      isOverloaded: false, showDebugPanel: false, showMemoryTimeline: false, jumpToMessageId: null });
  },

  // A lifecycle update is not a selection change: preserve the current chat.
  updateActivity: (sapienId, activity) => set(state => state.currentSapiens?.id === sapienId
    ? { currentSapiens: { ...state.currentSapiens, ...activity } } : state),

  setStatus: (status) => set({ status }),

  // ── Chat actions ──────────────────────────────────────────────────────────
  addChatMessage: (msg) =>
    set((state) => ({ chatMessages: [...state.chatMessages, msg] })),

  updateChatMessage: (id, partial) =>
    set((state) => ({
      chatMessages: state.chatMessages.map((m) =>
        m.id === id ? { ...m, ...partial } : m
      ),
    })),

  clearChatMessages: () =>
    set(state => ({ chatEpoch: state.chatEpoch + 1, status: 'idle', chatMessages: [], chatSessionId: null, chatBefore: null, chatAfter: null, jumpToMessageId: null, lastMemoryUnits: [], lastDebugInfo: null })),

  setChatMessages: (messages) => set({ chatMessages: messages }),

  applyChatDetail: (detail, replace = false) => set(state => {
    if (String(detail.sapien_id) !== state.currentSapiens?.id
      || (!replace && state.chatSessionId !== detail.thread_id)) return state;
    const mode = detail.paging?.mode ?? 'latest';
    const history = mode === 'before' || mode === 'around';
    const messages = replace ? chatMessages(detail) : mergeChatMessages(detail, state.chatMessages, !history);
    const first = messages.find(message => message.displayPosition !== undefined);
    return {
      chatMessages: messages,
      chatBefore: first ? (first.displayPosition! > 0 ? first.id : null) : detail.paging?.before_message_id ?? null,
      chatAfter: replace || !history ? detail.paging?.after_message_id ?? null : state.chatAfter,
    };
  }),

  setChatSessionId: (id) => set(state => ({ chatSessionId: id,
    jumpToMessageId: state.chatSessionId === id ? state.jumpToMessageId : null })),

  // ── Observability actions ─────────────────────────────────────────────────
  setLastMemoryUnits: (units) => set({ lastMemoryUnits: units }),

  setLastDebugInfo: (info) => set({ lastDebugInfo: info }),

  togglePinnedMemory: (id) =>
    set((state) => ({
      pinnedMemoryIds: state.pinnedMemoryIds.includes(id)
        ? state.pinnedMemoryIds.filter((x) => x !== id)
        : [...state.pinnedMemoryIds, id],
    })),

  toggleIgnoredMemory: (id) =>
    set((state) => ({
      ignoredMemoryIds: state.ignoredMemoryIds.includes(id)
        ? state.ignoredMemoryIds.filter((x) => x !== id)
        : [...state.ignoredMemoryIds, id],
    })),

  clearIgnoredMemories: () => set({ ignoredMemoryIds: [] }),

  // ── UI panel actions ──────────────────────────────────────────────────────
  setOverloaded: (overloaded) => set({ isOverloaded: overloaded }),

  setShowDebugPanel: (show) => set({ showDebugPanel: show }),
  toggleDebugPanel: () => set((s) => ({ showDebugPanel: !s.showDebugPanel })),
  setShowMemoryTimeline: (show) => set({ showMemoryTimeline: show }),
  setJumpToMessageId: (id) => set({ jumpToMessageId: id }),

  reset: () => {
    resourceSession.select(null);
    selectionStorage.save(null);
    set({
      currentSapiens: null,
      chatMessages: [],
      chatSessionId: null, chatBefore: null, chatAfter: null,
      status: 'idle',
      lastMemoryUnits: [],
      lastDebugInfo: null,
      pinnedMemoryIds: [],
      ignoredMemoryIds: [],
      isOverloaded: false,
      showDebugPanel: false,
      showMemoryTimeline: false,
      jumpToMessageId: null,
    });
  },
}));
