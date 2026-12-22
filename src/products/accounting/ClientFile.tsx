import { useState, type FormEvent } from 'react';
import { ArrowLeft, ChevronRight, FileText, Send } from 'lucide-react';
import { DocumentPreview, Tasks, WorkOutput } from './SampleChecklist';
import { previousVersion, nextTask, followUp, monthEnd, next, format, receive, status, type Client, type Evidence, type FileCase } from './sample';

const tabs = ['Checklist', 'Documents', 'Communication', 'History'] as const;
export type Tab = typeof tabs[number];
type Props = {
  client: Client; file: FileCase; today: string; tab: Tab; show: (tab: Tab, doc?: number) => void;
  documentIndex?: number; edit: () => void;
  update: (patch: Partial<FileCase>, event: string) => void; back: () => void;
};

function AddLine({ label, add }: { label: string; add: (name: string) => void }) {
  return <form className="demo-inline" onSubmit={event => {
    event.preventDefault();
    const input = event.currentTarget.elements.namedItem('name') as HTMLInputElement;
    if (input.value.trim()) { add(input.value.trim()); input.value = ''; }
  }}>
    <input name="name" aria-label={label} placeholder={label + '…'} required maxLength={100} />
    <button>Add</button>
  </form>;
}

export function ClientFile({ client, file, today, tab, show, update, back, documentIndex, edit }: Props) {
  const { docs, work, notes, review } = file;
  const [preview, setPreview] = useState(documentIndex);
  const [reviewer, setReviewer] = useState('K. Sharma');
  const message = file.draft || '';
  const requesting = !!file.requesting;
  const date = followUp(file);
  const [reason, setReason] = useState('');
  const editable = review === 'Open' || review === 'Changes requested';
  const outstanding = docs.filter(d => d.wrong || d.state === 'Missing' || d.state === 'Requested');
  const expected = docs.filter(d => d.state === 'Requested');
  const complete = docs.every(d => d.state === 'Verified');
  const ready = complete && work.every(w => w.done);
  const reviewable = review === 'In review';
  const suggestion = 'Hi ' + client.contact + ', ' + (docs.some(d => d.wrong) ? 'the last file covers a different month. ' : '') +
    'Please share the following for ' + format(file.month) + (file.due < today ? ' as soon as possible' : ' by ' + format(file.due)) + ' — ' + outstanding.map(d => d.name).join(', ') + '. Thank you.';
  const stale = !!message.trim() && (requesting || file.requestBasis !== undefined) &&
    (file.requestBasis !== suggestion || !outstanding.length);
  const normalise = (value = '') => value.trim().replace(/\s+/g, ' ');
  const needsRevision = review === 'Changes requested' && normalise(file.output) === normalise(file.returnedOutput);
  function request() {
    if (message.trim() && message !== suggestion && !window.confirm('Replace your unsent draft with this request?')) return;
    update({ requesting: true, draft: suggestion, requestBasis: suggestion }, '');
    show('Communication');
  }
  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!message.trim() || stale) return;
    const requestDocs = outstanding.length && new FormData(event.currentTarget).has('request');
    const followUpDate = new Date(today + 'T00:00:00Z');
    followUpDate.setUTCDate(followUpDate.getUTCDate() + 2);
    update({
      draft: '', requesting: false, requestBasis: undefined,
      ...(requestDocs && (!date || date <= today)
        ? { reminder: followUpDate.toISOString().slice(0, 10), promise: '' } : {}),
      notes: [...notes, { from: 'You', text: message.trim() }],
      docs: requestDocs ? docs.map(d => outstanding.includes(d) ? { ...(d.file ? previousVersion(d, 'Requested correct period on ' + today) : d), state: 'Requested' } : d) : docs,
    }, requestDocs ? 'Requested ' + outstanding.map(d => d.name).join(', ') : 'Sent a sample message');

  }
  function reply() {
    update({
      promise: '', reminder: '',
      docs: docs.map(d => d.state === 'Requested' ? receive(d, file.month, client.id) : d),
      notes: [...notes, { from: client.contact, text: 'Here are the requested files for ' + format(file.month) + '. Please confirm receipt.' }],
    }, 'Received ' + expected.map(d => d.name).join(', ') + ' from ' + client.contact);
    show('Documents', docs.findIndex(d => d.state === 'Requested'));
  }
  function replace(index: number, doc: Evidence, event: string) {
    const updated = docs.map((d, i) => i === index ? doc : d);
    update({ docs: updated, ...(updated.some(d => d.state === 'Requested') ? {} : { promise: '', reminder: '' }),
      ...(doc.state === 'Missing' ? { work: work.map(job => ({ ...job, done: false })), output: '' } : {}) }, event);
    setPreview(undefined);
  }
  const nextDoc = docs.findIndex(d => d.state === 'Received');
  const task = nextTask(file);
  const guidance = review === 'Completed' ? 'Closed for this month. The client stays on the monthly schedule.'
    : review === 'Approved' ? 'Record completion after the work is delivered. No return is filed here.'
    : reviewable ? 'Review the evidence and checklist, then approve or return with a reason.'
    : expected.length && expected.length === outstanding.length ? 'Waiting for ' + client.contact + '. ' +
      (date ? 'Follow-up ' + format(date) : 'Schedule a follow-up in Communication or simulate a reply.')
    : outstanding.length ? outstanding.map(d => d.name + (d.wrong ? ' covers ' + format(d.period || '2026-10') + ' instead of ' + format(file.month) : ' needed')).join(' · ')
    : !complete ? 'Check each file against the client and period before starting work.'
    : ready ? 'All checklist items are complete. Send this file for partner review.'
    : task ? 'Next up — ' + task.title : 'Resolve blocked task dependencies.';
  return <>
    <button onClick={back}><ArrowLeft size={16} />Back to list</button>
    <header className="ca-title"><div><h1>{client.name}</h1><p>{client.contact}{client.email && ' · ' + client.email}</p>
      <p>{file.service} · Monthly · {file.owner} · Target {format(file.due)}</p></div>
      <button onClick={edit}>Edit current profile</button><b className="demo-tag">{status(file)}</b></header>
    {editable && <details className="demo-target">
      <summary>Change target date</summary>
      <form className="demo-inline" onSubmit={e => {
        e.preventDefault();
        const due = String(new FormData(e.currentTarget).get('due'));
        update({ due, targetDay: due.slice(-2) }, 'Target date moved to ' + format(due));
        e.currentTarget.closest('details')?.removeAttribute('open');
      }}>
        <input name="due" type="date" aria-label="Internal target date" required defaultValue={file.due} max={monthEnd(next(file.month))} min={work.reduce((min, w) => w.due && w.due > min ? w.due : min, file.month + '-01')} />
        <button>Save date</button>
      </form>
    </details>}
    <section className="demo-guide" aria-label="Next step">
      <div><h2>{format(file.month)}</h2><p>{guidance}</p></div>
      {editable && (expected.length && expected.length === outstanding.length
        ? <button className="ca-primary" onClick={reply}>Simulate client reply</button>
        : outstanding.length ? <button className="ca-primary" onClick={request}>Draft request</button>
        : !complete ? <button className="ca-primary" onClick={() => { setPreview(nextDoc); show('Documents', nextDoc); }}>Review next file</button>
        : ready && tab !== 'Checklist' ? <button className="ca-primary" onClick={() => show('Checklist')}>Review summary</button>
        : tab !== 'Checklist' && <button className="ca-primary" onClick={() => show('Checklist')}>Open checklist</button>)}
      {review === 'Approved' && <button className="ca-primary" onClick={() => update({ review: 'Completed' }, 'Work marked delivered')}>Mark delivered</button>}
    </section>
    {editable && ready && tab === 'Checklist' && <section className="ca-register demo-detail">
      <label>Work summary for the partner<textarea rows={3} value={file.output || ''} onChange={e => update({ output: e.target.value }, '')} placeholder="Record the result and any unresolved differences…" /></label>
      {needsRevision && <p role="status">Update the summary to explain how you addressed the reviewer’s feedback.</p>}
      <button className="ca-primary" disabled={!file.output?.trim() || needsRevision} onClick={() => update({ review: 'In review', reviewer: '' }, 'Submitted for partner review')}>Submit for review</button>
    </section>}
    {!editable && <WorkOutput file={file} />}
    {review === 'Changes requested' && <p className="demo-alert">{file.history.find(h => h.startsWith('Returned'))}</p>}
    <nav className="ca-tabs" aria-label="Client file">
      {tabs.map(key => <button key={key} aria-current={tab === key ? 'page' : undefined} onClick={() => show(key)}>{key}</button>)}
    </nav>
    <section className="ca-register demo-detail">
      {tab === 'Checklist' && <>
        <h2>Monthly work · {work.filter(w => w.done).length}/{work.length}</h2>
        <button className="demo-step" onClick={() => show('Documents')}><FileText size={17} />Verify documents · {docs.filter(d => d.state === 'Verified').length}/{docs.length}<ChevronRight size={16} /></button>
        <Tasks file={file} today={today} editable={editable} save={(work, event) => update({ work }, event)} />
        {editable && <AddLine label="Add a task" add={title => {
          if (work.some(w => w.title === title)) { window.alert('Task already exists.'); return; }
          update({ work: [...work, { title, done: false, custom: true }] }, 'Added ' + title);
        }} />}
      </>}
      {tab === 'Documents' && <>
        <h2>Documents · {format(file.month)}</h2>
        {docs.map((doc, i) => <article key={i} className="demo-document">
          <div><strong>{doc.name}</strong><small>{doc.file || 'No file yet'}</small></div>
          <span data-warn={doc.wrong}>{doc.wrong ? 'Wrong period' : doc.state}</span>
          {!doc.file && editable && <button onClick={() => {
            replace(i, receive(doc, file.month, client.id), 'Received ' + doc.name);
            setPreview(i);
          }}>Simulate receipt</button>}
          <button aria-expanded={preview === i} onClick={() => setPreview(preview === i ? undefined : i)}>{preview === i ? 'Hide' : 'Inspect'}</button>
          {preview === i && <DocumentPreview doc={doc} file={file} client={client.name} editable={editable}
            verify={() => replace(i, { ...doc, state: 'Verified' }, 'Verified ' + doc.file)}
            reject={() => {
              if (work.some(w => w.done) && !window.confirm('Replacing evidence reopens the checklist and clears the work summary. Continue?')) return;
              replace(i, previousVersion(doc, 'Rejected on ' + today), 'Replacement needed for ' + doc.file);
            }} />}
        </article>)}
        {editable && <AddLine label="Additional document" add={name => {
          if (docs.some(d => d.name.toLowerCase() === name.toLowerCase())) { window.alert('Document already listed.'); return; }
          update({ docs: [...docs, { name, state: 'Missing', custom: true }] }, 'Added requirement · ' + name);
        }} />}
      </>}
      {tab === 'Communication' && <>
        <h2>Sample conversation · {client.contact}</h2>
        {notes.map((note, index) => <article key={index} className="demo-message" data-incoming={note.from === client.contact}>
          <strong>{note.from}</strong><p>{note.text}</p></article>)}
        {!notes.length && <p>No messages yet this month.</p>}
        {!!expected.length && <details className="demo-schedule" open>
          <summary>{date ? (date <= today ? 'Follow-up due · ' : 'Next follow-up · ') + format(date) : 'Schedule follow-up'}</summary>
          <form key={date} className="demo-fields" onSubmit={e => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            const promise = String(data.get('promise'));
            const reminder = String(data.get('reminder'));
            update({ promise, reminder, notes: promise && promise !== file.promise
              ? [...notes, { from: client.contact, text: 'I will send the remaining files by ' + format(promise) + '.' }] : notes },
              'Reminder ' + (reminder || 'cleared') + ' · Client commitment ' + (promise || 'none'));
          }}>
            <label>Client promised by<input name="promise" type="date" defaultValue={file.promise} /></label>
            <label>Remind on<input name="reminder" type="date" defaultValue={file.reminder} /></label>
            <button>Save dates</button>
          </form>
          <small>Reminders appear on Today and wait until the promised date. Nothing sends automatically.</small>
        </details>}
        <form onSubmit={send} className="demo-compose">
          {stale && <div className="demo-alert">
            <p role="alert">This request is out of date. Your draft has been kept.</p>
            {!!outstanding.length && <button type="button" onClick={request}>Refresh request</button>}
            <button type="button" onClick={() => {
              if (window.confirm('Discard this outdated request?')) update({ draft: '', requesting: false, requestBasis: undefined }, '');
            }}>Discard draft</button>
          </div>}
          <label>Message to {client.contact}<textarea name="message" required rows={4} maxLength={2000} value={message} onChange={e => update(e.target.value.trim() ? { draft: e.target.value } : { draft: '', requesting: false, requestBasis: undefined }, '')} /></label>
          {!!outstanding.length && <label className="demo-task">
            <input type="checkbox" name="request" checked={requesting} disabled={stale} onChange={e => update({ requesting: e.target.checked,
              requestBasis: e.target.checked ? suggestion : file.requestBasis }, '')} />Request all outstanding files ({outstanding.length}) · Next reminder in two days unless already scheduled</label>}
          <button className="ca-primary" disabled={!message.trim() || stale}><Send size={15} />Send in demo</button>
          {!!expected.length && <button type="button" onClick={request}>Draft reminder</button>}
        </form>
      </>}
      {tab === 'History' && <><h2>Activity · newest first</h2>{file.history.map((event, i) => <p className="demo-event" key={i}>{event}</p>)}</>}
    </section>
    {reviewable && <section className="ca-register demo-detail">
      <h2>Partner decision</h2><p>Approval is recorded only in this sample firm.</p>
      <label>Reviewer<select value={reviewer} onChange={e => setReviewer(e.target.value)}><option>K. Sharma</option><option>A. Das</option></select></label>
      <label>Reason for returning work<input name="reason" value={reason} onChange={e => setReason(e.target.value)} /></label>
      <button disabled={!reason.trim()} onClick={() => { setReason(''); update({ review: 'Changes requested', reviewer, returnedOutput: file.output,
        work: [...work, { title: reason.trim(), done: false, once: true }] }, 'Returned by ' + reviewer + ' · ' + reason.trim()); }}>Return for changes</button>
      <button className="ca-primary" onClick={() => update({ review: 'Approved', reviewer }, reviewer + ' approved the checklist')}>Approve work</button>
    </section>}
  </>;
}
