import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router';
import { useAuth } from '../app/contexts/AuthContext';
import { Dialog, DialogContent } from '../app/components/ui/dialog';
import { ProviderForm, workSetupTitle } from '../app/components/connections/ProviderForm';
import { authorizeConnection, signInIssue } from '../app/core/services/browserAuthorization';
import { connectionFetch, ConnectionRequestError } from '../app/core/services/connectionsService';
import type { UpdateConnectionPayload } from '../app/types/connectionTypes';
import { useChecklist, ResendButton, ToolPicker, WorkRow, workAccessLabel, type Grant, type WorkItem } from './workAccess';
import { AccountHelp, guides, ToolPreparation } from './ToolPreparation';
import '../styles/connections.css';

export function ITSetup() {
  const { grantId } = useParams();
  return <Checklist key={grantId} path={'/it/setup/' + grantId} />;
}

function checklistTitle(item?: WorkItem) {
  if (!item) return 'Setup finished';
  if (item.state === 'review') return 'Ready for owner approval';
  if (item.state === 'repair') return 'Reconnection needed';
  if (item.state === 'ready') return item.label + ' approved';
  if (item.form && item.connection) return workSetupTitle(item.form, item.connection);
  return 'Step 1 of 3 · Prepare ' + item.label;
}

type Invitation = { claim_required: true; shared_link?: boolean; requested?: boolean };

function AcceptInvitation({ path, reload, invitation }: { path: string; reload: () => Promise<void>; invitation: Invitation }) {
  const { user, logout } = useAuth();
  const [sent, setSent] = useState(false);
  const [retryAt, setRetryAt] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(code?: string) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const result = await connectionFetch<{ accepted?: boolean; sent?: boolean; resend_at?: string }>(path, {
        method: 'POST', body: JSON.stringify(invitation.shared_link ? { action: 'request_access' }
          : code ? { action: 'accept', code } : { action: 'code' }),
      });
      if (invitation.shared_link || result.accepted) await reload();
      else if (result.sent) {
        setSent(true);
        setRetryAt(result.resend_at);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Check your connection and try again.');
    } finally { setBusy(false); }
  }
  return <main className="product-surface science-product-theme product-setup employee-setup">
    <h1>{invitation.shared_link ? (invitation.requested ? 'Waiting for the owner' : 'Request checklist access') : 'Accept your setup invitation'}</h1>
    <p>Signed in to Sapiens as <strong>{user?.username}</strong>. Use your own login to manage this checklist.</p>
    <button disabled={busy} className="setup-link" onClick={() => void logout()}>Switch Sapiens account</button>
    {invitation.shared_link ? <>
      {invitation.requested ? <>
        <p>Tell the owner your Sapiens username through the channel they used to send this link. After they confirm it, reopen this link or check below.</p>
        <button className="setup-primary" onClick={() => void reload()}>Check access</button>
      </> : <>
        <p>The owner will see your Sapiens username. You can open the checklist once they confirm it.</p>
        <button className="setup-primary" disabled={busy} onClick={() => void submit()}>{busy ? 'Requesting…' : 'Request access'}</button>
      </>}
    </> : <>
    <p>{sent ? 'Check the inbox that received the invitation. The code expires in 10 minutes or when the invitation expires.' :
      'We’ll send a code to the work inbox that received the invitation.'}</p>
    {sent && <form onSubmit={event => {
      event.preventDefault();
      void submit(String(new FormData(event.currentTarget).get('code')));
    }}>
      <label className="block">Six-digit email code
        <input className="block w-full rounded-lg border border-sp-line bg-sp-panel p-3" name="code" type="text"
          inputMode="numeric" autoComplete="one-time-code" required pattern="[0-9]{6}" maxLength={6} />
      </label>
      <button className="setup-primary" disabled={busy}>Accept with this account</button>
    </form>}
    {sent ? <ResendButton until={retryAt} disabled={busy} onClick={() => void submit()}>Send a new code</ResendButton>
      : <button className="setup-primary" disabled={busy} onClick={() => void submit()}>
        {busy ? 'Please wait…' : 'Send verification code'}
      </button>}
    {!sent && <button className="setup-link" disabled={busy} onClick={() => setSent(true)}>I already have a code</button>}
    </>}
    {error && <p role="alert">{error}</p>}
  </main>;
}

function Checklist({ path }: { path: string }) {
  const { logout } = useAuth();
  const [editing, select] = useState<string>();
  const { data: result, error, reload } = useChecklist<Grant | Invitation>(path, Boolean(editing));
  const data = result && !('claim_required' in result) ? result : undefined;
  const selected = data?.items.find(item => item.id === editing);
  useEffect(() => {
    if (editing && !selected?.form) select(undefined);
  }, [editing, selected]);
  const [focused, setFocused] = useState<string>();
  const items = data?.items.filter(item => item.state !== 'closed') ?? [];
  const pending = items.filter(item => item.form);
  const review = items.filter(item => item.state === 'review');
  const current = items.find(item => item.id === focused) ?? pending[0] ?? review[0] ?? items[0];
  const self = data?.owner_username && data.owner_username === data.recipient_username;
  if (result && 'claim_required' in result && !error) return <AcceptInvitation path={path} reload={reload} invitation={result} />;
  const repairs = items.filter(item => item.state === 'repair');
  return <main className="product-surface science-product-theme product-setup employee-setup">
    <h1>{data ? 'Set up work tools for ' + data.name : 'IT setup'}</h1>
    {error ? <><p role="alert">{error}</p><div className="setup-actions">
      <button onClick={() => void reload()}>Retry</button>
      <button onClick={() => void logout()}>Sign out and switch Sapiens account</button>
    </div></>
      : !data ? <p role="status">Loading checklist…</p> : <>
        <p className="text-sm text-sp-muted">Your Sapiens login{data.recipient_username && <strong> ({data.recipient_username})</strong>} opens this checklist. {self ? 'You approve' : (data.owner_username ?? 'The owner') + ' approves'} each tool before {data.name} can use it.</p>
        <div role="status">
          <h2>{checklistTitle(current)}</h2>
          {repairs.length > 0 && <p>{self ? 'Reconnect' : 'Ask the owner to reconnect'} {repairs.map(item => item.label).join(', ')} in Work access.</p>}
          <p>{pending.length} in setup · {review.length} awaiting approval · {items.filter(item => item.state === 'ready').length} approved</p>
          {review.length > 0 && <p>{self ? 'Return to your setup tab to approve' : 'Ask ' + (data.owner_username ?? 'the owner') + ' to approve'} {review.map(item => item.label).join(', ')} in Work access.</p>}
        </div>
        {current && <>
          <ToolPicker items={items} current={current} choose={setFocused} />
          <WorkRow key={current.id} item={current}>
            {current.form ? <>
              <AccountHelp name={data.name} provider={current.provider} />
              <ToolPreparation item={current} />
              <button className="setup-primary" onClick={() => select(current.id)}>{current.connection ? 'Resume ' : 'Connect '}{current.label}</button>
            </> : pending.length > 0 && <button onClick={() => setFocused(undefined)}>Continue with {pending[0].label}</button>}
          </WorkRow>
        </>}
        {(pending.length > 0 || review.length > 0) && <p className="text-sm text-sp-muted">Complete setup and approval by {new Date(data.expires_at).toLocaleString()}.</p>}
      </>}
    {data && selected?.form && <SetupForm name={data.name} item={selected} stale={Boolean(error)} reload={reload} path={path + '/' + selected.id} close={() => { select(undefined); setFocused(undefined); }} />}
  </main>;
}

function SetupForm({ name, item, path, close, reload, stale }: {
  name: string;
  item: WorkItem; path: string; close: () => void; reload: () => Promise<void>; stale: boolean;
}) {
  const candidate = item.connection;
  const savedStep = [item.id, item.revision, candidate?.id, candidate?.metadata.authorization_attempt].join('/');
  const [editingStep, setEditingStep] = useState<string>();
  const replacing = editingStep === savedStep;
  const account = replacing ? undefined : candidate;
  const form = replacing && item.server_fields ? { ...item.form!, fields: item.server_fields } : item.form!;
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState('');
  const [error, setError] = useState('');
  const operation = useRef<AbortController | null>(null);
  useEffect(() => () => operation.current?.abort(), []);
  const run = async (payload: UpdateConnectionPayload, confirm = false) => {
    if (busy || stale) return;
    setBusy(true);
    setError('');
    const controller = new AbortController();
    operation.current = controller;
    const post = <T,>(body: object) => connectionFetch<T>(path, {
      method: 'POST', body: JSON.stringify(body), signal: controller.signal,
    });
    try {
      if (item.provider === 'work_browser') {
        if (!account || account.metadata.setup_stage === 'browser_pending' || payload.action === 'open_browser') {
          const popup = window.open('about:blank', '_blank');
          if (!popup) throw new Error('Allow the sign-in window, then try again.');
          popup.opener = null;
          try {
            const result = await post<{ login_url: string }>({
              ...payload, action: 'open_browser', connection_id: candidate?.id, revision: item.revision,
            });
            const url = new URL(result.login_url);
            if (url.protocol !== 'https:' || !url.hostname.endsWith('.browserbase.com')) throw new Error('Invalid sign-in address.');
            popup.location.replace(url.href);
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
          return close();
        }
      } else if (payload.action === 'generate_key') {
        await post({ ...payload, connection_id: candidate?.id, replace: replacing, revision: item.revision });
      } else if (!confirm && item.form?.capabilities?.browser_authorization) {
        const values: UpdateConnectionPayload = { ...payload, revision: item.revision };
        if (candidate) {
          values.connection_id = candidate.id;
          values.replace = replacing || (item.provider === 'm365' && !candidate.metadata.app_mode);
          if (typeof candidate.metadata.authorization_attempt === 'string')
            values.previous_attempt = candidate.metadata.authorization_attempt;
        }
        if (payload.action === 'prepare_app') await post(values);
        else {
          await authorizeConnection({
            // Let startup return its state even when cancelled so the shared helper can revoke it.
            startAuthorization: values => connectionFetch(path, {
              method: 'POST', body: JSON.stringify({ ...values, action: 'start' }),
            }),
            get: (_, signal) => connectionFetch(path, { signal }),
            cancelAuthorization: (_, state) => connectionFetch(path, {
              method: 'POST', body: JSON.stringify({ action: 'cancel', state }),
            }),
          }, values, controller.signal, setStage);
        }
      } else {
        await post({ ...payload, action: 'submit', connection_id: account?.id, attempt: account?.metadata.authorization_attempt });
        return close();
      }
      await reload();
    } catch (cause) {
      if (!confirm && cause instanceof ConnectionRequestError && cause.field) throw cause;
      await reload();
      if (controller.signal.aborted) setError('Stopped waiting. Review the saved step before retrying.');
      else if (!(cause instanceof ConnectionRequestError && signInIssue(cause.connection)))
        setError(cause instanceof Error ? cause.message : 'Check the work account and retry.');
      if (!confirm) throw cause;
    } finally { setBusy(false); setStage(''); }
  };
  const cancelSignIn = stage && form.capabilities?.browser_authorization ? () => operation.current?.abort() : undefined;
  const guidance = !busy && !stale && (error || signInIssue(account));
  return <Dialog open onOpenChange={open => {
    if (!open && !busy) close();
    else if (!open) cancelSignIn?.();
  }}>
    <DialogContent className="product-surface science-product-theme connections-dialog product-dialog grid-cols-1 sm:max-w-2xl max-h-[90dvh] overflow-y-auto overscroll-contain border-sp-line bg-sp-panel text-sp-ink">
      {stale && <div role="alert" className="space-y-2">
        <p>Couldn’t refresh setup. Your entries are still here. Check the saved step before continuing.</p>
        <button type="button" className="setup-primary" disabled={busy} onClick={() => void reload()}>Retry refresh</button>
      </div>}
      {guidance && <p className="break-words" role="alert">{guidance}</p>}
      <fieldset className="contents" disabled={stale}>
        <ProviderForm key={replacing ? 'edit-' + savedStep : savedStep} workSetup={{ name, access: workAccessLabel(item), connect: guides[item.provider]?.connect(name), verify: guides[item.provider]?.verify }}
          authorizationPath={path} provider={form} onCancelSignIn={cancelSignIn}
          connection={account} busy={busy} onCancel={close} onSubmit={run}
          onConfirm={() => run({}, true)} onRevise={item.reconnect ? undefined : () => { setEditingStep(savedStep); setError(''); }} />
        {item.provider === 'work_browser' && account && account.metadata.setup_stage !== 'browser_pending' && <>
          <p role="status">Finish signing in on the other tab, then verify here. Reopening an expired session starts a new sign-in.</p>
          <button type="button" disabled={busy} className="underline" onClick={() => void run({ action: 'open_browser', workspace: account.workspace, resume: true }).catch(() => undefined)}>Reopen secure browser</button>
        </>}
      </fieldset>
      {stage && <p role="status">{stage}</p>}
    </DialogContent>
  </Dialog>;
}
