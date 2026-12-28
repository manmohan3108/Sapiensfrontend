import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { AccountingDialog } from './EntryDialog';
import { dateLabel, type Change, type Register, type WorkProposal, type WorkRow } from './register';

const sections = [
  { kind: 'Task', heading: 'Work to do' },
  { kind: 'Document', heading: 'Documents to collect' },
] as const;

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
  const [entries, setEntries] = useState(() => proposal.rows.map(row => ({
    row, selected: row.category !== 'Other',
  })));
  const selected = entries.filter(entry => entry.selected).map(entry => entry.row);
  const invalid = selected.some(row => !row.title.trim() || !row.details.trim());
  const hasDocuments = entries.some(({ row }) => row.kind === 'Document');

  function edit(index: number, fields: Partial<Pick<WorkRow, 'title' | 'details'>>) {
    setEntries(old => old.map((entry, i) => i === index
      ? { ...entry, row: { ...entry.row, ...fields } } : entry));
  }

  return <AccountingDialog title="Review work plan" className="client-review work-review" busy={busy} close={close}>
    <form onSubmit={event => {
      event.preventDefault();
      if (busy || stale || dismissing || invalid || !selected.length) return;
      save({ action: 'confirm_work', review_id: reviewId, client_id: proposal.client_id, revision: proposal.revision,
        work_month: proposal.work_month, rows: selected });
    }}>
      <div className="review-scroll">
        <strong>{client?.name}{proposal.work_month && ' · ' + dateLabel(proposal.work_month)}</strong>
        <p>Proposed by {proposer} · {assignee ? 'Will be assigned to ' + assignee.name : 'Unassigned'}</p>
        <p>Choose what to track. Open Details to read or edit each item.{hasDocuments && ' Selected documents will be marked missing until received.'}</p>
        {sections.map(({ kind, heading }) => {
          const group = entries.map((entry, index) => ({ ...entry, index })).filter(entry => entry.row.kind === kind);
          if (!group.length) return null;
          return <fieldset key={kind} disabled={busy || stale || dismissing}>
            <legend>{heading} · {group.filter(entry => entry.selected).length} of {group.length} selected</legend>
            {group.map(({ row, selected: checked, index }) => <div className="plan-item" key={index}>
              <label className="work-choice">
                <input type="checkbox" checked={checked} onChange={() => setEntries(old =>
                  old.map((entry, i) => i === index ? { ...entry, selected: !entry.selected } : entry))}/>
                <span>{row.title.trim() || 'Untitled item'}
                  {row.category && <small>{row.category === 'Other' && !checked ? 'Other · Select if needed' : row.category}
                    {row.last4 && ' · ••' + row.last4}</small>}
                </span>
              </label>
              <details>
                <summary aria-label={'Details and edit · ' + row.title}>Details <ChevronDown size={16} aria-hidden="true"/></summary>
                <div className="plan-fields">
                  <label>{kind === 'Task' ? 'Task name' : 'What to collect'}
                    <input value={row.title} maxLength={200} onChange={event => edit(index, { title: event.target.value })}
                      onKeyDown={event => { if (event.key === 'Enter') event.preventDefault(); }}/>
                  </label>
                  <label>Notes<textarea value={row.details} maxLength={240} rows={4}
                    onChange={event => edit(index, { details: event.target.value })}/></label>
                </div>
              </details>
              {checked && (!row.title.trim() || !row.details.trim()) &&
                <p role="alert">Add a name and notes in Details or uncheck this item.</p>}
            </div>)}
          </fieldset>;
        })}
      </div>
      {stale ? <p role="alert">This view is out of date. Close it and check Needs you.</p>
        : error && <p role="alert">{error}</p>}
      {dismissing && reviewId !== undefined ? <footer>
        <p>Dismiss this plan without creating any tasks or document requests?</p>
        <button type="button" disabled={busy} onClick={() => setDismissing(false)}>Go back</button>
        <button type="button" disabled={busy || stale}
          onClick={() => save({ action: 'dismiss_work_review', review_id: reviewId })}>Dismiss plan</button>
      </footer> : <footer>
        <p>Approval saves only the selected items. Nothing is sent to the client.
          {reviewId && ' Later keeps the original plan without your edits.'}</p>
        <button type="button" disabled={busy} onClick={close}>{reviewId ? 'Later' : 'Cancel'}</button>
        {reviewId && <button type="button" disabled={busy || stale} onClick={() => setDismissing(true)}>Dismiss</button>}
        <button className="ca-primary" disabled={busy || stale || invalid || !selected.length}>
          {busy ? 'Saving…' : 'Approve plan (' + selected.length + ')'}</button>
      </footer>}
    </form>
  </AccountingDialog>;
}
