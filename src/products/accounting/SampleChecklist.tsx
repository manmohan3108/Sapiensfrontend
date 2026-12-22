import { useEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { deadlineIssue, enforceOrder, format, prerequisite, type Assignment, type Evidence, type FileCase } from './sample';

export function Tasks({ file, editable, today, save }: {
  file: FileCase; editable: boolean; today: string; save: (work: Assignment[], event: string) => void;
}) {
  const verified = file.docs.every(d => d.state === 'Verified');
  const { work } = file;
  const [error, setError] = useState<{ index: number; message: string }>();
  function change(i: number, patch: Partial<Assignment>, event: string) {
    const revised = enforceOrder(work.map((w, index) => index === i ? { ...w, ...patch } : w));
    if ('due' in patch) {
      const message = deadlineIssue(revised, file.due);
      if (message) {
        setError({ index: i, message });
        return false;
      }
      setError(undefined);
    }
    save(revised, event);
    return true;
  }
  return <>{work.map((job, i) => {
    const blocked = prerequisite(job, work);
    const due = job.due || file.due;
    return <article className="demo-job" key={i}>
      <label className="demo-task"><input type="checkbox" checked={job.done} disabled={!editable || !verified || !!blocked}
        onChange={() => change(i, { done: !job.done }, (job.done ? 'Reopened ' : 'Finished ') + job.title)} />
        <span>{job.title}<small data-warn={!job.done && due < today}>{job.owner || file.owner} · {format(due)}
          {job.once ? ' · This month only' : ' · Monthly'}</small>
          {(!verified || blocked) && <small>Waiting for {verified ? blocked : 'document verification'}</small>}</span>
      </label>
      {editable && <details><summary>Assignment</summary>
        <form className="demo-fields" onSubmit={e => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          const saved = change(i, { owner: String(form.get('owner')), due: String(form.get('due')), targetDay: String(form.get('due')).slice(-2),
            after: String(form.get('after')), once: job.custom ? form.has('once') : job.once }, 'Updated assignment · ' + job.title);
          if (saved) e.currentTarget.closest('details')?.removeAttribute('open');
        }}>
          <label>Responsible person<select name="owner" defaultValue={job.owner || ''}>
            <option value="">File owner</option><option>Arjun</option><option>Priya</option><option>Partner</option>
          </select></label>
          <label>Due date (blank uses file target)<input type="date" name="due" defaultValue={job.due} min={file.month + '-01'} max={file.due} /></label>
          <label>Start after<select name="after" defaultValue={job.after || ''}>
            <option value="">Document verification</option>{work.slice(0,i).map((w,j) => <option key={j}>{w.title}</option>)}
          </select></label>
          {job.custom && <label><input type="checkbox" name="once" defaultChecked={job.once} /> This month only</label>}
          {error?.index === i && <p role="alert">{error.message}</p>}
          <button>Save assignment</button>
        </form>
      </details>}
    </article>;
  })}</>;
}

function Extract({ name, period, id }: { name: string; period: string; id: number }) {
  const n = id * 10 + Number(period.slice(-2));
  const bank = name === 'Bank statement';
  const sales = name === 'Sales register';
  if (!bank && !sales && name !== 'Purchase register') return null;
  const entries = bank ? [
    ['03', 'NEFT credit · UTR' + (812340 + n), '₹75,000 Cr'],
    ['06', 'Transfer · RK Enterprises', '₹12,000 Dr'],
    ['11', 'Bank charges', '₹499 Dr'],
  ] : [
    ['02', (sales ? 'INV-' : 'BILL-') + (410 + n), '₹' + (64000 + 50 * n).toLocaleString('en-IN')],
    ['04', (sales ? 'INV-' : 'BILL-') + (411 + n), '₹' + (27500 + 120 * n).toLocaleString('en-IN')],
    ['09', (sales ? 'INV-' : 'BILL-') + (412 + n), '₹' + (18000 + 40 * n).toLocaleString('en-IN')],
  ];
  return <div className="demo-extract"><table>
    <caption>Sample rows · {format(period)}</caption>
    <thead><tr><th>Day</th><th>{bank ? 'Description' : 'Reference'}</th><th>Amount</th></tr></thead>
    <tbody>{entries.map(([day, detail, amount]) => <tr key={day}><td>{day}</td><td>{detail}</td><td>{amount}</td></tr>)}</tbody>
  </table></div>;
}

export function DocumentPreview({ doc, file, client, editable, verify, reject }: {
  doc: Evidence; file: FileCase; client: string; editable: boolean; verify: () => void; reject: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      root.current?.focus({ preventScroll: true });
      root.current?.scrollIntoView({ block: 'nearest' });
    });
    return () => cancelAnimationFrame(frame);
  }, [doc.file]);
  const versions = doc.versions || [];
  return <div className="demo-preview" ref={root} tabIndex={-1}>
    {doc.file ? <>
      <small>Sample extract · Version {versions.length + 1} · {client}</small>
      <h3>{doc.name} · {format(doc.period || (doc.wrong ? '2026-10' : file.month))}</h3>
      <p>{doc.summary}</p>
      <Extract name={doc.name} period={doc.period || (doc.wrong ? '2026-10' : file.month)} id={file.client} />
      <p data-warn={doc.wrong}>Expected period · {format(file.month)} · {doc.wrong ? 'Mismatch' : 'Matches'}</p>
      {editable && doc.state === 'Received' && !doc.wrong && <button className="ca-primary" onClick={verify}><Check size={16} />Verify file</button>}
      {editable && <button onClick={reject}>Require replacement</button>}
    </> : <p>Awaiting {doc.name} for {format(file.month)}.</p>}
    {!!versions.length && <section><h3>Previous versions</h3>{versions.map((v,i) =>
      <article key={i} className="demo-event"><strong>Version {i+1} · {v.file}</strong>
        <p>{v.summary}</p><small>{v.reason}</small>
        <Extract name={doc.name} period={v.period || file.month} id={file.client} /></article>)}</section>}
  </div>;
}

export function WorkOutput({ file }: { file: FileCase }) {
  return <section className="ca-register demo-detail">
    <h2>Work summary · {format(file.month)}</h2>
    <p>{file.output}</p>
    {file.docs.map((d,i) => <p className="demo-event" key={i}>{d.name} · {d.summary}<small>{d.file} · {d.state}</small></p>)}
    {file.work.map((w,i) => <small key={i}>{w.done ? '✓' : 'Pending'} {w.title} · {w.owner || file.owner}</small>)}
    {file.reviewer && <p>Reviewed by {file.reviewer} · {file.review}</p>}
  </section>;
}
