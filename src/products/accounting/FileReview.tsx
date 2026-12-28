import { useEffect, useState, type FormEvent } from 'react';
import { AccountingDialog } from './EntryDialog';
import { categories, dateLabel, loadRegister, type Change, type FileDraft, type FilePreview, type Register } from './register';
import { Original } from './WorkspaceRecords';

type ReviewProps = {
  draft: FileDraft; register: Register; busy: boolean; error: string;
  save: (change: Change) => void; close: () => void; refresh?: () => void;
};

export function FileReview(props: ReviewProps) {
  const { draft, register, busy, close } = props;
  const { reference_id, source_scope, section_id } = draft;
  const firm = String(register.sapien_id);
  const [preview, setPreview] = useState<FilePreview>();
  const [failure, setFailure] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    void loadRegister(firm, controller.signal, { action: 'preview_document', reference_id, source_scope, section_id })
      .then(result => { if (!controller.signal.aborted) setPreview(result); })
      .catch(reason => { if (!controller.signal.aborted) setFailure(reason instanceof Error ? reason.message : 'Upload unavailable.'); });
    return () => controller.abort();
  }, [firm, reference_id, source_scope, section_id]);

  return <AccountingDialog className="client-review file-review" title="Review upload" busy={busy} close={close}>
    {failure ? <p role="alert">{failure}</p> : !preview ? <p role="status">Opening upload…</p> :
      draft.review_version && !preview.draft ? <p role="alert">This review has closed. Refresh Files.</p> :
      <ReviewForm {...props} preview={preview} draft={preview.draft ?? draft} />}
  </AccountingDialog>;
}

function ReviewForm({ draft, register, busy, error, save, close, refresh, preview }: ReviewProps & { preview: FilePreview }) {
  const { reference_id, source_scope } = draft;
  const firm = String(register.sapien_id);
  const linked = register.items.find(i => i.receipts?.some(r => r.reference_id === reference_id));
  const original = linked?.receipts?.find(r => r.reference_id === reference_id);
  const standalone = original?.standalone && linked?.receipts?.every(r => r.reference_id === reference_id);
  const general = source_scope === 'accounting';
  const [selected, setSelected] = useState(() => {
    if (linked) return linked.client_id;
    if (!general) return Number(source_scope.split(':')[1]);
    return register.clients.find(c => c.id === draft.client_id)?.id ?? 0;
  });
  const client = register.clients.find(c => c.id === selected);
  const [request, setRequest] = useState(linked);
  const target = request?.id || 0;
  const requests = register.items.filter(i => i.kind === 'Document' && i.client_id === selected && i.status !== 'Processed');
  const stale = request && register.items.find(i => i.id === target)?.updated_at !== request.updated_at;
  const [start, setStart] = useState(original?.covered_from || draft.covered_from || '');
  const [end, setEnd] = useState(original?.covered_to || draft.covered_to || '');
  const [period, setPeriod] = useState(linked?.work_month ?? draft.work_month ?? '');
  const month = request && !standalone ? request.work_month : period;
  const conflict = month && ((start && start.slice(0, 7) > month) || (end && end.slice(0, 7) < month));
  const duplicate = !linked && register.items.find(i => i.client_id === selected && preview.matches.includes(i.id));
  const accounts = client?.bank_accounts || [];
  const suffix = original?.last4 || draft.last4;
  const matching = accounts.filter(a => a.last4 === suffix && (!original || a.bank === original.bank));
  const account = matching.length === 1 ? accounts.indexOf(matching[0]) : -1;
  const replacing = request?.receipts?.[0] && request.receipts[0].reference_id !== reference_id;
  const locked = busy || !!refresh;
  const changed = stale || (linked && linked.id !== target);
  const unavailable = !!changed || request?.status === 'Processed';

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (locked || !client || unavailable || conflict) return;
    const form = new FormData(event.currentTarget);
    const bank = form.has('account') ? accounts[Number(form.get('account'))] : undefined;
    save({ action: 'confirm_document', client_id: client.id, source_scope, reference_id,
      review_version: draft.review_version,
      category: String(form.get('category')), bank: bank?.bank || '', last4: bank?.last4 || '',
      covered_from: start, covered_to: end, work_month: month, verified_original: form.has('verified'),
      ...(request ? { item_id: request.id, updated_at: request.updated_at } : {}) });
  }

  return <form onSubmit={submit} onKeyDown={event => {
        if (event.key === 'Enter' && event.target instanceof HTMLInputElement) event.preventDefault();
      }}>
        <div className="review-scroll">
          <Original firm={firm} scope={source_scope} reference={reference_id} name={preview.name}/>
          <small>Uploaded {dateLabel(preview.observed_at)} · {general ? 'General' : client?.name}</small>
          {!preview.complete && <p role="alert">Only part of the file could be read. Check the original.</p>}
          <details open className="file-evidence">
            <summary>Source excerpts · selected rows and columns</summary>
            {preview.examples.map((row, index) => <p key={index}><strong>{row.location}</strong> {row.text}</p>)}
            {!preview.examples.length && <p>No readable examples. Check the original.</p>}
            {preview.warnings.map((warning, index) => <small key={index}>{warning}</small>)}
          </details>
          {draft.category && !linked && <small>Sapien suggested these details. Check them against the original.</small>}
          {draft.warning && <p role="alert">{draft.warning}</p>}
          <fieldset disabled={locked}>
            {general && <label>Client<select required disabled={!!linked && !standalone} value={selected || ''}
              onChange={e => { setSelected(Number(e.target.value)); if (!linked) setRequest(undefined); }}>
              <option value="">Choose a client</option>
              {register.clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select><small>{register.clients.length ? 'The original stays in General.' : 'Add a client first, then return to Documents.'}</small></label>}
            <label>Document type<select required name="category" defaultValue={original?.category || draft.category || ''}>
              <option value="">Choose type</option>{categories.map(name => <option key={name}>{name}</option>)}
            </select></label>
            {!!accounts.length && <label>Account (optional)<select key={selected + ':' + client?.version} name="account" defaultValue={account}>
              <option value="-1">No account linked</option>
              {accounts.map((a, i) => <option value={i} key={i}>{a.bank} ••{a.last4}</option>)}
            </select></label>}
            {suffix && account < 0 && client && <small role="alert">Check the account ending {suffix} against this client's profile.</small>}
            <div className="review-grid">
              <label>Covered from<input type="date" value={start} onChange={e => setStart(e.target.value)}/></label>
              <label>Covered to<input type="date" min={start || undefined} value={end} onChange={e => setEnd(e.target.value)}/></label>
            </div>
            {duplicate && <p role="alert">Identical content previously received for {duplicate.title}. Check Files before saving.</p>}
            {changed ? <p role="alert">The register changed. Close this review and check the saved entry in Files.</p>
              : unavailable ? <p role="alert">Reopen the processed entry before correcting it.</p> :
              linked ? <p>Linked to {linked.title} · {linked.work_month || 'No period'}</p> :
              !!requests.length && <label>Document request<select value={target}
                onChange={e => setRequest(requests.find(i => i.id === Number(e.target.value)))}>
                <option value={0}>Save without linking a request</option>
                {requests.map(i => <option key={i.id} value={i.id}>{i.title} · {i.work_month || 'No period'} · {i.status}</option>)}
              </select></label>}
            {((!request && !linked) || standalone) && <label>Work period (optional)<input type="month" value={period} onChange={e => setPeriod(e.target.value)}/></label>}
            {linked && linked.client_id !== selected && <label className="file-check"><input type="checkbox" required key={selected}/>
              Move this filing to {client?.name} and use their default assignee. Keep the previous classification in history.</label>}
            {conflict && <p role="alert">Coverage falls outside {dateLabel(month)}. Check the dates or choose another entry.</p>}
            {replacing && <label className="file-check"><input type="checkbox" required key={target}/>
              Replace the current file and keep the earlier version in history.</label>}
            {(!preview.complete || !preview.examples.length) && <label className="file-check">
              <input type="checkbox" name="verified" required/>I checked the original file.</label>}
            {client && !linked && <small>{request ? 'This marks the request received.' : 'This files the original separately.'} Check the client and period before saving.</small>}
          </fieldset>
        </div>
        {error && <p role="alert">{error}</p>}
        <footer><button type="button" disabled={busy} onClick={close}>Cancel</button>
          {draft.review_version && !changed && <button type="button" disabled={busy}
            onClick={() => save({ action: 'dismiss_document_review', reference_id, review_version: draft.review_version! })}>
            Dismiss suggestion</button>}
          {refresh ? <button type="button" disabled={busy} onClick={refresh}>Refresh register</button> :
            <button className="ca-primary" disabled={locked || !client || !!conflict || unavailable}>
              {busy ? 'Saving…' : linked ? 'Save correction' : 'Confirm file'}</button>}
        </footer>
      </form>;
}
