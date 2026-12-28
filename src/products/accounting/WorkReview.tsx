import { useState } from 'react';
import { AccountingDialog } from './EntryDialog';
import { dateLabel, type Change, type Register, type WorkProposal } from './register';

export function WorkReview({ proposal, register, busy, error, save, close }: {
  proposal: WorkProposal; register: Register; busy: boolean; error: string;
  save: (change: Change) => void; close: () => void;
}) {
  const client = register.clients.find(c => c.id === proposal.client_id);
  const assignee = register.team.find(m => m.id === client?.member_id);
  const stale = !client || proposal.revision !== register.revision;
  const [selected, setSelected] = useState(() => proposal.rows.map(() => true));
  const count = selected.filter(Boolean).length;
  return <AccountingDialog title="Review proposed work" className="client-review work-review" busy={busy} close={close}>
    <form onSubmit={event => {
      event.preventDefault();
      if (busy || stale || !count) return;
      const fields = new FormData(event.currentTarget);
      const rows = proposal.rows.flatMap((row, i) => selected[i] ? [{
        ...row, title: String(fields.get('title' + i)).trim(), details: String(fields.get('details' + i)).trim(),
      }] : []);
      save({ action: 'confirm_work', client_id: proposal.client_id, revision: proposal.revision,
        work_month: proposal.work_month, rows });
    }}>
      <div className="review-scroll">
        <strong>{client?.name} · {proposal.work_month ? dateLabel(proposal.work_month) : 'No period'}</strong>
        <p>{assignee ? 'Assigned to ' + assignee.name : 'Unassigned'} · Tasks go to Work and requests to Files.
          Nothing will be sent to the client.</p>
        {proposal.rows.map((row, i) => <fieldset key={i} disabled={busy || stale}>
          <label className="work-choice">
            <input type="checkbox" checked={selected[i]} onChange={() =>
              setSelected(old => old.map((value, index) => index === i ? !value : value))}/>
            {row.kind === 'Task' ? 'Task' : 'Request · ' + row.category + (row.last4 ? ' ••' + row.last4 : '')}
          </label>
          <label>Title<input name={'title' + i} defaultValue={row.title} required maxLength={200} disabled={!selected[i]}/></label>
          <label>Reason<textarea name={'details' + i} defaultValue={row.details} required maxLength={240}
            rows={2} disabled={!selected[i]}/></label>
        </fieldset>)}
      </div>
      {stale ? <p role="alert">The register changed. Check Work and Files before requesting a fresh proposal.</p>
        : error && <p role="alert">{error}</p>}
      <footer>
        <button type="button" disabled={busy} onClick={close}>Cancel</button>
        <button className="ca-primary" disabled={busy || stale || !count}>
          {busy ? 'Saving…' : 'Create selected (' + count + ')'}</button>
      </footer>
    </form>
  </AccountingDialog>;
}
