import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { ArrowLeft, ArrowUpRight, BookOpenCheck, CalendarDays, CheckCheck, ChevronRight, ClipboardList, Files, MessageCircle, Plus, RefreshCw, Search, Users, X } from 'lucide-react';
import { ChatWindow } from '../../app/components/workspace/ChatWindow';
import { useSapiensStore } from '../../app/core/state/sapiensStore';
import { EntryDialog, type Editor } from './EntryDialog';
import { briefing, byDeadline, dateLabel, loadRegister, todayKey, type Change, type Item, type Kind, type Register } from './register';
import '../../styles/science-product-theme.css';
import '../../styles/workspace-refresh.css';
import './accounting.css';

const pages = { Today: CalendarDays, Clients: Users, Tasks: ClipboardList, Documents: Files, Approvals: CheckCheck };
type Page = keyof typeof pages;
const tabs = { Overview: 'Task', Documents: 'Document', Records: 'Record', Compliance: 'Compliance', Communications: 'Communication', Observations: 'Observation' } as const;
type Tab = keyof typeof tabs;
const captions: Record<Kind, string> = {
  Document: 'Track document', Task: 'New task', Compliance: 'Add deadline',
  Record: 'Add record', Communication: 'Log communication', Observation: 'Save observation',
};

export default function AccountingPage() {
  const firm = useSapiensStore(state => state.currentSapiens);
  return firm ? <FirmWorkspace key={firm.id} firm={firm} /> : null;
}

function FirmWorkspace({ firm }: { firm: { id: string; name: string } }) {
  const [params, setParams] = useSearchParams();
  const [register, setRegister] = useState<Register>();
  const [editor, setEditor] = useState<Editor>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [chat, setChat] = useState(false);
  const [draftConflict, setDraftConflict] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  const pending = useRef<AbortController | null>(null);
  const page = (Object.keys(pages) as Page[]).find(key => key === params.get('view')) || 'Today';
  const tab = (Object.keys(tabs) as Tab[]).find(key => key === params.get('tab')) || 'Overview';
  const client = register?.clients.find(c => c.id === Number(params.get('client')));
  const today = todayKey();
  useEffect(() => { setDraft(null); setChat(false); setDraftConflict(false); }, [client?.id]);

  function go(view: Page, id?: number, section: Tab = 'Overview') {
    setParams(id ? { view, client: String(id), tab: section } : { view });
  }
  useEffect(() => { setSearch(''); setStatus(''); }, [params]);

  async function update(change?: Change) {
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true); setError('');
    try {
      const result = await loadRegister(firm.id, controller.signal, change);
      if (controller.signal.aborted) return;
      setRegister(result);
      setEditor(undefined);
      if (change?.action === 'client') go('Clients', result.clients.find(c => c.name === change.name)?.id);
      if (change?.action === 'item' && (change.id !== client?.id || (tab !== 'Overview' && tabs[tab] !== change.kind))) {
        go('Clients', change.id);
      } else if (change) { setSearch(''); setStatus(''); }
    } catch (caught) {
      if (!controller.signal.aborted) setError(caught instanceof Error && caught.name === 'Error'
        ? caught.message : 'Could not confirm the update. Refresh the register before trying again.');
    } finally {
      if (!controller.signal.aborted) { pending.current = null; setBusy(false); }
    }
  }
  useEffect(() => {
    void update();
    return () => { pending.current?.abort(); pending.current = null; };
  }, [firm.id]);

  if (!register) return <div className="product-surface science-product-theme ca-loading">
    {error ? <p role="alert">{error} <button onClick={() => void update()}>Reload</button></p> : <p role="status">Opening your firm…</p>}
  </div>;

  const { clients, items, stages } = register;
  const names = new Map(clients.map(c => [c.id, c.name]));
  const active = (item: Item) => item.status !== stages[item.kind][stages[item.kind].length - 1];
  const scoped = client ? items.filter(item => item.client_id === client.id) : items;
  const open = scoped.filter(active).sort(byDeadline);
  const approvals = items.filter(item => item.status === 'In review');
  const missing = scoped.filter(item => item.status === 'Missing');
  const overdue = open.filter(item => item.due && item.due < today);
  const directory = !client && page === 'Clients';
  const kind = client ? tabs[tab] : page === 'Documents' ? 'Document' : 'Task';
  const rows = client ? tab === 'Overview' ? scoped : scoped.filter(item => item.kind === kind)
    : page === 'Today' ? open : page === 'Approvals' ? approvals
    : page === 'Documents' ? items.filter(item => item.kind === 'Document')
    : items.filter(item => item.kind === 'Task' || item.kind === 'Compliance');
  const match = (text: string) => text.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase());
  const visible = rows.filter(item => (!status || status === item.status) && match([names.get(item.client_id), item.title, item.details, item.kind].join(' ')));
  const people = clients.filter(c => match(c.name + ' ' + c.email));
  const create = (value: Editor) => { if (pending.current) return; setError(''); setEditor(value); };
  const ask = (followUp: boolean) => {
    setDraftConflict(false);
    setDraft(briefing(client, followUp ? missing : client || directory ? open : visible, followUp, names));
    setChat(true);
  };
  const selected = typeof editor === 'object' ? clients.find(c => c.id === editor.client_id) : client;
  return <div className="product-surface science-product-theme ca">
    <a href="#ca-main" className="ca-skip">Skip to work</a>
    <aside className="ca-rail">
      <div className="ca-brand"><BookOpenCheck aria-hidden="true" /><span>Accounting &amp; CA<small>{firm.name}</small></span></div>
      <nav aria-label="Accounting">
        {(Object.keys(pages) as Page[]).map(key => {
          const Icon = pages[key];
          return <button key={key} aria-current={page === key ? 'page' : undefined} onClick={() => go(key)}>
            <Icon size={18} aria-hidden="true" />{key}{key === 'Approvals' && approvals.length > 0 && <b>{approvals.length}</b>}
          </button>;
        })}
        <button aria-expanded={chat} onClick={() => setChat(!chat)}><MessageCircle size={18} aria-hidden="true" />Sapien</button>
      </nav>
      <Link to="/integrations">Integrations <ArrowUpRight size={16} aria-hidden="true" /></Link>
    </aside>
    <main id="ca-main" tabIndex={-1}>
      <div className="ca-top">
        <Link className="underline underline-offset-4" to="/accounting/demo">Try sample firm</Link>
        {client ? <button onClick={() => go('Clients')}><ArrowLeft size={16} />Clients</button> : <time dateTime={today}>{dateLabel(today)}</time>}
        <button aria-label="Refresh register" disabled={busy} onClick={() => void update()}><RefreshCw size={16} /></button>
        <button onClick={() => client && !chat ? ask(false) : setChat(!chat)} aria-expanded={chat}><MessageCircle size={17} />{chat ? 'Close chat' : 'Ask Sapien'}</button>
      </div>
      <header className="ca-title"><div><h1>{client?.name || page}</h1>
        <p>{client ? client.email || 'Client workspace' : page === 'Today' ? firm.name : page === 'Approvals' ? 'Review each submission before signing off.'
          : page === 'Documents' ? 'Track requests and receipt across clients.' : page === 'Tasks' ? 'Assignments and compliance deadlines.' : 'Client files and outstanding work.'}</p></div>
        {clients.length > 0 && page !== 'Approvals' && <button className="ca-primary" onClick={() => create(directory ? 'client' : kind)}>
          <Plus size={18} />{directory ? 'Add client' : captions[kind]}</button>}
      </header>
      {!editor && error && <p role="alert">{error}</p>}
      {!clients.length ? <section className="ca-start">
        <BookOpenCheck size={42} strokeWidth={1.4} aria-hidden="true" />
        <h2>Start your client register</h2><p>Add a client, then list the documents you need and when they’re due.</p>
        <button className="ca-primary" onClick={() => create('client')}><Plus size={18} />Add first client</button>
      </section> : <>
        {client && <nav className="ca-tabs" aria-label="Client sections">
          {(Object.keys(tabs) as Tab[]).map(key => <button key={key} aria-current={tab === key ? 'page' : undefined}
            onClick={() => go('Clients', client.id, key)}>{key}</button>)}
        </nav>}
        {(page === 'Today' || client && tab === 'Overview') && <div className="ca-summary">
          <div><strong>{open.length}</strong>Open items</div><div data-warn={!!overdue.length}><strong>{overdue.length}</strong>Overdue</div>
          <div><strong>{missing.length}</strong>Missing documents</div>
        </div>}
        {client && missing.length > 0 && <button disabled={!!draft} className="ca-follow" onClick={() => ask(true)}>Draft document follow-up <ArrowUpRight size={16} /></button>}
        <section className="ca-register" aria-label="Register">
          <div className="ca-toolbar">
            <h2>{directory ? 'Client register' : page === 'Today' ? 'Work by deadline' : client && tab === 'Overview' ? 'Recent activity' : 'Entries'}</h2>
            <label><Search size={16} aria-hidden="true" /><input type="search" aria-label="Search register" placeholder="Search…" value={search} onChange={e => setSearch(e.target.value)} /></label>
            {!directory && <select aria-label="Filter by status" value={status} onChange={e => setStatus(e.target.value)}>
              <option value="">All statuses</option>
              {Array.from(new Set([...rows.map(item => item.status), status])).filter(Boolean).map(s => <option key={s}>{s}</option>)}
            </select>}
          </div>
          {directory ? people.map(c => {
            const pendingItems = items.filter(item => item.client_id === c.id && active(item)).sort(byDeadline);
            return <button key={c.id} className="ca-row" onClick={() => go('Clients', c.id)}>
              <span>{c.name}<small>{c.email}</small></span><span>{pendingItems.length} open</span>
              <span>{pendingItems[0]?.due && 'Due ' + dateLabel(pendingItems[0].due)}</span><ChevronRight size={16} /></button>;
          }) : visible.map(item => <button key={item.id} className="ca-row" onClick={() => create(item)}>
            <span>{item.title}<small>{!client && names.get(item.client_id) + ' · '}{item.kind}</small></span>
            <span className="ca-status" data-state={item.status}>{item.status}</span>
            <span data-warn={!!item.due && item.due < today && active(item)}>
              {item.due ? (item.due < today && active(item) ? 'Overdue · ' : 'Due ') + dateLabel(item.due) : dateLabel(item.created_at)}
            </span><ChevronRight size={16} /></button>)}
          {!(directory ? people : visible).length && <div className="ca-empty">
            {search || status ? <button onClick={() => { setSearch(''); setStatus(''); }}>No matches · Clear filters</button>
              : page === 'Approvals' ? 'No submissions awaiting review.'
              : <><p>{page === 'Today' ? 'No open work.' : 'No entries yet.'}</p>
                <button onClick={() => create(kind)}>{captions[kind]}</button>
                {kind === 'Task' && <button onClick={() => create('Document')}>Track document</button>}</>}
          </div>}
        </section>
      </>}
    </main>
    {chat && <aside className="ca-chat workspace-shell product-surface personal-chat" aria-label="Sapien conversation">
      <header><h2>{client?.name || firm.name}</h2><button aria-label="Close chat" onClick={() => { setChat(false); setDraft(null); }}><X size={18} /></button></header>
      <p>One chat for the firm. Check client names and details before sending.</p>
      <button disabled={!!draft} onClick={() => ask(false)}>{client || directory ? 'Summarise open work' : 'Summarise this list'} <ArrowUpRight size={15} /></button>
      {draftConflict && <p role="alert">Existing draft kept. Finish or clear it before adding register details.</p>}
      <div className="workspace-chat-area"><ChatWindow personalChat draftSuggestion={draft}
        onDraftConflict={() => { setDraft(null); setDraftConflict(true); }}
        onDraftSuggestionApplied={() => setDraft(null)} /></div>
    </aside>}
    {editor && <EntryDialog editor={editor} client={selected} register={register} close={() => { setEditor(undefined); setError(''); }}
      save={change => void update(change)} busy={busy} error={error} />}
  </div>;
}

