import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router';
import { Dialog, DialogContent } from '../app/components/ui/dialog';
import { ProviderForm } from '../app/components/connections/ProviderForm';
import { authorizeConnection } from '../app/core/services/browserAuthorization';
import { connectionFetch } from '../app/core/services/connectionsService';
import type { SapiensConnection, UpdateConnectionPayload } from '../app/types/connectionTypes';
import { useChecklist, WorkRow, type Grant, type WorkItem } from './workAccess';
import '../styles/connections.css';

export function ITSetup() {
  const { grantId } = useParams();
  return <Checklist key={grantId} path={'/it/setup/' + grantId} />;
}

function Checklist({ path }: { path: string }) {
  const [selected, select] = useState<WorkItem>();
  const { data, error, reload } = useChecklist<Grant>(path, Boolean(selected));
  const submitted = data?.items.filter(item => item.state === 'review' || item.state === 'ready').length ?? 0;
  return <main className="product-surface science-product-theme product-setup">
    <h1>Work access{data && ' for ' + data.name}</h1>
    {error ? <><p role="alert">{error}</p><button onClick={() => void reload()}>Retry</button></>
      : !data ? <p role="status">Loading checklist…</p> : <>
        <h2>{submitted === data.items.length ? 'Setup submitted' : submitted + ' of ' + data.items.length + ' submitted'}</h2>
        <p>Create or assign a dedicated account for {data.name} in each service. Grant only the access needed. Use that account to sign in here.</p>
        <p>Return with this link until {new Date(data.expires_at).toLocaleString()}. The owner approves each account.</p>
        {data.items.map(item => <WorkRow key={item.id} item={item}>
          {item.form && <button className="setup-primary" onClick={() => select(item)}>{item.connection ? 'Resume ' : 'Set up '}{item.label}</button>}
        </WorkRow>)}
      </>}
    {selected?.form && <SetupForm item={selected} path={path + '/' + selected.id} close={() => select(undefined)} />}
  </main>;
}

function SetupForm({ item, path, close }: { item: WorkItem; path: string; close: () => void }) {
  const [account, setAccount] = useState<SapiensConnection | undefined>(
    item.connection?.metadata.setup_stage === 'awaiting_confirmation' ? item.connection : undefined);
  const [form, setForm] = useState(item.form!);
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState('');
  const [error, setError] = useState('');
  const operation = useRef<AbortController | null>(null);
  useEffect(() => () => operation.current?.abort(), []);
  const run = async (payload: UpdateConnectionPayload, confirm = false) => {
    if (busy) return;
    setBusy(true);
    setError('');
    const controller = new AbortController();
    operation.current = controller;
    const post = <T,>(body: object) => connectionFetch<T>(path, {
      method: 'POST', body: JSON.stringify(body), signal: controller.signal,
    });
    try {
      if (!confirm && item.form?.capabilities?.browser_authorization) {
        const result = await authorizeConnection({
          startAuthorization: values => post({ ...values, action: 'start' }),
          get: (_, signal) => connectionFetch<{ connection: SapiensConnection }>(path, { signal }),
          cancelAuthorization: (_, state) => connectionFetch(path, {
            method: 'POST', body: JSON.stringify({ action: 'cancel', state }),
          }),
        }, payload, controller.signal, setStage);
        setForm(previous => ({ ...previous, fields: previous.fields.map(field => ({
          ...field, default: payload[field.name] ?? field.default,
        })) }));
        setAccount(result);
      } else {
        await post({ ...payload, action: 'submit', attempt: account?.metadata.authorization_attempt });
        close();
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Check the work account and retry.');
      if (!confirm) throw cause;
    } finally { setBusy(false); }
  };
  return <Dialog open onOpenChange={open => { if (!open && (!busy || stage)) close(); }}>
    <DialogContent className="product-surface science-product-theme connections-dialog product-dialog max-h-[85dvh] overflow-y-auto border-sp-line bg-sp-panel text-sp-ink">
      <ProviderForm key={String(account?.metadata.authorization_attempt)} delegated provider={form}
        connection={account} busy={busy} onCancel={close} onSubmit={run}
        onConfirm={() => run({}, true)} onRevise={() => { setAccount(undefined); setError(''); }} />
      {stage && <p role="status">{stage}</p>}
      {error && <p role="alert">{error}</p>}
    </DialogContent>
  </Dialog>;
}
