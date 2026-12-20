import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { PublicConnectionValue } from '../../app/components/connections/ConnectionGuidance';
import { useSapiensStore } from '../../app/core/state/sapiensStore';
import { certificateReminder } from '../../app/core/services/microsoftSetup';
import { connectionFetch } from '../../app/core/services/connectionsService';
import { useChecklist, WorkRow, type Grant, type WorkItem } from '../../platform/workAccess';

type Service = { provider: string; name: string; send: boolean; receive: boolean; note: string };

const input = 'block mt-1 min-w-0 w-full rounded-lg border border-sp-line bg-sp-panel p-3 text-sp-ink focus-visible:outline-2 focus-visible:outline-sp-accent';
type Change = (body: Record<string, unknown>) => Promise<void>;

export function Access({ embedded = false }: { embedded?: boolean }) {
  const sapien = useSapiensStore(state => state.currentSapiens);
  return sapien ? <Owner embedded={embedded} key={sapien.id} path={'/sapien/' + sapien.id + '/work-access'} name={sapien.name} /> : null;
}

function Owner({ name, path, embedded }: { name: string; path: string; embedded: boolean }) {
  const Container = embedded ? 'section' : 'main';
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [draft, setDraft] = useState(false);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  const { data, error, reload } = useChecklist<{ grants: Grant[]; employee: boolean; services: Service[] }>(path, busy);
  const change: Change = async body => {
    if (busy) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setFeedback('');
    try {
      await connectionFetch(path, { method: 'POST', body: JSON.stringify(body), signal: controller.signal });
      if (body.action === 'issue') setDraft(false);
      setFeedback(['issue', 'reconnect', 'rotate'].includes(String(body.action)) ? 'Link created. Share it with IT.' : 'Checklist updated.');
    } catch (cause) {
      setFeedback(cause instanceof Error ? cause.message : 'Refresh the checklist and try again.');
    } finally { setBusy(false); }
  };
  const current = data?.grants.filter(grant => grant.items.some(item => item.state !== 'closed')) ?? [];
  const items = current.flatMap(grant => grant.items.filter(item => item.state !== 'closed'));
  const available = (data?.services ?? []).filter(service => !items.some(item => item.provider === service.provider));
  const accounts = items.filter(item => !item.reconnect);
  const renewing = new Set(items.filter(item => item.reconnect).map(item => item.provider));
  const approved = accounts.filter(item => item.state === 'ready').length;
  const review = items.some(item => item.state === 'review');
  return <Container className={embedded ? 'work-access' : 'product-surface science-product-theme product-setup work-access'}>
    {embedded ? <h2>Work access for {name}</h2> : <>
      <Link to="/setup/employee">Back to Employee setup</Link>
      <h1>Work access for {name}</h1>
    </>}
    {error ? <><p role="alert">{error}</p><button onClick={() => void reload()}>Retry</button></>
      : !data ? <p role="status">Loading access…</p> : <>
        {items.length > 0 && accounts.length === 0 && <p>The original account was disconnected. Revoke the replacement link below to request access again.</p>}
        {accounts.length > 0 && <p>{approved} of {accounts.length} approved. {review ? 'Check the accounts below.' : approved === accounts.length ? 'You can start work.' : 'Return here to finish setup.'}</p>}
        {data.grants.length > current.length && <p>Previous requests have closed. You can request disconnected or expired services again.</p>}
        {!data.employee && <p><Link to="/setup/employee">Choose Employee</Link> before inviting IT.</p>}
        {data.employee && !data.services.length && !items.length && <p role="status">
          No work integrations are configured yet. Ask your Sapiens administrator to enable your company’s tools. <button type="button" className="underline" onClick={() => void reload()}>Check again</button>
        </p>}
        {data.employee && available.length > 0 && (!items.length || draft ?
          <RequestAccess available={available} busy={busy} save={change} cancel={items.length ? () => setDraft(false) : undefined} /> :
          <button onClick={() => setDraft(true)}>Request another service</button>)}
        <p role="status">{busy ? 'Updating access…' : feedback}</p>
        {current.map(grant => <section className="setup-content" key={grant.id}>
          {grant.active && grant.items.some(item => item.state === 'waiting') && <ShareLink grant={grant} />}
          {grant.items.filter(item => item.state !== 'closed').map(item =>
            <Decision renewing={renewing.has(item.provider)} key={item.id + ':' + item.revision} item={item} grant={grant} busy={busy} change={change} />)}
          {grant.active && <details><summary className="cursor-pointer">End IT access</summary>
            <p>This deletes pending credentials. Approved accounts stay connected.</p>
            <button disabled={busy} onClick={() => void change({ action: 'revoke', grant: grant.id })}>Revoke link</button></details>}
        </section>)}
        {!embedded && approved > 0 && <Link className="setup-primary" to="/employee/workspace">Open workspace</Link>}
      </>}
  </Container>;
}

function ShareLink({ grant }: { grant: Grant }) {
  return <div>
    <h2>Share with IT</h2>
    <PublicConnectionValue label="Setup link" value={location.origin + '/it/setup/' + grant.id}
      help_text={'Only account ' + grant.recipient + ' can use this link. Expires ' + new Date(grant.expires_at).toLocaleString()} />
  </div>;
}

function Decision({ grant, item, busy, change, renewing }: { renewing: boolean; grant: Grant; item: WorkItem; busy: boolean; change: Change }) {
  const decision = { grant: grant.id, item: item.id, revision: item.revision };
  const reminder = certificateReminder(item.certificate_expiry);
  const expired = item.certificate_expiry && Date.parse(item.certificate_expiry) <= Date.now();
  return <WorkRow item={item}>
    {reminder && <p role="status" className="text-sp-warning">{reminder}</p>}
    {item.can_reconnect && (item.state === 'ready' || item.state === 'repair') && !renewing && <>
      <p className="text-sm text-sp-muted">Send a fresh link to the same IT administrator ({grant.recipient}).</p>
      {!expired && <button className="underline" disabled={busy} onClick={() => void change({ ...decision, action: 'reconnect' })}>{item.provider === 'ssh' ? 'Replace key with IT' : 'Reconnect with IT'}</button>}
      {item.app_mode === 'company' && <button className="underline" disabled={busy}
        onClick={() => void change({ ...decision, action: 'rotate' })}>Renew certificate with IT</button>}
    </>}
    {item.state === 'review' && <form onSubmit={event => {
      event.preventDefault();
      void change({ ...decision, action: 'approve', receive: new FormData(event.currentTarget).has('receive'),
        receive_mail: new FormData(event.currentTarget).has('receive_mail') });
    }}>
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
      <label><input type="checkbox" name="confirmed" required /> I confirmed the identity and permissions with IT.</label>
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

function RequestAccess({ available, busy, save, cancel }: { available: Service[]; busy: boolean; save: Change; cancel?: () => void }) {
  const [selected, setSelected] = useState<string[]>([]);
  const [profile, setProfile] = useState('teams');
  const chosen = available.filter(service => selected.includes(service.provider));
  return <form onSubmit={event => {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const items = chosen.map(({ provider, send }) => ({
      provider, allow_send: send && fields.has('send-' + provider), ...(provider === 'm365' ? { profile } : {}),
    }));
    void save({ action: 'issue', recipient: String(fields.get('recipient')).trim(), items });
  }}>
    <fieldset disabled={busy} className="min-w-0 space-y-4">
      <legend className="mb-2 font-semibold">Which tools should IT connect?</legend>
      <p>IT connects dedicated accounts or installs provider apps. You approve each one before use.</p>
      <div className="grid gap-2 sm:grid-cols-3">
        {available.map(({ name, provider }) => <label key={provider} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border border-sp-line p-3 has-checked:border-sp-accent">
          <input type="checkbox" name={provider} checked={selected.includes(provider)}
            onChange={event => setSelected(event.target.checked ? [...selected, provider] : selected.filter(id => id !== provider))} />{name}</label>)}
      </div>
      {chosen.some(service => service.provider === 'm365') && <label className="block">Microsoft 365 access
        <select className={input} name="profile" value={profile} onChange={event => setProfile(event.target.value)}>
          <option value="teams">Teams chats</option><option value="mail">Outlook mail</option><option value="work">Teams and Outlook</option>
        </select>
      </label>}
      {chosen.map(service => <div key={service.provider}>
        {service.note && <p className="text-sm text-sp-muted">{service.name} · {service.note}</p>}
        {service.send && !(service.provider === 'm365' && profile === 'mail') &&
          <label className="block"><input type="checkbox" name={'send-' + service.provider} /> Allow sending through {service.provider === 'm365' ? 'Teams' : service.name}</label>}
      </div>)}
      <label className="block">IT administrator’s Sapiens account ID<input name="recipient" required autoComplete="off" className={input} aria-describedby="recipient-help" /></label>
      <p id="recipient-help">Ask IT to copy their ID from My profile. Verify it through a trusted company channel.</p>
      <label className="block"><input required name="verified" type="checkbox" /> I verified the recipient. This Sapien will permanently use approved work accounts only, with only the access I approve.</label>
      <div className="flex flex-wrap items-center gap-3">
        <button className="setup-primary" disabled={!chosen.length || busy}>Create seven-day setup link</button>
        {cancel && <button type="button" onClick={cancel}>Cancel</button>}
      </div>
    </fieldset>
  </form>;
}
