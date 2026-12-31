import { apiClient } from '../api/apiClient';
import { authenticatedFetch, authSession, resourceSession } from '../auth/authSession';
import { apiConfig } from '../config/apiConfig';

export const DOCUMENT_ACCEPT = '.jpg,.jpeg,.png,.webp,.pdf,.docx,.xlsx,.xls,.csv,.txt,.md';
export const MAX_CHAT_ATTACHMENTS = 8;

export interface DocumentUpload {
  status: 'ready' | 'partial';
  reference: { id: string; memory_source: 'document_version' };
  warnings: string[];
  extraction_complete: boolean;
}

export interface StoredDocument extends DocumentUpload {
  copy_key?: string | null;
  source: { name: string; media_type: string; workspace_scope?: string; creation?: { operation: string } };
  observed_at: string;
  version: string;
}

export interface DocumentPage {
  items: StoredDocument[];
  next_before: string | null;
}

export async function listDocuments(sapienId: string, before: string | null, signal: AbortSignal, scope?: string, includeClients = false): Promise<DocumentPage> {
  const query = new URLSearchParams({ limit: '20' });
  if (scope) query.set('workspace_scope', scope);
  if (includeClients) query.set('include_clients', '1');
  if (before) query.set('before', before);
  const { data } = await apiClient.get<DocumentPage>(`/sapien/${encodeURIComponent(sapienId)}/documents?${query}`, { signal });
  return data;
}

export async function deleteDocument(sapienId: string, reference: string, scope: string): Promise<void> {
  const body = new FormData();
  body.append('action', 'delete');
  const path = `/sapien/${encodeURIComponent(sapienId)}/documents/${encodeURIComponent(reference)}`;
  const { data } = await apiClient.postFormData<{ status: string }>(
    path + '?' + new URLSearchParams({ workspace_scope: scope }), body);
  if (data.status !== 'deleted') throw new Error('Deletion was not confirmed.');
}

export async function downloadDocument(sapienId: string, reference: string, signal: AbortSignal, scope?: string): Promise<Blob> {
  const selectionVersion = resourceSession.version;
  const response = await authenticatedFetch(
    `${apiConfig.baseUrl}/sapien/${encodeURIComponent(sapienId)}/documents/${encodeURIComponent(reference)}?view=original${scope ? `&workspace_scope=${encodeURIComponent(scope)}` : ''}`,
    { signal: AbortSignal.any([signal, AbortSignal.timeout(apiConfig.timeout)]) },
  );
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { error?: string } | null;
    if (response.status === 404) {
      throw new Error(body?.error || 'This document is no longer available. Refresh the document list.');
    }
    throw new Error(body?.error || `Download failed (HTTP ${response.status}). Try again.`);
  }
  const blob = await response.blob();
  signal.throwIfAborted();
  if (selectionVersion !== resourceSession.version || !authSession.tokens) {
    throw new Error('The active account or Sapien changed. Please try again.');
  }
  return blob;
}

export async function uploadDocument(sapienId: string, file: File, documentId: string, scope?: string): Promise<DocumentUpload> {
  const body = new FormData();
  body.append('file', file);
  body.append('document_id', documentId);
  body.append('retention', 'retained');
  const { data } = await apiClient.postFormData<DocumentUpload>(`/sapien/${encodeURIComponent(sapienId)}/documents${scope ? `?workspace_scope=${encodeURIComponent(scope)}` : ''}`, body);
  if (!data.reference?.id || !['ready', 'partial'].includes(data.status)) {
    throw new Error('Upload was not confirmed. Retry this file to check it.');
  }
  return data;
}
