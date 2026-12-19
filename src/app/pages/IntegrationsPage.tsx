import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { AlertCircle, CheckCircle2, Code2, FolderOpen, MessageSquare, Plug, RefreshCw, Server, ListTodo } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useSapiensStore } from '../core/state/sapiensStore';
import { connectionsService } from '../core/services/connectionsService';
import { CONNECTION_REQUESTS_UPDATED } from '../core/navigation/connectionRequests';
import { SapiensBrandMark } from '../components/customer/SapiensBrandMark';
import { YourSapiensLink } from '../components/navigation/YourSapiensLink';
import type { ConnectionProvider, ConnectionsResponse, SapiensConnection } from '../types/connectionTypes';
import '../../styles/integrations.css';

type Category = 'Communication' | 'Knowledge' | 'Work tracking' | 'Code' | 'Other tools' | 'Advanced access';
const categories: Category[] = ['Communication', 'Knowledge', 'Work tracking', 'Code', 'Other tools', 'Advanced access'];
const presentation: Record<string, { category: Category; icon: LucideIcon }> = {
  m365: { category: 'Communication', icon: MessageSquare },
  slack: { category: 'Communication', icon: MessageSquare },
  google: { category: 'Other tools', icon: Plug },
  gmail: { category: 'Communication', icon: MessageSquare },
  gdrive: { category: 'Knowledge', icon: FolderOpen },
  notion: { category: 'Knowledge', icon: FolderOpen },
  confluence: { category: 'Knowledge', icon: FolderOpen },
  jira: { category: 'Work tracking', icon: ListTodo },
  linear: { category: 'Work tracking', icon: ListTodo },
  gitlab: { category: 'Code', icon: Code2 },
  github: { category: 'Code', icon: Code2 },
  ssh: { category: 'Advanced access', icon: Server },
};

function ProviderIcon({ provider }: { provider: string }) {
  const Icon = presentation[provider]?.icon ?? Plug;
  return <span className="integrations-icon"><Icon size={21} aria-hidden="true" /></span>;
}

function notificationsNeedAttention(account: SapiensConnection): boolean {
  return account.metadata.notification_status === 'needs_attention';
}

function AccountStatus({ account }: { account: SapiensConnection }) {
  const notificationProblem = notificationsNeedAttention(account);
  const connected = account.status === 'connected' && !notificationProblem;
  const label = account.status === 'connected' && notificationProblem ? 'Incoming messages need attention'
    : connected ? 'Connected' : account.status === 'needs_attention' ? 'Needs attention'
    : account.status === 'pending' ? 'Setup pending' : account.status === 'denied' ? 'Access denied' : 'Review status';
  const Icon = connected ? CheckCircle2 : AlertCircle;
  return <span className={`integrations-status${connected ? ' is-connected' : ''}`}>
    <Icon size={15} aria-hidden="true" />{label}
  </span>;
}

function ProviderSetup({ provider, sapienId }: { provider: ConnectionProvider; sapienId: number }) {
  return <li className="integrations-provider">
    <details>
      <summary>
        <ProviderIcon provider={provider.id} />
        <span className="integrations-row-copy"><strong>{provider.label}</strong>
          <span>{provider.description || 'Review the available setup and access for this service.'}</span>
        </span>
        <span className="integrations-disclosure">View setup <span aria-hidden="true">+</span></span>
      </summary>
      <div className="integrations-setup">
        <h4>{provider.setup?.title || `Connect ${provider.label}`}</h4>
        {provider.setup?.description && <p>{provider.setup.description}</p>}
        {Boolean(provider.setup?.steps.length) && <ul>{provider.setup?.steps.map((step, index) => <li key={index}>{step}</li>)}</ul>}
        <Link className="integrations-button is-primary" to={`/connections?sapien=${sapienId}&provider=${provider.id}`}>Open connection setup<span className="sr-only"> for {provider.label}</span></Link>
      </div>
    </details>
  </li>;
}

function ToolsOverview({ data, name }: { data: ConnectionsResponse; name: string }) {
  const pending = data.requests.filter(request => request.status === 'pending');
  const attention = data.connections.filter(account => account.status !== 'connected' || notificationsNeedAttention(account));
  const label = (provider: string) => data.providers.find(item => item.id === provider)?.label || provider;
  return <>
    {(pending.length > 0 || attention.length > 0) && <section className="integrations-section integrations-attention" aria-labelledby="integrations-attention-title">
      <h2 id="integrations-attention-title">Needs your attention</h2>
      <ul className="integrations-list">
        {pending.map(request => <li className="integrations-row" key={`request-${request.id}`}>
          <AlertCircle className="integrations-attention-icon" size={21} aria-hidden="true" />
          <div className="integrations-row-copy"><h3>{name} needs access to {label(request.provider)}</h3>
            <p>{request.reason || 'Review this request before choosing an account.'}</p>
          </div>
          <Link className="integrations-button" to={`/connections?sapien=${data.sapien_id}&request=${request.id}`} aria-label={`Review request for ${label(request.provider)}`}>Review request</Link>
        </li>)}
        {attention.map(account => <li className="integrations-row" key={`account-${account.id}`}>
          <ProviderIcon provider={account.provider} />
          <div className="integrations-row-copy"><h3>{account.account_label || label(account.provider)}</h3>
            {account.status !== 'connected' && <>
              <p>{account.guidance?.title || 'Review this connection'}</p>
              {account.guidance?.description && <p>{account.guidance.description}</p>}
            </>}
            {notificationsNeedAttention(account) && <p>Incoming messages need attention. Open the connection to review its notification settings and recovery guidance.</p>}
          </div>
          <Link className="integrations-button" to={data.managed ? "/connections" : `/connections?sapien=${data.sapien_id}&account=${account.id}`} aria-label={`Review connection for ${account.account_label || label(account.provider)}`}>Review connection</Link>
        </li>)}
      </ul>
      <p className="integrations-section-note">Review requests and accounts on the Connections page.</p>
    </section>}

    <section className="integrations-section" aria-labelledby="integrations-connected-title">
      <h2 id="integrations-connected-title">Connected tools</h2>
      {data.connections.length === 0 ? <div className="integrations-empty">
        <Plug size={25} aria-hidden="true" /><div><h3>No tools connected yet</h3><p>Start with a tool your team uses. Choose a service below to see its setup.</p></div>
      </div> : <>
        <p className="integrations-section-note">Your saved accounts and their current status. Manage an account to review its permissions and incoming-message setup.</p>
        <ul className="integrations-list">{data.connections.map(account => <li className="integrations-row" key={account.id}>
          <ProviderIcon provider={account.provider} />
          <div className="integrations-row-copy"><h3>{label(account.provider)}</h3>
            <p>{account.account_label || 'Saved account'}</p>
            {account.account_identifier && <p>{account.account_identifier}</p>}
            {account.workspace && <p>{account.workspace}</p>}
            {account.metadata.read_only === true && <span className="integrations-access">Read only</span>}
          </div>
          <div className="integrations-row-actions"><AccountStatus account={account} />
            <Link className="integrations-button" to={data.managed ? "/connections" : `/connections?sapien=${data.sapien_id}&account=${account.id}`} aria-label={`Manage ${account.account_label || label(account.provider)}`}>Manage</Link>
          </div>
        </li>)}</ul>
      </>}
    </section>

    {data.managed ? <Link className="integrations-button is-primary" to="/employee/access">Manage dedicated work accounts</Link> :
    <section className="integrations-section" aria-labelledby="integrations-add-title">
      <h2 id="integrations-add-title">Add tools</h2>
      <p className="integrations-section-note">Connect only what {name} needs. You can add another account for a service you already use.</p>
      {data.providers.length === 0 ? <p className="integrations-empty">No services are available to connect right now. Contact your administrator for help.</p>
        : categories.map(category => {
          const providers = data.providers.filter(provider => (presentation[provider.id]?.category ?? 'Other tools') === category);
          if (!providers.length) return null;
          return <div className="integrations-category" key={category}><h3>{category}</h3>
            <ul className="integrations-list">{providers.map(provider => <ProviderSetup sapienId={data.sapien_id} key={provider.id} provider={provider} />)}</ul>
          </div>;
        })}
    </section>}
  </>;
}

function IntegrationsContent({ sapienId, name }: { sapienId: number; name: string }) {
  const [data, setData] = useState<ConnectionsResponse>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const request = useRef<AbortController | null>(null);
  const load = useCallback(async () => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    setError(false);
    try {
      const result = await connectionsService.list(sapienId, controller.signal);
      if (controller.signal.aborted) return;
      if (result.sapien_id !== sapienId) throw new Error('Account scope mismatch');
      setData(result);
    } catch {
      if (!controller.signal.aborted) setError(true);
    } finally {
      if (!controller.signal.aborted) setLoading(false);
      if (request.current === controller) request.current = null;
    }
  }, [sapienId]);

  useEffect(() => {
    void load();
    const refresh = () => {
      if (document.visibilityState === 'visible' && !request.current) void load();
    };
    const updated = (event: Event) => {
      const result = (event as CustomEvent<ConnectionsResponse>).detail;
      if (result?.sapien_id !== sapienId) return;
      request.current?.abort();
      request.current = null;
      setData(result);
      setError(false);
      setLoading(false);
    };
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener(CONNECTION_REQUESTS_UPDATED, updated);
    return () => {
      request.current?.abort();
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener(CONNECTION_REQUESTS_UPDATED, updated);
    };
  }, [load, sapienId]);

  return <>
    <div className="integrations-toolbar">
      <Link className="integrations-text-link" to="/workspace">Back to workspace</Link>
      <button className="integrations-button" type="button" onClick={() => void load()} disabled={loading}>
        <RefreshCw size={15} aria-hidden="true" />{loading ? 'Refreshing…' : 'Refresh'}
      </button>
    </div>
    {error && <div className="integrations-error" role="alert"><AlertCircle size={20} aria-hidden="true" />
      <div><h2>{data ? 'We couldn’t refresh your tools' : 'We couldn’t load your tools'}</h2>
        <p>{data ? 'The information below may be out of date. Use Refresh to try again.' : 'Use Refresh to try again. If this continues, contact your administrator.'}</p>
      </div>
    </div>}
    <span className="sr-only" role="status">{loading ? 'Loading tools…' : data && !error ? 'Tools updated.' : ''}</span>
    {loading && !data && <p className="integrations-loading" aria-hidden="true">Loading your tools…</p>}
    {data && <ToolsOverview data={data} name={name} />}
  </>;
}

export function IntegrationsPage() {
  const sapien = useSapiensStore(state => state.currentSapiens);
  const { user } = useAuth();
  const sapienId = Number(sapien?.id);
  return <div className="product-surface science-product-theme integrations-page">
    <a className="integrations-skip" href="#integrations-main">Skip to tools</a>
    <div className="integrations-container">
      <header className="integrations-header">
        <div className="integrations-heading"><SapiensBrandMark /><div>
          <h1>Tools{sapien ? ` for ${sapien.name}` : ''}</h1>
          <p>Connect the tools your Sapien needs to work with your team.</p>
        </div></div>
        {sapien && <Link className="integrations-button" to="/connections">Manage connections</Link>}
      </header>
      <main id="integrations-main" tabIndex={-1}>
        {sapien && Number.isSafeInteger(sapienId) && sapienId > 0
          ? <IntegrationsContent key={`${user?.user_id}:${sapienId}`} sapienId={sapienId} name={sapien.name} />
          : <div className="integrations-empty"><p>Choose a Sapien to see its tools.</p><YourSapiensLink /></div>}
      </main>
    </div>
  </div>;
}
