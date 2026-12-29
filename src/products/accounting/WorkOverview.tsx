import { useState, type ReactNode } from 'react';
import { Bell, CheckCheck, ChevronRight, CircleDot, Clock3, FileText, Plus, Upload } from 'lucide-react';
import { AccountingDialog } from './EntryDialog';
import { dateLabel, type FileDraft, type Item, type PendingPlan, type Register } from './register';
import { groupWork } from './workGroups';

const sections = [
  { key: 'needs', label: 'Needs you', icon: CircleDot, description: 'Plans, documents and work to review' },
  { key: 'waiting', label: 'Waiting', icon: Clock3, description: 'Documents needed' },
  { key: 'done', label: 'Done', icon: CheckCheck, description: 'Completed work' },
] as const;

export function WorkOverview({ client, clients, period, items, reviews, reviewFile, uploadFile, plans, reviewPlan, today, openItem,
  showFiles, showPeople, createTask, busy, followUp, updates }: {
  updates: false | ((collapse: () => void) => ReactNode);
  client?: string; clients: Map<number, string>; period: string; today: string;
  items: Item[]; reviews: Register['pending_uploads']; reviewFile: (file: FileDraft) => void; busy: boolean;
  uploadFile?: (item: Item) => void;
  plans: PendingPlan[]; reviewPlan: (plan: PendingPlan) => void;
  openItem: (item: Item) => void; showFiles: () => void; showPeople: () => void;
  createTask: () => void; followUp?: () => void;
}) {
  const [selected, setSelected] = useState<typeof sections[number]['key'] | 'updates'>();
  const groups = groupWork(items);
  const counts = { needs: groups.needs.length + reviews.length + plans.length, waiting: groups.waiting.length, done: groups.done.length };
  const showGroups = clients.size > 0 || reviews.length > 0;
  const section = sections.find(s => s.key === selected);
  const waiting = selected === 'waiting';
  const sharedMonth = waiting && groups.waiting.every(i => i.work_month === groups.waiting[0].work_month)
    ? groups.waiting[0]?.work_month : undefined;
  const month = period || sharedMonth;

  const close = () => setSelected(undefined);

  return <section className="ca-overview" aria-label={client ? 'Client overview' : 'Firm overview'}>
    <div className="overview-bar">
      {updates && <button className="ca-metric" aria-haspopup="dialog" onClick={() => setSelected('updates')}>
        <Bell size={16} aria-hidden="true"/>Updates
      </button>}
      {showGroups && sections.map(({ key, label, icon: Icon }) =>
        <button key={key} className="ca-metric" data-group={key} data-active={counts[key] > 0} aria-haspopup="dialog" onClick={() => setSelected(key)}>
          <Icon size={16} aria-hidden="true"/>
          {label}<strong>{counts[key]}</strong>
        </button>)}
      {!!clients.size && <button className="overview-add" aria-label="New task" title="New task" disabled={busy} onClick={createTask}>
        <Plus size={17} aria-hidden="true"/><span>New task</span>
      </button>}
    </div>
    {selected && <AccountingDialog className="work-overview" title={client || 'Firm overview'} busy={false} close={close}>
      <div className="overview-pills" role="group" aria-label="Work filters">
        {updates && <button aria-pressed={selected === 'updates'} onClick={() => setSelected('updates')}>Updates</button>}
        {showGroups && sections.map(({ key, label }) =>
          <button key={key} aria-pressed={selected === key} onClick={() => setSelected(key)}>
            {label} ({counts[key]})
          </button>)}
      </div>
      <div className="overview-body" key={selected}>
        {selected === 'updates' && updates && updates(close)}
        {section && <>
          <div className="overview-heading">
            <h3>{section.description}</h3>
            <small>{month ? dateLabel(month) : 'All periods'}</small>
          </div>
          {!counts[section.key] && <p>{waiting ? 'No outstanding document requests.' : 'No items in this group.'}</p>}
          {section.key === 'needs' && plans.map(plan =>
            <button className="overview-item" key={plan.action} disabled={busy} onClick={() => { close(); reviewPlan(plan); }}>
              <span>Review work plan · {plan.rows[0].title}
                <small>{[!client && clients.get(plan.client_id), plan.work_month && dateLabel(plan.work_month),
                  plan.rows.length === 1 ? '1 item' : plan.rows.length + ' items'].filter(Boolean).join(' · ')}</small>
              </span>
              <ChevronRight size={16} aria-hidden="true"/>
            </button>)}
          {section.key === 'needs' && reviews.map(row =>
            <button className="overview-item" key={row.action} disabled={busy} onClick={() => { close(); reviewFile(row); }}>
              <span>Review document · {row.name}
                <small>{[!client && (row.client_id ? clients.get(row.client_id) : 'Choose a client'),
                  row.category, row.work_month && dateLabel(row.work_month)].filter(Boolean).join(' · ')}</small>
              </span>
              <ChevronRight size={16} aria-hidden="true"/>
            </button>)}
          {groups[section.key].map(item => {
            const late = section.key !== 'done' && item.due && item.due < today;
            if (waiting) {
              const info = [!client && clients.get(item.client_id),
                !month && (item.work_month ? dateLabel(item.work_month) : 'No period')].filter(Boolean).join(' · ');
              return <div key={item.id} className="waiting-request">
                <button className="request-details" aria-label={'View request for ' + item.title + ' ' + info}
                  onClick={() => { close(); openItem(item); }}>
                  <FileText size={19} aria-hidden="true"/>
                  <span>{item.title}
                    {info && <small>{info}</small>}
                    {item.due && <small data-warn={!!late}>{late ? 'Overdue' : 'Due'} · {dateLabel(item.due)}</small>}
                  </span>
                  {!uploadFile && <ChevronRight size={16} aria-hidden="true"/>}
                </button>
                {uploadFile && <button className="request-upload" type="button" disabled={busy}
                  aria-label={'Upload file for ' + item.title + ' ' + info} onClick={() => { close(); uploadFile(item); }}>
                  <Upload size={16} aria-hidden="true"/>Upload
                </button>}
              </div>;
            }
            return <button className="overview-item" key={item.id} onClick={() => { close(); openItem(item); }}>
              <span>{item.title}
                <small>{[!client && clients.get(item.client_id), item.kind === 'Document' ? 'Check file' : item.status,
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
            {!waiting && <button onClick={() => { close(); showPeople(); }}>{client ? 'Client details' : 'Team'}</button>}
          </div>
        </>}
      </div>
    </AccountingDialog>}
  </section>;
}
