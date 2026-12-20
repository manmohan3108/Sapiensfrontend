import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { connectionFetch } from '../app/core/services/connectionsService';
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
  identity?: { displayName?: string; id: string; mail?: string; userPrincipalName?: string; username?: string };
  verified_at?: string;
  form?: ConnectionProvider;
  connection?: SapiensConnection;
}
export interface Grant {
  id: string;
  name: string;
  owner_username?: string | null;
  recipient: string;
  recipient_username?: string | null;
  expires_at: string;
  active: boolean;
  items: WorkItem[];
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
      if (!controller.signal.aborted) { setData(result); setError(''); }
    } catch (cause) {
      if (!controller.signal.aborted) {
        setData(undefined);
        setError(cause instanceof Error ? cause.message : 'Refresh to check access.');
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
        {item.label}{item.reconnect ? ' renewal' : ''} · {labels[item.state]}
      </option>)}
    </select>
  </label>;
}

export function WorkRow({ item, children }: { item: WorkItem; children: ReactNode }) {
  return <section className="border-t border-sp-line py-5">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="font-semibold">{item.label}</h3>
      <span className="text-sm text-sp-muted">{labels[item.state]}</span>
    </div>
    {!item.reconnect && item.form?.description && <p className="text-sm">{item.form.description}</p>}
    {item.reconnect && item.provider === 'ssh' && <p>Install the new public key alongside the old one. Remove the old key from the server after approval.</p>}
    {item.reconnect && <p>Renewing the existing account. The current connection stays in place until approval.</p>}
    <p>{item.provider === 'ssh' ? 'Command access limited by the server account' :
      item.provider === 'github' ? 'Read files and issues in one repository' :
      item.provider === 'gdrive' ? 'Read all files available to the assigned Google account' :
      item.provider === 'work_browser' ? 'Read approved text pages only' :
      item.allow_send ? (item.provider === 'm365' ? 'Send Teams chats and read the selected services' : 'Read and send messages') : 'Read only'}</p>
    {item.workspace && <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[auto_1fr]">
      <dt className="text-sp-muted">{item.provider === 'm365' ? 'Tenant' : 'Site'}</dt><dd>{item.workspace}</dd>
      {item.app_mode && <><dt className="text-sp-muted">Microsoft app</dt>
        <dd className="break-all">{item.app_mode === 'company' ? 'Company' : 'Sapiens'} · {item.app_id}</dd></>}
      <dt className="text-sp-muted">Sample resource</dt><dd className="break-all">{item.target}{item.sample_file && '/' + item.sample_file}</dd>
      {item.pages && <><dt className="text-sp-muted">Allowed pages</dt><dd className="break-words">{item.pages.join(', ')}</dd></>}
      {item.actor && <><dt className="text-sp-muted">Tool account ID</dt><dd className="break-all">{item.actor}</dd></>}
    </dl>}
    {item.identity && item.verified_at && <p className="break-words">Verified {item.identity.mail || item.identity.userPrincipalName || item.identity.username || item.identity.displayName || item.identity.id} · Access checked {new Date(item.verified_at).toLocaleString()}</p>}
    {children}
  </section>;
}
