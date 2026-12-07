import { apiClient } from '../api/apiClient';

export const DOCUMENT_ACCEPT = '.pdf,.docx,.xlsx,.xls,.csv,.txt,.md';
export const MAX_CHAT_ATTACHMENTS = 8;

export interface DocumentUpload {
  status: 'ready' | 'partial';
  reference: { id: string; memory_source: 'document_version' };
  warnings: string[];
  extraction_complete: boolean;
}

export async function uploadDocument(sapienId: string, file: File, documentId: string): Promise<DocumentUpload> {
  const body = new FormData();
  body.append('file', file);
  body.append('document_id', documentId);
  body.append('retention', 'retained');
  const { data } = await apiClient.postFormData<DocumentUpload>(`/sapien/${encodeURIComponent(sapienId)}/documents`, body);
  if (!data.reference?.id || !['ready', 'partial'].includes(data.status)) {
    throw new Error('Upload was not confirmed. Retry this file to check it.');
  }
  return data;
}
