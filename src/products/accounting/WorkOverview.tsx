import { useState, type ReactNode } from 'react';
import { Bell, CheckCheck, ChevronRight, CircleDot, Clock3, Plus } from 'lucide-react';
import { AccountingDialog } from './EntryDialog';
import { dateLabel, type Item, type Register } from './register';
import { groupWork } from './workGroups';

const sections = [
  { key: 'needs', label: 'Needs you', icon: CircleDot, description: 'Open work, reviews and received files' },
  { key: 'waiting', label: 'Waiting', icon: Clock3, description: 'Missing documents' },
  { key: 'done', label: 'Done', icon: CheckCheck, description: 'Approved tasks, completed deadlines and processed files' },
] as const;

export function WorkOverview({ client, clients, period, items, stages, today, openItem,
  showFiles, showPeople, createTask, busy, followUp, updates }: {
  updates: false | ((collapse: () => void) => ReactNode);
  client?: string; clients: Map<number, string>; period: string; today: string;
  items: Item[]; stages: Register['stages']; busy: boolean;
  openItem: (item: Item) => void; showFiles: () => void; showPeople: () => void;
  createTask: () => void; followUp?: () => void;
}) {
  const [selected, setSelected] = useState<typeof sections[number]['key'] | 'updates'>();
  const groups = groupWork(items, stages);
  const section = sections.find(s => s.key === selected);

  const close = () => setSelected(undefined);

  return <section className="ca-overview" aria-label={client ? 'Client overview' : 'Firm overview'}>
    <div className="overview-bar">
      {updates && <button className="ca-metric" aria-haspopup="dialog" onClick={() => setSelected('updates')}>
        <Bell size={16} aria-hidden="true"/>Updates
      </button>}
      {!!clients.size && sections.map(({ key, label, icon: Icon }) =>
        <button key={key} className="ca-metric" data-group={key} aria-haspopup="dialog" onClick={() => setSelected(key)}>
          <Icon size={16} aria-hidden="true"/>
          <strong>{groups[key].length}</strong>{label}
        </button>)}
      {!!clients.size && <button className="overview-add" aria-label="New task" disabled={busy} onClick={createTask}>
        <Plus size={17} aria-hidden="true"/><span>New task</span>
      </button>}
    </div>
    {selected && <AccountingDialog className="work-overview" title={client || 'Firm overview'} busy={false} close={close}>
      <div className="overview-pills" role="group" aria-label="Work filters">
        {updates && <button aria-pressed={selected === 'updates'} onClick={() => setSelected('updates')}>Updates</button>}
        {!!clients.size && sections.map(({ key, label }) =>
          <button key={key} aria-pressed={selected === key} onClick={() => setSelected(key)}>
            {label} ({groups[key].length})
          </button>)}
      </div>
      <div className="overview-body" key={selected}>
        {selected === 'updates' && updates && updates(close)}
        {section && <>
          <div className="overview-heading">
            <h3>{section.description}</h3>
            <small>{period ? dateLabel(period) : 'All periods'}</small>
          </div>
          {!groups[section.key].length && <p>No items in this group.</p>}
          {groups[section.key].map(item => {
            const late = section.key !== 'done' && item.due && item.due < today;
            return <button className="overview-item" key={item.id} onClick={() => { close(); openItem(item); }}>
              <span>{item.title}
                <small>{[!client && clients.get(item.client_id), item.status,
                  !period && (item.work_month ? dateLabel(item.work_month) : 'Unassigned period')].filter(Boolean).join(' · ')}</small>
              </span>
              {item.due && <small data-warn={!!late}>{late ? 'Overdue' : 'Due'} · {dateLabel(item.due)}</small>}
              <ChevronRight size={16} aria-hidden="true"/>
            </button>;
          })}
          <div className="overview-actions">
            {section.key === 'waiting' && followUp && groups.waiting.length > 0 &&
              <button disabled={busy} onClick={() => { close(); followUp(); }}>Draft follow-up</button>}
            <button onClick={() => { close(); showFiles(); }}>{client ? 'View files' : 'Firm documents'}</button>
            <button onClick={() => { close(); showPeople(); }}>{client ? 'Client details' : 'Team'}</button>
          </div>
        </>}
      </div>
    </AccountingDialog>}
  </section>;
}
