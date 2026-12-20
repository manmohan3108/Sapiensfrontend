import type { SapiensConnection, UpdateConnectionPayload } from '../../types/connectionTypes';

export const microsoftIssues: Record<string, { message: string; next: string; consentFirst?: boolean }> = {
  admin_identity: {
    message: 'The administrator account doesn’t match the requested directory.',
    next: 'Retry consent with a directory administrator from the selected tenant.',
    consentFirst: true,
  },
  admin_failed: {
    message: 'Microsoft admin consent could not be confirmed.',
    next: 'Check the tenant and app permissions in Entra, then retry as a directory administrator.',
    consentFirst: true,
  },
  admin_cancelled: {
    message: 'Microsoft admin consent was cancelled or declined.',
    next: 'If approval is needed, a directory administrator can retry consent. Otherwise, sign in with the Sapien’s work account.',
  },
  approval: {
    message: 'Microsoft requires administrator approval.',
    next: 'Grant consent as a directory administrator. Then sign in with the Sapien’s work account.',
    consentFirst: true,
  },
  consent: {
    message: 'Microsoft needs consent from the work account.',
    next: 'Choose the Sapien’s work account and review the permissions Microsoft requests.',
  },
  cancelled: {
    message: 'Microsoft sign-in was cancelled or declined.',
    next: 'When ready, retry with the Sapien’s work account.',
  },
  identity: {
    message: 'Microsoft could not verify the assigned work account.',
    next: 'Choose the Sapien’s work account in the correct directory.',
  },
  configuration: {
    message: 'Microsoft sign-in failed.',
    next: 'Check the tenant and app permissions in Entra. For a company app, check the redirect URI and uploaded certificate.',
  },
};

export function microsoftSetupPayload(company: boolean, connection: SapiensConnection | undefined,
  form: HTMLFormElement, action?: string | null): UpdateConnectionPayload {
  const app: UpdateConnectionPayload = { app_mode: company ? 'company' : 'shared' };
  if (company) {
    app.app_id = connection ? String(connection.metadata.app_id) : String(new FormData(form).get('app_id')).trim();
    if (!connection || action === 'rotate') app.action = 'prepare_app';
    const staged = connection?.metadata.next_certificate as { certificate_sha256?: string } | undefined;
    if (staged?.certificate_sha256) app.certificate_sha256 = staged.certificate_sha256;
  }
  if (action === 'consent') app.admin_consent = true;
  return app;
}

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
