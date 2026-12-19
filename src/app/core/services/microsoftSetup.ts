/** Accept links copied from Teams without retaining the message or tenant query. */
export function teamsChatId(input: string): string {
  const value = input.trim();
  if (!value.includes('/')) return value;
  try {
    const url = new URL(value);
    const match = url.pathname.match(/^\/l\/(?:message|chat)\/([^/]+)(?:\/|$)/);
    if (url.protocol !== 'https:' || !['teams.microsoft.com', 'teams.cloud.microsoft'].includes(url.hostname) || !match) return '';
    const id = decodeURIComponent(match[1]);
    return id.endsWith('@thread.tacv2') || /[/?#]/.test(id) ? '' : id;
  } catch {
    return '';
  }
}

export function certificateReminder(expiry: unknown): string {
  if (typeof expiry !== 'string') return '';
  const date = new Date(expiry);
  const remaining = date.getTime() - Date.now();
  if (!Number.isFinite(remaining) || remaining > 30 * 86400000) return '';
  return 'Microsoft certificate ' + (remaining <= 0 ? 'expired on ' : 'expires on ') + date.toLocaleDateString() + '.';
}
