import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import { ArrowRight, BookOpenCheck, CalendarDays, ChevronRight, ClipboardList, Files, MessagesSquare, Plus, RotateCcw, Search, Users, X } from 'lucide-react';
import { ThemeToggle } from '../../app/components/ThemeToggle';
import { accounting } from './manifest';
import { ClientFile, type Tab } from './ClientFile';
import { followUp, nextAction, rollForward, format, monthly, next, sampleFirm, sections, status, type Client, type FileCase, type Firm, type Section } from './sample';
import '../../styles/science-product-theme.css';
import './accounting.css';
import './sample.css';

const icons = [CalendarDays, Users, ClipboardList, Files, MessagesSquare];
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
  const [filter, setFilter] = useState('');
  const [notice, setNotice] = useState('');
  const [temporary, setTemporary] = useState(false);
  const main = useRef<HTMLElement>(null);
  const months = Array.from(new Set(firm.cases.map(f => f.month))).sort();
  const latest = months[months.length - 1];
  const month = months.find(m => m === params.get('month')) || latest;
  const section = sections.find(s => s === params.get('view')) || 'Today';
  const tab = (['Documents','Communication','History'] as Tab[]).find(t => t === params.get('tab')) || 'Checklist';
  const current = firm.cases.find(f => f.month === month && f.client === Number(params.get('client')));
  const profile = (file: FileCase) => firm.clients.find(c => c.id === file.client)!;
  const find = (file: FileCase) => section === 'Clients' && file.month === latest ? profile(file) : file.profile;
  const listMonth = months.find(m => m === params.get('from')) || month;
  const previous = firm.cases.filter(f => f.month < month && f.review !== 'Completed');
  const files = firm.cases.filter(f => f.month === month);
  const open = [...previous, ...files.filter(f => f.review !== 'Completed')];
  const target = (file: FileCase) => file.work.reduce((day, job) =>
    !job.done && job.due && job.due < day ? job.due : day, file.due);
  const late = (file: FileCase) => target(file) < firm.today && file.review !== 'Completed';
  const waiting = (f: FileCase) => f.docs.some(d => d.state !== 'Verified');
  const reviews = open.filter(f => f.review === 'In review');
  const [spotlight] = open.map(file => ({ file, ...nextAction(file, firm.today) })).sort((a,b) => b.score - a.score);
  const reminders = open.filter(f => followUp(f) && followUp(f) <= firm.today);
  useEffect(() => {
    try { sessionStorage.setItem(storage, JSON.stringify(firm)); }
    catch { setTemporary(true); }
  }, [firm]);
  useEffect(() => {
    setNotice('');
    main.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [params]);
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(''), 3500);
    return () => window.clearTimeout(timer);
  }, [notice]);
  function go(view: Section, period = month, id?: number, panel: Tab = 'Checklist', doc?: number) {
    if (view !== section || (!id && period !== listMonth)) { setQuery(''); setFilter(''); }
    navigate(id ? { view, month: period, from: view === section ? listMonth : period, client: String(id), tab: panel, ...(doc === undefined ? {} : { doc: String(doc) }) } : { view, month: period });
  }
  function openFile(file: FileCase, panel: Tab = 'Checklist') {
    go(section, file.month, file.client, panel);
  }
  function update(patch: Partial<FileCase>, event: string) {
    if (!current) return;
    setFirm({ ...firm, cases: firm.cases.map(file => file === current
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
    go('Clients', month, client.id);
    return true;
  }
  function startMonth() {
    const period = next(latest);
    setFirm({ ...firm, today: [firm.today, next(period) + '-01'].sort()[1],
      cases: [...firm.cases, ...firm.clients.map(c => rollForward(c, period, files.find(f => f.client === c.id)))] });
    go('Today', period);
  }
  function reset() {
    if (!window.confirm('Reset this sample firm? Your changes in this tab will be lost.')) return;
    setFilter(''); setQuery(''); setFirm(sampleFirm());
    go('Today', '2026-11');
  }
  const match = (...values: string[]) => values.join(' ').toLowerCase().includes(query.trim().toLowerCase());
  const scope = section === 'Today' ? open : files;
  const shown = scope.filter(file => {
    const c = find(file);
    return match(c.name, c.contact, file.owner || c.owner, file.service || c.service, ...file.work.map(w => w.title + ' ' + (w.owner || '')), ...file.docs.map(d => d.name), ...file.notes.map(n => n.text)) &&
      (!filter || (filter === 'Overdue' ? late(file) : filter === 'Documents pending' ? waiting(file) : status(file) === filter));
  }).sort((a,b) => section === 'Clients' ? find(a).name.localeCompare(find(b).name) : target(a).localeCompare(target(b)));
  const stats: [string, number][] = [['Open files', open.length], ['Overdue', open.filter(late).length],
    ['Documents pending', open.filter(waiting).length], ['In review', reviews.length]];
  return <div className="ca ca-demo product-surface science-product-theme">
    <a href="#sample-main" className="ca-skip">Skip to work</a>
    <div className="demo-bar">
      <Link to="/products">← Products</Link><strong>Accounting &amp; CA</strong><span>Sample firm · No live actions</span>
      <Link to={accounting.entryPath}>Live workspace <ArrowRight size={15} /></Link><ThemeToggle />
    </div>
    <aside className="ca-rail">
      <div className="ca-brand"><BookOpenCheck size={21} /><span>Sharma &amp; Co.<small>Bhubaneswar</small></span></div>
      <nav aria-label="Firm navigation">{sections.map((key, i) => {
        const Icon = icons[i];
        return <button key={key} aria-current={section === key ? 'page' : undefined} onClick={() => go(key)}>
          <Icon size={18} aria-hidden="true" />{key}</button>;
      })}</nav>
      <button onClick={reset}><RotateCcw size={16} />Reset demo</button>
    </aside>
    <main ref={main} id="sample-main" tabIndex={-1}>
      <div className="ca-top">
        <time>Demo date · {format(firm.today)}</time>
        <button onClick={() => {
          const tomorrow = new Date(firm.today + 'T00:00:00Z');
          tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
          setFirm({ ...firm, today: tomorrow.toISOString().slice(0, 10) });
        }}>Advance one day</button>
        <label>Work period <select value={month} onChange={e => go(section, e.target.value)}>{months.map(m => <option key={m} value={m}>{format(m)}</option>)}</select></label>
        {!current && month === latest && <button onClick={startMonth}>Start {format(next(month))}</button>}
      </div>
      {temporary && <p role="alert">Changes will be lost on refresh because tab storage is unavailable.</p>}
      <div role="status" className={notice ? 'demo-toast' : 'sr-only'}>{notice}</div>
      {current ? <ClientFile key={month + ':' + current.client + ':' + params.get('doc')} edit={() => setEditing(profile(current))}
        documentIndex={params.has('doc') ? Number(params.get('doc')) : undefined} client={current.profile} today={firm.today} file={current} tab={tab}
        show={(panel, index) => go(section, month, current.client, panel, index)} update={update} back={() => go(section, listMonth)} /> : <>
      <header className="ca-title"><div><h1>{section}</h1><p>Sharma &amp; Co. · {section === 'Today' ? 'Open work through ' : files.length + ' clients · '}{format(month)}</p></div>
        <button className="ca-primary" onClick={() => setAdding(true)}><Plus size={17} />Add client</button>
      </header>
      {section === 'Today' && <>
        {spotlight && <section className="demo-guide"><div><small>Sapien · Simulated next step</small>
          <h2>{find(spotlight.file).name} · {format(spotlight.file.month)} · {status(spotlight.file)}</h2>
          <p>{spotlight.text}</p></div>
          <button className="ca-primary" onClick={() => openFile(spotlight.file, spotlight.panel)}>Open file <ArrowRight size={16} /></button>
        </section>}
        {!!reminders.length && <section className="demo-earlier"><h2>Follow-ups due</h2>
          {reminders.map(f => <button key={f.month + f.client} onClick={() => openFile(f, 'Communication')}>
            {find(f).name} · {format(f.month)} · {format(followUp(f))}</button>)}</section>}
        <div className="demo-stats">{stats.map(([label, count], i) => <button key={label} aria-pressed={filter === (i ? label : '')}
          onClick={() => { setQuery(''); setFilter(i ? label : ''); }}><strong>{count}</strong>{label}</button>)}</div>
        {!!previous.length && <p className="demo-foot">Includes {previous.length} unfinished {previous.length === 1 ? 'file' : 'files'} from earlier periods.</p>}
      </>}
      <section className="ca-register">
        <div className="ca-toolbar"><h2>{section === 'Today' ? 'Work by target date' : section === 'Documents' ? 'Document register' : section === 'Communication' ? 'Client conversations' : section === 'Work' ? 'Monthly checklists' : 'Client directory'}</h2>
          <label><Search size={15} /><input type="search" value={query} aria-label="Search client files" placeholder="Search…" onChange={e => setQuery(e.target.value)} /></label>
          <select aria-label="Filter work" value={filter} onChange={e => setFilter(e.target.value)}>
            <option value="">All statuses</option>
            {Array.from(new Set(['Overdue', 'Documents pending', ...scope.map(status), filter])).filter(Boolean).map(s => <option key={s}>{s}</option>)}
          </select>
        </div>
        {shown.map(file => {
          const c = find(file);
          const last = file.notes[file.notes.length - 1];
          const progress = file.work.filter(t => t.done).length;
          const detail = section === 'Communication' ? file.draft ? 'Unsent draft · ' + file.draft : last ? last.from + ' · ' + last.text : 'No messages yet'
            : section === 'Clients' ? c.contact + ' · ' + c.service : file.service + ' · ' + file.owner;
          if (section === 'Documents') return <div className="demo-group" key={file.client}>
            <h3>{c.name}</h3>{file.docs.map((doc, i) => <button key={i} className="ca-row" onClick={() => go(section, file.month, file.client, 'Documents', i)}>
              <span>{doc.name}<small>{doc.file || 'Awaiting upload'}</small></span><span data-warn={doc.wrong}>{doc.wrong ? 'Wrong period' : doc.state}</span>
              <span>{file.owner}</span><ChevronRight size={16} /></button>)}</div>;
          return <button className="ca-row" key={file.month + ':' + c.id} onClick={() => openFile(file, section === 'Communication' ? 'Communication' : 'Checklist')}>
            <span>{c.name}<small>{section === 'Today' && format(file.month) + ' · '}{detail}</small>{section === 'Work' && <small>{progress}/{file.work.length} tasks complete</small>}</span>
            <span className="ca-status" data-state={status(file)}>{status(file)}</span>
            <span data-warn={late(file)}>{late(file) ? 'Overdue · ' : 'Target '}{format(target(file))}</span>
            <ChevronRight size={16} /></button>;
        })}
        {!shown.length && <div className="ca-empty">{filter || query ? <button onClick={() => { setQuery(''); setFilter(''); }}>No matches · Clear filters</button> : 'All work through this month is complete.'}</div>}
      </section>
      <p className="demo-foot">Fictional records only. Changes stay in this browser tab. Target dates are internal planning dates.</p>
      </>}
      {(adding || editing) && <ClientForm client={editing} save={add} close={() => { setAdding(false); setEditing(undefined); }} />}
    </main>
  </div>;
}
