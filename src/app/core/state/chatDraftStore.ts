import type { ChatAttachment } from '../../types/sapiensTypes';

export interface DraftDocument {
  id: string;
  file: File;
  status: 'selected' | 'uploading' | 'ready' | 'failed';
  attachment?: ChatAttachment;
  notice?: string;
}

export interface PendingChatSubmission {
  id: string;
  uncertain: boolean;
  sapienId: string;
  sessionId: string | null;
  text: string;
  attachmentIds: string[];
  replyId?: string;
}

/** Owned by the signed-in navigation session, never by a mounted chat window. */
export class ChatDraftStore {
  private documents: Record<string, DraftDocument[]> = {};
  private listeners = new Set<() => void>();
  readonly pendingSubmissions = new Map<string, PendingChatSubmission>();
  readonly uploading = new Set<string>();

  getSnapshot = () => this.documents;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  update(scope: string, change: (rows: DraftDocument[]) => DraftDocument[]): void {
    const rows = change(this.documents[scope] ?? []);
    this.documents = { ...this.documents, [scope]: rows };
    if (!rows.length) delete this.documents[scope];
    this.listeners.forEach(listener => listener());
  }

  hasUnsentWork(): boolean {
    return this.pendingSubmissions.size > 0 || Object.values(this.documents).some(rows => rows.length > 0);
  }
}
