import type { ChatAttachment } from '../../types/sapiensTypes';

/** Accept only the retained-document path returned by the Document Engine. */
export function documentLinkTarget(href: string): { sapienId: string; reference: string } | undefined {
  const match = /^\/api\/sapien\/([1-9][0-9]*)\/documents\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\?view=original$/i.exec(href);
  return match ? { sapienId: match[1], reference: match[2] } : undefined;
}

export function referencedFiles(sapienId: string, files: ChatAttachment[], text: string) {
  const seen = new Set<string>();
  return files.filter(file => {
    const href = `/api/sapien/${sapienId}/documents/${file.id}?view=original`;
    if (!documentLinkTarget(href) || seen.has(file.id) || text.includes(`](${href})`)) return false;
    seen.add(file.id);
    return true;
  });
}

export function canPreviewText(name: string) {
  return /\.(md|markdown|txt|csv)$/i.test(name);
}
