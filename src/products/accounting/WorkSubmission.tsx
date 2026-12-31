import { useState } from 'react';
import { FormattedText } from '../../app/components/shared/FormattedText';
import { Original } from './WorkspaceRecords';
import { currentReceipt, dateLabel, type Change, type Item, type Register } from './register';

export type SubmissionMode = 'view' | 'submit' | 'return';

type Props = {
  openLatest?: () => void;
  mode: SubmissionMode; setMode: (mode: SubmissionMode) => void;
  item: Item; register: Register; sapien: string; busy: boolean;
  save: (change: Change) => void; edit?: () => void; refresh?: () => void; error?: string; assignee?: string;
};

export function WorkSubmission({ item, register, sapien, busy, save, edit, mode, setMode, refresh, error, assignee, openLatest }: Props) {
  const [feedback, setFeedback] = useState('');
  const [copyStatus, setCopyStatus] = useState('');
  const versions = item.submissions ?? [];
  const latest = versions[0];
  const automatic = latest?.by_sapien && register.automatic_revisions;
  const open = item.status === 'Open';
  const review = item.status === 'In review';
  const files = register.items.filter(row => row.kind === 'Document' && row.client_id === item.client_id)
    .flatMap(row => {
      const file = currentReceipt(row);
      return file?.receipt_id && file.status !== 'unavailable' ? [{ id: file.receipt_id, file, title: row.title }] : [];
    });
  const version = { id: item.id, updated_at: item.updated_at };
  const status = (status: string) => save({ action: 'status', ...version, status });
  const missing = latest?.receipt_ids.some(id => !files.some(f => f.id === id));

  function report(submission: typeof versions[number], current = false) {
    return <>
      {!current && <small>Submitted by {submission.by_sapien ? sapien : 'you'} · {dateLabel(submission.submitted_at)}</small>}
      <p className="result-summary">{submission.summary}</p>
      {submission.decision_needed && <section className="work-decision">
        <strong>For your decision</strong>
        <div className="ca-details">{submission.decision_needed}</div>
      </section>}
      <FormattedText text={submission.result}/>
      {!!submission.receipt_ids.length && <section className="work-sources">
        <strong>Supporting files</strong>
        {submission.receipt_ids.map(id => {
          const source = files.find(f => f.id === id);
          return source ? <Original key={id} firm={String(register.sapien_id)} scope={source.file.source_scope}
            reference={source.file.reference_id} name={source.file.name || source.title}/> :
            <small key={id}>A supporting file was replaced or is unavailable.</small>;
        })}
      </section>}
      {submission.feedback && <p className="ca-details"><strong>Changes requested</strong><br/>{submission.feedback}</p>}
    </>;
  }

  if (mode === 'submit') return <form onSubmit={event => {
    event.preventDefault();
    if (openLatest) return;
    const data = new FormData(event.currentTarget);
    save({ action: 'submit_work', ...version, summary: String(data.get('summary')), result: String(data.get('result')),
      decision_needed: String(data.get('decision_needed')), receipt_ids: data.getAll('receipt').map(Number) });
  }}>
    {latest?.feedback && <p className="ca-details">Requested changes · {latest.feedback}</p>}
    <label>What was done?<input name="summary" required maxLength={300} defaultValue={latest?.summary}/></label>
    <label>Work for review<textarea name="result" required rows={7} maxLength={8000} defaultValue={latest?.result}
      placeholder="Include the actual results, figures or findings. You can paste a Markdown table."/></label>
    <label>Decisions needed (optional)<textarea name="decision_needed" rows={2} maxLength={600}
      defaultValue={latest?.decision_needed}/></label>
    {missing && <p role="alert">Some previous evidence is unavailable. Check the supporting files before resubmitting.</p>}
    {!!files.length && <details className="work-files"><summary>Choose supporting files ({files.length} available)</summary>
      {files.map(({ id, file, title }) => <label key={id}>
        <input name="receipt" type="checkbox" value={id} defaultChecked={latest?.receipt_ids.includes(id)}/>
        {title} · {file.name}</label>)}
    </details>}
    {openLatest ? <>
      <p role="alert">This work changed while you were editing. Your draft is still here. Copy it before opening the latest version.</p>
      <span role="status">{copyStatus}</span>
      <footer><button type="button" onClick={openLatest}>Open latest</button>
        <button type="button" className="ca-primary" onClick={async event => {
          const data = new FormData(event.currentTarget.form!);
          const names = data.getAll('receipt').map(id => files.find(row => row.id === Number(id))?.title);
          try {
            await navigator.clipboard.writeText([data.get('summary'), data.get('result'), data.get('decision_needed'),
              ...names].filter(Boolean).join('\n\n'));
            setCopyStatus('Draft copied.');
          } catch { setCopyStatus('Select and copy the text in each field.'); }
        }}>Copy draft</button></footer>
    </> : <>
      <p>Submitting saves this version in Needs you for review. Nothing is sent to the client.</p>
      <footer><button type="button" disabled={busy} onClick={() => setMode('view')}>Cancel</button>
        <button disabled={busy} className="ca-primary">Submit for review</button></footer>
    </>}
  </form>;

  const history = versions.length > 1 && <details><summary>Previous submissions ({versions.length - 1})</summary>
    {versions.slice(1).map(submission => <section key={submission.submitted_at}>{report(submission)}</section>)}
  </details>;

  if (review && latest) {
    const client = register.clients.find(row => row.id === item.client_id);
    return <>
      <div className="result-body" tabIndex={0} role="region" aria-label="Submitted work">
        <div className="result-context">
          <strong>{client?.name}{item.work_month && ' · ' + dateLabel(item.work_month)}</strong>
          <span>Submitted by {latest.by_sapien ? sapien : 'you'} · {dateLabel(latest.submitted_at)}</span>
        </div>
        {versions[1]?.feedback && <details><summary>Your last feedback</summary>
          <p className="ca-details">{versions[1].feedback}</p></details>}
        {report(latest, true)}
        <details><summary>Task details</summary>
          {assignee && <p>Assigned to {assignee}</p>}
          {item.due && <p>Due {dateLabel(item.due)}</p>}
          <p className="ca-details">{item.details}</p>
        </details>
        {history}
      </div>
      <div className="result-actions">
        {error && <p role="alert">{error}</p>}
        {mode === 'return' ? <form onSubmit={event => {
          event.preventDefault();
          save({ action: 'status', ...version, status: 'Open', feedback: feedback.trim() });
        }}>
          <label>What should change?<textarea autoFocus required maxLength={1000} rows={3} value={feedback}
            onChange={event => setFeedback(event.target.value)}/></label>
          <footer>
            <small>{automatic ? `${sapien} will receive your feedback and can submit a new version for review.`
              : latest.by_sapien ? 'Automatic revisions are off. Feedback will be saved for manual revision.'
              : 'This reopens the task so you can revise your work.'}</small>
            <button type="button" disabled={busy} onClick={() => setMode('view')}>Cancel</button>
            <button className="ca-primary" disabled={busy || !feedback.trim()}>
              {busy ? 'Saving…' : automatic ? `Send to ${sapien}` : 'Save feedback'}</button>
          </footer>
        </form> : <footer>
          <small>{missing ? 'Approval is blocked. Restore the missing file or request a revision with current evidence.' :
            'Approval applies to this version only. Nothing is posted, filed or sent.'}</small>
          <button disabled={busy} onClick={() => setMode('return')}>Request changes</button>
          <button className="ca-primary" disabled={busy || missing} onClick={() => status('Approved')}>Approve work</button>
        </footer>}
      </div>
    </>;
  }

  return <>
    {latest && (open ? <>
      <div role="status" className="work-decision">
        <strong>{latest.revision_pending ? `Revision requested from ${sapien}` : 'Changes requested'}</strong>
        <div className="ca-details">{latest.feedback}</div>
        {latest.revision_pending ? <p>{automatic ? 'Check Needs you for the revised work. No chat message needed.'
          : 'Automatic revisions are paused. You can revise this work yourself.'}</p> :
          latest.by_sapien && <p>{automatic ? `Send this feedback to ${sapien} for a revised version.`
            : 'Automatic revisions are off. You can revise the work yourself.'}</p>}
      </div>
      <details><summary>Last submission</summary>{report(latest)}</details>
    </> : report(latest))}
    {history}
    {open && latest?.revision_pending && <footer>
      <button disabled={busy} onClick={() => setMode('submit')}>Revise myself</button>
      <button className="ca-primary" disabled={busy} onClick={refresh}>
      {busy ? 'Checking…' : 'Check for revision'}</button></footer>}
    {open && !latest?.revision_pending && <footer>
      <button disabled={busy} onClick={edit}>Edit instructions</button>
      <button className={automatic && latest.feedback ? '' : 'ca-primary'} disabled={busy} onClick={() => setMode('submit')}>
        {latest ? 'Revise submission' : 'Add work for review'}</button>
      {automatic && latest.feedback && <button className="ca-primary" disabled={busy}
        onClick={() => save({ action: 'request_revision', ...version })}>Send to {sapien}</button>}
    </footer>}
    {review && !latest && <>
      <p>This earlier review has no submitted results. Reopen it to add the work before approval.</p>
      <footer><button disabled={busy} onClick={() => status('Open')}>Reopen task</button></footer>
    </>}
    {item.status === 'Approved' && <>
      <p>Mark complete only when the work is finished.</p>
      <footer><button disabled={busy} onClick={() => status('In review')}>Review again</button>
        <button className="ca-primary" disabled={busy} onClick={() => status('Completed')}>Mark completed</button></footer>
    </>}
    {item.status === 'Completed' && <footer><button disabled={busy} onClick={() => status('Approved')}>Back to approved</button></footer>}
  </>;
}
