import type { ChatAttachment, ChatQuote } from '../../types/sapiensTypes';

export interface DraftDocument {
  id: string;
  file?: File; // Existing documents already have a ready attachment.
  status: 'selected' | 'uploading' | 'ready' | 'failed';
  attachment?: ChatAttachment;
  notice?: string;
  warnings?: string[];
}

interface MessageEdit {
  baseId: string;
  draft: string;
  saving?: boolean;
  error?: string;
  requestId?: string;
}

export interface PendingChatSubmission {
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

  hasUnsentWork(): boolean {
    return this.pendingSubmissions.size > 0 || Object.values(this.documents).some(rows => rows.length > 0);
  }
}
