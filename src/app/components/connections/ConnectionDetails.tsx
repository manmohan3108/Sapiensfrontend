import { ConnectionInspectionCard } from './ConnectionInspectionCard';
import { RateLimitButton } from '../shared/RateLimitButton';
import { secondsRemaining } from '../../core/api/rateLimits';
import { connectionsService } from '../../core/services/connectionsService';
import { certificateReminder, teamsChatId } from '../../core/services/microsoftSetup';
import { useState } from 'react';
import type { ConnectionProvider, SapiensConnection, SapiensConnectionRequest } from '../../types/connectionTypes';

const verifiedIdentityLabels: Record<string, string> = {
  mail: 'Email', userPrincipalName: 'Sign-in name', displayName: 'Name', username: 'Username',
};

function dateLabel(value: string | null) {
  if (!value) return 'Time not recorded';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Unknown time' : new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium', timeStyle: 'short',
  }).format(date);
}

export function connectionAccountLabel(connection: SapiensConnection): string {
  const metadata = connection.metadata;
  return [
    `#${connection.id} ${connection.account_label}`,
    connection.workspace || 'No workspace', connection.account_identifier || 'No identity',
    typeof metadata.port === 'number' ? `port ${metadata.port}` : '',
    metadata.read_only === true ? 'Read-only' : metadata.read_only === false ? 'Writes enabled where permitted' : '',
    connection.status.replaceAll('_', ' '),
  ].filter(Boolean).join(' · ');
}

export function ConnectionAccountDetails({ connection, provider, compact = false }: { connection: SapiensConnection; provider?: ConnectionProvider; compact?: boolean }) {
  const metadata = connection.metadata;
  const identity = metadata.provider_identity;
  const verified = identity && typeof identity === 'object' ? Object.entries(identity)
    .filter(([key, value]) => Object.keys(verifiedIdentityLabels).includes(key) && typeof value === 'string' && value)
    .map(([key, value]) => ({ label: verifiedIdentityLabels[key], value: String(value) })) : [];
  const fields = metadata.app_mode ? provider?.browser_setup?.fields : provider?.fields;
  const choices = fields?.filter(field => field.choices?.length && typeof metadata[field.name] === 'string') ?? [];
  const technical = Object.entries({ enabled_tools: 'Tool name filter', allowed_scopes: 'Permission filter', command_timeout: 'Command time limit (seconds)', preset: 'Tool collection code' })
    .map(([key, label]) => ({ label, value: metadata[key] }))
    .filter(item => (typeof item.value === 'string' || typeof item.value === 'number') && item.value !== '');
  if (identity && typeof identity === 'object' && 'id' in identity && typeof identity.id === 'string' && identity.id) {
    technical.push({ label: 'Verified account ID', value: identity.id });
  }
  if (compact) technical.unshift({ label: 'Connection ID', value: connection.id });
  return <div className="my-3 space-y-2 text-sm break-words">
    {Boolean(metadata.authorization_confirmed) && certificateReminder(metadata.certificate_expiry) &&
      <p role="status" className="text-sp-warning">{certificateReminder(metadata.certificate_expiry)} {metadata.managed_setup ? 'Request renewal in Work access.' : 'Open Edit connection to prepare a replacement.'}</p>}
    <dl className="grid gap-3 sm:grid-cols-2">
      <div><dt className="text-sp-muted">{provider?.fields.find(field => field.source === 'workspace')?.label ?? 'Workspace'}</dt><dd>{connection.workspace || 'Not provided'}</dd></div>
      <div><dt className="text-sp-muted">{provider?.fields.find(field => field.source === 'account_identifier')?.label ?? 'Account'}</dt><dd>{connection.account_identifier || 'Not provided'}</dd></div>
      {!compact && <div><dt className="text-sp-muted">Connection</dt><dd>#{connection.id}</dd></div>}
      {typeof metadata.port === 'number' && <div><dt className="text-sp-muted">Port</dt><dd>{metadata.port}</dd></div>}
      {choices.map(field => <div key={field.name}><dt className="text-sp-muted">{field.label}</dt><dd>{field.choice_details?.[String(metadata[field.name])]?.label ?? String(metadata[field.name])}</dd></div>)}
    </dl>
    <p className="text-sp-muted">{metadata.read_only === true ? 'Reading only. Change operations are disabled.' : 'Actions are limited by the account’s permissions and any configured restrictions.'}</p>
    {typeof metadata.access_note === 'string' && metadata.access_note && <p>Owner’s access description: {metadata.access_note}</p>}
    {verified.length > 0 && <div><p className="font-medium">Last verified account</p><dl className="mt-1 grid gap-2 sm:grid-cols-2">{verified.map(item => <div key={item.label}><dt className="text-sp-muted">{item.label}</dt><dd>{item.value}</dd></div>)}</dl></div>}
    {technical.length > 0 && <details><summary className="cursor-pointer text-sp-muted">Advanced details</summary><dl className="mt-2 space-y-2">{technical.map(item => <div key={item.label}><dt className="text-sp-muted">{item.label}</dt><dd>{String(item.value)}</dd></div>)}</dl></details>}
  </div>;
}


export function FulfilledRequests({ requests, connections }: {
  requests: SapiensConnectionRequest[]; connections: SapiensConnection[];
}) {
  const fulfilled = requests.filter(request => request.status === 'connected');
  if (!fulfilled.length) return null;
  return <section aria-label="Fulfilled access requests">
    <h2 className="text-sm font-semibold">Fulfilled requests</h2>
    <p className="mt-1 text-sm text-sp-muted">Past owner decisions. Check the saved account's current health before relying on access.</p>
    <div className="connections-card-grid mt-3">{fulfilled.map(request => {
      const account = connections.find(item => item.id === request.metadata.connection_id);
      return <ConnectionInspectionCard key={request.id} title={request.metadata.access?.target || request.provider} subtitle="Fulfilled access request" summary={request.reason || "Access request fulfilled."} footer={dateLabel(request.resolved_at)}>
        <p className="font-medium break-words">{request.metadata.access?.target || request.provider}</p>
        <p className="mt-1 text-sm break-words">{request.reason || 'Access request fulfilled.'}</p>
        <p className="mt-2 text-sm text-sp-muted break-words">{account
          ? connectionAccountLabel(account)
          : request.metadata.connection_id ? 'The selected account has been removed.' : 'Legacy request: selected account was not recorded.'}</p>
        {request.metadata.owner_response?.status === 'connected' && request.metadata.owner_response.hint && <p className="mt-2 whitespace-pre-wrap break-words text-sm"><span className="text-sp-muted">Owner hint: </span>{request.metadata.owner_response.hint}</p>}
        <p className="mt-1 text-sm text-sp-muted">{dateLabel(request.resolved_at)}</p>
      </ConnectionInspectionCard>;
    })}</div>
  </section>;
}

export function ConnectionSubscriptions({ connection, busy, onSave }: {
  connection: SapiensConnection; busy: boolean; onSave: (resources: string[]) => Promise<void>;
}) {
  const stored = connection.metadata.notification_resources;
  const [resources, setResources] = useState(Array.isArray(stored) ? stored.join('\n') : '');
  const [error, setError] = useState('');
  const [choices, setChoices] = useState<{ resource: string; label: string }[]>([]);
  const [loading, setLoading] = useState(false);
  const [link, setLink] = useState('');
  const selected = resources.split('\n').map(value => value.trim()).filter(Boolean);
  const scopes = String(connection.metadata.allowed_scopes ?? '').split(' ');
  const disabled = busy || loading || connection.status !== 'connected';
  const toggle = (path: string, checked: boolean) => {
    const next = new Set(selected);
    if (checked) next.add(path);
    else next.delete(path);
    setResources(Array.from(next).join('\n'));
    setError('');
  };
  const loadChats = async () => {
    setLoading(true);
    setError('');
    try {
      const result = await connectionsService.chatChoices(connection.sapien_id, connection.id);
      setChoices(result.choices);
      if (!result.choices.length) setError('No chats found. Paste a Teams message link instead.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load Teams chats.');
    } finally { setLoading(false); }
  };
  const status = String(connection.metadata.notification_status || 'not_configured').replaceAll('_', ' ');
  const save = async () => {
    if (busy || secondsRemaining('api_write') > 0) return;
    setError('');
    const requested = Array.from(new Set(selected));
    if (link.trim()) {
      const id = teamsChatId(link);
      if (!id || !link.includes('/')) { setError('Paste a link copied from a Teams chat message.'); return; }
      const resource = 'chats/' + id + '/messages';
      if (!requested.includes(resource)) requested.push(resource);
    }
    if (requested.length > 20) { setError('Choose at most 20 notification resources.'); return; }
    try {
      await onSave(requested);
      setResources(requested.join('\n'));
      setLink('');
    }
    catch (problem) { setError(problem instanceof Error ? problem.message : 'Could not save notification settings. Try again.'); }
  };
  if (connection.metadata.oauth_client && ['gmail', 'slack'].includes(connection.provider)) {
    const receiving = Boolean(connection.metadata.receive_messages);
    const source = connection.provider === 'gmail' ? 'the Gmail inbox' : 'Slack conversation ' + String(connection.metadata.sample);
    return <div className="mt-4 border-t border-sp-line pt-3 text-sm">
      <p>New messages from {source} are {receiving ? 'enabled' : 'off'}.</p>
      {Boolean(connection.metadata.notification_gap_detected_at) && <p role="status">Some messages may have been missed. Turn receiving off and back on to restart.</p>}
      <RateLimitButton type="button" disabled={disabled} className="mt-2 underline underline-offset-4"
        onClick={async () => {
          setError('');
          try { await onSave(receiving ? [] : [String(connection.metadata.sample)]); }
          catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not update receiving.'); }
        }}>{receiving ? 'Stop receiving' : 'Receive new messages'}</RateLimitButton>
      {error && <p role="alert">{error}</p>}
    </div>;
  }
  if (connection.provider === 'gmail') return <div className="mt-4 border-t border-sp-line pt-3">
    <p className="text-sm">Incoming notifications: {status}</p>
    <p className="mt-2 text-sm text-sp-muted">Use Edit connection to turn Receive new inbox messages on or off. New inbox mail is checked about every two minutes while this Sapien is active.</p>
    {Boolean(connection.metadata.notification_gap_detected_at) && <p role="status" className="mt-2 text-sm text-sp-warning">Mail history expired and some messages may have been missed. Review missed mail, then disable and re-enable receiving to start a new baseline.</p>}
  </div>;
  return <details className="mt-4 border-t border-sp-line pt-3">
    <summary className="cursor-pointer text-sm">Incoming notifications: {status}</summary>
    <p className="mt-2 text-sm text-sp-muted">Only the resources you choose are subscribed. This setting does not grant permission to send replies.</p>
    {Boolean(connection.metadata.notification_gap_detected_at) && <p role="status" className="mt-2 text-sm text-sp-warning">The service reported missed notifications. Renewing the subscription cannot recover those messages.</p>}
    {Boolean(connection.metadata.app_mode) && <fieldset disabled={disabled} className="my-3 min-w-0 space-y-2 text-sm">
      <legend className="mb-2 font-medium">Receive messages from</legend>
      {scopes.includes('Mail.Read') && <label className="flex gap-2">
        <input type="checkbox" checked={selected.includes('me/messages')} onChange={event => toggle('me/messages', event.target.checked)} />
        Outlook mailbox
      </label>}
      {scopes.includes('Chat.Read') && <>
        <RateLimitButton type="button" disabled={disabled} onClick={() => void loadChats()} className="underline underline-offset-4">
          {loading ? 'Loading chats…' : 'Choose Teams chats'}
        </RateLimitButton>
        <div className="max-h-52 space-y-2 overflow-y-auto">
          {[...choices, ...selected.filter(path => path.startsWith('chats/') && !choices.some(choice => choice.resource === path))
            .map(resource => ({ resource, label: 'Saved chat · ' + resource.split('/')[1] }))].map(choice =>
            <label key={choice.resource} className="flex items-start gap-2 break-all">
              <input type="checkbox" checked={selected.includes(choice.resource)}
                onChange={event => toggle(choice.resource, event.target.checked)} />
              {choice.label}
            </label>)}
        </div>
        <label className="block">Or paste a Teams chat message link
          <input type="url" name="teams_message_link" autoComplete="off" spellCheck={false} value={link}
            onChange={event => setLink(event.target.value)} className="mt-1 w-full rounded-lg border border-sp-line bg-sp-panel p-2 text-sp-ink" />
        </label>
      </>}
    </fieldset>}
    <details className="mt-3 text-sm" open={connection.metadata.app_mode ? undefined : true}>
      <summary className="cursor-pointer text-sp-muted">Advanced resource settings</summary>
    <label className="mt-3 block text-sm" htmlFor={`notification-resources-${connection.id}`}>Resources to listen to</label>
    <p id={`notification-help-${connection.id}`} className="mt-1 text-sm text-sp-muted">One Microsoft Graph resource per line: me/messages for your mailbox, chats/CHAT_ID/messages for a chat, or teams/TEAM_ID/channels/CHANNEL_ID/messages for a channel. Clear all lines to stop listening.</p>
    <textarea id={`notification-resources-${connection.id}`} name="notification_resources" rows={3}
      aria-describedby={`notification-help-${connection.id}`} spellCheck={false} autoComplete="off"
      value={resources} onChange={event => setResources(event.target.value)} disabled={busy || connection.status !== 'connected'}
      className="mt-2 w-full rounded-lg border border-sp-line bg-sp-panel p-3 text-sm text-sp-ink" />
    </details>
    {error && <p role="alert" className="mt-2 text-sm text-sp-danger">{error}</p>}
    <RateLimitButton type="button" onClick={() => void save()} disabled={disabled}
      className="mt-2 rounded-lg border border-sp-line px-3 py-2 text-sm hover:bg-sp-ink/5 disabled:opacity-40">{busy ? 'Saving…' : 'Save notification settings'}</RateLimitButton>
    {connection.status !== 'connected' && <p className="mt-2 text-sm text-sp-muted">Verify this account before changing subscriptions.</p>}
  </details>;
}
