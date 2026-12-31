import { useEffect, useState, useSyncExternalStore } from 'react';
import { useNavigationMemory } from '../components/navigation/NavigationState';
import { DOCUMENT_ACCEPT, MAX_CHAT_ATTACHMENTS, uploadDocument } from '../core/services/documentService';
import { draftScope, type DraftDocument } from '../core/state/chatDraftStore';
import type { ApiError } from '../types/apiTypes';

export function useDocumentAttachments(sapienId: string | undefined, sessionId: string | null, workspaceScope?: string, month?: string) {
  const store = useNavigationMemory().chatDrafts;
  const drafts = useSyncExternalStore(store.subscribe, store.getSnapshot);
  const scope = draftScope(sapienId, sessionId, workspaceScope, month).documents;
  const [error, setError] = useState('');
  useEffect(() => { setError(''); }, [scope]);
  const rows = drafts[scope] ?? [];

  function add(files: File[]) {
    setError('');
    if (!files.length) return false;
    if (files.some(file => !DOCUMENT_ACCEPT.split(',').includes(`.${file.name.split('.').pop()?.toLowerCase()}`))) {
      setError('Choose JPEG, PNG, WebP, PDF, DOCX, XLSX, XLS, CSV, TXT or MD files.');
      return false;
    }
    if ((store.getSnapshot()[scope]?.length ?? 0) + files.length > MAX_CHAT_ATTACHMENTS) {
      setError('Attach up to 8 files per message.');
      return false;
    }
    const selected = files.map(file => ({ id: crypto.randomUUID(), file, status: 'selected' as const }));
    store.update(scope, previous => [...previous, ...selected]);
    return true;
  }

  async function upload(row: DraftDocument) {
    if (!sapienId || !row.file || store.uploading.has(row.id)) return false;
    store.uploading.add(row.id);
    const update = (changes: Partial<DraftDocument>) => {
      // Finish into the original signed-in session and conversation after navigation.
      store.update(scope, previous => previous.map(item => item.id === row.id ? { ...item, ...changes } : item));
    };
    update({ status: 'uploading', notice: undefined });
    try {
      const result = await uploadDocument(sapienId, row.file, row.id, workspaceScope);
      update({ status: 'ready', attachment: { id: result.reference.id, name: row.file.name },
        notice: result.extraction_complete ? undefined : 'Only part of this file could be read.',
        warnings: result.warnings });
      return true;
    } catch (error) {
      const failure = error as ApiError;
      const notice = failure.code === 'runtime_unavailable'
        ? 'This Sapien couldn’t accept the file. Check that it’s active, then retry.'
        : failure.message || 'Retry or remove this file.';
      update({ status: 'failed', notice });
      return false;
    } finally {
      store.uploading.delete(row.id);
    }
  }

  async function prepare(current: () => boolean) {
    // Reuse successful uploads and the original document IDs after an interrupted send.
    for (const row of rows) {
      if (!current()) return;
      if (row.status !== 'ready' && !await upload(row)) return;
    }
    const saved = store.getSnapshot()[scope] ?? [];
    if (!current() || saved.length !== rows.length ||
      saved.some((row, i) => row.id !== rows[i].id || !row.attachment)) return;
    return saved.map(row => row.attachment!);
  }

  return { rows, error, add, prepare, dismiss: () => setError(''),
    clear: () => { setError(''); store.update(scope, () => []); },
    remove: (id: string) => store.update(scope, previous => previous.filter(row => row.id !== id)),
    pending: rows.some(row => row.status !== 'ready'),
    attachments: rows.flatMap(row => row.attachment ? [row.attachment] : []),
  };
}
