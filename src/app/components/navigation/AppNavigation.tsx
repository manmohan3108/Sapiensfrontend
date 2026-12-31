import { InviteCompanion } from "../../../products/memory/InviteCompanion";
import { WorkspaceClockProvider, WorkspaceTime } from '../workspace/WorkspaceClock';
import { FeatureSettings } from '../features/FeatureSettings';
import { usePresentation } from '../../contexts/PresentationContext';
import { AdminPreviewControls } from './AdminPreviewControls';
import { useConnectionRequestCount } from './useConnectionRequestCount';
import { WorkspaceHeaderControls } from '../workspace/WorkspaceHeaderControls';
import { useEffect, useRef, useState, type ReactNode, type MouseEvent } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Link, useLocation } from 'react-router';
import { BookOpen, History, Settings, Link2, UserPlus, ChevronDown, ChevronLeft, FolderOpen, LayoutGrid, Loader2, LogOut, Menu, Search, X } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useSapiensStore } from '../../core/state/sapiensStore';
import { sapiensService } from '../../core/services/sapiensService';
import { selectionStorage } from '../../core/auth/selectionStorage';
import type { Sapiens } from '../../types/sapiensTypes';
import { directoryPath, findProduct, productForPath, setupPath } from '../../../products/registry';
import { appArea, appDestinations, destinationAfterSwitch, simulationLabPath } from '../../core/navigation/appNavigation';
import { ChatRefresh } from './ChatRefresh';
import { useNavigationMemory } from './NavigationState';
import { useSelectSapien } from './useSelectSapien';
import { useNavigationScroll } from './useNavigationScroll';
import { useIsMobile } from '../ui/use-mobile';
import { PersonalAssistantMenu } from './PersonalAssistantMenu';
import { ThemeToggle } from '../ThemeToggle';
import { SapiensBrandMark } from '../customer/SapiensBrandMark';
import { SapiensPresence } from '../customer/SapiensPresence';
import '../../../styles/app-navigation.css';

export function AppNavigationFrame({ children, requiresSelection = false }: { children: ReactNode; requiresSelection?: boolean }) {
  const { user, logout } = useAuth();
  const location = useLocation();
  const productDirectory = location.pathname === '/home' && !!findProduct(new URLSearchParams(location.search).get('product'));
  const selected = useSapiensStore(state => productDirectory ? null : state.currentSapiens);
  const pendingConnections = useConnectionRequestCount(selected?.id, user?.user_id);
  const mobile = useIsMobile();
  const area = appArea(location.pathname);
  const companion = area === 'companion';
  const personalChat = companion || (mobile && area === 'workspace');
  const memory = useNavigationMemory();
  const [menu, setMenu] = useState(false);
  const [inviteId, setInviteId] = useState<string | null>(null);
  const [featuresOpen, setFeaturesOpen] = useState(false);
  const accountMenu = useRef<HTMLDetailsElement>(null);
  useEffect(() => { setFeaturesOpen(false); setInviteId(null); }, [selected?.id, user?.user_id]);
  const [picker, setPicker] = useState(false);
  const [target, setTarget] = useState<{ path: string; followsCurrentPage: boolean }>({ path: '/workspace', followsCurrentPage: false });
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<Sapiens[]>([]);
  const [loading, setLoading] = useState(false);
  const [listError, setListError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const { select, busy, error, clearError } = useSelectSapien();
  const pickerTrigger = useRef<HTMLButtonElement>(null);
  const menuTrigger = useRef<HTMLButtonElement>(null);
  const page = useRef<HTMLDivElement>(null);
  const header = useRef<HTMLElement>(null);
  useEffect(() => {
    const element = header.current;
    if (!element) return;
    const update = () => element.parentElement?.style.setProperty('--app-nav-height', `${element.getBoundingClientRect().height}px`);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const product = productForPath(location.pathname);
  const initialDestination = !selected && (area === 'experience' || area === 'work-access')
    ? location.pathname + location.search : undefined;
  useNavigationScroll(page, `${area === 'directory' ? 'directory' : selected?.id || 'none'}:${location.pathname}${location.search}`);
  const isRun = /^\/admin\/simulations\/[^/]+\/world(?:\/|$)/.test(location.pathname);
  const { adminView: admin, analysisAccess } = usePresentation();
  const accountName = user?.profile?.preferred_name || [user?.profile?.first_name, user?.profile?.last_name].filter(Boolean).join(' ') || user?.username || 'Account';
  const destinations = appDestinations(admin, analysisAccess)
    .filter(item => area === 'accounting' ? ['directory', 'integrations', 'analyse'].includes(item.id)
      : productDirectory ? item.id === 'directory'
      : companion ? item.id === 'directory'
      : !product?.accessPath || !['companion', 'integrations'].includes(item.id));
  if (product?.accessPath) destinations.splice(3, 0, {
    id: 'work-access', label: 'Work access', path: product.accessPath, needsSapien: true,
  });
  const keyFor = (id: string) => `${admin ? 'admin' : 'customer'}:${selected?.id || 'none'}:${id}`;

  useEffect(() => {
    if (!companion && requiresSelection && !selected && !selectionStorage.read()) {
      setTarget({ path: initialDestination ?? destinationAfterSwitch(location.pathname), followsCurrentPage: !initialDestination }); setPicker(true);
    }
  }, [companion, requiresSelection, selected?.id, location.pathname, initialDestination]);

  useEffect(() => {
    if (area && area !== 'simulations' && area !== 'experience') memory.destinations.set(keyFor(area), location.pathname + location.search);
    setMenu(false);
  }, [location.pathname, location.search, selected?.id, area, memory]);
  useEffect(() => {
    if (!picker) return;
    let active = true;
    setLoading(true); setListError(false); setItems([]);
    sapiensService.listSapiens().then(list => { if (active) setItems(list); })
      .catch(() => { if (active) setListError(true); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [picker, attempt]);

  const openPicker = (destination: string, followsCurrentPage = false) => {
    setTarget({ path: destination, followsCurrentPage }); setQuery(''); clearError(); setMenu(false); setPicker(true);
  };
  const switchDestination = (sapien: Sapiens) => target.followsCurrentPage
    ? destinationAfterSwitch(location.pathname, sapien.id, sapien.name)
    : target.path;
  const hrefFor = (item: typeof destinations[number]) => item.id === 'simulations'
    ? simulationLabPath(selected?.id, selected?.name, area === 'analyse' ? location.pathname : '/workspace')
    : productDirectory || item.id === 'companion' ? item.path
    : companion && product && item.id === 'directory' ? directoryPath(product)
    : product && item.id === 'experience' ? setupPath(product)
    : product && appArea(product.destination) === item.id ? product.destination
    : memory.destinations.get(keyFor(item.id)) || item.path;
  const follow = (event: MouseEvent<HTMLAnchorElement>, item: typeof destinations[number]) => {
    // Preserve native open-in-new-tab behaviour; the destination guard also offers a picker.
    if (!event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey && item.needsSapien && !selected) {
      event.preventDefault(); openPicker(hrefFor(item));
    } else setMenu(false);
  };
  const links = destinations.map(item => <Link key={item.id} to={hrefFor(item)} aria-current={!productDirectory && area === item.id ? 'page' : undefined} onClick={event => follow(event, item)}>
    {item.id === 'directory' && <LayoutGrid size={16} aria-hidden="true" />}
    {item.id === 'connections' && pendingConnections != null && pendingConnections > 0
      ? <span className="app-connection-label">{item.label}<span className="app-request-badge" aria-hidden="true">{pendingConnections > 99 ? '99+' : pendingConnections}</span><span className="sr-only"> — {pendingConnections} connection {pendingConnections === 1 ? 'item needs' : 'items need'} your attention</span></span>
      : companion && product && item.id === 'directory' ? 'Choose or create a companion' : item.label}
  </Link>);
  if (area === 'accounting') {
    const params = new URLSearchParams(location.search);
    const inLibrary = params.get('view') === 'Documents';
    const filesOpen = inLibrary || ['Files', 'Documents'].includes(params.get('tab') || '');
    const client = inLibrary ? location.state?.returnClient : params.get('client');
    const month = (inLibrary ? location.state?.returnMonth : undefined) ?? params.get('month');
    const chat = new URLSearchParams();
    if (client) chat.set('client', client);
    if (month) chat.set('month', month);
    links.splice(1, 0,
      <Link key="chat" to={{ pathname: location.pathname, search: chat.toString() }}
        aria-current={!params.has('view') && !params.has('list') && (params.get('tab') || 'Chat') === 'Chat' ? 'page' : undefined}>
        Chat
      </Link>,
      <Link key="files" to="?view=Documents"
        state={{ returnClient: client, returnMonth: month || '' }}
        aria-current={filesOpen ? 'page' : undefined}>
        <FolderOpen size={16} aria-hidden="true"/>Files
      </Link>);
  }
  const matched = items.filter(item => [item.name, item.id, item.role].some(value => value?.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())));

  const chatOnly = companion && selected?.activityState === 'paused' && selected.chatAvailable !== false
    && selected.activityUnavailableReason !== 'simulation_owned';
  const pickerContent = <>
    {companion && product && <ChevronLeft size={22} aria-hidden="true" />}
    {companion && <SapiensPresence tone="orange" size={40} className="companion-header-presence" />}
    <span>
      {isRun && <small>App Sapien</small>}
      <strong><span title={selected?.name}>{selected?.name || 'Choose a Sapiens'}</span>{selected && !companion && <em> #{selected.id}</em>}</strong>
      {companion && !chatOnly && <small>Your companion</small>}
      {chatOnly && <small className="companion-mode">Chat only<span> · Tools off</span></small>}
    </span>
    {!(companion && product) && <ChevronDown size={16} aria-hidden="true" />}
  </>;
  const sapienPicker = productDirectory ? <Link className="app-sapien-picker" to="/products">All products</Link>
    : area === 'accounting' && product ? <Link className="app-sapien-picker" to={directoryPath(product)} aria-label="Choose an accounting Sapien">{pickerContent}</Link>
    : companion && product ? <Link className="app-sapien-picker" to={directoryPath(product)} aria-label="Choose or create a companion">
        {pickerContent}
      </Link>
    : <button ref={pickerTrigger} className="app-sapien-picker" onClick={() => openPicker(initialDestination ?? destinationAfterSwitch(location.pathname), !initialDestination)} aria-haspopup="dialog" aria-expanded={picker}>
        {pickerContent}
      </button>;

  return <WorkspaceClockProvider sapien={area === 'workspace' || area === 'accounting' || companion ? selected : null} canReadRuns={analysisAccess}>
  <div className="app-shell" data-app-area={area || 'other'} data-mobile-navigation={mobile || undefined}>
    <header ref={header} data-preview-controls={user?.role === 'admin' || undefined} className="app-navigation product-surface science-product-theme">
      {!mobile && !companion && <Link to="/" className="app-brand" aria-label="Sapiens website"><SapiensBrandMark /></Link>}
      {!companion && <nav className="app-destinations" aria-label="Main navigation">{links}</nav>}
      {area === 'workspace' && selected ? (
        <div className="app-workspace-bar">
          {sapienPicker}
          <WorkspaceTime />
          <WorkspaceHeaderControls key={selected.id} sapien={selected} />
        </div>
      ) : sapienPicker}
      {companion && selected && <InviteCompanion key={selected.id} id={selected.id} name={selected.name}
        open={inviteId === selected.id} onOpenChange={open => setInviteId(open ? selected.id : null)} />}
      {!mobile && !companion && <div className="app-account-controls"><ThemeToggle /><details ref={accountMenu} className="app-account" onKeyDown={event => { if (event.key === 'Escape') { event.currentTarget.open = false; event.currentTarget.querySelector('summary')?.focus(); } }}>
        <summary aria-label="Account menu"><span className="app-account-name" title={accountName}>{accountName}</span><ChevronDown size={14} aria-hidden="true" /></summary>
        <div><p>{accountName}<small>{user?.role === 'admin' ? 'Admin account' : 'Customer account'}</small></p><Link to="/account/profile" onClick={event => { const menu = event.currentTarget.closest('details'); if (menu) menu.open = false; }}>My profile</Link>{selected && <button type="button" onClick={() => { if (accountMenu.current) accountMenu.current.open = false; setFeaturesOpen(true); }}>Features for {selected.name}</button>}<button onClick={() => void logout()}><LogOut size={16} />Sign out</button></div>
      </details></div>}
      {(companion || area === 'workspace' || area === 'accounting') && <ChatRefresh />}
      <button ref={menuTrigger} className="app-menu-button" aria-label="Open main navigation" aria-expanded={menu} onClick={() => setMenu(true)}><Menu size={20} /></button>
      {!companion && <AdminPreviewControls />}
    </header>
    {mobile || companion ? <PersonalAssistantMenu
      open={menu} onOpenChange={setMenu} trigger={menuTrigger} companion={companion} navigation={<>
        {companion && <h3>Your companion</h3>}
        {selected && <button type="button" className="app-feature-settings-link" onClick={() => { setMenu(false); setFeaturesOpen(true); }}>{companion ? <>
          <Settings size={18} aria-hidden="true" /><span>Companion settings<small>Choose which features {selected.name} can use</small></span>
        </> : 'Features for ' + selected.name}</button>}
        {companion && <>
          <Link state={location.state} to={location.pathname + '?history=1'} onClick={() => setMenu(false)}>
            <History size={18} aria-hidden="true" />Previous conversations
          </Link>
          <Link state={location.state} to={location.pathname + '?view=memories'} onClick={() => setMenu(false)}>
            <BookOpen size={18} aria-hidden="true" /><span>What {selected?.name || 'your companion'} remembers<small>Review saved memories</small></span>
          </Link>
        </>}
        {links}
        {companion && <>
          <h3>Sharing</h3>
          {selected && <button type="button" className="app-feature-settings-link" onClick={() => {
            setMenu(false);
            setInviteId(selected.id);
          }}>
            <UserPlus size={18} aria-hidden="true" /><span>Invite someone<small>Create a link to share {selected.name}</small></span>
          </button>}
          <Link to="/companion/groups" onClick={() => setMenu(false)}>
            <Link2 size={18} aria-hidden="true" /><span>Join a companion<small>Paste an invitation link or code</small></span>
          </Link>
        </>}
      </>} accountName={accountName} pickerOpen={picker || featuresOpen || !!inviteId} /> :
      <Dialog.Root open={menu} onOpenChange={setMenu}><Dialog.Portal><Dialog.Overlay className="app-nav-scrim" /><Dialog.Content className="app-menu-dialog product-surface science-product-theme" onCloseAutoFocus={event => { event.preventDefault(); if (!picker && !featuresOpen) menuTrigger.current?.focus(); }}>
        <Dialog.Title>Go to</Dialog.Title><Dialog.Description className="sr-only">Navigate between your Sapiens and application pages.</Dialog.Description><Dialog.Close className="app-dialog-close" aria-label="Close navigation"><X size={20} /></Dialog.Close>
        <nav aria-label="Main navigation">{links}{selected && <button type="button" className="app-feature-settings-link" onClick={() => { setMenu(false); setFeaturesOpen(true); }}>Features for {selected.name}</button>}</nav>
      </Dialog.Content></Dialog.Portal></Dialog.Root>}
    <Dialog.Root open={picker} onOpenChange={open => { if (!busy) setPicker(open); }}><Dialog.Portal><Dialog.Overlay className="app-nav-scrim" /><Dialog.Content className="app-picker-dialog product-surface science-product-theme" onCloseAutoFocus={event => { event.preventDefault(); pickerTrigger.current?.focus(); }}>
      <Dialog.Title>{selected ? 'Switch Sapiens' : 'Choose a Sapiens'}</Dialog.Title>
      <Dialog.Description>{target.path.startsWith('/setup/') || target.path.startsWith('/experience') ? 'Choose a Sapien to continue with your experience.' : personalChat ? 'Choose the assistant you want to chat with.' : isRun ? 'Open the selected Sapien’s Simulation Lab. This run keeps its original Sapien.' : `Choose who to open in ${appArea(target.path) === 'analyse' ? 'Analyse' : target.path === '/connections' ? 'Connections' : target.path === '/integrations' ? 'Integrations' : target.path.startsWith('/admin/simulations') ? 'Simulation Lab' : 'Workspace'}.`}</Dialog.Description>
      <Dialog.Close className="app-dialog-close" aria-label="Close Sapiens picker" disabled={Boolean(busy)}><X size={20} /></Dialog.Close>
      <label className="app-picker-search"><Search size={17} aria-hidden="true" /><input autoComplete="off" aria-label="Search Sapiens by name, ID or role" placeholder="Search name, ID or role" value={query} onChange={event => setQuery(event.target.value)} /></label>
      <div className="app-picker-list" aria-busy={loading || Boolean(busy)}>
        {loading ? <p role="status"><Loader2 size={18} className="animate-spin" />Loading your Sapiens…</p> : listError ? <div role="alert"><p>Couldn’t load your Sapiens.</p><button onClick={() => setAttempt(value => value + 1)}>Try again</button></div> : !items.length ? <p>No Sapiens yet. Create one from Your Sapiens.</p> : !matched.length ? <p>No Sapiens match this search.</p> : matched.map(item => <button key={item.id} disabled={Boolean(busy)} onClick={async () => { if (await select(item.id, switchDestination(item))) setPicker(false); }}>
          <span><strong>{item.name}</strong><small>{item.role || 'AI individual'} · ID {item.id}</small></span><span>{busy === item.id ? <Loader2 size={18} className="animate-spin" /> : item.id === selected?.id ? 'Current' : 'Open'}</span>
        </button>)}
      </div>
      {error && <p className="app-picker-error" role="alert">{error}</p>}
      <Link className="app-picker-directory" to={product && target.path === location.pathname ? directoryPath(product) : admin ? '/admin' : '/home'} onClick={() => setPicker(false)}>View all / create a Sapiens</Link>
    </Dialog.Content></Dialog.Portal></Dialog.Root>
    {selected && featuresOpen && <FeatureSettings companion={companion} key={selected.id} sapienId={selected.id} name={selected.name} open={featuresOpen} onOpenChange={setFeaturesOpen} onCloseFocus={() => { if (!mobile && !companion) accountMenu.current?.querySelector('summary')?.focus(); else menuTrigger.current?.focus(); }} />}
    <div ref={page} className="app-page">{children}</div>
  </div></WorkspaceClockProvider>;
}

export function OpenRunWorkspace({ sapienId }: { sapienId: string }) {
  const { select, busy, error } = useSelectSapien();
  return <div className="app-run-workspace"><button disabled={Boolean(busy)} onClick={() => void select(sapienId, '/workspace')}>{busy ? 'Opening…' : 'Open this Sapien’s workspace'}</button>{error && <p role="alert">{error}</p>}</div>;
}
