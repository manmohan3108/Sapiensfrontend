import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router';
import { Dialog, DialogContent } from '../app/components/ui/dialog';
import { ProviderForm } from '../app/components/connections/ProviderForm';
import { authorizeConnection } from '../app/core/services/browserAuthorization';
import { connectionFetch, ConnectionRequestError } from '../app/core/services/connectionsService';
import type { SapiensConnection, UpdateConnectionPayload } from '../app/types/connectionTypes';
import { useChecklist, ToolPicker, WorkRow, type Grant, type WorkItem } from './workAccess';
import '../styles/connections.css';

export function ITSetup() {
  const { grantId } = useParams();
  return <Checklist key={grantId} path={'/it/setup/' + grantId} />;
}

function Checklist({ path }: { path: string }) {
  const [selected, select] = useState<WorkItem>();
  const { data, error, reload } = useChecklist<Grant>(path, Boolean(selected));
  const [focused, setFocused] = useState<string>();
  const items = data?.items.filter(item => item.state !== 'closed') ?? [];
  const pending = items.filter(item => item.form);
  const review = items.filter(item => item.state === 'review');
  const current = items.find(item => item.id === focused) ?? pending[0] ?? review[0] ?? items[0];
  const repairs = items.filter(item => item.state === 'repair');
  return <main className="product-surface science-product-theme product-setup employee-setup">
    <h1>{data ? 'Set up work tools for ' + data.name : 'IT setup'}</h1>
    {error ? <><p role="alert">{error}</p><button onClick={() => void reload()}>Retry</button></>
      : !data ? <p role="status">Loading checklist…</p> : <>
        <p className="text-sm text-sp-muted"><strong>{data.owner_username ?? 'The owner'}</strong> asked you to connect these tools for their AI teammate, {data.name}.</p>
        <div role="status">
          <h2>{pending.length ? 'Connect one tool at a time' : review.length ? 'Ready for owner approval' : repairs.length ? 'Reconnection needed' : 'Setup finished'}</h2>
          {repairs.length > 0 && <p>Ask the owner to reconnect {repairs.map(item => item.label).join(', ')} in Work access.</p>}
          <p>{pending.length} to connect · {review.length} awaiting approval · {items.filter(item => item.state === 'ready').length} approved</p>
          {review.length > 0 && <p>Ask {data.owner_username ?? 'the owner'} to approve {review.map(item => item.label).join(', ')} in Work access. If you’re the owner, return to your setup tab.</p>}
        </div>
        {current && <>
          <ToolPicker items={items} current={current} choose={setFocused} />
          <WorkRow key={current.id} item={current}>
            {current.form ? <>
              <p>Your Sapiens login opens this checklist. Use {data.name}’s dedicated company account when signing in to a tool. For app installations, use an authorized admin account.</p>
              <button className="setup-primary" onClick={() => select(current)}>{current.connection ? 'Resume ' : 'Set up '}{current.label}</button>
            </> : pending.length > 0 && <button onClick={() => setFocused(undefined)}>Continue with {pending[0].label}</button>}
          </WorkRow>
        </>}
        {(pending.length > 0 || review.length > 0) && <p className="text-sm text-sp-muted">Complete setup and approval by {new Date(data.expires_at).toLocaleString()}.</p>}
      </>}
    {selected?.form && <SetupForm item={selected} path={path + '/' + selected.id} close={() => { select(undefined); setFocused(undefined); }} />}
  </main>;
}

function SetupForm({ item, path, close }: { item: WorkItem; path: string; close: () => void }) {
  const [candidate, setCandidate] = useState(item.connection);
  const [replacing, setReplacing] = useState(false);
  const account = replacing ? undefined : candidate;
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
    const showCandidate = (result: SapiensConnection) => {
      setCandidate(result);
      setReplacing(false);
      setForm(previous => ({ ...previous, fields: previous.fields.map(field => ({
        ...field, default: field.name === 'workspace' ? result.workspace :
          typeof result.metadata[field.name] === 'string' ? String(result.metadata[field.name]) : payload[field.name] ?? field.default,
      })) }));
    };
    try {
      if (item.provider === 'work_browser') {
        if (!account || account.metadata.setup_stage === 'browser_pending' || payload.action === 'open_browser') {
          const popup = window.open('about:blank', '_blank');
          if (!popup) throw new Error('Allow the sign-in window, then try again.');
          popup.opener = null;
          try {
            const result = await post<{ connection: SapiensConnection; login_url: string }>({
              ...payload, action: 'open_browser', connection_id: account?.id,
            });
            const url = new URL(result.login_url);
            if (url.protocol !== 'https:' || !url.hostname.endsWith('.browserbase.com')) throw new Error('Invalid sign-in address.');
            popup.location.replace(url.href);
            showCandidate(result.connection);
          } catch (error) {
            popup.close();
            throw error;
          }
        } else {
          const submit = () => post<{ closing?: boolean }>({ action: 'submit', connection_id: account.id });
          if ((await submit()).closing) {
            setStage('Saving the browser login…');
            await new Promise(resolve => window.setTimeout(resolve, 3500));
            controller.signal.throwIfAborted();
            if ((await submit()).closing) throw new Error('The browser is still closing. Wait a moment and verify again.');
          }
          close();
        }
      } else if (payload.action === 'generate_key') {
        const result = await post<{ connection: SapiensConnection; form: typeof form }>(payload);
        setCandidate(result.connection);
        setForm(result.form);
      } else if (!confirm && item.form?.capabilities?.browser_authorization) {
        const values: UpdateConnectionPayload = { ...payload, revision: item.revision };
        if (candidate) {
          values.connection_id = candidate.id;
          values.replace = replacing || (item.provider === 'm365' && !candidate.metadata.app_mode);
          if (typeof candidate.metadata.authorization_attempt === 'string')
            values.previous_attempt = candidate.metadata.authorization_attempt;
        }
        const result = payload.action === 'prepare_app'
          ? (await post<{ connection: SapiensConnection }>(values)).connection
          : await authorizeConnection({
            startAuthorization: values => post({ ...values, action: 'start' }),
            get: (_, signal) => connectionFetch<{ connection: SapiensConnection }>(path, { signal }),
            cancelAuthorization: (_, state) => connectionFetch(path, {
              method: 'POST', body: JSON.stringify({ action: 'cancel', state }),
            }),
          }, values, controller.signal, setStage);
        showCandidate(result);
      } else {
        await post({ ...payload, action: 'submit', connection_id: account?.id, attempt: account?.metadata.authorization_attempt });
        close();
      }
    } catch (cause) {
      if (cause instanceof ConnectionRequestError && cause.connection) {
        showCandidate(cause.connection);
      }
      setError(cause instanceof Error ? cause.message : 'Check the work account and retry.');
      if (!confirm) throw cause;
    } finally { setBusy(false); setStage(''); }
  };
  return <Dialog open onOpenChange={open => { if (!open && (!busy || stage)) close(); }}>
    <DialogContent className="product-surface science-product-theme connections-dialog product-dialog max-h-[85dvh] overflow-y-auto border-sp-line bg-sp-panel text-sp-ink">
      <ProviderForm key={String(account?.id) + '-' + String(account?.metadata.authorization_attempt)} delegated provider={form}
        connection={account} busy={busy} onCancel={close} onSubmit={run}
        onConfirm={() => run({}, true)} onRevise={item.reconnect ? undefined : () => { setReplacing(true); setError(''); }} />
      {item.provider === 'work_browser' && account && account.metadata.setup_stage !== 'browser_pending' && <>
        <p role="status">Finish signing in on the other tab, then verify here. Reopening an expired session starts a new sign-in.</p>
        <button type="button" disabled={busy} className="underline" onClick={() => void run({ action: 'open_browser', workspace: account.workspace, resume: true }).catch(() => undefined)}>Reopen secure browser</button>
      </>}
      {stage && <p role="status">{stage}</p>}
      {error && <p role="alert">{error}</p>}
    </DialogContent>
  </Dialog>;
}
