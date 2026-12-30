import { useState } from 'react';
import { AccountingDialog } from './EntryDialog';
import { dateLabel, type Change, type Register, type WorkProposal, type WorkRow } from './register';

export function WorkReview({ proposal, proposer, register, busy, error, save, close }: {
  proposal: WorkProposal; proposer: string; register: Register; busy: boolean; error: string;
  save: (change: Change) => void; close: () => void;
}) {
  const client = register.clients.find(c => c.id === proposal.client_id);
  const assignee = register.team.find(m => m.id === client?.member_id);
  const reviewId = proposal.review_id;
  const stale = !client || proposal.revision !== register.revision ||
    (reviewId !== undefined && !register.pending_work.some(plan => plan.review_id === reviewId));
  const [dismissing, setDismissing] = useState(false);
  const single = proposal.rows.length === 1;
  const task = single && proposal.rows[0].kind === 'Task';
  const heading = single
    ? 'Create a ' + (task ? 'task' : 'document request') + (assignee ? ' for ' + assignee.name : '') + '?'
    : 'Choose what to create';
  const discard = single ? 'Discard suggestion' : 'Discard all';
  const [expanded, setExpanded] = useState<number>();
  const [entries, setEntries] = useState(() => proposal.rows.map(row => ({
    row, selected: row.category !== 'Other',
  })));
  const selected = entries.filter(entry => entry.selected).map(entry => entry.row);
  const invalid = selected.some(row => !row.title.trim() || !row.details.trim());
  const tasks = selected.filter(row => row.kind === 'Task').length;
  const documents = selected.length - tasks;
  const summary = [
    tasks && (tasks === 1 ? '1 task' : tasks + ' tasks'),
    documents && (documents === 1 ? '1 document request' : documents + ' document requests'),
  ].filter(Boolean).join(' and ');

  function edit(index: number, fields: Partial<Pick<WorkRow, 'title' | 'details'>>) {
    setEntries(old => old.map((entry, i) => i === index
      ? { ...entry, row: { ...entry.row, ...fields } } : entry));
  }

  return <AccountingDialog title={heading} className="client-review work-review" busy={busy} close={close}>
    <form onSubmit={event => {
      event.preventDefault();
      if (busy || stale || dismissing || invalid || !selected.length) return;
      save({ action: 'confirm_work', review_id: reviewId, client_id: proposal.client_id, revision: proposal.revision,
        work_month: proposal.work_month, rows: selected });
    }}>
      <div className="review-scroll">
        <strong>{client?.name}{proposal.work_month && ' · ' + dateLabel(proposal.work_month)}</strong>
        <p>Suggested by {proposer}{!single && assignee && ' · Assign to ' + assignee.name}{!assignee && ' · Unassigned'}</p>
        <fieldset disabled={busy || stale || dismissing} aria-label="Suggested work">
          {entries.map(({ row, selected: checked }, index) => {
            const title = row.title.trim() || 'Untitled item';
            const open = expanded === index;
            const selectable = !single || row.category === 'Other';
            return <div className="plan-item" key={index}>
              <div className="plan-heading">
                <label>
                  {selectable && <input type="checkbox" checked={checked} onChange={() => setEntries(old =>
                    old.map((entry, i) => i === index ? { ...entry, selected: !entry.selected } : entry))}/>}
                  <span>
                    {!single && <small>{row.kind === 'Task' ? 'Task' : 'Document request'}</small>}
                    {title}
                  </span>
                </label>
                <button type="button" aria-expanded={open} aria-label={(open ? 'Finish editing ' : 'Edit ') + title}
                  onClick={() => setExpanded(open ? undefined : index)}>{open ? 'Done' : 'Edit'}</button>
              </div>
              {row.category && <small>{row.category}{row.last4 && ' · ••' + row.last4}
                {row.category === 'Other' && !checked && ' · Select if needed'}</small>}
              {open ? <div className="plan-fields">
                <label>{row.kind === 'Task' ? 'Task name' : 'What to collect'}
                  <input value={row.title} maxLength={200} onChange={event => edit(index, { title: event.target.value })}
                    onKeyDown={event => { if (event.key === 'Enter') event.preventDefault(); }}/>
                </label>
                <label>Notes<textarea value={row.details} maxLength={240} rows={4}
                  onChange={event => edit(index, { details: event.target.value })}/></label>
              </div> : <p>{row.details}</p>}
              {checked && (!row.title.trim() || !row.details.trim()) &&
                <p role="alert">Edit this item to add a name and notes.</p>}
            </div>;
          })}
        </fieldset>
        {reviewId && entries.some(({ row }, i) => row !== proposal.rows[i]) &&
          <p>Decide later keeps the original suggestion without your edits.</p>}
      </div>
      {stale ? <p role="alert">This view is out of date. Close it and check Needs you.</p>
        : error && <p role="alert">{error}</p>}
      {dismissing && reviewId !== undefined ? <footer>
        <p>{single ? 'Discard this suggestion without creating it?' : 'Discard all suggestions, including unselected items?'}</p>
        <button type="button" disabled={busy} onClick={() => setDismissing(false)}>Go back</button>
        <button type="button" disabled={busy || stale}
          onClick={() => save({ action: 'dismiss_work_review', review_id: reviewId })}>{discard}</button>
      </footer> : <footer>
        <p role="status">
          {!single && <strong>{summary ? 'Selected ' + summary + '. ' : 'Select at least one item. '}</strong>}
          {single && task && 'The task will appear in Work. '}
          {documents > 0 && (single ? 'The request will appear in Waiting. ' : 'Document requests appear in Waiting. ')}
          {!single && selected.length > 0 && selected.length < entries.length && reviewId && 'Unselected items will be discarded. '}
          Nothing is sent to the client.
        </p>
        {reviewId && <button className="plan-discard" type="button" disabled={busy || stale}
          onClick={() => setDismissing(true)}>{discard}</button>}
        <button type="button" disabled={busy} onClick={close}>{reviewId ? 'Decide later' : 'Cancel'}</button>
        <button className="ca-primary" disabled={busy || stale || invalid || !selected.length}>
          {busy ? 'Saving…' : single ? (task ? 'Create task' : 'Create document request') : 'Create selected (' + selected.length + ')'}
        </button>
      </footer>}
    </form>
  </AccountingDialog>;
}
