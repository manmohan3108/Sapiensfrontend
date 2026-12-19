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
  allow_send: boolean;
  revision: number;
  state: 'waiting' | 'review' | 'ready' | 'closed' | 'repair';
  identity?: { displayName?: string; id: string };
  verified_at?: string;
  form?: ConnectionProvider;
  connection?: SapiensConnection;
}
export interface Grant {
  id: string;
  name: string;
  recipient: string;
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

const labels = { waiting: 'Waiting for IT', review: 'Waiting for owner', ready: 'Approved', closed: 'Closed', repair: 'Reconnect required' };
export function WorkRow({ item, children }: { item: WorkItem; children: ReactNode }) {
  return <section className="border-t border-sp-line py-5">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="font-semibold">{item.label}</h3>
      <span className="text-sm text-sp-muted">{labels[item.state]}</span>
    </div>
    <p>{item.allow_send ? 'Read and send Teams chat messages' : 'Read only'}</p>
    {item.workspace && <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[auto_1fr]">
      <dt className="text-sp-muted">{item.provider === 'm365' ? 'Tenant' : 'Site'}</dt><dd>{item.workspace}</dd>
      <dt className="text-sp-muted">Sample resource</dt><dd>{item.target}</dd>
      <dt className="text-sp-muted">Account ID</dt><dd>{item.actor}</dd>
    </dl>}
    {item.identity && item.verified_at && <p>Verified {item.identity.displayName || item.identity.id} · Sample read passed {new Date(item.verified_at).toLocaleString()}</p>}
    {children}
  </section>;
}
