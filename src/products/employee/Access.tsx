import { useEffect, useRef, useState, type PropsWithChildren } from 'react';
import { Link } from 'react-router';
import { useAuth } from '../../app/contexts/AuthContext';
import { PublicConnectionValue } from '../../app/components/connections/ConnectionGuidance';
import { useSapiensStore } from '../../app/core/state/sapiensStore';
import { certificateReminder } from '../../app/core/services/microsoftSetup';
import { connectionFetch } from '../../app/core/services/connectionsService';
import { useChecklist, ToolPicker, WorkRow, type Grant, type WorkItem } from '../../platform/workAccess';
import { AdminUsername, RequestAccess, type Service, type Change } from './RequestAccess';

type AccessProps = PropsWithChildren<{ step?: 'introduction' | 'tools' | 'review' }>;
type Checklist = { grants: Grant[]; employee: boolean; services: Service[]; blocker?: string };

export function Access(props: AccessProps) {
  const sapien = useSapiensStore(state => state.currentSapiens);
  if (!sapien) return null;
  const content = <Owner {...props} key={sapien.id} path={'/sapien/' + sapien.id + '/work-access'} name={sapien.name} />;
  if (props.step) return <section className="work-access">{content}</section>;
  return <main className="product-surface science-product-theme product-setup employee-setup work-access">
    <Link to="/setup/employee">Back to Employee setup</Link>
    <h1>Work access · {sapien.name}</h1>
    {content}
  </main>;
}

function Owner({ name, path, step, children }: AccessProps & { name: string; path: string }) {
  const { user } = useAuth();
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [focused, setFocused] = useState<string>();
  const [draft, setDraft] = useState(false);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  const { data, error, reload } = useChecklist<Checklist>(path, busy);
  const change: Change = async body => {
    if (busy) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setFeedback('');
    try {
      const result = await connectionFetch<{ grants: Grant[] }>(path, { method: 'POST', body: JSON.stringify(body), signal: controller.signal });
      if (body.action === 'issue') setDraft(false);
      // The API returns the newest checklist first.
      const created = ['issue', 'rotate', 'reconnect'].includes(String(body.action));
      setFocused(created ? result.grants[0]?.items[0]?.id : undefined);
      setFeedback(created ? '' : 'Checklist updated.');
    } catch (cause) {
      setFeedback(cause instanceof Error ? cause.message : 'Refresh the checklist and try again.');
    } finally { setBusy(false); }
  };
  if (error) return <div role="alert"><p>{error}</p><button onClick={() => void reload()}>Retry</button></div>;
  if (!data) return <p role="status">Checking work access…</p>;
  if (data.blocker) return <div>
    <h2>Before you continue</h2>
    <p>{data.blocker}</p>
    <div className="setup-actions">
      <Link className="setup-primary" to="/home?product=employee&create=1">Create a work Sapien</Link>
      <button onClick={() => void reload()}>Check again</button>
    </div>
  </div>;
  if (step === 'introduction') return <>{children}</>;
  const items = data.grants.flatMap(grant => grant.items.filter(item => item.state !== 'closed'));
  const available = data.services.filter(service => !items.some(item => item.provider === service.provider));
  const accounts = items.filter(item => !item.reconnect);
  const approved = accounts.filter(item => item.state === 'ready').length;
  if (step === 'review' && approved) return <>{children}</>;
  const item = items.find(entry => entry.id === focused)
    ?? items.find(entry => entry.state === 'review')
    ?? items.find(entry => entry.state === 'waiting')
    ?? items.find(entry => entry.state === 'repair') ?? items[0];
  const grant = data.grants.find(entry => entry.items.includes(item));
  const pendingTools = grant?.items.filter(entry => entry.state === 'waiting' || entry.state === 'review')
    .map(entry => entry.label).join(', ');
  const requesting = data.employee && available.length > 0 && (!items.length || draft);
  return <>
    <div className="flex flex-wrap justify-between gap-2 text-sm text-sp-muted">
      <span>Owner · You ({user?.username})</span>
      {!!accounts.length && <span>{approved} of {accounts.length} approved</span>}
    </div>
    {!data.employee && <p><Link to="/setup/employee">Choose Employee</Link> before inviting IT.</p>}
    {data.employee && !data.services.length && !items.length && <p role="status">
      Ask your Sapiens administrator to enable work integrations. <button type="button" onClick={() => void reload()}>Check again</button>
    </p>}
    {!approved && data.employee && !step && <p>To open the Employee workspace, connect and approve at least one tool.</p>}
    {requesting ? <>
      {!items.length && data.grants.length > 0 && <p>Previous requests have closed. You can request these tools again.</p>}
      <RequestAccess ownerId={user?.user_id} name={name} available={available} busy={busy} save={change}
        cancel={items.length ? () => setDraft(false) : undefined} />
    </> : item && grant && <>
      <ToolPicker items={items} current={item} choose={setFocused} />
      {grant.active && (item.state === 'waiting' || item.state === 'review') &&
        <p className="text-sm text-sp-muted">Complete setup and approval by {new Date(grant.expires_at).toLocaleString()}.</p>}
      {item.state === 'waiting' && grant.active ?
        <ShareLink key={grant.id} grant={grant} self={grant.recipient === user?.user_id} /> :
        <Decision renewing={items.some(other => other.reconnect && other.provider === item.provider)} key={item.id + ':' + item.revision} item={item} grant={grant} busy={busy} change={change} />}
      {!accounts.length && <p>The original account was disconnected. Revoke the replacement link to request access again.</p>}
      {grant.active && <details><summary className="cursor-pointer">Revoke setup link</summary>
        <p>{pendingTools && <>This deletes pending credentials for {pendingTools}. </>}Approved accounts stay connected.</p>
        <button disabled={busy} onClick={() => void change({ action: 'revoke', grant: grant.id })}>Revoke link</button></details>}
    </>}
    <div role="status">{busy ? 'Updating access…' : feedback}</div>
    {!requesting && <div className="setup-actions">
      {item?.state === 'waiting' && <button disabled={busy} onClick={() => void reload()}>Refresh status</button>}
      {data.employee && available.length > 0 && <button disabled={busy} onClick={() => { setFeedback(''); setDraft(true); }}>Add another tool</button>}
      {data.employee && approved > 0 && !busy && (step ? children : <Link className="setup-primary" to="/employee/workspace">Open workspace</Link>)}
    </div>}
  </>;
}

function ShareLink({ grant, self }: { grant: Grant; self: boolean }) {
  const path = '/it/setup/' + grant.id;
  const waiting = grant.items.filter(item => item.state === 'waiting');
  return <div>
    <p>Still to connect · {waiting.map(item => item.label).join(', ')}</p>
    {self ? <>
      <h2>Open your setup checklist</h2>
      <p>Your Sapiens login opens the checklist. Use {grant.name}’s dedicated work accounts for tool sign-in.</p>
      <a className="setup-primary" href={path} target="_blank" rel="noopener noreferrer">Open checklist in a new tab</a>
    </> : <>
      <h2>Send the checklist to {grant.recipient_username ?? 'your IT admin'}</h2>
      <p>Copy the link and send it privately. Sapiens won’t send it for you. Your colleague signs in to Sapiens, connects {grant.name}’s work accounts and submits them for review.</p>
      <PublicConnectionValue label="Setup link" value={location.origin + path}
        help_text={'Only ' + (grant.recipient_username ?? grant.recipient) + ' can open this link in Sapiens.'} />
    </>}
    <p>Return here to approve each tool. You can open the workspace after the first approval.</p>
  </div>;
}

function Decision({ grant, item, busy, change, renewing }: { renewing: boolean; grant: Grant; item: WorkItem; busy: boolean; change: Change }) {
  const decision = { grant: grant.id, item: item.id, revision: item.revision };
  const reminder = certificateReminder(item.certificate_expiry);
  const expired = item.certificate_expiry && Date.parse(item.certificate_expiry) <= Date.now();
  return <WorkRow item={item}>
    {reminder && <p role="status" className="text-sp-warning">{reminder}</p>}
    {item.can_reconnect && (item.state === 'ready' || item.state === 'repair') && !renewing && <details>
      <summary className="cursor-pointer">Renew access or change IT admin</summary>
      <form onSubmit={event => {
        event.preventDefault();
        const username = String(new FormData(event.currentTarget).get('recipient')).trim();
        const action = (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value');
        if (action) void change({ ...decision, action,
          recipient_username: username === grant.recipient_username ? undefined : username });
      }}>
        <AdminUsername initial={grant.recipient_username} />
        <p id="recipient-help" className="text-sm">Confirm the username or ask the new admin to copy theirs from My profile. You’ll share a seven-day link. After approval, this admin handles future renewals for {item.label} only.</p>
        <div className="setup-actions">
          {!expired && <button disabled={busy} value="reconnect">{item.provider === 'ssh' ? 'Replace key' : 'Reconnect account'}</button>}
          {item.app_mode === 'company' && <button disabled={busy} value="rotate">Renew certificate</button>}
        </div>
      </form>
    </details>}
    {item.state === 'review' && <form onSubmit={event => {
      event.preventDefault();
      void change({ ...decision, action: 'approve', receive: new FormData(event.currentTarget).has('receive'),
        receive_mail: new FormData(event.currentTarget).has('receive_mail') });
    }}>
      {item.reconnect && <p>After approval, <strong>{grant.recipient_username}</strong> will handle future renewals for {item.label}.</p>}
      {item.provider === 'ssh' ? <p>IT verified the server login. Confirm the account’s command permissions before approving.</p> :
        <p>The sample confirms one read. Review the full permissions above with IT.</p>}
      {item.provider === 'm365' && !item.reconnect && <p className="text-sm text-sp-muted">
        {item.receive_available ? 'Incoming messages use Microsoft notifications. Check delivery in Connections after approval.' : 'Incoming messages need a public HTTPS callback. Ask your Sapiens administrator to enable it. You can approve access now.'}
      </p>}
      {item.provider === 'm365' && item.receive_available && item.profile !== 'mail' && !item.reconnect &&
        <label className="block"><input type="checkbox" name="receive" /> Receive messages from the verified chat</label>}
      {item.provider === 'm365' && item.receive_available && ['mail', 'work', 'work-send'].includes(item.profile) && !item.reconnect &&
        <label className="block"><input type="checkbox" name="receive_mail" /> Receive Outlook mail</label>}
      {item.provider === 'slack' && !item.receive_available && !item.reconnect && <p>Ask your administrator to configure Slack Events to receive messages.</p>}
      {['gmail', 'slack'].includes(item.provider) && item.receive_available && !item.reconnect &&
        <label className="block"><input type="checkbox" name="receive" /> Receive new messages from {item.provider === 'gmail' ? 'the inbox' : 'the verified conversation'}</label>}
      <label><input type="checkbox" name="confirmed" required /> I verified the tool account and its permissions.</label>
      <div className="flex flex-wrap items-center gap-3">
        <button className="setup-primary" disabled={busy}>Approve {item.label}</button>
        <button type="button" disabled={busy} onClick={() => void change({ ...decision, action: 'reject' })}>{item.reconnect ? 'Decline renewal' : 'Send back to IT'}</button>
      </div>
    </form>}
    {item.state === 'ready' && <Link to="/connections">{item.provider === 'm365' ? (item.receiving ? 'Manage incoming messages' : 'Set up incoming replies') : 'Manage account'}</Link>}
    {item.state === 'repair' && <>
      <button disabled={busy} onClick={() => void change({ ...decision, action: 'retry' })}>Check access again</button>
      {!item.can_reconnect && <p>To replace the login, disconnect it in <Link to="/connections">Connections</Link> and request setup again.</p>}
    </>}
  </WorkRow>;
}
