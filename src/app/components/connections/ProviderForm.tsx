import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Clock3, KeyRound, Loader2, XCircle } from 'lucide-react';
import { RateLimitButton } from '../shared/RateLimitButton';
import { secondsRemaining } from '../../core/api/rateLimits';
import { DialogDescription, DialogTitle } from '../ui/dialog';
import { ConnectionFields } from './ConnectionFields';
import { ConnectionGuidance } from './ConnectionGuidance';
import { connectionAccountLabel, ConnectionAccountDetails } from './ConnectionDetails';
import type { ConnectionFormValue, ConnectionProvider, CreateConnectionPayload, SapiensConnection, SapiensConnectionRequest, UpdateConnectionPayload } from '../../types/connectionTypes';

const accent = 'var(--sp-accent)';
export function formatDate(value: string | null) {
  if (!value) return 'Never';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Unknown' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

const statusConfig: Record<string, { label: string; color: string; bg: string; icon: typeof CheckCircle2 }> = {
  connected: { label: 'Connected', color: 'var(--sp-success, #34d399)', bg: 'rgba(52,211,153,.11)', icon: CheckCircle2 },
  pending: { label: 'Requested', color: 'var(--sp-warning, #fbbf24)', bg: 'rgba(251,191,36,.11)', icon: Clock3 },
  denied: { label: 'Denied', color: 'var(--sp-danger, #f87171)', bg: 'rgba(248,113,113,.11)', icon: XCircle },
  needs_attention: { label: 'Needs attention', color: 'var(--sp-warning, #fb923c)', bg: 'rgba(251,146,60,.12)', icon: AlertCircle },
};

export function StatusBadge({ status }: { status: string }) {
  const config = statusConfig[status] ?? { label: status.replaceAll('_', ' '), color: 'var(--sp-muted, #94a3b8)', bg: 'rgba(148,163,184,.1)', icon: AlertCircle };
  const Icon = config.icon;
  return <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium" style={{ color: config.color, background: config.bg, border: `1px solid color-mix(in srgb, ${config.color} 20.78%, transparent)` }}><Icon className="h-3 w-3" />{config.label}</span>;
}

export function RequestDetails({ request }: { request: SapiensConnectionRequest }) {
  const access = request.metadata.access;

  const reason = <p className="break-words">{request.reason || 'No reason was recorded for this older request.'}</p>;
  return <div className="my-4 space-y-3 text-sm">
    {reason}
    {access && <dl className="grid gap-3 sm:grid-cols-2">
      <div><dt className="text-sp-muted">Target or workspace</dt><dd className="break-words">{access.target || 'Choose when connecting'}</dd></div>
      {access.account && <div><dt className="text-sp-muted">Account needed</dt><dd className="break-words">{access.account}</dd></div>}
      {access.operations.length > 0 && <div className="sm:col-span-2"><dt className="text-sp-muted">Needed access</dt><dd className="break-words">{access.operations.join('; ')}</dd></div>}
      {access.connection_id && <div><dt className="text-sp-muted">Existing connection to review</dt><dd>#{access.connection_id}</dd></div>}
    </dl>}
    {request.status === 'denied' && request.metadata.owner_response?.status === 'denied' && request.metadata.owner_response.reason && <p className="whitespace-pre-wrap break-words"><span className="text-sp-muted">Owner denial reason: </span>{request.metadata.owner_response.reason}</p>}

    <details>
      <summary className="cursor-pointer text-sp-muted">More request details</summary>
      <div className="mt-3 space-y-2">
        <p className="text-sp-muted">Request #{request.id} · {formatDate(request.created_at)}</p>
        <ConnectionGuidance guidance={request.guidance} />
        {Boolean(request.metadata.additional_reasons?.length || request.metadata.work_refs?.length) && <>
          <p className="font-medium">Related work</p>
          <ul className="space-y-1 break-words text-sp-muted">
            {request.metadata.additional_reasons?.map((reason, index) => <li key={`reason-${index}`}>{reason}</li>)}
            {request.metadata.work_refs?.map(ref => <li key={ref}>{ref}</li>)}
          </ul>
        </>}
      </div>
    </details>
  </div>;
}

export function ProviderForm({ delegated = false, onRevise, savedOnly = false, provider, request, connection, connections = [], approvalHint = '', onApprovalHintChange, busy, onCancel, onSubmit, onFulfill, onEditConnection, onConfirm }: {
  delegated?: boolean;
  onRevise?: () => void;
  savedOnly?: boolean;
  provider: ConnectionProvider;
  request?: SapiensConnectionRequest;
  connection?: SapiensConnection;
  connections?: SapiensConnection[];
  approvalHint?: string;
  onApprovalHintChange?: (hint: string) => void;
  onFulfill?: (connectionId: number) => Promise<void>;
  onConfirm: (connectionId: number) => Promise<void>;
  onEditConnection?: (connectionId: number) => void;
  busy: boolean;
  onCancel: () => void;
  onSubmit: (payload: CreateConnectionPayload | UpdateConnectionPayload) => Promise<void>;
}) {
  const initial = useMemo(() => Object.fromEntries(provider.fields.map(field => {
    if (!connection) return [field.name, field.type === 'boolean' ? Boolean(field.default ?? false) : String(field.default ?? '')];
    if (field.type === 'password' || field.source === 'credential') return [field.name, ''];
    if (field.source === 'workspace') return [field.name, connection.workspace];
    if (field.source === 'account_identifier') return [field.name, connection.account_identifier];
    if (field.type === 'boolean') return [field.name, Boolean(connection.metadata?.[field.name])];
    return [field.name, String(connection.metadata?.[field.name] ?? '')];
  })), [provider, connection]);
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => { headingRef.current?.focus(); }, [connection?.metadata.setup_stage]);
  const [values, setValues] = useState<Record<string, ConnectionFormValue>>(initial);
  const [accountLabel, setAccountLabel] = useState(connection?.account_label ?? '');
  const [selectedConnection, setSelectedConnection] = useState('');
  const selectedAccount = connections.find(account => account.id === Number(selectedConnection));
  const choosingSavedAccount = Boolean(request && !connection && connections.length > 0 && selectedConnection !== 'new');
  const requestBlocked = Boolean(request && request.status !== 'pending');
  const [generationId] = useState(() => crypto.randomUUID());
  const generatesKey = Boolean(provider.capabilities?.key_generation);
  const ssh = provider.id === 'ssh';
  const browserAuthorization = Boolean(provider.capabilities?.browser_authorization);
  const awaitingConfirmation = browserAuthorization && connection?.metadata.setup_stage === 'awaiting_confirmation';
  const [validation, setValidation] = useState<Record<string, string>>({});

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (requestBlocked || busy || secondsRemaining('api_write') > 0) return;
    if (choosingSavedAccount) {
      if (!selectedAccount) return;
      if (browserAuthorization && !selectedAccount.metadata.authorization_confirmed) onEditConnection?.(selectedAccount.id);
      else await onFulfill?.(selectedAccount.id);
      return;
    }
    const errors: Record<string, string> = {};
    provider.fields.forEach(field => {
      if (field.required && field.type !== 'boolean' && !(connection && (field.type === 'password' || field.source === 'credential')) && !String(values[field.name] ?? '').trim()) errors[field.name] = `${field.label} is required`;
      if (field.type === 'url' && values[field.name] && !String(values[field.name]).trim().startsWith('https://')) errors[field.name] = 'Use a secure https:// URL';
      if (field.choices?.length && values[field.name] && !field.choices.includes(String(values[field.name]))) errors[field.name] = `Choose a supported ${field.label.toLowerCase()}`;
    });
    setValidation(errors);
    if (Object.keys(errors).length) {
      const form = event.currentTarget;
      requestAnimationFrame(() => form.querySelector<HTMLInputElement | HTMLSelectElement>(`[name="${Object.keys(errors)[0]}"]`)?.focus());
      return;
    }
    try {
      if (connection) {
        const update: UpdateConnectionPayload = {};
        if (accountLabel.trim() !== connection.account_label) update.account_label = accountLabel.trim();
        provider.fields.forEach(field => {
          const value = values[field.name];
          if ((field.type === 'password' || field.source === 'credential') && !String(value ?? '').trim()) return;
          update[field.name] = value;
        });
        await onSubmit(update);
      } else {
        await onSubmit({ provider: provider.id, ...(generatesKey ? { action: 'generate_key', generation_id: generationId } : {}), ...(accountLabel.trim() ? { account_label: accountLabel.trim() } : {}), ...Object.fromEntries(Object.entries(values).filter(([, value]) => typeof value === 'boolean' || String(value).trim())) });
      }
      setValues(initial); // Clears password/token fields immediately after submission.
      setAccountLabel('');
    } catch {
      // The parent reports the failure; retain non-secret form values for correction.
    } finally {
      setValues(current => Object.fromEntries(Object.entries(current).map(([key, value]) => [key, provider.fields.some(f => f.name === key && (f.type === 'password' || f.source === 'credential')) ? '' : value])));
    }
  };

  const accountLabelField = <label className="sm:col-span-2"><span className="mb-1.5 block text-sm text-sp-muted">Account label (optional)</span><input name="account_label" autoComplete="off" value={accountLabel} onChange={e => setAccountLabel(e.target.value)} disabled={busy} placeholder={ssh ? 'e.g. Backend server…' : 'e.g. Product team…'} className="w-full rounded-lg border border-sp-line bg-sp-panel px-3 py-2.5 text-sm text-sp-ink placeholder:text-sp-muted" /></label>;
  return <form onSubmit={submit} className="connections-form">
    <div className="mb-4 flex items-start justify-between gap-4 pr-7">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <KeyRound aria-hidden="true" className="h-4 w-4 shrink-0" style={{ color: accent }} />
          <DialogTitle ref={headingRef} tabIndex={-1} className="text-xl font-semibold text-sp-ink">{delegated && awaitingConfirmation ? 'Review ' + provider.label : request ? 'Review ' + provider.label + ' access' : connection ? 'Edit ' + connection.account_label : 'Connect ' + provider.label}</DialogTitle>
        </div>
        <DialogDescription className="mt-2 text-sm text-sp-muted">{delegated ? 'Access stays disabled until owner approval.' : request ? 'Choose which account Sapien may use for this request.' : 'Manage the account and access shared with Sapien.'}</DialogDescription>
      </div>
      {request && <StatusBadge status={request.status} />}
    </div>
    {request && <RequestDetails request={request} />}
    {requestBlocked && <p role="status" className="mb-3 text-sm text-sp-warning">{request?.status === 'denied' ? 'Reopen this denied request before approving access.' : 'This request is already fulfilled and cannot be reassigned.'}</p>}

    {request && !connection && connections.length > 0 && <div className="connection-review-section">
      <label htmlFor="fulfillment-account" className="mb-2 block text-sm font-medium">Account to use</label>
      <select id="fulfillment-account" name="fulfillment-account" value={selectedConnection} onChange={event => setSelectedConnection(event.target.value)} disabled={busy || requestBlocked} className="w-full rounded-lg border border-sp-line bg-sp-panel p-2.5 text-sp-ink">
        <option value="">Select an account…</option>
        {connections.map(account => <option key={account.id} value={account.id}>{connectionAccountLabel(account)}</option>)}
        {!savedOnly && <option value="new">Connect another account…</option>}
      </select>
      {selectedAccount && <>
        <ConnectionAccountDetails connection={selectedAccount} provider={provider} compact />
        <ConnectionGuidance guidance={selectedAccount.guidance} disclosure showStatus={selectedAccount.status !== 'connected'} />
        {!savedOnly && <button type="button" disabled={busy || requestBlocked} onClick={() => onEditConnection?.(selectedAccount.id)} className="text-sm text-sp-muted underline underline-offset-4 hover:text-sp-ink disabled:opacity-40">Edit this account</button>}
      </>}
      <p className="mt-2 text-sm text-sp-muted">Approve only if this account allows the requested access.</p>
    </div>}

    {!choosingSavedAccount && <div className="connection-review-section">
      {connection && <ConnectionAccountDetails connection={connection} provider={provider} compact />}
      <ConnectionGuidance guidance={connection?.guidance ?? provider.setup} disclosure
        showStatus={Boolean(connection && connection.status !== 'connected')} description={provider.description} />
      {!awaitingConfirmation && <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <ConnectionFields fields={ssh ? provider.fields.map(field => ['port', 'access_note'].includes(field.name) ? { ...field, advanced: true } : field) : provider.fields}
            values={values} errors={validation} compactHelp optionalContent={delegated ? undefined : accountLabelField}
            editing={Boolean(connection)} busy={busy || (browserAuthorization && Boolean(connection))} onChange={(name, value) => {
              setValues(current => ({ ...current, [name]: value }));
              setValidation(current => ({ ...current, [name]: '' }));
            }} />
        </div>
      </div>}
      {ssh && connection?.status !== 'connected' && <p className="connection-next-step">{connection ? 'Install the public key and enter a trusted server fingerprint before verifying.' : 'Generate a public key for your administrator to install. This does not connect the server yet.'}</p>}
      {browserAuthorization && !awaitingConfirmation && <p className="connection-next-step">Sign in in the service window, then return here to confirm the account.</p>}
    </div>}

    {request && !requestBlocked && <label className="connection-review-section block text-left">
      <span className="mb-1.5 block text-sm font-medium">Hint for Sapien (optional)</span>
      <textarea name="approval_hint" autoComplete="off" rows={2} maxLength={1000} value={approvalHint}
        onChange={event => onApprovalHintChange?.(event.target.value)} disabled={busy} aria-describedby="approval-hint-help"
        className="w-full resize-y rounded-lg border border-sp-line bg-sp-panel px-3 py-2 text-sm text-sp-ink" />
      <span id="approval-hint-help" className="mt-1 block text-sm text-sp-muted">Shared after approval. No passwords or keys.</span>
    </label>}

    {awaitingConfirmation && connection && <div className="connection-review-section">
      <p className="mb-3 text-sm">Check the signed-in account and site above before continuing.</p>
      <RateLimitButton type="button" disabled={busy || requestBlocked} onClick={() => void onConfirm(connection.id)} className="rounded-lg bg-sp-action px-4 py-2 text-sm text-sp-on-action disabled:opacity-40">{delegated ? 'Verify and send for review' : request ? 'Confirm account and approve' : 'Confirm account and enable access'}</RateLimitButton>
    </div>}
    <div className="connections-form-actions flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
      <button type="button" onClick={onCancel} disabled={busy} className="rounded-lg px-4 py-2 text-sm text-sp-muted hover:bg-sp-ink/5 hover:text-sp-ink disabled:opacity-40">Cancel</button>
      {awaitingConfirmation && onRevise ? <button type="button" disabled={busy} onClick={onRevise}>Change details or account</button> :
      <RateLimitButton type="submit" disabled={busy || requestBlocked || (choosingSavedAccount && !selectedAccount)}
        className={'flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50 ' + (awaitingConfirmation ? 'border border-sp-line text-sp-muted hover:bg-sp-ink/5' : 'bg-sp-action text-sp-on-action')}>
        {busy && <Loader2 aria-hidden="true" className="h-3.5 w-3.5 animate-spin" />}
        {busy ? 'Connecting…' : choosingSavedAccount ? (browserAuthorization && selectedAccount && !selectedAccount.metadata.authorization_confirmed ? 'Finish account setup' : 'Verify and approve')
          : browserAuthorization ? (connection ? 'Sign in again' : provider.setup?.action_label ?? 'Connect ' + provider.label)
          : connection ? (request ? 'Save, verify and approve' : 'Save and verify')
          : delegated ? 'Verify and send for review' : provider.setup?.action_label ?? (generatesKey ? 'Generate access key' : request ? 'Approve and connect' : 'Connect ' + provider.label)}
      </RateLimitButton>}
    </div>
  </form>;
}
