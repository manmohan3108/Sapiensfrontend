import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { HttpError } from '../app/core/auth/authSession';
import { connectionFetch, ConnectionRequestError } from '../app/core/services/connectionsService';
import type { ConnectionProvider, SapiensConnection } from '../app/types/connectionTypes';
import '../styles/science-product-theme.css';
import '../styles/product-setup.css';

export interface WorkItem {
  id: string;
  provider: string;
  label: string;
  workspace: string;
  actor: string;
  target: string;
  sample_file?: string;
  pages?: string[];
  allow_send: boolean;
  profile: string;
  can_reconnect: boolean;
  app_mode?: 'shared' | 'company';
  app_id?: string;
  reconnect?: boolean;
  receiving?: boolean;
  receive_available?: boolean;
  certificate_expiry?: string;
  revision: number;
  state: 'waiting' | 'review' | 'ready' | 'closed' | 'repair';
  reason?: 'declined' | 'expired' | 'revoked' | 'unavailable';
  server_fields?: ConnectionProvider['fields'];
  identity?: { displayName?: string; id: string; mail?: string; userPrincipalName?: string; username?: string };
  verified_at?: string;
  form?: ConnectionProvider;
  connection?: SapiensConnection;
}
export interface Grant {
  id: string;
  name: string;
  owner_username?: string | null;
  recipient: string | null;
  invited_email?: string;
  unclaimed?: boolean;
  shared_link?: boolean;
  requester?: { id: string; username: string } | null;
  delivery?: string;
  resend_at?: string | null;
  recipient_username?: string | null;
  expires_at: string;
  active: boolean;
  items: WorkItem[];
}

export function ResendButton({ until, disabled, onClick, children }: {
  until?: string | null; disabled: boolean; onClick: () => void; children: ReactNode;
}) {
  const [now, setNow] = useState(Date.now);
  const retryAt = until ? Date.parse(until) : 0;
  useEffect(() => {
    if (retryAt <= now) return;
    const timer = window.setTimeout(() => setNow(Date.now()), Math.max(0, retryAt - Date.now()));
    return () => window.clearTimeout(timer);
  }, [retryAt, now]);
  return <button type="button" className="setup-link" disabled={disabled || retryAt > now} onClick={onClick}>
    {children}{retryAt > now && ' after ' + new Date(retryAt).toLocaleTimeString()}
  </button>;
}

export function useChecklist<T>(path: string, editing = false) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState('');
  const read = useRef<AbortController | null>(null);
  const reload = useCallback(async () => {
    read.current?.abort();
    const controller = new AbortController();
    read.current = controller;
    try {
      const result = await connectionFetch<T>(path, { signal: controller.signal });
      if (!result) throw new TypeError('The checklist could not be loaded. Try again.');
      if (!controller.signal.aborted) { setData(result); setError(''); }
    } catch (cause) {
      if (!controller.signal.aborted) {
        // Keep drafts mounted during outages. Access and session failures must clear the checklist.
        const status = cause instanceof ConnectionRequestError || cause instanceof HttpError ? cause.status : undefined;
        const transient = cause instanceof TypeError || cause instanceof SyntaxError ||
          status === 408 || status === 429 || (status ?? 0) >= 500;
        if (!transient) setData(undefined);
        setError(!transient && cause instanceof Error ? cause.message : 'Couldn’t load the checklist. Try again.');
      }
    }
  }, [path]);
  useEffect(() => {
    if (editing) return;
    void reload();
    const refresh = () => void reload();
    window.addEventListener('focus', refresh);
    return () => { read.current?.abort(); window.removeEventListener('focus', refresh); };
  }, [editing, reload]);
  return { data, error, reload };
}

const labels = { waiting: 'Setup required', review: 'Awaiting owner approval', ready: 'Approved', closed: 'Closed', repair: 'Reconnect required' };
export function ToolPicker({ items, current, choose }: {
  items: WorkItem[]; current: WorkItem; choose: (id: string) => void;
}) {
  if (items.length < 2) return null;
  return <label className="my-3 flex items-center gap-3">Tool
    <select className="min-h-11 min-w-0 flex-1 rounded-lg border border-sp-line bg-sp-panel px-3"
      value={current.id} onChange={event => choose(event.target.value)}>
      {items.map(item => <option key={item.id} value={item.id}>
        {item.label}{item.reconnect ? ' renewal' : ''} · {item.reason === 'declined' ? 'Redo setup' : labels[item.state]}
      </option>)}
    </select>
  </label>;
}

export function workAccessLabel(item: { provider: string; profile?: string; allow_send: boolean }) {
  if (item.provider === 'gitlab') return 'Read code in every repository the assigned GitLab account can access. No code changes.';
  if (item.provider === 'm365') {
    if (item.profile === 'mail') return 'Read the assigned Outlook mailbox';
    const mail = item.profile === 'work' || item.profile === 'work-send';
    return 'Read all Teams chats the assigned account can access' + (mail ? ' and its Outlook mail' : '') +
      (item.allow_send ? '. Send messages in Teams only' : '');
  }
  if (item.provider === 'jira') return 'Read issues available to the assigned Jira account';
  if (item.provider === 'gmail') return item.allow_send ? 'Read and send mail as the assigned user' : 'Read the assigned mailbox';
  if (item.provider === 'slack') return item.allow_send ? 'Read conversations and send messages as the bot' : 'Read conversations available to the bot';
  if (item.provider === 'ssh') return 'Run commands allowed by the assigned server account';
  if (item.provider === 'github') return 'Read files and issues in one repository';
  if (item.provider === 'gdrive') return 'Read all files available to the assigned Google account';
  if (item.provider === 'work_browser') return 'Read approved text pages only';
  return item.allow_send ? 'Read and send messages' : 'Read only';
}

export function WorkRow({ item, children }: { item: WorkItem; children: ReactNode }) {
  return <section className="border-t border-sp-line py-5">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="font-semibold">{item.label}</h3>
      <span className="text-sm text-sp-muted">{labels[item.state]}</span>
    </div>
    {item.reason === 'declined' && <p>The owner returned this tool. Check the account and set it up again.</p>}
    {item.reconnect && item.provider === 'ssh' && <p>Install both keys side by side. After approval remove the old key. If declined or expired, remove only the unused new key.</p>}
    {item.reconnect && <p>Renewing the existing account. The current connection stays in place until approval.</p>}
    <p>{workAccessLabel(item)}</p>
    {item.workspace && <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[auto_1fr]">
      <dt className="text-sp-muted">{item.provider === 'm365' ? 'Tenant' : 'Site'}</dt><dd className="break-all">{item.workspace}</dd>
      {item.app_mode && <><dt className="text-sp-muted">Microsoft app</dt>
        <dd className="break-all">{item.app_mode === 'company' ? 'Company' : 'Sapiens'} · {item.app_id}</dd></>}
      <dt className="text-sp-muted">{item.provider === 'ssh' ? 'Server endpoint' : 'Sample resource'}</dt><dd className="break-all">{item.provider === 'gitlab' ? item.target.split(':').join(' · ') : item.target}{item.sample_file && '/' + item.sample_file}</dd>
      {['work', 'work-send'].includes(item.profile) && item.provider === 'm365' && <><dt className="text-sp-muted">Additional sample</dt><dd>Outlook mailbox</dd></>}
      {item.pages && <><dt className="text-sp-muted">Allowed pages</dt><dd className="break-words">{item.pages.join(', ')}</dd></>}
      {item.actor && <><dt className="text-sp-muted">{item.provider === 'github' ? 'GitHub App installation ID' : 'Tool account ID'}</dt><dd className="break-all">{item.actor}</dd></>}
    </dl>}
    {item.identity && item.verified_at && <p className="break-words">Verified {item.identity.mail || item.identity.userPrincipalName || item.identity.username || item.identity.displayName || item.identity.id} · Access checked {new Date(item.verified_at).toLocaleString()}</p>}
    {children}
  </section>;
}
