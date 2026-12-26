import type { QuotaDetails, QuotaRecoveryStatus } from './quotaTypes';
export type ActivityState = 'active' | 'paused' | 'inactive';

export interface SapienActivity {
  active: boolean;
  activityState: ActivityState;
  draining: boolean;
  chatAvailable?: boolean;
  scheduledPauseAt?: string | null;
  activityUnavailableReason: string | null;
}

/** Identity returned by the account-filtered directory. */
export interface SapiensDirectoryEntry {
  member_chat?: boolean;
  can_manage_sapien?: boolean;
  id: number | string;
  name: string;
  role?: string;
  created_at: string;
  simulation_enabled?: boolean;
  simulation_available?: boolean;
  active?: boolean;
  activity_state?: ActivityState;
  scheduled_pause_at?: string | null;
  draining?: boolean;
  activity_unavailable_reason?: string | null;
  simulation_unavailable_reason?: 'simulation_disabled' | 'runtime_reserved' | null;
}

export interface Sapiens {
  memberChat?: boolean;
  canManageSapien?: boolean;
  id: string;
  name: string;
  role?: string;
  createdAt: string;
  lastModified: string;
  active?: boolean;
  activityState?: ActivityState;
  draining?: boolean;
  chatAvailable?: boolean;
  scheduledPauseAt?: string | null;
  activityUnavailableReason?: string | null;
  /** Additive admin-list metadata. Missing values must fail closed in Simulation Lab. */
  simulationEnabled?: boolean;
  simulationAvailable?: boolean;
  simulationUnavailableReason?: string | null;
}

export interface CreateSapiensRequest {
  product?: string;
  feature_overrides?: Record<string, boolean>;
  name: string;
  role?: string;
  simulation_enabled?: boolean;
}

export interface CreateSapiensResponse {
  sapiensId: string;
  name: string;
  role?: string;
  createdAt: string;
  simulationEnabled?: boolean;
}

export interface LoadSapiensRequest {
  sapiensId: string;
}

export interface LearnFolderRequest {
  sapiensId: string;
  files: File[];
}

export interface TextInputRequest {
  sapiensId: string;
  text: string;
}

/**
 * A memory unit returned by the backend with each chat response.
 */
export interface MemoryUnit {
  id: string;
  content: string;
  timestamp: string;
  relevance_score: number;
}

/**
 * Debug information returned by the backend.
 * The frontend augments this with raw_request / raw_response.
 */
export interface DebugInfo {
  latency: Record<string, number>;
  engine_flow: string[];
  prompt?: string;
  memory_hits?: number;
  /** Augmented by frontend — the exact JSON body sent */
  raw_request?: unknown;
  /** Augmented by frontend — the full response JSON */
  raw_response?: unknown;
}

/** Signal types a user can attach to an AI message */
export type UserSignalType =
  | 'thumbs_up'
  | 'thumbs_down'
  | 'important'
  | 'remember'
  | 'not_relevant';

/** Structured payload sent to the backend for user signals */
export interface UserSignalPayload {
  session_id?: string;
  message_id: string;
  signal: UserSignalType;
  content?: string;
  timestamp: string;
}

/**
 * Request to POST /api/chat
 */
export interface ChatAttachment {
  id: string;
  name: string;
}

export interface ChatRequest {
  workspace_scope?: string;
  work_month?: string;
  confirmed_run_id?: string;
  attachments?: string[];
  sapien_id: number;
  session_id: string | null;
  message: string;
  request_id?: string;
  replaces_message_id?: string;
  in_reply_to_message_id?: string;
}

/**
 * Response from POST /api/chat.
 * thread_id must be stored and sent back as session_id on the next turn.
 */
export interface ChatApiResponse {
  status: 'accepted';
  message_id: string;
  thread_id: string;
}

/**
 * A single message in the chat window, enriched with observability metadata.
 */
export type ChatTurnStatus = 'queued' | 'processing' | 'replying' | 'waiting' | 'deferred' | 'completed' | 'no_reply' | 'failed' | 'superseded';

export interface ChatQuote {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  occurred_at: string;
  earlier_version?: boolean;
}

export type ChatSuggestion = { action: string; question: string; data?: unknown };

export interface ChatMessage {
  workspaceScope?: string;
  workspaceRevision?: string;
  workMonth?: string;
  workspaceItems?: number[];
  suggestions?: ChatSuggestion[];
  replyPreview?: ChatQuote;
  canReply?: boolean;
  attachments?: ChatAttachment[];
  displayPosition?: number;
  position?: number;
  latestPosition?: number;
  latestMessageId?: string;
  waitingForMessageId?: string | null;
  editable?: boolean;
  revisions?: { id: string; content: string; timestamp: string }[];
  editedAt?: string;
  quota?: QuotaDetails | null;
  recoveryStatus?: QuotaRecoveryStatus | null;
  turnStatus?: ChatTurnStatus | 'sending' | 'unknown' | 'rejected';
  canRetry?: boolean;
  retrying?: boolean;
  rejectionReason?: string;
  isError?: boolean;
  /** The request completed, but no assistant message text was returned or recorded. */
  emptyResponse?: boolean;
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  /** Timestamp came from persisted chat evidence, not the browser's optimistic send. */
  recordedTimestamp?: boolean;
  isLoading?: boolean;
  /** Memory units referenced in this response */
  memoryUnits?: MemoryUnit[];
  /** Number of context items used */
  contextUsed?: number;
  /** Session ID at the time of this message */
  sessionId?: string;
  /** User signal attached to this message */
  userSignal?: UserSignalType;
  /** Whether the user marked this message as important */
  isImportant?: boolean;
  /** True if the sapien was overloaded when it produced this reply */
  overloaded?: boolean;
}

export interface AwarenessHistoryItem {
  id: string;
  focus: string;
  understanding?: string;
  source: string;
  state?: string;
  remaining?: string;
  reason?: string;
  confidence?: number;
  assessed_at?: string;
  subject?: AwarenessSubject | null;
  created_at: string;
}

export interface AwarenessSubject {
  content: string;
  source: string;
  event_at?: string;
}

export interface AwarenessAlsoOnMindItem {
  content: string;
  source: string;
}

export interface AwarenessCurrent extends AwarenessHistoryItem {
  also_on_mind?: AwarenessAlsoOnMindItem[];
}

export interface AwarenessResponse {
  sapien_id: number;
  current: AwarenessCurrent | null;
  history: AwarenessHistoryItem[];
}

export interface AwarenessBeatsResponse {
  thought_id?: string;
  match_status?: 'exact' | 'unavailable' | 'ambiguous';
  sapien_id: number;
  current_beat: AwarenessBeat | null;
  beats: AwarenessBeat[];
}

/** Producer-owned focus snapshot; source snapshots differ from API presentation. */
export interface AwarenessFocusDiagnostic<TSubject = Record<string, unknown>> {
  status: 'selected' | 'no_focus' | 'not_recorded';
  content: string;
  reason: string;
  reason_code: string;
  primary: TSubject;
  contributors: TSubject[];
  contributors_truncated: boolean;
}

export interface AwarenessBeatEvent {
  kind?: string;
  phase?: string;
  loop_index?: number | null;
  sequence?: number;
  actor?: string;
  title?: string;
  summary?: string;
  status?: string;
  consequence?: string;
  occurred_at?: string;
  correlation_id?: string;
  reference_id?: string;
  technical_details?: Record<string, unknown> | null;
  /** Compatibility fields retained for historical/current readers. */
  stage?: string;
  at?: string;
  detail?: AwarenessBeatEventDetail;
}

export interface AwarenessBeatEventDetail extends Record<string, unknown> {
  status?: string;
  summary?: string;
  decision?: string;
  reason?: string;
  outcome?: string;
  feedback?: string;
  focus?: string;
  selected_focus?: string;
  focus_state?: string;
  capability?: string;
  argument_names?: string[];
  uncertainty?: number | string | boolean;
  activity_id?: string;
  action_id?: string;
  response_present?: boolean;
  route?: string;
  channel?: string;
  understanding?: string;
  remaining?: string;
  confidence?: number;
}

export interface AwarenessBeatCandidateSummary {
  collected?: number;
  held?: number;
  source_counts?: Record<string, number>;
  sources?: Record<string, number>;
  bounded_candidates?: Array<Record<string, unknown>>;
  candidates?: Array<Record<string, unknown>>;
  held_candidates?: Array<Record<string, unknown>>;
  truncated?: boolean;
  was_truncated?: boolean;
}

export interface AwarenessBeatAttention {
  source: string;
  handle: string;
  raw_salience: number;
  attention_factor: number;
  adjusted_priority: number;
  recent_attentions: number;
}

export interface AwarenessBeat {
  record_version?: number;
  focus_selection?: AwarenessFocusDiagnostic | null;
  run_flow?: {
    steps: Array<{ title: string; summary: string; round: number | null; event_index: number; decision?: string | null }>;
    round_count: number;
    truncated: boolean;
    ordering: 'stored_event_order';
  };
  _id: string;
  sapien_id: number;
  occurrence_id?: string;
  correlation_id?: string;
  causation_id?: string;
  reference_ids?: string[];
  mode: 'reactive' | 'autonomous' | string;
  trigger_source?: string;
  started_at?: string;
  completed_at?: string;
  created_at?: string;
  winner?: string | Record<string, unknown> | null;
  candidate_summary?: AwarenessBeatCandidateSummary | null;
  attention?: AwarenessBeatAttention[];
  preparation?: Record<string, unknown> | string | null;
  focus_formation?: Record<string, unknown> | string | null;
  curation?: Record<string, unknown> | string | null;
  events_truncated?: boolean;
  assessment?: {
    assessed?: boolean;
    state?: string;
    understanding?: string;
    reason?: string;
    remaining?: string;
    confidence?: number;
    evidence_refs?: string[];
    review_at?: string;
  } | null;
  conclusion?: {
    summary: string;
    changed: boolean;
    unfinished: string;
  } | null;
  events?: AwarenessBeatEvent[];
  final?: Record<string, unknown> | string | null;
  delivery?: Record<string, unknown> | string | null;
}

export interface ChatHistoryItem {
  thread_id: string;
  title: string;
  message_count: number;
  created_at: string;
  updated_at: string;
}

export interface ChatHistoryResponse {
  sapien_id: number;
  count: number;
  next_offset?: number | null;
  chats: ChatHistoryItem[];
}

export interface StoredChatMessage {
  reply_preview?: ChatQuote;
  display_position?: number;
  position?: number;
  id: string;
  role: 'user' | 'assistant';
  content: string;
  occurred_at: string;
  source?: Record<string, unknown>;
}

export interface ChatPageQuery {
  before_message_id?: string;
  after_message_id?: string;
  around_message_id?: string;
}

export interface ChatPaging {
  mode: 'latest' | 'before' | 'after' | 'around';
  before_message_id: string | null;
  after_message_id: string | null;
  has_more_after: boolean;
}

export interface ChatDetail extends ChatHistoryItem {
  workspace_scope?: string | null;
  message_replying_supported?: boolean;
  paging?: ChatPaging;
  message_editing_supported?: boolean;
  sapien_id: number;
  messages: StoredChatMessage[];
  turns?: { message_id: string; request_id?: string; status: ChatTurnStatus; waiting_for_message_id?: string | null;
    can_retry?: boolean; retrying?: boolean;
    quota?: QuotaDetails | null; recovery_status?: QuotaRecoveryStatus | null }[];
}

export interface UploadAcceptance {
  status: "accepted";
  documents: { document_id: string; document_version_id: string; ingestion_request_id: string; job_id?: string | null }[];
}
