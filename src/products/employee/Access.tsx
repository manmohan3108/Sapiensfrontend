import { useEffect, useRef, useState, type PropsWithChildren } from 'react';
import { Link } from 'react-router';
import { useAuth } from '../../app/contexts/AuthContext';
import { PublicConnectionValue } from '../../app/components/connections/ConnectionGuidance';
import { useSapiensStore } from '../../app/core/state/sapiensStore';
import { certificateReminder } from '../../app/core/services/microsoftSetup';
import { connectionFetch } from '../../app/core/services/connectionsService';
import { useChecklist, ResendButton, WorkRow, type Grant, type WorkItem } from '../../platform/workAccess';
import { WorkEmail, RequestAccess, type Service, type Change } from './RequestAccess';

type AccessProps = PropsWithChildren<{ step?: 'introduction' | 'tools' | 'review' }>;
type Checklist = { email_enabled: boolean; grants: Grant[]; employee: boolean; services: Service[]; blocker?: string; setup_busy?: boolean };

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
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [focused, setFocused] = useState<string>();
  const [draft, setDraft] = useState(false);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  const { data, error, reload } = useChecklist<Checklist>(path, saving);
  const busy = saving || Boolean(error);
  useEffect(() => {
    if (busy || !data?.employee || !data.setup_busy || step === 'introduction') return;
    // Recheck after each response. Only an explicit submit can create a checklist.
    const timer = window.setTimeout(() => {
      if (!document.hidden) void reload();
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [busy, data, reload, step]);
  const change: Change = async body => {
    if (busy) return;
    const controller = new AbortController();
    request.current = controller;
    setSaving(true);
    setFeedback('');
    try {
      const result = await connectionFetch<{ grants: Grant[] }>(path, { method: 'POST', body: JSON.stringify(body), signal: controller.signal });
      if (body.action === 'issue') setDraft(false);
      // The API returns the newest checklist first.
      const created = ['issue', 'rotate', 'reconnect', 'move', 'correct'].includes(String(body.action));
      const returned = body.action === 'reject' && typeof body.item === 'string' ? body.item : undefined;
      const first = body.action === 'issue' ? result.grants.find(entry =>
        entry.recipient === user?.user_id && entry.items.some(tool => tool.state === 'waiting')) : undefined;
      setFocused(created ? (first ?? result.grants[0])?.items[0]?.id :
        body.action === 'confirm_access' && typeof body.item === 'string' ? body.item : returned);
      setFeedback(created ? '' : returned ? 'Pending access discarded. Approved accounts are unchanged.' : 'Checklist updated.');
    } catch (cause) {
      setFeedback(cause instanceof Error ? cause.message : 'Refresh the checklist and try again.');
    } finally { setSaving(false); }
  };
  if (error && !data) return <div role="alert"><p>{error}</p><button onClick={() => void reload()}>Retry</button></div>;
  if (!data) return <p role="status">Checking work access…</p>;
  if (data.blocker && !data.setup_busy) return <div>
    <h2>Before you continue</h2>
    <p>{data.blocker}</p>
    <div className="setup-actions">
      <Link className="setup-primary" to="/home?product=employee&create=1">Create a work Sapien</Link>
      <button onClick={() => void reload()}>Check again</button>
    </div>
  </div>;
  if (step === 'introduction') return <>{children}</>;
  const items = data.grants.flatMap(grant => grant.items.filter(item => item.state !== 'closed'));
  const closed = data.grants.flatMap(grant => grant.items
    .filter(item => item.state === 'closed' && item.reason)
    .map(item => <li key={item.id} className="break-words">
      {item.label} · {item.reason === 'declined' ? 'Renewal declined' : 'Link ' + item.reason} · {grant.invited_email || grant.recipient_username || 'Former recipient'}
      {' · Deadline '}{new Date(grant.expires_at).toLocaleString()}
      {item.provider === 'ssh' && ' · Ask the server admin to remove any unused key.'}
    </li>));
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
    {error && <div role="alert">Couldn’t refresh work access. Check the latest status before continuing.{' '}
      <button className="setup-link" onClick={() => void reload()}>Retry refresh</button>
    </div>}
    <div className="flex flex-wrap justify-between gap-2 text-sm text-sp-muted">
      <span>You approve access for {name} · Sapiens login {user?.username}</span>
      {!!accounts.length && <span>{approved} of {accounts.length} approved</span>}
    </div>
    {!data.employee && <p><Link to="/home?product=employee">Choose or create an Employee</Link> before inviting IT.</p>}
    {closed.length > 0 && <details className="text-sm">
      <summary className="cursor-pointer">Closed requests ({closed.length})</summary>
      <ul>{closed}</ul>
      <p>Approved access stays in place. Request missing tools again or renew from the approved account.</p>
    </details>}
    {data.employee && !data.services.length && !items.length && <p role="status">
      Ask your Sapiens administrator to enable work integrations. For Work Browser, provide the website, account ID and allowed pages. For SSH, request approval for the server and restricted login. <button type="button" onClick={() => void reload()}>Check again</button>
    </p>}
    {!approved && data.employee && !step && <p>To open the Employee workspace, connect and approve at least one tool.</p>}
    {requesting ? <>
      <RequestAccess emailEnabled={data.email_enabled} name={name} available={available} busy={busy} waiting={data.setup_busy} save={change}
        cancel={items.length ? () => setDraft(false) : undefined} />
    </> : item && grant && <>
      {items.length > 1 ? <div className="my-3 grid gap-2">
        {data.grants.map(group => group.items.filter(tool => tool.state !== 'closed').map(tool =>
          <button type="button" key={tool.id} aria-pressed={item.id === tool.id} onClick={() => setFocused(tool.id)}
            className="min-w-0 break-words text-left aria-pressed:border-sp-accent">
            <strong>{tool.label}{tool.reconnect && ' renewal'}</strong> · {setupStatus(group, tool)}
            <span className="block text-sm text-sp-muted">{group.recipient === user?.user_id ? 'You' : group.invited_email || group.recipient_username || group.requester?.username || 'Private link'}</span>
          </button>))}
      </div> : null}
      {grant.active && (item.state === 'waiting' || item.state === 'review') &&
        <p className="text-sm text-sp-muted">Complete setup and approval by {new Date(grant.expires_at).toLocaleString()}.</p>}
      {grant.invited_email && <p className="break-words text-sm">Invited {grant.invited_email}{grant.recipient_username && <> · Accepted as {grant.recipient_username}</>}</p>}
      {grant.unclaimed && grant.shared_link ?
        <LinkRequest key={grant.id + ':' + grant.requester?.id + ':' + grant.requester?.username + ':' + pendingTools}
          grant={grant} item={item} busy={busy} change={change} /> : grant.unclaimed ? <div>
        <h2>{setupStatus(grant, item)}</h2>
        <p>{pendingTools} · Setup and approval are due within seven days of the original invitation.</p>
        {data.email_enabled ? <ResendButton until={grant.resend_at} disabled={busy}
          onClick={() => void change({ action: 'resend', grant: grant.id })}>Resend invitation</ResendButton>
          : <p>Ask your Sapiens administrator to enable invitation email.</p>}
      </div> : item.state === 'waiting' && grant.active ?
        <ShareLink key={grant.id} grant={grant} self={grant.recipient === user?.user_id} /> :
        <Decision emailEnabled={data.email_enabled} self={grant.recipient === user?.user_id} renewing={items.some(other => other.reconnect && other.provider === item.provider)} key={item.id + ':' + item.revision} item={item} grant={grant} busy={busy} change={change} />}
      {!accounts.length && <p>The original account was disconnected. Revoke the replacement link to request access again.</p>}
      {grant.active && (item.state === 'waiting' || item.state === 'review') &&
        <AssignmentChange key={grant.items.map(tool => tool.id + ':' + tool.revision + ':' + tool.state).join(',') + ':' + item.id + ':' + grant.unclaimed} grant={grant} item={item}
          self={grant.recipient === user?.user_id} emailEnabled={data.email_enabled} busy={busy} change={change} />}
      {grant.active && pendingTools && <details><summary className="cursor-pointer">{grant.requester ? 'Decline request and revoke link' : 'Revoke setup link'}</summary>
        <p>This affects the checklist for {grant.recipient === user?.user_id ? 'you' : grant.invited_email || grant.recipient_username || grant.requester?.username || 'the private link'}. {pendingTools && <>This deletes pending credentials for {pendingTools}. </>}Approved accounts stay connected.</p>
        <button disabled={busy} onClick={() => void change({ action: 'revoke', grant: grant.id })}>Revoke link</button></details>}
    </>}
    <div role="status">{saving ? 'Updating access…' : !data.setup_busy && feedback}</div>
    {!requesting && <div className="setup-actions">
      {item?.state === 'waiting' && <button disabled={busy} onClick={() => void reload()}>Refresh status</button>}
      {data.employee && available.length > 0 && <button disabled={busy} onClick={() => { setFeedback(''); setDraft(true); }}>Add another tool</button>}
      {data.employee && available.length > 0 && <span className="text-sm text-sp-muted">Start a separate checklist for yourself or another admin.</span>}
      {data.employee && approved > 0 && !busy && (step ? children : <Link className="setup-primary" to="/employee/workspace">Open workspace</Link>)}
    </div>}
  </>;
}

function LinkRequest({ grant, item, busy, change }: { grant: Grant; item: WorkItem; busy: boolean; change: Change }) {
  const person = grant.requester;
  const tools = grant.items.map(tool => tool.label).join(', ');
  if (!person) return <div>
    <h2>Share the link for {tools}</h2>
    <p>Send it privately to one colleague. They’ll sign in or register and request access. Return here to confirm their username.</p>
    <PublicConnectionValue label="Setup link" value={location.origin + '/it/setup/' + grant.id}
      help_text="Only the person you confirm can open this checklist." />
  </div>;
  return <form className="space-y-3 break-words" onSubmit={event => {
    event.preventDefault();
    void change({ action: 'confirm_access', grant: grant.id, item: item.id, requester: person.id,
      username: person.username, revisions: Object.fromEntries(grant.items.map(tool => [tool.id, tool.revision])) });
  }}>
    <h2>Is {person.username} the person you invited?</h2>
    <p>Confirm their exact Sapiens username in your original conversation. They’ll be able to set up <strong>{tools}</strong> for {grant.name}. You’ll approve each tool separately.</p>
    <label className="block"><input type="checkbox" required /> I checked the username <strong>{person.username}</strong> with my colleague.</label>
    <button className="setup-primary" disabled={busy}>Allow checklist access</button>
    <p className="text-sm">Wrong person? Revoke this link or replace it below.</p>
  </form>;
}

function setupStatus(grant: Grant, item: WorkItem) {
  if (grant.unclaimed && grant.shared_link) return grant.requester ? 'Confirm requester' : 'Share setup link';
  if (grant.unclaimed) {
    if (grant.delivery === 'sending') return 'Sending invitation…';
    if (grant.delivery === 'failed') return 'Email failed · Retry';
    if (grant.delivery === 'uncertain') return 'Email status unknown · Check with your colleague';
    return 'Invitation sent · Waiting for acceptance';
  }
  if (item.state === 'review') return 'Ready for your review';
  if (item.state === 'ready') return 'Approved';
  if (item.state === 'repair') return 'Reconnect';
  return item.reason === 'declined' ? 'Redo setup' : 'Setup required';
}

function AssignmentChange({ grant, item, busy, change, self, emailEnabled }: {
  grant: Grant; item: WorkItem; busy: boolean; change: Change; self: boolean; emailEnabled: boolean;
}) {
  const [mode, setMode] = useState('');
  const [email, setEmail] = useState('');
  const [review, setReview] = useState<{ target: string; due: Date }>();
  const correcting = mode === 'correct' || mode === 'replace';
  const link = mode === 'link' || mode === 'replace';
  const affected = correcting ? grant.items : [item];
  const current = self ? 'You' : grant.invited_email || grant.recipient_username || 'Unconfirmed link';
  const tools = affected.map(tool => tool.label).join(', ');
  return <details onToggle={event => { if (!event.currentTarget.open) setReview(undefined); }}>
    <summary className="cursor-pointer">Change who sets up {item.label}{grant.unclaimed && (grant.shared_link ? ' or replace link' : ' or correct email')}</summary>
    {review ? <div className="space-y-2 break-words text-sm">
      <h3 className="font-semibold">Restart setup for {tools}?</h3>
      <p>From <strong>{current}</strong> to <strong>{link ? 'a new private link' : review.target === 'self' ? 'you' : review.target}</strong></p>
      {link && <p>You’ll share the new link and confirm the person who requests access.</p>}
      <p>{grant.unclaimed
        ? 'The old invitation will no longer work for ' + tools + '.'
        : 'This discards the pending login and verification for ' + tools + '. The new setup starts from the beginning.'}
        {' '}Other tools and approved connections stay unchanged.</p>
      {!grant.unclaimed && <p>Remove any unused access in the provider’s settings.</p>}
      <p>You have seven days from the moment you {link ? 'create the replacement link' : 'restart setup'} to finish setup and approve access. If you proceed now, the deadline is around <strong>{review.due.toLocaleString()}</strong>.</p>
      <div className="setup-actions">
        <button type="button" disabled={busy} onClick={() => setReview(undefined)}>Back</button>
        <button type="button" className="setup-primary" disabled={busy} onClick={() => void change({
          action: correcting ? 'correct' : 'move', grant: grant.id, item: item.id,
          assign_to: review.target, unclaimed: Boolean(grant.unclaimed),
          revisions: Object.fromEntries(affected.map(tool => [tool.id, tool.revision])),
        })}>{link ? 'Create replacement link' : review.target === 'self' ? 'Restart my setup' : 'Restart and send invitation'}</button>
      </div>
    </div> : <form className="space-y-2" onSubmit={event => {
      event.preventDefault();
      setReview({ target: link ? 'link' : mode === 'self' ? 'self' : email.trim().toLowerCase(),
        due: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) });
    }}>
      <label className="block break-words">Currently assigned to {current}
        <select className="block w-full bg-sp-panel p-2" required value={mode} onChange={event => setMode(event.target.value)}>
          <option value="" disabled>Choose a change</option>
          {!self && <option value="self">I’ll set up {item.label}</option>}
          {emailEnabled && <option value="move">Invite someone else for {item.label}</option>}
          {(!grant.unclaimed || !grant.shared_link || grant.items.length > 1) && <option value="link">Share a new link for {item.label}</option>}
          {grant.unclaimed && grant.shared_link && <option value="replace">Replace the entire private link</option>}
          {emailEnabled && grant.unclaimed && !grant.shared_link && <option value="correct">Correct email for the entire invitation</option>}
        </select>
      </label>
      {mode && <>
        {mode !== 'self' && !link && <WorkEmail label="New colleague’s work email" value={email} onChange={setEmail} />}
        <button disabled={busy} type="submit">Review change</button>
      </>}
    </form>}
  </details>;
}

function ShareLink({ grant, self }: { grant: Grant; self: boolean }) {
  const path = '/it/setup/' + grant.id;
  const waiting = grant.items.filter(item => item.state === 'waiting');
  return <div>
    <p>{waiting.map(item => item.label + (item.reason === 'declined' ? ' · Redo setup' : ' · Setup required')).join(', ')}</p>
    {waiting.some(item => item.reason === 'declined') && <p>{self ? 'Reopen your checklist to correct the returned tool.' : 'Ask your colleague to retry the returned tool using this same link.'}</p>}
    {self ? <>
      <h2>Open your setup checklist</h2>
      <p>Use your Sapiens login{grant.recipient_username && <strong> ({grant.recipient_username})</strong>} to open the checklist. Then connect the accounts or apps assigned to {grant.name}.</p>
      <a className="setup-primary" href={path} target="_blank" rel="noopener noreferrer">Open checklist in a new tab</a>
    </> : grant.invited_email ? <p>{grant.recipient_username} can reopen the original email to finish setup.</p> : <>
      <p>{grant.shared_link ? `Tell ${grant.recipient_username} they can reopen the link to finish setup.` : `Send this link privately to ${grant.recipient_username ?? 'your IT admin'}.`}</p>
      <PublicConnectionValue label="Setup link" value={location.origin + path}
        help_text={'Only ' + (grant.recipient_username ?? grant.recipient) + ' can open this link in Sapiens.'} />
    </>}
    <p>Return here to approve each tool. You can open the workspace after the first approval.</p>
  </div>;
}

function Decision({ grant, item, busy, change, renewing, self, emailEnabled }: { emailEnabled: boolean; self: boolean; renewing: boolean; grant: Grant; item: WorkItem; busy: boolean; change: Change }) {
  const needsLink = Boolean(grant.invited_email && !emailEnabled);
  const canRenewWithSame = !self && grant.recipient_username && !needsLink;
  const [choice, setChoice] = useState(self || !grant.recipient_username ? 'self' : 'same');
  const recipient = (choice === 'same' && !canRenewWithSame) || (choice === 'other' && !emailEnabled)
    ? 'link' : choice;
  const decision = { grant: grant.id, item: item.id, revision: item.revision };
  const reminder = certificateReminder(item.certificate_expiry);
  const expired = item.certificate_expiry && Date.parse(item.certificate_expiry) <= Date.now();
  return <WorkRow item={item}>
    {reminder && <p role="status" className="text-sp-warning">{reminder}</p>}
    {item.can_reconnect && (item.state === 'ready' || item.state === 'repair') && !renewing && <details>
      <summary className="cursor-pointer">Renew access or change IT admin</summary>
      <form onSubmit={event => {
        event.preventDefault();
        const email = new FormData(event.currentTarget).get('email');
        const action = (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value');
        if (action) void change({ ...decision, action,
          assign_to: recipient === 'same' ? undefined : recipient === 'other' ? email : recipient });
      }}>
        <label>Who will renew {item.label}?
          <select className="block w-full bg-sp-panel p-2" value={recipient} onChange={event => setChoice(event.target.value)}>
            {canRenewWithSame && <option value="same">Same person · {grant.recipient_username}</option>}
            <option value="self">I’ll do it</option>
            <option value="link">Share a private link with a colleague</option>
            {emailEnabled && <option value="other">Invite another colleague</option>}
          </select>
        </label>
        {recipient === 'other' && <WorkEmail label="Colleague’s work email" />}
        {recipient === 'link' && <p className="break-words text-sm">
          {needsLink && !self && 'Email invitations are unavailable. '}
          Send the link privately to one colleague. Confirm their Sapiens username before they can start.
        </p>}
        {recipient === 'same' && grant.invited_email && !self && <p className="break-words text-sm">
          Only {grant.recipient_username} can accept the renewal sent to {grant.invited_email}.
        </p>}
        <p className="text-sm">You have seven days from {recipient === 'link' ? 'link creation' : 'the start of renewal'} to finish setup and approve access. This changes who handles renewals for {item.label} only.</p>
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
      <p className="text-sm text-sp-muted">Set up by {self ? 'you' : grant.recipient_username ?? 'your IT administrator'}. {item.reconnect && 'After approval, the same person handles future renewals.'}</p>
      {item.provider === 'ssh' ? <p>Server login verified. Confirm which commands the account can run.</p> :
        <p>The checks confirm sample access. Review the full permissions above before approving.</p>}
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
      <p className="text-sm text-sp-muted">{item.reconnect
        ? 'Declining discards this renewal. The original account and its access stay unchanged.'
        : 'Returning this tool discards its pending login. Setup can be repeated on this link before the deadline.'}
        {item.provider === 'ssh' && ' Ask the server admin to remove the discarded public key.'}</p>
      <div className="flex flex-wrap items-center gap-3">
        <button className="setup-primary" disabled={busy}>Approve {item.label}</button>
        <button type="button" disabled={busy} onClick={() => void change({ ...decision, action: 'reject' })}>{item.reconnect ? 'Decline renewal' : self ? 'Redo setup' : 'Send back to IT'}</button>
      </div>
    </form>}
    {item.state === 'ready' && <Link to="/connections">{item.provider === 'm365' ? (item.receiving ? 'Manage incoming messages' : 'Set up incoming replies') : 'Manage account'}</Link>}
    {item.state === 'repair' && <>
      <button disabled={busy} onClick={() => void change({ ...decision, action: 'retry' })}>Check access again</button>
      {!item.can_reconnect && <p>To replace the login, disconnect it in <Link to="/connections">Connections</Link> and request setup again.</p>}
    </>}
  </WorkRow>;
}
