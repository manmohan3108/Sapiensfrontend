import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import { ArrowLeft, ArrowUp, ChevronRight, Ellipsis, FolderOpen, ListChecks, MessageCircle, Pin, Plus, Search, UserRound, X } from 'lucide-react';
import { ThemeToggle } from '../../app/components/ThemeToggle';
import { SapiensPresence } from '../../app/components/customer/SapiensPresence';
import { accounting } from './manifest';
import { ClientFile, type Tab } from './ClientFile';
import { attention, canDraftRequest, nextAction, summaryIssue, rollForward, format, monthly, next, sampleFirm, status, target, type Client, type FileCase, type Firm, type Message } from './sample';
import { ask } from './sampleChat';
import '../../styles/science-product-theme.css';
import './accounting.css';
import './sample.css';

const storage = 'sapiens:accounting:sample:1';
function restore(): Firm {
  try {
    const saved = sessionStorage.getItem(storage);
    if (saved) {
      const firm: Firm = JSON.parse(saved);
      for (const file of firm.cases) {
        const client = firm.clients.find(c => c.id === file.client)!;
        file.profile ??= { ...client, owner: file.owner || client.owner, service: file.service || client.service };
        if (file.review === 'Changes requested') file.returnedOutput ??= file.output;
        file.service ??= client.service;
        file.owner ??= client.owner;
      }
      return firm;
    }
  } catch { /* Private browsing may restrict storage. */ }
  return sampleFirm();
}

function ClientForm({ save, close, client }: { client?: Client; save: (client: Omit<Client,'id'>) => boolean; close: () => void }) {
  const [error, setError] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const read = (key: string) => String(data.get(key) || '').trim();
    if (!read('name') || !read('contact')) { setError('Enter a business and contact name.'); return; }
    if (!save({ name: read('name'), contact: read('contact'), email: read('email'), service: read('service'), owner: read('owner') })) {
      setError('A client with this name already exists.');
    }
  }
  return <dialog ref={dialog} className="ca-dialog" aria-labelledby="new-client" onCancel={close}>
    <header><h2 id="new-client">{client ? 'Edit client' : 'Add a sample client'}</h2><button aria-label="Close" onClick={close}><X size={18} /></button></header>
    <p>{client ? 'Services change next period. Contact and owner changes apply to the latest open file. Earlier and reviewed files retain their original details.' : 'Use fictional details. The service sets up monthly tasks and document requests.'}</p>
    <form onSubmit={submit} autoComplete="off">
      <label>Business name<input required name="name" defaultValue={client?.name} maxLength={80} placeholder="e.g. Sunrise Traders" /></label>
      <label>Contact person<input required name="contact" defaultValue={client?.contact} maxLength={50} /></label>
      <label>Email (optional)<input type="email" name="email" defaultValue={client?.email} placeholder="contact@example.com" /></label>
      <label>Monthly service<select name="service" defaultValue={client?.service}><option>Bookkeeping + GST</option><option>GST</option><option>Bookkeeping</option></select></label>
      <label>Assigned to<select name="owner" defaultValue={client?.owner}><option>Priya</option><option>Arjun</option><option>Partner</option></select></label>
      {error && <p role="alert">{error}</p>}
      <footer><button type="button" onClick={close}>Cancel</button><button className="ca-primary">{client ? 'Save client' : 'Create checklist'}</button></footer>
    </form>
  </dialog>;
}

export default function SamplePractice() {
  const [firm, setFirm] = useState(restore);
  const [params, navigate] = useSearchParams();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Client>();
  const [query, setQuery] = useState('');

  const [notice, setNotice] = useState('');
  const [temporary, setTemporary] = useState(false);
  const main = useRef<HTMLElement>(null);
  const list = useRef<HTMLButtonElement>(null);
  const feed = useRef<HTMLDivElement>(null);
  const settings = useRef<HTMLDetailsElement>(null);
  const months = Array.from(new Set(firm.cases.map(f => f.month))).sort();
  const latest = months[months.length - 1];
  const client = firm.clients.find(c => c.id === Number(params.get('client')));
  const id = client?.id || 0;
  const available = months.filter(m => !client || firm.cases.some(f => f.client === id && f.month === m));
  const month = available.find(m => m === params.get('month')) || latest;
  const current = firm.cases.find(f => f.client === id && f.month === month);
  const panel = client ? (['Details','Checklist','Documents','Communication','History'] as const).find(p => p === params.get('tab')) : undefined;
  const directory = params.has('list');
  const messages = firm.messages || [];
  const history = messages.filter(m => m.thread === id);
  const draftKey = month + ':' + id;
  const draft = firm.drafts?.[draftKey] || '';
  const open = firm.cases.filter(f => f.month <= month && f.review !== 'Completed' && (!id || f.client === id));
  const priorities = firm.cases.filter(f => f.month <= month).filter(f => attention(f, firm.today)).sort((a,b) =>
    nextAction(b, firm.today).score - nextAction(a, firm.today).score);
  const urgent = id ? priorities.filter(f => f.client === id) : priorities;
  const focus = priorities;
  const [showBriefing, setShowBriefing] = useState(true);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    try { sessionStorage.setItem(storage, JSON.stringify(firm)); }
    catch { setTemporary(true); }
  }, [firm]);
  useEffect(() => {
    setExpanded(false); setShowBriefing(true);
    if (settings.current) settings.current.open = false;
    if (directory) list.current?.focus();
    else main.current?.focus({ preventScroll: true });
    if (main.current) main.current.scrollTop = 0;
  }, [params, directory]);
  useEffect(() => {
    const stream = feed.current;
    if (!stream) return;
    stream.scrollTop = stream.scrollHeight;
    if (!showBriefing) stream.querySelector('.chat-width > div:last-of-type')?.scrollIntoView({ block: 'nearest' });
  }, [id, month, panel, history.length, directory, showBriefing]);
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(''), 3000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  function go(thread: number, period = month, view?: Tab | 'Details', doc?: number) {
    navigate({ month: period, ...(thread ? { client: String(thread) } : {}),
      ...(view ? { tab: view } : {}), ...(doc === undefined ? {} : { doc: String(doc) }) });
  }
  function update(patch: Partial<FileCase>, event: string) {
    if (!current) return;
    const activity: Message = { thread: id, day: firm.today, month, text: event, activity: true };
    setFirm({ ...firm, messages: event ? [...messages, activity] : messages,
      cases: firm.cases.map(file => file === current
        ? { ...file, ...patch, history: event ? [event, ...file.history] : file.history } : file) });
    if (event) setNotice(event);
  }
  function add(data: Omit<Client,'id'>) {
    if (firm.clients.some(c => c.id !== editing?.id && c.name.toLowerCase() === data.name.toLowerCase())) return false;
    if (editing) {
      setFirm({ ...firm, clients: firm.clients.map(c => c.id === editing.id ? { ...data, id: c.id } : c),
        cases: firm.cases.map(f => f.client === editing.id && f.month === latest && ['Open', 'Changes requested'].includes(f.review)
          ? { ...f, profile: { ...data, id: editing.id, service: f.service || data.service }, owner: data.owner, history: ['Client profile updated · ' + data.owner, ...f.history] } : f) });
      setEditing(undefined);
      return true;
    }
    const client = { ...data, id: firm.clients.length + 1 };
    setFirm({ ...firm, clients: [...firm.clients, client],
      cases: [...firm.cases, ...months.filter(m => m >= month).map(m => monthly(client, m))] });
    setAdding(false);
    setQuery(''); go(client.id);
    return true;
  }
  function startMonth() {
    const period = next(latest);
    setFirm({ ...firm, today: [firm.today, next(period) + '-01'].sort()[1],
      cases: [...firm.cases, ...firm.clients.map(c => rollForward(c, period, firm.cases.find(f => f.month === latest && f.client === c.id)))] });
    go(id, period);
  }
  function reset() {
    if (!window.confirm('Reset this sample firm? Your changes in this tab will be lost.')) return;
    setQuery(''); setFirm(sampleFirm());
    go(0, '2026-11');
  }

  function send(value: string, shortcut = false) {
    if (!value.trim()) return;
    setShowBriefing(false);
    const result = ask(firm, id, month, value);
    setFirm(shortcut ? result : { ...result, drafts: { ...firm.drafts, [draftKey]: '' } });
  }
  const people = firm.clients.filter(c => (c.name + ' ' + c.contact).toLowerCase().includes(query.trim().toLowerCase()));
  function suggestions() {
    const askAbout = (question: string) => <button onClick={() => send(question, true)}>{question}</button>;
    const visit = (label: string, tab: Tab) => <button onClick={() => go(id, month, tab)}>{label}</button>;
    if (!current) {
      const canDraft = open.some(f => f.month === month && canDraftRequest(f, firm.today));
      return <>
        <button onClick={() => setAdding(true)}>Add client</button>
        {!!open.length && askAbout(urgent.length ? 'What needs my attention?' : 'What’s pending?')}
        {canDraft ? askAbout('Draft follow-ups for all') : open.some(f => target(f) < firm.today) && askAbout('What’s overdue?')}
      </>;
    }
    const { review, docs, work } = current;
    if (review === 'Completed') return <>{visit('View delivered work', 'Checklist')}{visit('Activity history', 'History')}</>;
    if (review === 'Approved' || review === 'In review') return <>
      {visit(review === 'Approved' ? 'Confirm delivery' : 'Review work', 'Checklist')}
      {visit('Check evidence', 'Documents')}
    </>;
    const nextStep = nextAction(current, firm.today);
    const ready = work.every(job => job.done);
    const workLabel = ready ? (summaryIssue(current) ? 'Edit summary' : 'Review and submit') : 'Open checklist';
    return <>
      {current.draft?.trim() ? visit('Review draft', 'Communication') :
        canDraftRequest(current, firm.today) &&
        askAbout(docs.some(d => d.state === 'Requested') ? 'Draft follow-up' : 'Draft document request')}
      {nextStep.panel === 'Checklist' ? visit(workLabel, 'Checklist') :
        nextStep.panel === 'Communication' && !current.draft?.trim() ? visit('View follow-up', 'Communication') : visit('Review files', 'Documents')}
      {askAbout(nextStep.panel === 'Checklist' ? 'What’s next?' : 'Which files are pending?')}
    </>;
  }
  const page = panel === 'Communication' ? 'Documents' : panel === 'History' ? 'Checklist' : panel;
  return <div className="ca ca-demo product-surface science-product-theme" data-list={directory}>
    <a className="ca-skip" href="#sample-main">Skip to conversation</a>
    <header className="demo-bar">
      <Link to="/products"><ArrowLeft size={16} />Products</Link>
      <strong>Sharma &amp; Co.</strong><span>Sample firm</span>
      <ThemeToggle />
      <details ref={settings}>
        <summary aria-label="Sample settings"><Ellipsis /></summary>
        <div>
          <small>Demo date · {format(firm.today)}</small>
          <button onClick={() => {
            const tomorrow = new Date(firm.today + 'T00:00:00Z');
            tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
            setFirm({ ...firm, today: tomorrow.toISOString().slice(0, 10) });
          }}>Advance one day</button>
          <button onClick={startMonth}>Start {format(next(latest))}</button>
          <button onClick={reset}>Reset sample</button>
          <Link to={accounting.entryPath}>Open live workspace</Link>
        </div>
      </details>
    </header>
    <aside className="thread-list" aria-label="Conversations">
      <div className="thread-heading"><h1>Conversations</h1><button aria-label="Add client" title="Add client" onClick={() => setAdding(true)}><Plus size={21}/></button></div>
      <label className="thread-search"><Search size={17}/><input type="search" aria-label="Search clients" placeholder="Search clients…" value={query} onChange={e => setQuery(e.target.value)} /></label>
      <button className="thread" ref={list} aria-current={!id ? 'page' : undefined} onClick={() => go(0)}>
        <SapiensPresence size={40} tone="orange"/><span><b>General · Sapien</b><small>Across all clients</small></span><Pin size={15}/>
      </button>
      <div className="thread-scroll">
        {!!priorities.length && !query && <details className="attention" open>
          <summary>Needs your attention · {priorities.length}</summary>
          {priorities.slice(0,3).map(f => <button key={f.month + f.client} onClick={() => go(f.client, f.month)}>
            <span>{f.profile.name}<small>{status(f)} · {format(f.month)}</small></span><ChevronRight size={15}/></button>)}
          
        </details>}
        <h2>Clients · {people.length}</h2>
        {people.map(c => {
          const file = firm.cases.find(f => f.client === c.id && f.month === month);
          const last = [...messages].reverse().find(m => m.thread === c.id);
          const needs = firm.cases.some(f => f.client === c.id && f.month <= month && attention(f, firm.today));
          return <button key={c.id} className="thread" aria-current={c.id === id ? 'page' : undefined} onClick={() => go(c.id)}>
            <span className="initials" aria-hidden="true">{initials(c)}</span>
            <span><b>{c.name}</b><small>{firm.drafts?.[month + ':' + c.id] ? 'Draft · ' + firm.drafts?.[month + ':' + c.id] : last?.text || (file ? status(file) : 'Open latest period')}</small></span>
            {needs && <span className="signal" role="img" aria-label="Needs attention"/>}
          </button>;
        })}
        {!people.length && <p>No clients found.</p>}
      </div>
    </aside>
    <main id="sample-main" ref={main} tabIndex={-1} aria-label={client?.name || 'General Sapien'}>
      <header className="conversation-head">
        <button className="threads-back" aria-label="Conversations" onClick={() => navigate({ month, list: '1' })}><ArrowLeft size={19}/></button>
        {client ? <span className="initials">{initials(client)}</span> : <SapiensPresence size={42} tone="orange"/>}
        <div><h2>{client?.name || 'General · Sapien'}</h2><small>{client ? 'Private chat with Sapien' : 'Firm-wide conversation'}</small></div>
        <select aria-label="Work period" value={month} onChange={e => go(id, e.target.value, panel)}>
          {available.map(m => <option key={m} value={m}>{format(m)}</option>)}
        </select>
      </header>
      {client && <nav className="case-nav" aria-label="Client views">
        <button aria-current={!page ? 'page' : undefined} onClick={() => go(id)}><MessageCircle size={16}/>Chat</button>
        <button aria-current={page === 'Details' ? 'page' : undefined} onClick={() => go(id, month, 'Details')}><UserRound size={16}/>Details</button>
        <button aria-current={page === 'Documents' ? 'page' : undefined} onClick={() => go(id, month, 'Documents')}><FolderOpen size={16}/>Files</button>
        <button aria-current={page === 'Checklist' ? 'page' : undefined} onClick={() => go(id, month, 'Checklist')}><ListChecks size={16}/>Work</button>
      </nav>}
      {temporary && <p role="alert">Tab storage unavailable. Changes will be lost on refresh.</p>}
      <div role="status" className={notice ? 'demo-toast' : 'sr-only'}>{notice}</div>
      {panel && current && client ? <div className="case-pane" key={panel + month + id}>
        {panel === 'Details' ? <section className="ca-register demo-detail">
          <h2>Client details</h2>
          <dl>{[['Business', client.name], ['Contact', client.contact], ['Email', client.email || 'Not provided'],
            ['Monthly service', client.service], ['File owner', client.owner]].map(([label,value]) =>
              <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
          <button className="ca-primary" onClick={() => setEditing(client)}>Edit client</button>
          <h2>Monthly files</h2>
          {firm.cases.filter(f => f.client === id).reverse().map(f => <button className="file-link" key={f.month} onClick={() => go(id, f.month, 'Checklist')}>
            {format(f.month)} · {status(f)}<ChevronRight size={16}/></button>)}
        </section> : <ClientFile key={params.get('doc') || 'default'} client={current.profile} recipient={client}
          documentIndex={params.has('doc') ? Number(params.get('doc')) : undefined} today={firm.today} file={current} tab={panel}
          show={(tab, index) => go(id, month, tab, index)} update={update} />}
      </div> : <>
        <div ref={feed} className="chat-stream" role="log" aria-label="Conversation history" tabIndex={0}>
          <div className="chat-width">
            {history.map((m, i) => <div key={i}>
              {(!i || history[i-1].day !== m.day || history[i-1].month !== m.month) &&
                <p className="chat-day">{format(m.day)} · {format(m.month)} work</p>}
              {m.question && <p className="my-message">{m.question}</p>}
              <article className={m.activity ? 'thread-event' : 'sapien-message'}>
                {!m.activity && <strong>Sapien</strong>}<p>{m.text}</p>
                {m.links?.map(link => {
                  const { client: key, month: period, panel: view } = typeof link === 'number'
                    ? { client: link, month: m.month, panel: m.requests ? 'Communication' as const : undefined }
                    : link;
                  const label = view === 'Documents' ? 'Files' : view === 'Checklist' ? 'Work' : view === 'Communication' ? 'Correspondence' : 'Chat';
                  return <button className="chat-link" key={key + period} onClick={() => go(key, period, view)}>
                    {m.requests ? 'Review request' : label} · {firm.clients.find(c => c.id === key)?.name} · {format(period)}<ChevronRight size={15}/>
                  </button>;
                })}
              </article>
            </div>)}
            {history.length > 0 && <button className="brief-toggle" aria-expanded={showBriefing} onClick={() => setShowBriefing(!showBriefing)}>
              {showBriefing ? 'Hide briefing' : 'Show current briefing'} · {format(firm.today)}</button>}
            {(showBriefing || !history.length) && <article className="sapien-message briefing">
              <strong>Sapien · {format(month)}</strong>
              {current ? <>
                <p>{format(month)} · {current.service} · {status(current)}</p>
                <p>{nextAction(current, firm.today).text}</p>
                {urgent.filter(f => f !== current).map(f => <button className="chat-link" key={f.month} onClick={() => go(id,f.month)}>
                  {format(f.month)} · {status(f)}<ChevronRight size={15}/></button>)}
              </> : <>
                <p>{open.length ? 'You have ' + open.length + ' open files through ' + format(month) + '. ' +
                  (urgent.length ? 'Here’s where I’d start.' : 'Nothing urgent right now.') : 'All work through ' + format(month) + ' is complete.'}</p>
                {focus.slice(0, expanded ? undefined : 3).map(f => <button className="brief-row" key={f.client + f.month} onClick={() => go(f.client, f.month)}>
                  <span><b>{f.profile.name}</b><small>{nextAction(f, firm.today).text}</small></span>
                  <span data-warn={target(f) < firm.today}>{target(f) < firm.today ? 'Overdue' : status(f)}<small>{format(f.month)}</small></span>
                  <ChevronRight size={16}/>
                </button>)}
                {focus.length > 3 && <button className="chat-link" onClick={() => setExpanded(!expanded)}>{expanded ? 'Show less' : 'Show all ' + focus.length}</button>}
              </>}
            </article>}
          </div>
        </div>
        <div className="chat-compose"><div className="chat-width">
          <div className="chat-prompts" key={draftKey} role="group" aria-label="Suggested next steps">{suggestions()}</div>
          <form onSubmit={e => { e.preventDefault(); send(draft); }}>
            <textarea key={id} rows={2} value={draft} maxLength={1400} aria-label="Message Sapien" placeholder={client ? 'Ask Sapien or type “Add task …”' : 'Ask Sapien about your clients…'}
              onChange={e => setFirm({ ...firm, drafts: { ...firm.drafts, [draftKey]: e.target.value } })}
              onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(draft); } }} />
            <button className="ca-primary" disabled={!draft.trim()} aria-label="Send to Sapien"><ArrowUp size={20}/></button>
          </form>
          <small>Simulated replies · No external messages · Use fictional data</small>
        </div></div>
      </>}
    </main>
    {(adding || editing) && <ClientForm client={editing} save={add} close={() => { setAdding(false); setEditing(undefined); }} />}
  </div>;
}

function initials(client: Client) {
  return client.name.split(/\s+/).slice(0,2).map(word => word[0]).join('').toUpperCase();
}
