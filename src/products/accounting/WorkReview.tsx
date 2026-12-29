import { useId, useState } from 'react';
import { ChevronDown } from 'lucide-react';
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
  const planId = useId();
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
        <p>Choose what to track. Open Details to read notes or edit an item.</p>
        <fieldset disabled={busy || stale || dismissing}>
          <table className="plan-table" aria-label="Proposed work">
            <thead><tr>
              <th scope="col">Select</th><th scope="col">Type</th><th scope="col">Proposed item</th>
              <th scope="col"><span className="sr-only">Details</span></th>
            </tr></thead>
            {entries.map(({ row, selected: checked }, index) => {
              const id = planId + '-' + index;
              const title = row.title.trim() || 'Untitled item';
              const open = expanded === index;
              return <tbody key={id}>
                <tr className="plan-item">
                  <td className="plan-select"><label>
                    <input type="checkbox" id={id} checked={checked} onChange={() => setEntries(old =>
                      old.map((entry, i) => i === index ? { ...entry, selected: !entry.selected } : entry))}/>
                  </label></td>
                  <td className="plan-kind"><span>{row.kind}</span></td>
                  <td className="plan-title">
                    <label htmlFor={id}>{title}</label>
                    {row.category && <small>{row.category === 'Other' && !checked ? 'Other · Select if needed' : row.category}
                      {row.last4 && ' · ••' + row.last4}</small>}
                    {checked && (!row.title.trim() || !row.details.trim()) &&
                      <p role="alert">Add a name and notes in Details or uncheck this item.</p>}
                  </td>
                  <td className="plan-toggle">
                    <button type="button" aria-expanded={open} aria-label={'Details and edit · ' + title}
                      onClick={() => setExpanded(open ? undefined : index)}>
                      Details <ChevronDown size={16} aria-hidden="true"/>
                    </button>
                  </td>
                </tr>
                {open && <tr><td colSpan={4} className="plan-fields">
                  <label>{row.kind === 'Task' ? 'Task name' : 'What to collect'}
                    <input value={row.title} maxLength={200} onChange={event => edit(index, { title: event.target.value })}
                      onKeyDown={event => { if (event.key === 'Enter') event.preventDefault(); }}/>
                  </label>
                  <label>Notes<textarea value={row.details} maxLength={240} rows={4}
                    onChange={event => edit(index, { details: event.target.value })}/></label>
                </td></tr>}
              </tbody>;
            })}
          </table>
        </fieldset>
        {reviewId && <p>Later keeps the original plan without your edits.</p>}
      </div>
      {stale ? <p role="alert">This view is out of date. Close it and check Needs you.</p>
        : error && <p role="alert">{error}</p>}
      {dismissing && reviewId !== undefined ? <footer>
        <p>Dismiss this plan without creating any tasks or document requests?</p>
        <button type="button" disabled={busy} onClick={() => setDismissing(false)}>Go back</button>
        <button type="button" disabled={busy || stale}
          onClick={() => save({ action: 'dismiss_work_review', review_id: reviewId })}>Dismiss plan</button>
      </footer> : <footer>
        <p role="status"><strong>{summary ? 'Approval creates ' + summary + '.' : 'Select an item to approve.'}</strong>
          {documents > 0 && ' Document requests appear in Waiting.'} Nothing is sent to the client.</p>
        <button type="button" disabled={busy} onClick={close}>{reviewId ? 'Later' : 'Cancel'}</button>
        {reviewId && <button type="button" disabled={busy || stale} onClick={() => setDismissing(true)}>Dismiss</button>}
        <button className="ca-primary" disabled={busy || stale || invalid || !selected.length}>
          {busy ? 'Saving…' : 'Approve plan'}</button>
      </footer>}
    </form>
  </AccountingDialog>;
}
