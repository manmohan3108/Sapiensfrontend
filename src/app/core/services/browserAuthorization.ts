import { microsoftIssues } from './microsoftSetup';
import { apiConfig } from '../config/apiConfig';
import { ConnectionRequestError, connectionsService, type AuthorizationStart } from './connectionsService';
import type { ConnectionProvider, SapiensConnection, UpdateConnectionPayload } from '../../types/connectionTypes';

export function usesBrowserAuthorization(provider?: ConnectionProvider, account?: SapiensConnection): boolean {
  if (!provider?.capabilities?.browser_authorization) return false;
  if (!account) return true;
  if (provider.browser_setup) return Boolean(account.metadata.app_mode);
  if (provider.provider_login) return Boolean(account.metadata.oauth_client);
  return true;
}

function bindBrowser(popup: Window, signal: AbortSignal): Promise<string> {
  const url = new URL(`${apiConfig.baseUrl}/connections/authorization/browser`);
  if (url.protocol !== 'https:') throw new Error('Secure sign-in requires the HTTPS backend address.');
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      window.removeEventListener('message', receive);
      signal.removeEventListener('abort', abort);
      window.clearTimeout(expired);
    };
    const receive = (event: MessageEvent) => {
      if (event.origin !== url.origin || event.source !== popup
        || event.data?.type !== 'sapiens-connection-browser' || typeof event.data.binding !== 'string') return;
      cleanup(); resolve(event.data.binding);
    };
    const abort = () => { cleanup(); reject(new Error('Sign-in stopped.')); };
    const expired = window.setTimeout(() => {
      cleanup(); reject(new Error('Sign-in could not start. Check the backend callback and frontend return settings with your administrator.'));
    }, 15000);
    window.addEventListener('message', receive);
    signal.addEventListener('abort', abort, { once: true });
    popup.location.href = url.href;
  });
}

function waitForNextCheck(signal: AbortSignal): Promise<void> {
  signal.throwIfAborted();
  return new Promise((resolve, reject) => {
    const abort = () => { window.clearTimeout(timer); reject(new Error('Sign-in stopped.')); };
    const timer = window.setTimeout(() => { signal.removeEventListener('abort', abort); resolve(); }, 2000);
    signal.addEventListener('abort', abort, { once: true });
  });
}

interface AuthorizationClient {
  startAuthorization(payload: UpdateConnectionPayload): Promise<AuthorizationStart>;
  get(connectionId: number, signal: AbortSignal): Promise<{ connection: SapiensConnection }>;
  cancelAuthorization(connectionId: number, state: string): Promise<unknown>;
}

function ownerClient(sapienId: number): AuthorizationClient {
  return {
    startAuthorization: payload => connectionsService.startAuthorization(sapienId, payload),
    get: (id, signal) => connectionsService.get(sapienId, id, signal),
    cancelAuthorization: (id, state) => connectionsService.cancelAuthorization(sapienId, id, state),
  };
}

const providerIssues: Record<string, string> = {
  gitlab_mcp: 'Ask the GitLab admin to check MCP for this group or instance, including the get_user and get_repository_file tools. Then sign in again.',
  github_owner: 'Sign in as the personal repository owner or ask an organization owner to authorize the app.',
  github_installation: 'Ask the GitHub owner to check that the app is installed, active and allowed to read this repository. Then sign in again.',
  google_access: 'Choose the requested Google Workspace account and grant the requested access. If blocked, ask your Workspace admin to approve the app.',
  slack_workspace: 'Ask the Slack installer to add the bot to the selected workspace with the requested permissions.',
  jira_site: 'Choose the requested Jira Cloud site and grant read access. If it is missing, contact your Jira admin.',
  work_account: 'Sign in with the assigned work account. Ask the owner for a new request to change an approved account.',
  provider: 'Check the selected work account and provider permissions. If blocked, ask your administrator to check the app registration.',
};

export function signInIssue(connection?: SapiensConnection): string | undefined {
  const code = String(connection?.metadata.sign_in_issue);
  return providerIssues[code] ?? microsoftIssues[code]?.message;
}

async function waitForAccount(client: AuthorizationClient, started: AuthorizationStart,
  signal: AbortSignal): Promise<SapiensConnection> {
  const deadline = Date.now() + 10 * 60 * 1000;
  // Read-only status checks survive providers that detach a popup's opener.
  // Never repeat token exchange or infer cancellation from popup.closed alone.
  while (Date.now() < deadline) {
    signal.throwIfAborted();
    const { connection } = await client.get(started.connection.id, signal);
    if (connection.metadata.authorization_attempt !== started.connection.metadata.authorization_attempt)
      throw new ConnectionRequestError('A newer sign-in replaced this attempt. Review the saved account.', connection);
    const stage = connection.metadata.setup_stage;
    if (stage === 'awaiting_confirmation' || stage === 'consent_returned') return connection;
    const issue = signInIssue(connection);
    if (issue) throw new ConnectionRequestError(issue, connection);
    if (stage !== 'awaiting_sign_in')
      throw new ConnectionRequestError(connection.guidance?.description ?? 'Sign-in did not complete. Review the saved account and try again.', connection);
    await waitForNextCheck(signal);
  }
  throw new ConnectionRequestError('Sign-in expired. Start again from the saved account.', started.connection);
}

/** The backend receives OAuth codes and tokens; this browser observes safe account status only. */
export async function authorizeConnection(scope: number | AuthorizationClient, payload: UpdateConnectionPayload,
  signal: AbortSignal, onStage: (stage: string) => void): Promise<SapiensConnection> {
  const client = typeof scope === 'number' ? ownerClient(scope) : scope;
  const popup = window.open('about:blank', '_blank', 'popup,width=640,height=760');
  if (!popup) throw new Error('Allow the sign-in window in your browser, then try again.');
  let started: AuthorizationStart | undefined;
  try {
    signal.throwIfAborted();
    onStage('Preparing secure sign-in…');
    const binding = await bindBrowser(popup, signal);
    signal.throwIfAborted();
    started = await client.startAuthorization({ ...payload, browser_binding: binding });
    signal.throwIfAborted();
    const url = new URL(started.authorization_url);
    if (url.protocol !== 'https:') throw new Error('The service returned an invalid sign-in address.');
    popup.location.href = url.href;
    onStage(payload.admin_consent ? 'Choose a directory administrator in Microsoft to grant consent. Work account sign-in comes next.'
      : 'Complete sign-in in the opened window, then return here to review and confirm the account.');
    return await waitForAccount(client, started, signal);
  } catch (error) {
    if (started) {
      // Cancellation is scoped to this exact attempt; a completed or newer attempt is untouched.
      await client.cancelAuthorization(started.connection.id, started.state).catch(() => undefined);
      if (!(error instanceof ConnectionRequestError))
        throw new ConnectionRequestError(error instanceof Error ? error.message : 'Sign-in stopped.', started.connection);
    }
    throw error;
  } finally {
    popup.close();
    onStage('');
  }
}
