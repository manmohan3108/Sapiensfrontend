import { CONNECTION_REQUESTS_UPDATED } from '../core/navigation/connectionRequests';
import { RateLimitButton } from '../components/shared/RateLimitButton';
import { secondsRemaining, useRateLimitCountdown } from '../core/api/rateLimits';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import {
  AlertCircle, Clock3, ArrowRight, Loader2,
  Plug, RefreshCw, RotateCcw, ShieldCheck, Trash2,
} from 'lucide-react';
import { Dialog, DialogContent } from '../components/ui/dialog';
import { useSapiensStore } from '../core/state/sapiensStore';
import { ConnectionRequestError, connectionsService } from '../core/services/connectionsService';
import { authorizeConnection, signInIssue, usesBrowserAuthorization } from '../core/services/browserAuthorization';
import { SapiensBrandMark } from '../components/customer/SapiensBrandMark';
import '../../styles/connections.css';
import type {
  ConnectionsResponse, CreateConnectionPayload,
  SapiensConnection, SapiensConnectionRequest, UpdateConnectionPayload,
} from '../types/connectionTypes';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '../components/ui/alert-dialog';

import { ConnectionAccountDetails, ConnectionSubscriptions, FulfilledRequests } from '../components/connections/ConnectionDetails';
import { ConnectionInspectionCard } from '../components/connections/ConnectionInspectionCard';
import { ProviderForm, RequestDetails, StatusBadge, formatDate } from '../components/connections/ProviderForm';
import { ConnectionGuidance } from '../components/connections/ConnectionGuidance';


const accent = 'var(--sp-accent)';

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.';
}

function savedSetupRequest(connection: SapiensConnection, requests: SapiensConnectionRequest[]) {
  return requests.find(item => item.id === connection.metadata.setup_request_id && item.provider === connection.provider);
}

export function ConnectionsPage() {
  const selectedId = useSapiensStore(state => state.currentSapiens?.id);
  return <ConnectionsContent key={selectedId ?? 'none'} />;
}

function ConnectionsContent() {
  const retrySeconds = useRateLimitCountdown('api_write');
  const navigate = useNavigate();
  const currentSapiens = useSapiensStore(state => state.currentSapiens);
  const sapienId = currentSapiens ? Number.parseInt(currentSapiens.id, 10) : NaN;
  const [data, setData] = useState<ConnectionsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const loadVersion = useRef(0);
  const [error, setError] = useState('');
  const [activeProvider, setActiveProvider] = useState<string | null>(null);
  const [activeRequest, setActiveRequest] = useState<number | undefined>();
  const [activeConnection, setActiveConnection] = useState<number | undefined>();
  const [busyKey, setBusyKey] = useState('');
  const [authorizationStage, setAuthorizationStage] = useState('');
  const [formError, setFormError] = useState('');
  const [approvalHint, setApprovalHint] = useState('');
  const [denialReason, setDenialReason] = useState('');
  const formErrorRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => { if (formError) formErrorRef.current?.focus(); }, [formError]);
  const authorizationAbort = useRef<AbortController | null>(null);
  useEffect(() => () => authorizationAbort.current?.abort(), [sapienId]);
  const formTrigger = useRef<HTMLElement | null>(null);
  const confirmationTrigger = useRef<HTMLButtonElement | null>(null);
  const [confirm, setConfirm] = useState<{ kind: 'disconnect' | 'deny'; id: number; label: string } | null>(null);

  useEffect(() => { if (!currentSapiens) navigate('/home'); }, [currentSapiens, navigate]);
  const load = useCallback(async () => {
    if (!Number.isFinite(sapienId)) return;
    const version = ++loadVersion.current;
    setLoading(true); setError('');
    try {
      const latest = await connectionsService.list(sapienId);
      if (version !== loadVersion.current) return;
      setData(latest);
      window.dispatchEvent(new CustomEvent(CONNECTION_REQUESTS_UPDATED, { detail: latest }));
    }
    catch (err) { if (version === loadVersion.current) setError(errorMessage(err)); }
    finally { if (version === loadVersion.current) setLoading(false); }
  }, [sapienId]);
  useEffect(() => { void load(); return () => { loadVersion.current++; }; }, [load]);
  useEffect(() => { setApprovalHint(''); }, [sapienId, activeRequest]);
  useEffect(() => { setDenialReason(''); }, [sapienId, confirm?.kind, confirm?.id]);

  const provider = data?.providers.find(item => item.id === activeProvider);
  const request = data?.requests.find(item => item.id === activeRequest);
  const connectionToEdit = data?.connections.find(item => item.id === activeConnection);
  const signInError = formError || (!busyKey && signInIssue(connectionToEdit));
  const pending = data?.requests.filter(item => item.status === 'pending') ?? [];
  const denied = data?.requests.filter(item => item.status === 'denied') ?? [];
  const confirmationRequest = confirm?.kind === 'deny' ? data?.requests.find(item => item.id === confirm.id) : undefined;
  const confirmationAccount = confirm?.kind === 'disconnect' ? data?.connections.find(item => item.id === confirm.id) : undefined;
  const disconnectNotice = confirmationAccount?.guidance?.disconnect_notice
    ?? data?.providers.find(item => item.id === confirmationAccount?.provider)?.disconnect_notice;

  const closeForm = () => {
    if (busyKey) return;
    setActiveProvider(null);
    setActiveRequest(undefined);
    setActiveConnection(undefined);
    setFormError('');
    setAuthorizationStage('');
  };
  const openForm = (providerId: string, requestId?: number, connectionId?: number) => {
    if (data?.managed && (!requestId || !data.connections.some(item => item.provider === providerId && item.status === 'connected'))) {
      navigate('/employee/access');
      return;
    }
    if (!activeProvider) formTrigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const existing = connectionId === undefined ? undefined : data?.connections.find(item => item.id === connectionId);
    setActiveProvider(providerId);
    const setupRequest = existing && data ? savedSetupRequest(existing, data.requests) : undefined;
    setActiveRequest(requestId ?? (setupRequest?.status !== 'connected' ? setupRequest?.id : undefined));
    setActiveConnection(existing?.id);
    setFormError('');
    setAuthorizationStage('');
  };
  const create = async (payload: CreateConnectionPayload) => {
    if (secondsRemaining('api_write') > 0) return;
    if (busyKey) return;
    if (usesBrowserAuthorization(provider)) return beginAuthorization(payload);
    setBusyKey('create');
    setFormError('');
    try {
      const { connection: saved } = await connectionsService.create(sapienId,
        { ...payload, ...(activeRequest !== undefined ? { request_id: activeRequest, approval_hint: approvalHint } : {}) });
      setData(current => current ? { ...current, connections: [...current.connections.filter(item => item.id !== saved.id), saved] } : current);
      if (saved.status === 'connected') {
        toast.success(`${provider?.label ?? 'Provider'} connected`);
        await load();
        setActiveProvider(null); setActiveRequest(undefined); setActiveConnection(undefined);
      } else {
        setActiveConnection(saved.id);
        toast.success('Account saved — complete setup, then verify');
        await load();
      }
    }
    catch (err) {
      setFormError(errorMessage(err));
      if (err instanceof ConnectionRequestError && err.connection) {
        const saved = err.connection;
        setData(current => current ? { ...current, connections: [...current.connections.filter(item => item.id !== saved.id), saved] } : current);
        setActiveConnection(saved.id);
      }
      // Verification failures may still create a needs-attention connection.
      // Refresh safe metadata only; submitted credentials are never retained.
      await load();
      throw err;
    }
    finally { setBusyKey(''); }
  };
  const updateConnection = async (payload: UpdateConnectionPayload) => {
    if (secondsRemaining('api_write') > 0) return;
    if (busyKey || !connectionToEdit) return;
    if (usesBrowserAuthorization(provider, connectionToEdit))
      return beginAuthorization({ ...payload, connection_id: connectionToEdit.id });
    setBusyKey('update'); setFormError('');
    try {
      await connectionsService.update(sapienId, connectionToEdit.id, { ...payload, ...(activeRequest !== undefined ? { request_id: activeRequest, approval_hint: approvalHint } : {}) });
      toast.success(`${connectionToEdit.account_label} updated and verified`);
      await load();
      setActiveProvider(null); setActiveConnection(undefined); setActiveRequest(undefined);
    } catch (err) {
      setFormError(errorMessage(err));
      await load();
      throw err;
    } finally { setBusyKey(''); }
  };
  const fulfillRequest = async (connectionId: number) => {
    if (secondsRemaining('api_write') > 0) return;
    if (busyKey || activeRequest === undefined) return;
    setBusyKey('fulfill'); setFormError('');
    try {
      await connectionsService.fulfillRequest(sapienId, activeRequest, connectionId, approvalHint);
      toast.success('Access request fulfilled');
      await load();
      setActiveProvider(null); setActiveRequest(undefined); setActiveConnection(undefined);
    } catch (err) {
      setFormError(errorMessage(err));
      await load();
    } finally { setBusyKey(''); }
  };
  const beginAuthorization = async (payload: UpdateConnectionPayload) => {
    if (secondsRemaining('api_write') > 0) return;
    setBusyKey('authorization'); setFormError('');
    const controller = new AbortController();
    authorizationAbort.current = controller;
    try {
      const values = { ...payload, ...(activeRequest !== undefined ? { request_id: activeRequest, approval_hint: approvalHint } : {}) };
      const preparing = payload.action === 'prepare_app';
      const saved = preparing ? (await connectionsService.prepareApp(sapienId, values)).connection
        : await authorizeConnection(sapienId, values, controller.signal, setAuthorizationStage);
      setActiveConnection(saved.id);
      await load();
      toast.success(preparing ? 'Public certificate ready to download' : payload.admin_consent
        ? 'Return to Microsoft to sign in with the work account' : 'Account checked — review and confirm access');
    } catch (err) {
      if (!controller.signal.aborted || controller.signal.reason === 'owner_cancelled') {
        setFormError(errorMessage(err));
        if (err instanceof ConnectionRequestError && err.connection) setActiveConnection(err.connection.id);
        await load();
      }
      throw err;
    } finally {
      if (authorizationAbort.current === controller) {
        authorizationAbort.current = null;
        setAuthorizationStage('');
        setBusyKey('');
      }
    }
  };
  const finishAuthorization = async (connectionId: number, sample?: string, discard = false) => {
    if (secondsRemaining('api_write') > 0) return;
    if (busyKey) return;
    setBusyKey('confirm-authorization'); setFormError('');
    try {
      const attempt = String(connectionToEdit?.metadata.authorization_attempt ?? '');
      if (discard) {
        await connectionsService.discardAuthorization(sapienId, connectionId, attempt);
        toast.success('Replacement discarded. Your existing login is unchanged.');
      } else {
        await connectionsService.confirmAuthorization(sapienId, connectionId, attempt, activeRequest, approvalHint, sample);
        toast.success(activeRequest ? 'Account connected and access request fulfilled' : 'Account connected');
      }
      await load();
      setActiveProvider(null); setActiveConnection(undefined); setActiveRequest(undefined);
    } catch (err) {
      setFormError(errorMessage(err));
      await load();
    } finally { setBusyKey(''); }
  };
  const verify = async (connection: SapiensConnection) => {
    if (secondsRemaining('api_write') > 0) return;
    if (busyKey) return; setBusyKey(`verify-${connection.id}`);
    try { await connectionsService.verify(sapienId, connection.id); toast.success(`${connection.account_label} verified`); await load(); }
    catch (err) { toast.error('Verification failed', { description: errorMessage(err) }); await load(); }
    finally { setBusyKey(''); }
  };
  const updateRequest = async (item: SapiensConnectionRequest, action: 'reject' | 'reopen', reason = '') => {
    if (secondsRemaining('api_write') > 0) return;
    if (busyKey) return; setBusyKey(`request-${item.id}`);
    try { await connectionsService.updateRequest(sapienId, item.id, action, reason); toast.success(action === 'reject' ? 'Request denied' : 'Request reopened'); setConfirm(null); await load(); }
    catch (err) { toast.error('Could not update request', { description: errorMessage(err) }); }
    finally { setBusyKey(''); }
  };
  const configureSubscriptions = async (connectionId: number, resources: string[]) => {
    if (secondsRemaining('api_write') > 0) return;
    if (busyKey) return;
    setBusyKey(`subscriptions-${connectionId}`);
    try {
      await connectionsService.configureSubscriptions(sapienId, connectionId, resources);
      toast.success('Notification changes queued', { description: 'Refresh this page to see the completed subscription state.' });
      await load();
    } catch (err) {
      toast.error('Could not configure notifications', { description: errorMessage(err) });
      throw err;
    } finally { setBusyKey(''); }
  };
  const disconnect = async (connectionId: number) => {
    if (secondsRemaining('api_write') > 0) return;
    if (busyKey) return; setBusyKey(`disconnect-${connectionId}`);
    try { const result = await connectionsService.disconnect(sapienId, connectionId); toast.success('Connection disconnected'); if (result.remote_cleanup_confirmed === false) toast.warning('Remote notification cleanup was not confirmed. Local access is removed; the remote subscription may remain until expiry.'); await load(); }
    catch (err) { toast.error('Disconnect failed', { description: errorMessage(err) }); }
    finally { setBusyKey(''); setConfirm(null); }
  };

  const [params, setParams] = useSearchParams();
  useEffect(() => {
    if (!data || !params.has('sapien') || activeProvider) return;
    setParams({}, { replace: true });
    if (params.get('sapien') !== String(data.sapien_id)) return;
    const requested = data.requests.find(item => item.status === 'pending' && String(item.id) === params.get('request'));
    const saved = data.connections.find(item => String(item.id) === params.get('account'));
    const target = requested?.provider ?? saved?.provider ?? params.get('provider');
    if (target && data.providers.some(item => item.id === target)) {
      openForm(target, requested?.id, requested ? undefined : saved?.id);
    }
  }, [data, params, activeProvider, setParams]);

  if (!currentSapiens) return null;
  return <div className="product-surface science-product-theme connections-page min-h-screen text-sp-ink">
    <header className="connections-header"><div className="connections-header-inner"><div className="connections-identity"><SapiensBrandMark /><div><h1 id="connections-heading" tabIndex={-1}>Connections</h1><p>{currentSapiens.name} · Sapien ID {currentSapiens.id}</p></div></div></div></header>
    <main className="relative mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      <div className="connections-intro"><h2>Connect the services {currentSapiens.name} can use.</h2><p>Link an account so your Sapiens can work with that service. Review access requests and manage connected accounts here.</p></div>
      {error && data && <div role="alert" className="connections-refresh-error"><span>Couldn’t refresh connections. The information below may be out of date.</span><button onClick={() => void load()} disabled={loading}>Try again</button></div>}
      {loading && !data ? <div role="status" className="flex min-h-[50vh] items-center justify-center gap-3 text-sm text-sp-muted"><Loader2 className="h-5 w-5 animate-spin" style={{ color: accent }} />Loading connections…</div>
      : error && !data ? <div role="alert" className="mx-auto mt-16 max-w-lg rounded-2xl p-6 text-center" style={{ background: 'rgba(248,113,113,.06)', border: '1px solid rgba(248,113,113,.2)' }}><AlertCircle className="mx-auto h-7 w-7 text-sp-danger" /><h2 className="mt-3 text-sm font-medium">Couldn’t load connections</h2><p className="mt-1 text-xs text-sp-muted">{error}</p><button onClick={() => void load()} className="mt-4 rounded-lg border border-sp-line px-4 py-2 text-xs hover:bg-sp-ink/5"><RefreshCw className="mr-2 inline h-3.5 w-3.5" />Try again</button></div>
      : data && <>


        {pending.length > 0 && <section aria-labelledby="connection-requests-heading">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <Clock3 aria-hidden="true" className="h-4 w-4 text-sp-warning" />
            <h2 id="connection-requests-heading" className="text-sm font-semibold">Access requested by {currentSapiens.name}</h2>
            <span className="text-sm text-sp-muted">{pending.length} pending</span>
          </div>
          <div className="connections-card-grid">{pending.map(item => {
            const catalog = data.providers.find(p => p.id === item.provider);
            return <ConnectionInspectionCard key={item.id} title={catalog?.label ?? item.provider}
              subtitle={item.metadata.access?.target || 'Choose an account when reviewing'} summary={item.reason || 'Review this request to choose an account.'}
              status={<StatusBadge status={item.status} />} footer={'Requested ' + formatDate(item.created_at)} busy={Boolean(busyKey)}>
              <RequestDetails request={item} />
              <div className="flex shrink-0 items-center gap-2">
                <button onClick={() => openForm(item.provider, item.id)} disabled={!catalog || Boolean(busyKey)}
                  aria-label={`Review ${catalog?.label ?? item.provider} request for ${item.metadata.access?.target || 'owner-selected account'}`}
                  className="rounded-lg bg-sp-action px-4 py-2 text-sm font-medium text-sp-on-action hover:brightness-110 disabled:opacity-40">Review</button>
                <button onClick={event => { confirmationTrigger.current = event.currentTarget; setConfirm({ kind: 'deny', id: item.id, label: catalog?.label ?? item.provider }); }}
                  disabled={Boolean(busyKey)} className="rounded-lg px-3 py-2 text-sm text-sp-muted hover:bg-sp-ink/5 disabled:opacity-40">Deny</button>
              </div>
            </ConnectionInspectionCard>;
          })}</div>
        </section>}

        <section><div className="mb-3 flex items-end justify-between gap-4"><div><h2 className="text-sm font-semibold">Saved accounts</h2><p className="mt-1 text-xs text-sp-muted">Select an account to review its access and manage the connection.</p></div>{loading && <Loader2 className="h-4 w-4 animate-spin text-sp-muted" />}</div>{data.connections.length === 0 ? <div className="connections-empty rounded-2xl border border-dashed border-sp-line px-5 py-6"><Plug className="mx-auto h-7 w-7 text-sp-muted" /><h3 className="mt-3 text-sm text-sp-muted">No accounts connected yet</h3><p className="mt-1 text-xs text-sp-muted">{data.managed ? 'Only approved work accounts appear here.' : data.providers.length ? 'Start by choosing a service below. You’ll review its setup before connecting.' : 'No supported services are available to connect right now.'}</p>{!data.managed && data.providers.length > 0 && <a href="#connection-services" className="connections-text-link">Choose a service <ArrowRight size={15} /></a>}</div> : <div className="connections-account-list">{data.connections.map(connection => { const catalog = data.providers.find(p => p.id === connection.provider); const setupRequest = savedSetupRequest(connection, data.requests); const replacing = !data.managed && Boolean(connection.metadata.renewal_stage); const reviewSetup = !data.managed && connection.guidance?.next_action === 'edit'; return <ConnectionInspectionCard key={connection.id} title={connection.account_label || catalog?.label || connection.provider}
          subtitle={[catalog?.label ?? connection.provider, connection.account_identifier || 'Account not recorded'].join(' · ')}
          summary={connection.workspace || undefined} status={<StatusBadge status={connection.status} />}
          footer={[replacing ? 'Replacement pending' : '', connection.metadata.read_only === true ? 'Read-only access' : '', setupRequest?.status === 'pending' ? 'Setup request pending' : ''].filter(Boolean).join(' · ')}
          busy={Boolean(busyKey)}>
        <ConnectionAccountDetails connection={connection} provider={catalog} />
        <p className="mt-3 flex items-center gap-1.5 text-sm text-sp-muted"><ShieldCheck aria-hidden="true" className="h-3.5 w-3.5" />Last verified: {formatDate(connection.last_verified_at)}</p>
        <ConnectionGuidance guidance={connection.guidance} compact={connection.status === 'connected'} />{setupRequest && <div className="mt-4 rounded-lg border border-sp-line p-3"><p className="text-sm font-medium">Linked setup request · {setupRequest.status}</p><RequestDetails request={setupRequest} /><p className="text-sm text-sp-muted">{setupRequest.status === 'pending' ? 'Successful verification will fulfill this request using this account.' : setupRequest.status === 'denied' ? 'Reopen this request under Denied requests before verifying this account.' : 'This request is already fulfilled. Verification only updates this account.'}</p></div>}<div className="mt-5 flex flex-wrap gap-2 border-t border-sp-line pt-4">{!replacing && <RateLimitButton onClick={() => { if (reviewSetup || setupRequest?.status === 'pending') openForm(connection.provider, undefined, connection.id); else void verify(connection); }} disabled={Boolean(busyKey) || setupRequest?.status === 'denied'} className="flex items-center gap-1.5 rounded-lg border border-sp-line px-3 py-2 text-[11px] text-sp-muted hover:bg-sp-ink/5 disabled:opacity-40">{busyKey === `verify-${connection.id}` ? <Loader2 className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />}{setupRequest?.status === 'pending' ? `${connection.guidance?.action_label ?? 'Verify and fulfill'} (request #${setupRequest.id})` : data.managed ? 'Check access' : connection.guidance?.action_label ?? 'Check access'}</RateLimitButton>}<button onClick={() => openForm(connection.provider, undefined, connection.id)} disabled={!catalog || Boolean(busyKey)} className="flex items-center gap-1.5 rounded-lg border border-sp-accent/15 px-3 py-2 text-[11px] text-sp-accent hover:bg-sp-accent/[.06] disabled:opacity-40"><RotateCcw className="h-3 w-3" />{replacing ? 'Resume replacement' : data.managed ? 'Work access' : 'Edit connection'}</button><button onClick={event => { confirmationTrigger.current = event.currentTarget; setConfirm({ kind: 'disconnect', id: connection.id, label: connection.account_label }); }} disabled={Boolean(busyKey)} className="ml-auto flex items-center gap-1.5 rounded-lg px-3 py-2 text-[11px] text-sp-danger hover:bg-red-400/[.07] hover:text-sp-danger disabled:opacity-40"><Trash2 className="h-3 w-3" />Disconnect</button></div>{(catalog?.capabilities?.subscriptions || (connection.provider === 'slack' && Boolean(connection.metadata.oauth_client))) && <ConnectionSubscriptions connection={connection} busy={Boolean(busyKey)} onSave={resources => configureSubscriptions(connection.id, resources)} />}</ConnectionInspectionCard>; })}</div>}</section>

        {data.managed ? <button className="underline" onClick={() => navigate('/employee/access')}>Manage dedicated work accounts</button> : <section id="connection-services"><div className="mb-3"><h2 className="text-sm font-semibold">Available services</h2><p className="mt-1 text-xs text-sp-muted">{data.providers.length ? 'Add another account for a service. Manage saved accounts above.' : 'No services are available to connect right now.'}</p></div><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{data.providers.map(item => <button key={item.id} onClick={() => openForm(item.id)} disabled={Boolean(busyKey)} className="group rounded-2xl p-4 text-left transition hover:-translate-y-0.5 disabled:opacity-40" style={{ background: 'rgb(var(--sp-panel-rgb, 10 16 29) / .72)', border: '1px solid rgb(var(--sp-ink-rgb, 255 255 255) / .08)' }}><div className="flex items-center justify-between"><div className="flex items-center gap-3"><div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sp-accent/[.09]"><Plug className="h-4 w-4 text-sp-accent" /></div><div><span className="block text-sm font-medium">{item.label}</span><span className="text-[10px] text-sp-muted">{data.connections.some(connection => connection.provider === item.id) ? 'Add another account' : 'Set up connection'}</span></div></div><ArrowRight className="h-3.5 w-3.5 text-sp-muted group-hover:text-sp-accent" /></div></button>)}</div></section>}

        <FulfilledRequests requests={data.requests} connections={data.connections} />
        {denied.length > 0 && <section><div className="mb-3"><h2 className="text-sm font-semibold text-sp-ink">Denied requests</h2><p className="mt-1 text-xs text-sp-muted">These stay closed until you explicitly reopen them.</p></div><div className="connections-card-grid">{denied.map(item => <ConnectionInspectionCard key={item.id} title={data.providers.find(p => p.id === item.provider)?.label ?? item.provider} subtitle={item.metadata.access?.target || "No target recorded"} summary={item.reason} status={<StatusBadge status="denied" />} busy={Boolean(busyKey)}><RequestDetails request={item} /><RateLimitButton onClick={() => void updateRequest(item, 'reopen')} disabled={Boolean(busyKey)} className="flex items-center justify-center gap-1.5 rounded-lg border border-sp-line px-3 py-2 text-[11px] text-sp-muted hover:bg-sp-ink/5 disabled:opacity-40">{busyKey === `request-${item.id}` ? <Loader2 className="h-3 w-3 animate-spin" /> : <RotateCcw className="h-3 w-3" />}Reopen request</RateLimitButton></ConnectionInspectionCard>)}</div></section>}
      </>}
    </main>
    <Dialog open={Boolean(provider)} onOpenChange={open => { if (!open) closeForm(); }}>
      {provider && data && <DialogContent
        className="product-surface science-product-theme connections-dialog connections-review product-dialog border-sp-line text-sp-ink"
        onOpenAutoFocus={event => event.preventDefault()}
        onInteractOutside={event => event.preventDefault()}
        onEscapeKeyDown={event => { if (busyKey) event.preventDefault(); }}
        onCloseAutoFocus={event => {
          event.preventDefault();
          const target = formTrigger.current?.isConnected ? formTrigger.current : document.getElementById('connections-heading');
          target?.focus({ preventScroll: true });
        }}
      >
        {authorizationStage && <div className="rounded-lg border border-sp-line p-4">
        <p role="status" aria-live="polite">{authorizationStage}</p>
        <button type="button" className="mt-3 rounded-lg border border-sp-line px-3 py-2" onClick={() => authorizationAbort.current?.abort('owner_cancelled')}>Cancel sign-in</button>
      </div>}
        {signInError && <p ref={formErrorRef} tabIndex={-1} role="alert" className="rounded-lg border border-sp-line p-4 text-sp-danger">{signInError}</p>}
        <ProviderForm authorizationPath={connectionsService.authorizationPath(sapienId)} savedOnly={data.managed} key={`${provider.id}-${activeRequest ?? 'none'}-${connectionToEdit?.id ?? 'new'}-${connectionToEdit?.metadata.authorization_attempt ?? ''}`} provider={provider} request={request} connection={connectionToEdit} connections={data.connections.filter(item => item.provider === provider.id && (!data.managed || item.status === 'connected'))} approvalHint={approvalHint} onApprovalHintChange={setApprovalHint} onConfirm={finishAuthorization} onDiscard={id => finishAuthorization(id, undefined, true)} onFulfill={fulfillRequest} onEditConnection={id => openForm(provider.id, activeRequest, id)} busy={Boolean(busyKey)} onCancel={closeForm} onSubmit={payload => connectionToEdit ? updateConnection(payload as UpdateConnectionPayload) : create(payload as CreateConnectionPayload)} />
      </DialogContent>}
    </Dialog>
    <AlertDialog open={Boolean(confirm)} onOpenChange={open => { if (!open && !busyKey) setConfirm(null); }}><AlertDialogContent onCloseAutoFocus={event => {
      event.preventDefault();
      const target = confirmationTrigger.current?.isConnected ? confirmationTrigger.current : document.getElementById('connections-heading');
      target?.focus({ preventScroll: true });
    }} className="product-surface science-product-theme connections-dialog product-dialog max-h-[85dvh] overflow-y-auto border-sp-line bg-sp-panel text-sp-ink"><AlertDialogHeader><AlertDialogTitle className="break-words">{confirm?.kind === 'disconnect' ? `Disconnect ${confirm.label}?` : `Deny ${confirm?.label} request #${confirm?.id} for ${confirmationRequest?.metadata.access?.target || 'the unspecified target'}?`}</AlertDialogTitle><AlertDialogDescription className="text-sp-muted">{confirm?.kind === 'disconnect' ? `This permanently removes the saved connection and its encrypted credentials. It cannot be undone. ${disconnectNotice ?? 'Check the external service if you also need to revoke access there.'}` : `${currentSapiens.name} will be told this specific access request was denied. Other accounts and requests are unaffected.`}</AlertDialogDescription>{confirmationRequest && <RequestDetails request={confirmationRequest} />}</AlertDialogHeader>
      {confirm?.kind === 'deny' && <label className="block text-left">
        <span className="mb-1.5 block text-sm text-sp-muted">Reason for denying (optional)</span>
        <textarea name="denial_reason" autoComplete="off" rows={2} maxLength={1000} value={denialReason}
          onChange={event => setDenialReason(event.target.value)} disabled={Boolean(busyKey)} aria-describedby="denial-reason-help"
          className="w-full resize-y rounded-lg border border-sp-line bg-sp-panel px-3 py-2 text-sm text-sp-ink" />
        <span id="denial-reason-help" className="mt-1 block text-sm text-sp-muted">Shared with Sapien. No passwords or keys.</span>
      </label>}<AlertDialogFooter><AlertDialogCancel disabled={Boolean(busyKey)} className="border-sp-line bg-transparent text-sp-ink hover:bg-sp-ink/5">Cancel</AlertDialogCancel><AlertDialogAction disabled={Boolean(busyKey) || retrySeconds > 0} onClick={event => { event.preventDefault(); if (!confirm) return; if (confirm.kind === 'disconnect') void disconnect(confirm.id); else { const item = data?.requests.find(r => r.id === confirm.id); if (item) void updateRequest(item, 'reject', denialReason); } }} className="connections-destructive">{busyKey ? <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" /> : null}{confirm?.kind === 'disconnect' ? 'Disconnect permanently' : 'Deny request'}</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </div>;
}
