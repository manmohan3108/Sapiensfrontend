import type { ChatAttachment, ChatQuote } from '../../types/sapiensTypes';

export interface DraftDocument {
  id: string;
  file?: File; // Existing documents already have a ready attachment.
  status: 'selected' | 'uploading' | 'ready' | 'failed';
  attachment?: ChatAttachment;
  notice?: string;
  warnings?: string[];
}

export interface GroupDraft {
  text: string;
  file?: File;
  requestId?: string;
  sending?: boolean;
  error?: string;
}

interface MessageEdit {
  baseId: string;
  draft: string;
  saving?: boolean;
  error?: string;
  requestId?: string;
}

export interface QueuedMessage {
  id: string;
  text: string;
  attachments: ChatAttachment[];
  quote?: ChatQuote;
  edit?: string;
  state: 'queued' | 'sending' | 'held';
}

export function queueScopeFor(sapienId: string | undefined, sessionId: string | null,
  workspaceScope?: string, month?: string) {
  return JSON.stringify([sapienId, sessionId, workspaceScope, month]);
}

export function nextQueuedMessage(queue: QueuedMessage[] | undefined, waitingForReply: boolean) {
  const head = queue?.[0];
  return !waitingForReply && head?.state === 'queued' && head.edit === undefined ? head : undefined;
}

export interface QueueReference {
  scope: string;
  id: string;
}

export interface PendingChatSubmission {
  queued?: QueueReference;
  id: string;
  inFlight?: Promise<unknown>;
  uncertain: boolean;
  sapienId: string;
  sessionId: string | null;
  text: string;
  attachmentIds: string[];
  replyId?: string;
  workspaceScope?: string;
  workMonth?: string;
}

export function draftScope(sapienId: string | undefined, sessionId: string | null, workspace?: string, month = '') {
  if (workspace) return {
    key: `conversation:${sapienId}:workspace:${workspace}:${month}`,
    documents: JSON.stringify([sapienId, workspace, month]),
  };
  return {
    key: `conversation:${sapienId}:${sessionId}`,
    documents: JSON.stringify([sapienId, sessionId]),
  };
}

/** Owned by the signed-in navigation session, never by a mounted chat window. */
export class ChatDraftStore {
  private groupDrafts = new Map<string, GroupDraft>();

  getGroupDraft = (path: string) => this.groupDrafts.get(path);

  setGroupDraft(path: string, draft?: GroupDraft) {
    if (draft && (draft.file || draft.text || draft.error)) this.groupDrafts.set(path, draft);
    else this.groupDrafts.delete(path);
    this.listeners.forEach(listener => listener());
  }

  private queues: Record<string, QueuedMessage[]> = {};
  getQueues = () => this.queues;

  enqueue(scope: string, message: QueuedMessage) {
    this.queues = { ...this.queues, [scope]: [...(this.queues[scope] ?? []), message] };
    this.listeners.forEach(listener => listener());
  }

  updateQueued({ scope, id }: QueueReference, change: Partial<QueuedMessage> | null) {
    const queue = this.queues[scope];
    if (!queue?.some(item => item.id === id)) return;
    this.queues = { ...this.queues };
    const next = change ? queue.map(item => item.id === id ? { ...item, ...change } : item)
      : queue.filter(item => item.id !== id);
    if (next.length) this.queues[scope] = next;
    else delete this.queues[scope];
    this.listeners.forEach(listener => listener());
  }

  private edits = new Map<string, MessageEdit>();
  private documents: Record<string, DraftDocument[]> = {};
  private listeners = new Set<() => void>();
  readonly pendingSubmissions = new Map<string, PendingChatSubmission>();
  readonly uploading = new Set<string>();

  getSnapshot = () => this.documents;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  getEdit(key: string) { return this.edits.get(key); }

  setEdit(key: string, edit: MessageEdit | null): void {
    if (edit) this.edits.set(key, edit);
    else this.edits.delete(key);
    this.listeners.forEach(listener => listener());
  }

  update(scope: string, change: (rows: DraftDocument[]) => DraftDocument[]): void {
    const rows = change(this.documents[scope] ?? []);
    this.documents = { ...this.documents, [scope]: rows };
    if (!rows.length) delete this.documents[scope];
    this.listeners.forEach(listener => listener());
  }

  confirmSubmission(key: string, submission: PendingChatSubmission, views: Map<string, unknown>): void {
    if (this.pendingSubmissions.get(key) !== submission) return;
    this.pendingSubmissions.delete(key);
    if (submission.queued) {
      this.updateQueued(submission.queued, null);
      return;
    }
    const { key: prefix, documents: scope } = draftScope(submission.sapienId, submission.sessionId,
      submission.workspaceScope, submission.workMonth);
    const textKey = prefix + ':draft';
    const draftText = views.get(textKey);
    const replyKey = prefix + ':reply';
    const reply = views.get(replyKey) as ChatQuote | null;
    const rows = this.documents[scope] ?? [];
    // A receipt belongs to the submitted draft, even if a different chat is now open.
    if (typeof draftText === 'string' && draftText.trim() === submission.text
      && reply?.id === submission.replyId
      && rows.length === submission.attachmentIds.length
      && rows.every((row, index) => row.attachment?.id === submission.attachmentIds[index])) {
      views.set(textKey, '');
      views.set(replyKey, null);
      this.update(scope, () => []);
    }
  }

  readonly activeDictation = new Set<string>();

  hasUnsentWork(): boolean {
    if (this.activeDictation.size || this.edits.size) return true;
    return this.groupDrafts.size > 0 || Object.keys(this.queues).length > 0 || this.pendingSubmissions.size > 0 || Object.values(this.documents).some(rows => rows.length > 0);
  }
}
