import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { FileText, MessageCircle, X } from 'lucide-react';
import { Original } from './WorkspaceRecords';
import { WorkSubmission, type SubmissionMode } from './WorkSubmission';
import { isLinkedReceipt } from './workGroups';
import { assignment, MemberPicker } from './MemberPicker';
import { dateLabel, type AddMember, type Change, type Client, type FileDraft, type Item, type Kind, type Member, type Register } from './register';

export type Editor = Kind | Item;
const labels: Record<Kind, string> = {
  Task: 'New task', Compliance: 'Add deadline', Document: 'Add required document',
  Record: 'Add accounting record', Communication: 'Log communication', Observation: 'Save observation',
};
const actions: Record<string, string> = {
  Received: 'Mark received', Processed: 'Mark processed',
};

export function AccountingDialog({ title, busy, close, children, className = '' }: {
  title: string; busy: boolean; close: () => void; children: ReactNode; className?: string;
}) {
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);
  return <dialog className={'ca-dialog ' + className} aria-labelledby={titleId} ref={dialog}
    onCancel={event => { event.preventDefault(); if (!busy) close(); }}>
    <header><h2 id={titleId}>{title}</h2>
      <button type="button" disabled={busy} aria-label="Close" onClick={close}><X size={18} /></button></header>
    {children}
  </dialog>;
}

export function EntryDialog({ editor, client, register, add, save, close, busy, error, month, reviewFile, sapien, refresh, openLatest }: {
  openLatest?: () => void;
  refresh: () => void;
  sapien: string;
  reviewFile: (file: FileDraft) => void;
  month?: string;
  editor: Editor; add: AddMember; client?: Client; register: Register; save: (change: Change) => void;
  close: () => void; busy: boolean; error: string;
}) {
  const item = typeof editor === 'object' ? editor : null;
  const { team } = register;
  const [clientId, setClientId] = useState(client?.id);
  const selectedClient = register.clients.find(c => c.id === clientId);
  const original = team.find(m => m.id === (item ? item.member_id : selectedClient?.member_id));
  // Undefined follows the client default. Null is an explicit Unassigned choice.
  const [choice, setChoice] = useState<Member | null>();
  const assignee = choice === undefined ? original : choice ?? undefined;
  const setAssignee = (member?: Member) => setChoice(member ?? null);
  const assignmentChanged = assignee?.id !== original?.id;
  const [editing, setEditing] = useState(false);
  const [submissionMode, setSubmissionMode] = useState<SubmissionMode>('view');
  const fixedPeriod = item && (item.receipts?.length || item.submissions?.length);
  const [kind, setKind] = useState<Kind>(typeof editor === 'string' ? editor : editor.kind);
  const stages = item ? register.stages[item.kind] : [];
  const index = item ? stages.indexOf(item.status) : -1;
  const linked = item && isLinkedReceipt(item);
  const checking = !!item?.document_review_open;
  const cancelled = item?.status === 'Cancelled';
  const missing = item?.kind === 'Document' && item.status === 'Missing';
  const current = item?.receipts?.[0];
  const canReopen = (linked || checking) && !current?.standalone;
  const changeStatus = (status: string) => item && save({ action: 'status', id: item.id, updated_at: item.updated_at, status });
  const reopen = () => {
    if (window.confirm('Mark this document as missing? It will return to Waiting for a replacement. The current file stays in history.')) changeStatus('Missing');
  };
  const receipts = item?.receipts?.map((file, index) => checking && canReopen && !index ? null :
      <section className="file-evidence" key={file.confirmed_at + index}>
        <strong>{file.rejected ? 'Rejected' : index || missing || cancelled ? 'Previous' : 'Current'} · {file.category}</strong>
        {file.review_issue && <details><summary>Previous review note</summary><p className="ca-details">{file.review_issue}</p></details>}
        <small>{['Filed under',
          register.clients.find(row => row.id === file.filed_client_id)?.name, file.filed_month].filter(Boolean).join(' · ')}</small>
        <small>{[file.bank && file.bank + ' ••' + file.last4, file.covered_from && 'From ' + file.covered_from,
          file.covered_to && 'To ' + file.covered_to, 'Received ' + dateLabel(file.confirmed_at)].filter(Boolean).join(' · ')}</small>
        {file.status === 'unavailable' ? <p role="alert">Original unavailable. This is a historical receipt.</p> :
          <Original firm={String(register.sapien_id)} reference={file.reference_id} scope={file.source_scope} name={file.name!}/>}
        {file.status === 'partial' && <small>Partial extraction. Check the original.</small>}
        {!index && file.status !== 'unavailable' && item.status === 'Received' &&
          <button type="button" disabled={busy} onClick={() => reviewFile({
            reference_id: file.reference_id, source_scope: file.source_scope,
          })}>Review document</button>}
      </section>);
  if (item && checking && current && canReopen) {
    return <AccountingDialog title="Review a received file" className="client-review receipt-check" busy={busy} close={close}>
      <div className="review-scroll">
        <small>{[client?.name, item.work_month && dateLabel(item.work_month)].filter(Boolean).join(' · ')}</small>
        <strong>{item.title}</strong>
        {current.review_issue && <section className="receipt-concern">
          <h3><MessageCircle size={17} aria-hidden="true"/>
            {current.check_incomplete ? 'Automatic check incomplete' : 'Why this needs review'}</h3>
          <p className="ca-details">{current.check_incomplete
            ? 'The file is received. Compare it with the original request below. If it matches, approve without changes.'
            : current.review_issue}</p>
        </section>}
        <div className="match-file">
          <FileText size={22} aria-hidden="true"/>
          <div><strong>{current.name || current.category}</strong>
            <small>Received {dateLabel(current.confirmed_at)}</small>
          </div>
          {current.status === 'unavailable' ? <small role="alert">Original file unavailable.</small> :
            <Original compact firm={String(register.sapien_id)} reference={current.reference_id}
              scope={current.source_scope} name={current.name || current.category}/>}
          {current.status === 'partial' && <small role="alert">Only part of the file was readable. Check the original.</small>}
        </div>
        <details>
          <summary>Original request and filing history</summary>
          {item.details && <p className="ca-details">{item.details}</p>}
          {original && <small>Assigned to {original.name}</small>}
          <small>Requested {dateLabel(item.created_at)}{item.due && ' · Due ' + dateLabel(item.due)}</small>
          <small>{[current.category, current.bank && current.bank + ' ••' + current.last4,
            current.covered_from && 'From ' + dateLabel(current.covered_from),
            current.covered_to && 'To ' + dateLabel(current.covered_to)].filter(Boolean).join(' · ')}</small>
          {receipts}
        </details>
        <p className="receipt-choice">What would you like to do with this file?</p>
        {error && <p role="alert">{error}</p>}
      </div>
      <footer>
        <button className="reject-file" disabled={busy} onClick={reopen}>Mark as missing</button>
        <button disabled={busy} onClick={() => save({
          action: 'dismiss_document_concern', id: item.id, updated_at: item.updated_at,
        })}>Approve without changes</button>
        {current.status !== 'unavailable' && <button className="ca-primary" disabled={busy} onClick={() => reviewFile({
          reference_id: current.reference_id, source_scope: current.source_scope,
        })}>Update document details</button>}
      </footer>
    </AccountingDialog>;
  }
  const work = item && (item.kind === 'Task' || item.kind === 'Compliance');
  const reviewing = work && item.status === 'In review';
  if (item && reviewing && item.submissions?.length) {
    return <AccountingDialog title={item.title} busy={busy} close={close} className="work-submission result-review">
      <WorkSubmission item={item} register={register} sapien={sapien} busy={busy} save={save}
        mode={submissionMode} setMode={setSubmissionMode} error={error} assignee={original?.name}/>
    </AccountingDialog>;
  }
  return <AccountingDialog title={editing ? 'Edit entry' : item ? item.title : labels[kind]} busy={busy} close={close}
    className={work && !editing ? 'work-submission' : ''}>
    {item && !editing ? <>
      <p>{client?.name} · {item.work_month ? dateLabel(item.work_month) : 'Unassigned period'} · {item.kind} · {item.status}
        {work && item.due && ' · Due ' + dateLabel(item.due)}</p>
      {index >= 0 && index < stages.length - 1 && !reviewing && !item.submissions?.[0]?.revision_pending && submissionMode === 'view' ? <>
        <MemberPicker team={team} value={assignee?.id ?? null} change={setAssignee} add={add}/>
        {assignmentChanged && <button className="ca-primary" disabled={busy} onClick={() =>
          save({ action: 'assign', id: item.id, updated_at: item.updated_at, ...assignment(assignee) })}>Save assignment</button>}
      </> : original && <p>Assigned to · {original.name}</p>}
      {item.details && (work && item.submissions?.length ?
        <details><summary>Original instructions</summary><p className="ca-details">{item.details}</p></details> :
        <p className="ca-details">{item.details}</p>)}
      {receipts}
      {work && !assignmentChanged && <WorkSubmission item={item} register={register} sapien={sapien}
        mode={submissionMode} setMode={setSubmissionMode}
        busy={busy} save={save} refresh={refresh} openLatest={openLatest} edit={() => setEditing(true)}/>}
      {!work && <>
      <small>Added {dateLabel(item.created_at)} · Updated {dateLabel(item.updated_at)}{item.due && ' · Due ' + dateLabel(item.due)}</small>
      {canReopen && !assignmentChanged && <footer>
        <button disabled={busy} onClick={reopen}>Mark as missing</button>
      </footer>}
      {!linked && !checking && !cancelled && !assignmentChanged && <footer>
        {missing && <button disabled={busy} onClick={() => {
          if (window.confirm('Stop waiting for this document? Uploads and history will be kept.')) changeStatus('Cancelled');
        }}>No longer needed</button>}
        {index === 0 && <button disabled={busy} onClick={() => setEditing(true)}>Edit entry</button>}
        {index > 0 && <button disabled={busy} onClick={() => changeStatus(stages[index - 1])}>
          Back to {stages[index - 1]}</button>}
        {stages[index + 1] && !(missing && item.receipts?.length) && <button className="ca-primary" disabled={busy} onClick={() => changeStatus(stages[index + 1])}>
          {actions[stages[index + 1]]}</button>}
      </footer>}
      </>}
    </> : <form onSubmit={event => {
      event.preventDefault();
      const fields = new FormData(event.currentTarget);
      const read = (key: string) => String(fields.get(key) || '').trim();
      if (item) {
        save({ action: 'edit', id: item.id, updated_at: item.updated_at, title: read('title'), details: read('details'), due: read('due'),
          work_month: fixedPeriod ? item.work_month : read('work_month') });
        return;
      }
      if (!selectedClient) return;
      save({ action: 'item', kind, id: selectedClient.id, ...assignment(assignee),
        assignment_source: choice === undefined ? 'client' : 'manual',
        title: read('title'), details: read('details'), due: read('due'), work_month: read('work_month') });
    }}>
      <fieldset disabled={busy}>
          {item ? <p>{client?.name} · {kind}</p> : <><label>Client<select name="client" required value={clientId ?? ''}
            onChange={e => setClientId(Number(e.target.value))}>
            <option value="" disabled>Choose a client</option>
            {register.clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select></label>
          <MemberPicker team={team} value={assignee?.id ?? null} change={setAssignee} add={add}/>
          <label>Work type<select value={kind} onChange={e => setKind(e.target.value as Kind)}>
            {Object.keys(labels).map(value => <option key={value}>{value}</option>)}
          </select></label></>}
          <label>{kind === 'Document' ? 'Document and period' : 'Title'}<input name="title" defaultValue={item?.title} required maxLength={200}
            placeholder={kind === 'Document' ? 'e.g. April bank statement' : undefined} /></label>
          {item && fixedPeriod ? <p>{item.submissions?.length ? 'Submitted work period' : 'Linked file period'} · {item.work_month ? dateLabel(item.work_month) : 'Unassigned'}</p> :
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
