import { useId, useState } from 'react';
import { ArrowUpRight, CalendarClock, ChevronDown, ChevronRight, ClipboardList, FileSearch, FolderOpen, Users } from 'lucide-react';
import { dateLabel, type Client, type Item } from './register';
import { serviceNames } from './ClientReview';

export function WorkOverview({ client, clients, teamSize, assignee, period, open, documents, today,
  openItem, showFiles, showPeople, createTask }: {
  client?: Client; clients: Map<number, string>; teamSize: number; assignee?: string;
  period: string; open: Item[]; documents: Item[]; today: string;
  openItem: (item: Item) => void; showFiles: () => void; showPeople: () => void; createTask: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const panel = useId();
  const late = (item: Item) => !!item.due && item.due < today;
  const missing = documents.filter(i => i.status === 'Missing').length;
  const received = documents.length - missing;
  const metrics = [
    { title: 'Open work', total: open.length, icon: ClipboardList },
    { title: 'Missing files', total: missing, icon: FileSearch },
    { title: 'Overdue', total: open.filter(late).length, icon: CalendarClock },
  ];
  const stats = metrics.map(({ title, total, icon: Icon }) =>
    <span key={title} className="ca-metric" data-empty={total === 0}>
      <Icon size={17} aria-hidden="true"/><strong>{total}</strong><span>{title}</span>
    </span>);
  const title = client ? 'Client overview' : 'Firm overview';
  return <aside className="ca-overview" aria-label={title} data-expanded={expanded}>
    <button className="overview-toggle" aria-expanded={expanded} aria-controls={panel}
      onClick={() => setExpanded(!expanded)}>
      <span className="sr-only">{title}</span>{stats}<ChevronDown size={17} aria-hidden="true"/>
    </button>
    <div id={panel} className="overview-body">
      <div className="overview-heading">
        <h2>{title}</h2><small>{period ? dateLabel(period) : 'All periods'}</small>
      </div>
      <div className="overview-stats">{stats}</div>
      <button className="overview-files" onClick={showFiles}>
        <span><FolderOpen size={18} aria-hidden="true"/>Documents<ArrowUpRight size={16} aria-hidden="true"/></span>
        {documents.length ? <>
          <small>{received} of {documents.length} received or processed</small>
          <progress value={received} max={documents.length} aria-label="Documents received or processed"/>
        </> : <small>View files and track requests</small>}
      </button>
      <section className="overview-queue">
        <div className="overview-heading">
          <h3>Open work</h3>
          <button onClick={createTask}>+ New task</button>
        </div>
        {!open.length && <p>{period ? 'No open work for this period.' : 'No open work.'} {client && !documents.length && 'Attach a file in chat to start a document review.'}</p>}
        {open.slice(0, showAll ? undefined : 4).map(item =>
          <button key={item.id} className="overview-item" onClick={() => openItem(item)}>
            <span>{item.title}
              <small>{[!client && clients.get(item.client_id), item.status,
                !period && item.work_month && dateLabel(item.work_month)].filter(Boolean).join(' · ')}</small>
              {item.due && <small data-warn={late(item)}>{late(item) ? 'Overdue' : 'Due'} · {dateLabel(item.due)}</small>}
            </span>
            <ChevronRight size={16} aria-hidden="true"/>
          </button>)}
        {open.length > 4 && <button aria-expanded={showAll} onClick={() => setShowAll(!showAll)}>
          {showAll ? 'Show less' : 'Show all ' + open.length}
        </button>}
      </section>
      <button className="overview-people" onClick={showPeople}>
        <Users size={18} aria-hidden="true"/>
        <span>{client ? assignee ? 'Assigned to ' + assignee : 'Client details' : 'Team · ' + teamSize}
          <small>{client ? client.services.map(s => serviceNames[s]).join(' · ') || 'View profile'
            : clients.size + (clients.size === 1 ? ' client' : ' clients') + ' across the firm'}</small>
        </span>
        <ChevronRight size={16} aria-hidden="true"/>
      </button>
    </div>
  </aside>;
}
