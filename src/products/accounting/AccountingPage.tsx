import { useEffect, useMemo, useRef, useState } from 'react';
import * as Popover from '@radix-ui/react-popover';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import { ArrowLeft, ChevronRight, Ellipsis, Pencil, Plus, Search } from 'lucide-react';
import type { ChatWorkspace } from '../../app/components/workspace/ChatSuggestions';
import { ChatWindow } from '../../app/components/workspace/ChatWindow';
import { useNavigationMemory } from '../../app/components/navigation/NavigationState';
import { draftScope } from '../../app/core/state/chatDraftStore';
import { MAX_CHAT_ATTACHMENTS } from '../../app/core/services/documentService';
import { useSapiensStore } from '../../app/core/state/sapiensStore';
import { AccountingDialog, EntryDialog, type Editor } from './EntryDialog';
import { AccountingUpdates } from './AccountingUpdates';
import { WorkOverview } from './WorkOverview';
import { WorkReview } from './WorkReview';
import { WeeklyReviewSettings } from './WeeklyReviewSettings';
import { isOpenWork, needsReview } from './workGroups';
import { MemberDialog, Team, type MemberEditor } from './Team';
import { memberLabel } from './MemberPicker';
import { ThemeToggle } from '../../app/components/ThemeToggle';
import { ClientReview, serviceNames } from './ClientReview';
import { FileReview, type FileSelection } from './FileReview';
import { ClientFiles } from './ClientFiles';
import { fileDraft, profileFields, reviewSeed, workProposal, workReviewLabel, type AddMember, type Service, type ReviewSeed, type WorkProposal } from './register';
import { briefing, byDeadline, dateLabel, loadRegister, todayKey, type Change, type Item, type Kind, type Register } from './register';
import '../../styles/science-product-theme.css';
import '../../styles/workspace-refresh.css';
import type { Sapiens } from '../../app/types/sapiensTypes';
import { useSapienActivity } from '../../app/hooks/useSapienActivity';
import { SapienActivityActions } from '../../app/components/customer/SapienActivityControl';
import { SapiensPresence } from '../../app/components/customer/SapiensPresence';
import { ConversationDirectory, initials } from './ConversationDirectory';
import { Archive } from './WorkspaceRecords';
import './accounting.css';
import './workspace.css';
import './live.css';
import './overview.css';

const splitView = '(min-width: 1280px)';
const pages = ['Today', 'Clients', 'Team', 'Services', 'All work', 'Tasks', 'Documents', 'Approvals', 'Previous firm chats', 'Settings'] as const;
type Page = typeof pages[number];
const tabs = { Chat: 'Task', Details: 'Record', Files: 'Document', Work: 'Task' } as const;
type Tab = keyof typeof tabs;
const captions: Record<Kind, string> = {
  Document: 'Track document', Task: 'New task', Compliance: 'Add deadline',
  Record: 'Add record', Communication: 'Log communication', Observation: 'Save observation',
};

export default function AccountingPage() {
  const firm = useSapiensStore(state => state.currentSapiens);
  return firm ? <FirmWorkspace key={firm.id} firm={firm} /> : null;
}

function FirmWorkspace({ firm }: { firm: Sapiens }) {
  const { chatDrafts } = useNavigationMemory();
  const activity = useSapienActivity(firm);
  const refreshActivity = activity.refresh;
  useEffect(() => {
    // A window focus refresh can disable Resume between pointer down and click.
    const onVisible = () => { if (document.visibilityState === 'visible') refreshActivity(); };
    refreshActivity();
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [refreshActivity]);
  const [route, setParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  // Keep the originating conversation mounted while the linked record is open.
  const origin = route.has('item') && location.state?.firm === firm.id ? location.state.origin : null;
  const background = typeof origin === 'string' ? origin : null;
  const searchString = background ?? location.search;
  const params = useMemo(() => new URLSearchParams(searchString), [searchString]);
  const [register, setRegister] = useState<Register>();
  const reviewReply = useSapiensStore(state => {
    const last = state.chatMessages[state.chatMessages.length - 1];
    return last?.role === 'assistant' && !last.isLoading && last.workspaceScope?.startsWith('accounting') ? last : undefined;
  });
  const [editor, setEditor] = useState<Editor>();
  const [draftVersion, setDraftVersion] = useState<Item>();
  const [citationId, setCitationId] = useState<number>();
  const [memberEditor, setMemberEditor] = useState<MemberEditor>();
  const [filterClient, setFilterClient] = useState('');
  const [filterMember, setFilterMember] = useState('');
  const [dueBy, setDueBy] = useState('');
  const [review, setReview] = useState<ReviewSeed>();
  const [proposal, setProposal] = useState<WorkProposal>();
  const [upload, setUpload] = useState<FileSelection>();
  const [requirementClient, setRequirementClient] = useState(0);
  const [refreshRequired, setRefreshRequired] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const list = useRef<HTMLButtonElement>(null);
  const main = useRef<HTMLElement>(null);
  const [status, setStatus] = useState('');
  const pending = useRef<AbortController | null>(null);
  const [draftConflict, setDraftConflict] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  const page = pages.find(name => name === params.get('view'));
  const legacy = params.get('tab');
  const tab: Tab = legacy === 'Documents' ? 'Files' : legacy === 'Overview' || legacy === 'Compliance' ? 'Work'
    : ['Records','Communications','Observations'].includes(legacy || '') ? 'Details'
    : (Object.keys(tabs) as Tab[]).find(key => key === legacy) || 'Chat';
  const client = register?.clients.find(c => String(c.id) === params.get('client'));
  const month = params.get('month') || '';
  const today = todayKey();
  const isList = params.has('list');
  const chat = client ? tab === 'Chat' : !page;
  const [wide, setWide] = useState(() => typeof window !== 'undefined' && window.matchMedia(splitView).matches);
  useEffect(() => {
    const media = window.matchMedia(splitView);
    const resize = () => setWide(media.matches);
    media.addEventListener('change', resize);
    return () => media.removeEventListener('change', resize);
  }, []);
  const tool = !client && page !== 'Documents' && page;
  const general = !params.has('client') && !tool && !isList;
  const itemId = route.get('item');
  function select(id: number, section: Tab = 'Chat', period = month) {
    setParams({ ...(id ? { client: String(id), tab: section } : section === 'Files' ? { view: 'Documents' } : {}),
      ...(period ? { month: period } : {}) });
  }
  function closeRecord(period = month) {
    if (draftVersion && !discardDraft()) return;
    setEditor(undefined);
    setError('');
    if (!itemId) return;
    if (background !== null) { void navigate(-1); return; }
    const next = new URLSearchParams(route);
    next.delete('item');
    if (period) next.set('month', period);
    else next.delete('month');
    setParams(next, { replace: true });
  }
  function discardDraft() {
    if (!window.confirm('Discard your unsaved draft? Copy any changes you want to keep first.')) return false;
    setDraftVersion(undefined);
    setError('');
    return true;
  }
  function showTool(view: Page, period = month) {
    setParams({ view, ...(period ? { month: period } : {}) });
  }
  useEffect(() => {
    if (isList) list.current?.focus();
    else main.current?.focus({ preventScroll: true });
    setSearch(''); setStatus('');
  }, [params, isList]);
  useEffect(() => { setDraft(null); setDraftConflict(false); }, [client?.id, month]);

  async function update(change?: Change) {
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true); setError('');
    try {
      const result = await loadRegister(firm.id, controller.signal, change);
      if (controller.signal.aborted) return;
      setRegister(result);
      setRefreshRequired(false);
      if (!change) return;
      if (change.action === 'request_revision' || (change.action === 'status' && change.feedback)) return;
      if (change.action === 'member' || change.action === 'archive_member') {
        const saved = result.team.find(m => m.id === result.member_id);
        if (saved) memberEditor?.select?.(saved);
        setMemberEditor(undefined);
        return;
      }
      setEditor(undefined);
      if (page !== 'All work') { setSearch(''); setStatus(''); }
      if (page === 'Team' && change.action === 'update_client') {
        setReview(undefined);
        return;
      }
      setReview(undefined);
      setUpload(undefined);
      setProposal(undefined);
      if (change.action === 'confirm_work') {
        select(change.client_id, change.rows.some(row => row.kind === 'Task') ? 'Work' : 'Files', change.work_month);
      } else if (change.action === 'confirm_document') {
        select(change.client_id, 'Files', change.work_month);
      } else if (change.action === 'client' || change.action === 'update_client') {
        const id = result.client_id!;
        setQuery('');
        select(id, change.action === 'client' ? 'Chat' : 'Details', month);
      } else if (change.action === 'item' && page !== 'All work') {
        select(change.id, change.kind === 'Document' ? 'Files' : ['Task','Compliance'].includes(change.kind) ? 'Work' : 'Details', change.work_month);
      } else if (itemId) closeRecord(change.action === 'edit' ? change.work_month : month);
    } catch (caught) {
      if (change && (review || proposal || upload || memberEditor || editor || itemId || change.action === 'weekly_review') && !controller.signal.aborted) {
        try {
          const current = await loadRegister(firm.id, controller.signal);
          if (controller.signal.aborted) return;
          if (change.action === 'submit_work') {
            const previous = register?.items.find(row => row.id === change.id);
            const latest = current.items.find(row => row.id === change.id);
            // Preserve the form's React key and original version while showing a conflict.
            if (previous && latest && latest.updated_at !== change.updated_at) {
              setDraftVersion(previous);
              setRegister(current);
              return;
            }
          }
          setRegister(current);
        } catch {
          if (!controller.signal.aborted) {
            setRefreshRequired(true);
            setError('Save unconfirmed. Refresh the register before trying again.');
          }
          return;
        }
      }
      if (!controller.signal.aborted) setError(caught instanceof Error && caught.name === 'Error'
        ? caught.message : 'Could not confirm the update. Refresh the register before trying again.');
    } finally {
      if (!controller.signal.aborted) { pending.current = null; setBusy(false); }
    }
  }
  useEffect(() => {
    const refresh = () => { if (!editor && !itemId && !review && !proposal && !upload && !memberEditor) void update(); };
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, [editor, itemId, review, proposal, upload, memberEditor, firm.id]);
  const filesOpen = client ? tab === 'Files' : page === 'Documents';
  useEffect(() => { if (general || filesOpen) void update(); }, [general, filesOpen, client?.id]);
  useEffect(() => {
    if (!register || !reviewReply || upload || editor || itemId || review || proposal || memberEditor) return;
    // A review can be saved even if the reply omitted its action button.
    void update();
  }, [reviewReply?.id]);
  useEffect(() => {
    void update();
    return () => { pending.current?.abort(); pending.current = null; };
  }, [firm.id]);

  if (!register) return <div className="product-surface science-product-theme ca-loading">
    {error ? <p role="alert">{error} <button onClick={() => void update()}>Reload</button></p> : <p role="status">Opening your firm…</p>}
  </div>;

  const { clients, items, stages, team } = register;
  const addMember: AddMember = (select, name) => { setError(''); setMemberEditor({ select, name }); };
  const staff = new Map(team.map(m => [m.id, m.name + (m.archived ? ' (archived)' : '')]));
  const allWork = page === 'All work' && !client;
  const clearFilters = () => {
    setSearch(''); setStatus(''); setFilterClient(''); setFilterMember(''); setDueBy('');
  };
  const names = new Map(clients.map(c => [c.id, c.name]));
  const active = (item: Item) => isOpenWork(item, stages);
  const clientItems = items.filter(i => !client || i.client_id === client.id);
  const periods = [...new Set(clientItems.map(i => i.work_month).filter(Boolean))].sort().reverse();
  if (month && !periods.includes(month)) periods.unshift(month);
  const periodItems = items.filter(i => !month || i.work_month === month);
  const scoped = periodItems.filter(i => !client || i.client_id === client.id);
  const open = scoped.filter(active).sort(byDeadline);
  const missing = open.filter(i => i.status === 'Missing');
  const priority = (item: Item) => item.due && item.due < today ? 0 : needsReview(item) ? 1 : item.status === 'Missing' ? 2 : 3;

  const directory = !client && page === 'Clients';
  const kind = client ? tabs[tab] : page === 'Documents' ? 'Document' : 'Task';
  const rows = client ? scoped.filter(i => tab === 'Files' ? i.kind === 'Document'
    : tab === 'Work' ? i.kind !== 'Document' : ['Communication','Record','Observation'].includes(i.kind))
    : allWork ? scoped.filter(i => i.kind !== 'Document' || active(i))
    : page === 'Today' ? open : page === 'Approvals' ? open.filter(needsReview)
    : page === 'Documents' ? scoped.filter(i => i.kind === 'Document') : scoped.filter(i => ['Task','Compliance'].includes(i.kind));
  const match = (text: string) => text.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase());
  const visible = rows.filter(item => (!status || status === item.status)
    && (!allWork || ((!filterClient || String(item.client_id) === filterClient)
      && (!filterMember || String(item.member_id) === filterMember)
      && (!dueBy || (item.due && item.due <= dueBy))))
    && match([names.get(item.client_id), item.title, item.details, item.kind, staff.get(item.member_id ?? 0)].join(' ')));
  const people = clients.filter(c => match(c.name + ' ' + c.email));
  const openReview = (seed: ReviewSeed) => {
    if (pending.current) return;
    setError(''); setReview(seed);
    if (refreshRequired) void update();
  };
  const create = (value: Editor | 'client', initialClient = 0) => {
    if (pending.current) return;
    setRequirementClient(initialClient);
    if (value === 'client') { openReview({}); return; }
    setError(''); setEditor(value);
  };
  const ask = (followUp: boolean) => {
    setDraftConflict(false);
    setDraft(briefing(client, followUp ? missing : visible, followUp, names));
    select(client?.id || 0);
  };
  function askFile(id: string, name: string, origin: string) {
    const key = draftScope(firm.id, null, origin, month).documents;
    const rows = chatDrafts.getSnapshot()[key] || [];
    if (!rows.some(row => row.attachment?.id === id)) {
      if (rows.length >= MAX_CHAT_ATTACHMENTS) {
        setError('Remove an attachment from the chat draft before adding another file.');
        return;
      }
      chatDrafts.update(key, old => [...old, { id: crypto.randomUUID(), status: 'ready', attachment: { id, name } }]);
    }
    select(Number(origin.split(':')[1]) || 0);
  }
  function openItem(item: Item) {
    const section = item.kind === 'Document' ? 'Files' : ['Task','Compliance'].includes(item.kind) ? 'Work' : 'Details';
    setParams({ client: String(item.client_id), tab: section, item: String(item.id),
      ...(item.work_month ? { month: item.work_month } : {}) }, { state: { firm: firm.id, origin: location.search } });
  }
  const target = itemId ? items.find(i => String(i.id) === itemId && String(i.client_id) === route.get('client')
    && (!route.has('month') || i.work_month === route.get('month'))) : undefined;
  const liveEditor = typeof editor === 'object' ? items.find(row => row.id === editor.id) : editor || target;
  const conflict = draftVersion && typeof liveEditor === 'object' && liveEditor.id === draftVersion.id;
  const currentEditor = conflict ? draftVersion : liveEditor;
  const citation = items.find(row => row.id === citationId);
  const live = firm.activityUnavailableReason !== 'simulation_owned';
  const showUpdates = live && import.meta.env.VITE_ACCOUNTING_LIVE_UPDATES === 'true';
  const besideChat = wide && live && !!client && !filesOpen && !chat;
  const returnClient = client || clients.find(c => String(c.id) === location.state?.returnClient);
  const periodPicker = !!periods.length && !['Team', 'Services', 'Settings', 'Previous firm chats'].includes(page || '') &&
    <select aria-label="Work period" value={month} onChange={e => {
      const next = new URLSearchParams(params);
      if (e.target.value) next.set('month', e.target.value);
      else next.delete('month');
      setParams(next, { state: location.state });
    }}>
      <option value="">All periods</option>
      {periods.map(m => <option key={m} value={m}>{dateLabel(m)}</option>)}
    </select>;
  const canUpload = live && firm.chatAvailable !== false && firm.activityState !== 'paused';
  const actions: ChatWorkspace['actions'] = client ? {
    ['add_task:' + client.id]: { label: 'Add task for ' + client.name, open: () => create('Task') },
    ['track_document:' + client.id]: { label: 'Track document for ' + client.name, open: () => create('Document') },
  } : {
    clients: { label: 'View clients', open: () => showTool('Clients') },
    documents: { label: 'View files', open: () => select(0, 'Files') },
    work: { label: 'View all work', open: () => showTool('All work') },
  };
  if (!client && clients.length) actions.add_client = { label: 'Add client', open: () => create('client') };
  const reviewFile = (file: FileSelection) => {
    if (pending.current) return;
    setError(''); setUpload(file);
    if (refreshRequired) void update();
  };
  const scope = client ? 'accounting:' + client.id : 'accounting';
  const reviews = register.pending_uploads.filter(row => row.source_scope === scope || (client && row.client_id === client.id));
  const periodReviews = register.pending_uploads.filter(row => !month || row.work_month === month);
  const filingReviews = client ? periodReviews.filter(row => row.client_id === client.id) : periodReviews;
  const periodPlans = register.pending_work.filter(row => !month || row.work_month === month);
  const plans = client ? periodPlans.filter(row => row.client_id === client.id) : periodPlans;
  const reviewPlan = (plan: Register['pending_work'][number]) => {
    if (pending.current) return;
    setError('');
    setProposal({ ...plan, revision: register.revision });
  };
  for (const plan of plans) {
    actions[plan.action] = { label: workReviewLabel(plan), open: () => reviewPlan(plan) };
  }
  for (const row of reviews) {
    actions[row.action] = { label: 'Review document', open: () => reviewFile(row) };
  }
  actions.review_document = { label: 'Review document', open: data => {
    const file = fileDraft(data, client ? 'accounting:' + client.id : 'accounting');
    if (file) reviewFile(file);
    else if (client) select(client.id, 'Files');
    else showTool('Documents');
  } };
  if (live) actions.review_work = { label: 'Review proposed work', open: data => {
    if (pending.current) return;
    const draft = workProposal(data, register, client);
    if (!draft) { setError('Request a new work proposal for this client.'); return; }
    setError('');
    setProposal(draft);
  } };
  actions.review_client = { label: 'Review client', open: data => {
    const seed = reviewSeed(data, register, client);
    if (!seed) { setError('This draft is out of date. Refresh and request a new draft.'); return; }
    openReview(seed);
  } };
  for (const { id, name } of clients) {
    actions['documents:' + id] = { label: 'View files for ' + name, open: () => select(id, 'Files') };
    actions['work:' + id] = { label: 'View work for ' + name, open: () => select(id, 'Work') };
  }
  const workspace: ChatWorkspace = {
    scope, month,
    attachmentAction: id => ({ label: reviews.some(row => row.reference_id === id) ? 'Review document' : 'File options',
      open: () => reviewFile({ reference_id: id, source_scope: scope }) }),
    revision: register.revision,
    empty: clients.length ? 'No messages yet.' : 'Add a client to keep their files, tasks and conversations together.',
    itemLabel: id => {
      const item = items.find(i => i.id === id);
      return item && [names.get(item.client_id), item.work_month, item.title, item.status].filter(Boolean).join(' · ');
    },
    openItem: id => setCitationId(id),
    actions,
  };
  const selected = typeof currentEditor === 'object' ? clients.find(c => c.id === currentEditor.client_id)
    : client || (currentEditor === 'Document' ? clients.find(c => c.id === requirementClient) : undefined);
  const invalid = (params.has('client') && !client) || (month && !/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(month)) || (itemId && !target);
  if (invalid) return <div className="ca-loading" role="alert">This client, period or item is unavailable.
    <button onClick={() => select(0, 'Chat', '')}>Return to General</button></div>;
  const summaries = new Map<number, Item[]>();
  for (const item of periodItems.filter(active).sort(byDeadline)) {
    const group = summaries.get(item.client_id) || [];
    group.push(item); summaries.set(item.client_id, group);
  }
  return <div className="product-surface science-product-theme ca ca-live" data-list={!filesOpen && isList && !!clients.length} data-empty={!clients.length || filesOpen}>
    <a href="#ca-main" className="ca-skip">{filesOpen ? 'Skip to files' : 'Skip to conversation'}</a>
    {!filesOpen && !!clients.length && <ConversationDirectory list={list} query={query} setQuery={setQuery} id={tool ? undefined : client?.id || 0}
      add={() => create('client')} select={id => select(id)}
      people={clients.filter(c => (c.name + ' ' + c.email).toLowerCase().includes(query.toLowerCase().trim())).map(c => {
        const work = summaries.get(c.id) || [];
        const filing = periodReviews.find(row => row.client_id === c.id);
        const plan = periodPlans.find(row => row.client_id === c.id);
        return { ...c, needs: !!filing || !!plan || work.some(needsReview),
          preview: filing ? 'Review document · ' + filing.name : plan ? workReviewLabel(plan) + ' · ' + plan.rows[0].title
            : work.length ? work.length + ' open · ' + work[0].title : 'No open work' };
      })}/>}
    <main ref={main} id="ca-main" tabIndex={-1} aria-label={client?.name || page || 'General'}>
      {filesOpen ? <header className="library-nav">
        <button onClick={() => select(returnClient?.id || 0, 'Chat', location.state?.returnMonth ?? month)}>
          <ArrowLeft size={18} aria-hidden="true"/>Back to chat
        </button>
        {periodPicker}
      </header> : <header className="conversation-head">
        {!!clients.length && <button className="threads-back" aria-label="Conversations" onClick={() => setParams({ list: '1', ...(month ? { month } : {}) })}><ArrowLeft size={18}/></button>}
        {client ? <span className="initials">{initials(client)}</span> : <SapiensPresence size={40} tone="orange"/>}
        <div><h2>{client?.name || tool || firm.name}</h2>
          {!!clients.length && <small>{client ? firm.name : tool ? firm.name : 'General · All clients'}</small>}</div>
        {!clients.length && !tool && <button className="ca-primary" disabled={busy} onClick={() => create('client')}>Add client</button>}
        {tool && <button onClick={() => select(0)}>General</button>}
        {periodPicker}
        <Popover.Root>
          <Popover.Trigger className="firm-trigger" aria-label="Firm tools" title="Firm tools">
            <Ellipsis aria-hidden="true"/>
          </Popover.Trigger>
          <Popover.Content className="firm-menu" align="end" sideOffset={4} collisionPadding={10} aria-label="Firm tools">
            <SapienActivityActions sapien={firm} controller={activity} compact primaryOnly hidePausedHelp />
            {pages.filter(view => view !== 'Documents').map(view => <Popover.Close key={view} onClick={() => showTool(view)}>{view}</Popover.Close>)}
            <Popover.Close disabled={busy} onClick={() => { refreshActivity(); void update(); }}>Refresh</Popover.Close>
            <Link to="/integrations">Integrations</Link>
            <Link to="/products">Products</Link>
          </Popover.Content>
        </Popover.Root>
      </header>}
      {client && !filesOpen && <nav className="case-nav" aria-label="Client views">
        {(Object.keys(tabs) as Tab[]).map(t =>
          <button key={t} aria-current={tab === t ? 'page' : undefined}
            onClick={() => select(client.id, t)}>{t}</button>)}</nav>}
      {error && !currentEditor && !review && !proposal && !upload && !memberEditor && <p role="alert">Register may be out of date. {error}</p>}
      <div className="ca-workspace" data-split={besideChat}>
        {(chat || besideChat) && <div className="ca-chat-layout">
          {draftConflict && <p role="alert">Existing draft kept. Finish or clear it before adding a new message.</p>}
          {(showUpdates || !!clients.length || !!filingReviews.length) && <WorkOverview key={workspace.scope + '/' + month} client={client?.name} clients={names}
            updates={showUpdates && (collapse => <AccountingUpdates firm={firm.id} clientId={client?.id} month={month}
              clients={names} items={items} replyPending={!!draft}
              openItem={item => { collapse(); openItem(item); }}
              select={(id, tab) => { collapse(); select(id, tab); }}
              reply={message => {
                setDraftConflict(false);
                setDraft(message);
                collapse();
              }}/>)}
            period={month} today={today} busy={busy} reviews={filingReviews} reviewFile={reviewFile} refresh={() => void update()}
            uploadFile={canUpload ? reviewFile : undefined}
            plans={plans} reviewPlan={reviewPlan}
            items={[...scoped].sort((a, b) => priority(a) - priority(b) || byDeadline(a, b) || a.id - b.id)}
            openItem={openItem} followUp={client && live && !draft ? () => ask(true) : undefined}
            showFiles={() => select(client?.id || 0, 'Files')}
            showPeople={() => client ? select(client.id, 'Details') : showTool('Team')}
            createTask={() => create('Task')}/>}
          {live ? <div className="workspace-shell personal-chat live-chat">
            <div className="workspace-chat-area"><ChatWindow key={workspace.scope + "/" + month} workspace={workspace} personalChat draftSuggestion={draft}
              onDraftConflict={() => { setDraft(null); setDraftConflict(true); }} onDraftSuggestionApplied={() => setDraft(null)} /></div>
          </div> : <p>Live client conversations are unavailable during simulation.</p>}
        </div>}
        {!chat && (tool === 'Team' ? <Team register={register} edit={editor => { setError(''); setMemberEditor(editor); }}
        openClient={c => openReview({ client: c })} openItem={item => create(item)}/> :
      tool === 'Services' ? <section className="case-pane ca-team">
        {(Object.keys(serviceNames) as Service[]).map(code => {
          const linked = clients.filter(c => c.services.includes(code));
          return <details key={code} open><summary>{serviceNames[code]} · {linked.length}</summary>
            {linked.map(c => <button key={c.id} onClick={() => select(c.id, 'Details')}>{c.name}</button>)}
            {!linked.length && <p>Choose this service in a client's details.</p>}
          </details>;
        })}
      </section> : tool === 'Settings' ? <section className="case-pane">
        <h2>{firm.name}</h2>
        <div className="ca-toolbar">Appearance <ThemeToggle/></div>
        <SapienActivityActions sapien={firm} controller={activity} compact/>
        {live && <WeeklyReviewSettings review={register.weekly_review} busy={busy} save={change => void update(change)}/>}
      </section> : page === 'Previous firm chats' && !client ? <Archive key={firm.id} firm={firm.id}/> :
        filesOpen ? <ClientFiles key={scope} firm={firm.id} clientId={client?.id} clients={names}
          entries={clientItems.filter(i => i.kind === 'Document')} reviews={client ? reviews : register.pending_uploads}
          month={month} staff={staff} busy={busy} live={live} canUpload={canUpload} reviewing={!!upload}
          review={reviewFile} open={create} add={id => create('Document', id)} refresh={() => void update()}
          askFile={canUpload ? askFile : undefined} sapienName={firm.name} ask={live && !draft ? ask : undefined}/> :
        <div className="case-pane" role="region" aria-label={client ? tab : page} key={workspace.scope + tab + page + month}>
          {client && tab === 'Details' && <section className="client-defaults">
            <div className="ca-toolbar"><h2>Client details</h2>
              <button disabled={busy} onClick={() => openReview({ client })}><Pencil size={16} aria-hidden="true"/>Edit details</button></div>
            <dl>{[
              ['Services', client.services.map(code => serviceNames[code]).join(', ')],
              ['Contact', client.contact_person], ['Email', client.email], ['Phone', client.phone],
              ['Assigned to', client.member_id ? staff.get(client.member_id) : client.assigned_to && client.assigned_to + ' (unlinked)'],
              ...profileFields.filter(([key]) => client.metadata?.[key]).map(([key, label]) => [label, client.metadata[key]]),
              ['Accounts', client.bank_accounts.map(a => a.bank + ' ••' + a.last4).join(', ')],
            ].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value || 'Not provided'}</dd></div>)}</dl>
          </section>}
          <div className="ca-toolbar">
            {page !== 'Approvals' && <button className="ca-primary" onClick={() => create(directory || !clients.length ? 'client' : kind)}>
              <Plus size={16}/>{directory || !clients.length ? 'Add client' : captions[kind]}</button>}
            {live && !!visible.length && !directory && <button disabled={!!draft} onClick={() => ask(false)}>Ask Sapien for a summary</button>}
          </div>
        {allWork && <div className="ca-filters">
          <label>Client<select value={filterClient} onChange={e => setFilterClient(e.target.value)}>
            <option value="">All clients</option>
            {clients.map(c => <option value={c.id} key={c.id}>{c.name}</option>)}
          </select></label>
          <label>Assigned to<select value={filterMember} onChange={e => setFilterMember(e.target.value)}>
            <option value="">Everyone</option><option value="null">Unassigned</option>
            {team.map(m => <option value={m.id} key={m.id}>{memberLabel(m)}</option>)}
          </select></label>
          <label>Due by<input type="date" value={dueBy} onChange={e => setDueBy(e.target.value)}/></label>
          <button onClick={clearFilters}>Clear filters</button>
        </div>}
        <section className="ca-register" aria-label="Register">
          <div className="ca-toolbar">
            <h2>{directory ? 'Client register' : page === 'Today' ? 'Work by deadline' : client ? 'Recent activity' : 'Entries'}</h2>
            {(!!search || (directory ? clients : rows).length > 0) && <label><Search size={16} aria-hidden="true" /><input type="search" aria-label="Search register" placeholder="Search…" value={search} onChange={e => setSearch(e.target.value)} /></label>}
            {!directory && (!!status || rows.length > 0) && <select aria-label="Filter by status" value={status} onChange={e => setStatus(e.target.value)}>
              <option value="">All statuses</option>
              {Array.from(new Set([...rows.map(item => item.status), status])).filter(Boolean).map(s => <option key={s}>{s}</option>)}
            </select>}
          </div>
          {directory ? people.map(c => {
            const pendingItems = summaries.get(c.id) || [];
            return <button key={c.id} className="ca-row" onClick={() => select(c.id)}>
              <span>{c.name}<small>{[c.email, c.member_id ? staff.get(c.member_id) : c.assigned_to].filter(Boolean).join(' · ')}</small></span><span>{pendingItems.length} open</span>
              <span>{pendingItems[0]?.due && 'Due ' + dateLabel(pendingItems[0].due)}</span><ChevronRight size={16} /></button>;
          }) : visible.map(item => <button key={item.id} className="ca-row" onClick={() => create(item)}>
            <span>{item.title}<small>{!client && names.get(item.client_id) + ' · '}{item.receipts?.[0]?.category || item.kind} · {item.work_month || 'Unassigned'}</small>
              {item.member_id && <small>Assigned to {staff.get(item.member_id)}</small>}
              {item.receipts?.[0] && !item.receipts[0].rejected && <small>{item.receipts[0].status === 'unavailable' ? 'Original unavailable' :
                [item.receipts[0].name, item.receipts[0].status === 'partial' && 'Partial read'].filter(Boolean).join(' · ')}</small>}
            </span>
            <span className="ca-status" data-state={item.status}>{item.status === 'Open' && item.submissions?.[0]?.feedback
              ? item.submissions[0].revision_pending ? 'Revision queued' : 'Changes requested'
              : item.status}{item.document_review_open && ' · Needs review'}</span>
            <span data-warn={!!item.due && item.due < today && active(item)}>
              {item.due ? (item.due < today && active(item) ? 'Overdue · ' : 'Due ') + dateLabel(item.due) : dateLabel(item.created_at)}
            </span><ChevronRight size={16} /></button>)}
          {!(directory ? people : visible).length && <div className="ca-empty">
            {allWork && (search || status || filterClient || filterMember || dueBy) ? <p>No matching work.</p>
              : search || status ? <button onClick={clearFilters}>No matches · Clear filters</button>
              : directory || !clients.length ? 'No clients yet.'
              : page === 'Approvals' ? 'No submissions awaiting review.'
              : <><p>{page === 'Today' ? 'No open work.' : 'No entries yet.'}</p>
                {kind === 'Task' && <button onClick={() => create('Document')}>Track document</button>}</>}
          </div>}
        </section>
        </div>)}
      </div>
    </main>
    {review && <ClientReview key={review.client ? review.client.id + ':' + review.client.version : 'new'} seed={review} clients={clients} team={team} add={addMember}
      refresh={refreshRequired ? () => void update() : undefined}
      busy={busy} error={memberEditor ? '' : error} save={change => void update(change)}
      close={() => { setReview(undefined); setError(''); }}
      choose={existing => openReview({ client: existing })}/>}
    {proposal && <WorkReview proposal={proposal} proposer={firm.name} register={register} busy={busy} error={error}
      close={() => { setProposal(undefined); setError(''); }} save={change => void update(change)}/>}
    {upload && <FileReview draft={upload} register={register} error={error} busy={busy}
      close={() => { setUpload(undefined); setError(''); }} save={update}
      refresh={refreshRequired ? () => void update() : undefined}/>}
    {citation && <AccountingDialog title={citation.title} busy={false} close={() => setCitationId(undefined)}>
      <p>{[names.get(citation.client_id), citation.work_month && dateLabel(citation.work_month),
        citation.kind, citation.status].filter(Boolean).join(' · ')}</p>
      {citation.details && <p className="ca-details">{citation.details}</p>}
      {citation.submissions?.[0] && <p>Latest submission · {citation.submissions[0].summary}</p>}
      <footer><button onClick={() => setCitationId(undefined)}>Back to chat</button>
        <button className="ca-primary" onClick={() => { setCitationId(undefined); openItem(citation); }}>
          {citation.kind === 'Task' ? 'Manage task' : 'Open record'}</button></footer>
    </AccountingDialog>}
    {currentEditor && <EntryDialog key={typeof currentEditor === 'object' ? currentEditor.id + currentEditor.updated_at : currentEditor}
      openLatest={conflict ? discardDraft : undefined}
      sapien={firm.name} refresh={() => void update()} add={addMember} editor={currentEditor} client={selected} month={month} register={register}
      reviewFile={file => { closeRecord(); reviewFile(file); }}
      close={() => closeRecord()}
      save={change => void update(change)} busy={busy} error={memberEditor ? '' : error}/>}
    {memberEditor && <MemberDialog editor={memberEditor} register={register} busy={busy} error={error}
      close={() => { setMemberEditor(undefined); setError(''); }} save={change => void update(change)}/>}
  </div>;
}
