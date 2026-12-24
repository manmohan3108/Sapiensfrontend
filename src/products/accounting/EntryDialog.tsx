import { useEffect, useRef, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { Original } from './WorkspaceRecords';
import { dateLabel, type Change, type Client, type Item, type Kind, type Register } from './register';

export type Editor = Kind | Item;
const labels: Record<Kind, string> = {
  Task: 'New task', Compliance: 'Add deadline', Document: 'Track a document',
  Record: 'Add accounting record', Communication: 'Log communication', Observation: 'Save observation',
};
const actions: Record<string, string> = {
  Received: 'Mark received', Processed: 'Mark processed', 'In review': 'Submit for review',
  Approved: 'Approve', Completed: 'Mark completed',
};

export function AccountingDialog({ title, busy, close, children, className = '' }: {
  title: string; busy: boolean; close: () => void; children: ReactNode; className?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);
  return <dialog className={'ca-dialog ' + className} aria-labelledby="ca-editor-title" ref={dialog}
    onCancel={event => { event.preventDefault(); if (!busy) close(); }}>
    <header><h2 id="ca-editor-title">{title}</h2>
      <button type="button" disabled={busy} aria-label="Close" onClick={close}><X size={18} /></button></header>
    {children}
  </dialog>;
}

export function EntryDialog({ editor, client, register, save, close, busy, error, month }: {
  month?: string;
  editor: Editor; client?: Client; register: Register; save: (change: Change) => void;
  close: () => void; busy: boolean; error: string;
}) {
  const item = typeof editor === 'object' ? editor : null;
  const [editing, setEditing] = useState(false);
  const [kind, setKind] = useState<Kind>(typeof editor === 'string' ? editor : editor.kind);
  const stages = item ? register.stages[item.kind] : [];
  const index = item ? stages.indexOf(item.status) : -1;
  const changeStatus = (status: string) => item && save({ action: 'status', id: item.id, updated_at: item.updated_at, status });
  return <AccountingDialog title={editing ? 'Edit entry' : item ? item.title : labels[kind]} busy={busy} close={close}>
    {item && !editing ? <>
      <p>{client?.name} · {item.work_month || 'Unassigned period'} · {item.kind} · {item.status}</p>
      <p className="ca-details">{item.details || 'No additional details.'}</p>
      {item.receipts?.map((file, index) => <section className="file-evidence" key={file.confirmed_at + index}>
        <strong>{index ? 'Previous' : 'Current'} · {file.category}</strong>
        <small>{[file.bank && file.bank + ' ••' + file.last4, file.covered_from && 'From ' + file.covered_from,
          file.covered_to && 'To ' + file.covered_to, 'Confirmed ' + dateLabel(file.confirmed_at)].filter(Boolean).join(' · ')}</small>
        {file.status === 'unavailable' ? <p role="alert">Original unavailable. This is a historical receipt.</p> :
          <Original firm={String(register.sapien_id)} reference={file.reference_id} scope={file.source_scope} name={file.name!}/>}
        {file.status === 'partial' && <small>Partial extraction. Check the original.</small>}
      </section>)}
      <small>Added {dateLabel(item.created_at)} · Updated {dateLabel(item.updated_at)}{item.due && ' · Due ' + dateLabel(item.due)}</small>
      {item.status === 'In review' && <p>Approval records your decision here. Nothing will be sent or filed.</p>}
      <footer>
        {index === 0 && <button disabled={busy} onClick={() => setEditing(true)}>Edit entry</button>}
        {index > 0 && <button disabled={busy} onClick={() => changeStatus(stages[index - 1])}>
          {item.status === 'In review' ? 'Return for changes' : 'Back to ' + stages[index - 1]}</button>}
        {stages[index + 1] && <button className="ca-primary" disabled={busy} onClick={() => changeStatus(stages[index + 1])}>
          {actions[stages[index + 1]]}</button>}
      </footer>
    </> : <form onSubmit={event => {
      event.preventDefault();
      const fields = new FormData(event.currentTarget);
      const read = (key: string) => String(fields.get(key) || '').trim();
      if (item) {
        save({ action: 'edit', id: item.id, updated_at: item.updated_at, title: read('title'), details: read('details'), due: read('due'),
          work_month: item.receipts?.length ? item.work_month : read('work_month') });
        return;
      }
      save({ action: 'item', kind, id: Number(read('client')), title: read('title'), details: read('details'), due: read('due'), work_month: read('work_month') });
    }}>
      <fieldset disabled={busy}>
          {item ? <p>{client?.name} · {kind}</p> : <><label>Client<select name="client" required defaultValue={client?.id ?? ''}>
            <option value="" disabled>Choose a client</option>
            {register.clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select></label>
          <label>Work type<select value={kind} onChange={e => setKind(e.target.value as Kind)}>
            {Object.keys(labels).map(value => <option key={value}>{value}</option>)}
          </select></label></>}
          <label>{kind === 'Document' ? 'Document and period' : 'Title'}<input name="title" defaultValue={item?.title} required maxLength={200}
            placeholder={kind === 'Document' ? 'e.g. April bank statement' : undefined} /></label>
          {item?.receipts?.length ? <p>Linked file period · {item.work_month || 'Unassigned'}</p> :
            <label>Work month (optional)<input type="month" name="work_month" defaultValue={item?.work_month ?? month ?? ''} /></label>}
          {register.stages[kind].length > 1 && <label>Due date{kind !== 'Compliance' && ' (optional)'}<input name="due" defaultValue={item?.due ?? ''} type="date" required={kind === 'Compliance'} /></label>}
          <label>Details (optional)<textarea name="details" defaultValue={item?.details} rows={4} maxLength={1500}
            placeholder={kind === 'Document' ? 'Where the document is kept or what is missing…' : 'Notes, amounts or reference numbers…'} /></label>
        <footer><button type="button" onClick={close}>Cancel</button><button className="ca-primary">{busy ? 'Saving…' : 'Save entry'}</button></footer>
      </fieldset>
    </form>}
    {error && <p role="alert">{error}</p>}
  </AccountingDialog>;
}
