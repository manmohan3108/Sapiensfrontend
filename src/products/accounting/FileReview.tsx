import { useEffect, useState, type FormEvent } from 'react';
import { ChevronRight, FileText, FolderOpen, ListChecks } from 'lucide-react';
import { DOCUMENT_ACCEPT, uploadDocument } from '../../app/core/services/documentService';
import { AccountingDialog } from './EntryDialog';
import { categories, currentReceipt, dateLabel, loadRegister, type Change, type FileDraft, type FilePreview, type Item, type Register } from './register';
import { Original } from './WorkspaceRecords';

type ReviewProps = {
  draft: FileDraft; requested?: Item; register: Register; busy: boolean; error: string;
  save: (change: Change) => Promise<void>; close: () => void; refresh?: () => void;
};

export type FileSelection = FileDraft | Item | { file: FileDraft; request: Item } | { clientId: number };

export function FileReview({ draft, ...props }: Omit<ReviewProps, 'draft'> & { draft: FileSelection }) {
  const [uploaded, setUploaded] = useState<FileDraft>();
  if ('file' in draft) return <ReviewUpload {...props} draft={draft.file} requested={draft.request}/>;
  if ('clientId' in draft) return <RequestUpload clientId={draft.clientId} register={props.register} close={props.close}
    busy={props.busy} ready={async () => props.close()}/>;
  if ('kind' in draft) {
    if (!uploaded) return <RequestUpload request={draft} clientId={draft.client_id} register={props.register} close={props.close}
      busy={props.busy} ready={async (file, automatic) => {
        if (automatic) await props.save({ action: 'confirm_document', automatic: true,
          reference_id: file.reference_id, source_scope: file.source_scope, client_id: draft.client_id,
          work_month: draft.work_month, item_id: draft.id, updated_at: draft.updated_at });
        // A successful save closes this dialog. Otherwise keep the uploaded file for review.
        setUploaded(file);
      }}/>;
    return <ReviewUpload {...props} draft={uploaded} requested={draft}/>;
  }
  return <ReviewUpload {...props} draft={draft}/>;
}

function RequestUpload({ request, clientId, register, busy, close, ready }: {
  request?: Item; clientId: number; register: Register; busy: boolean; close: () => void; ready: (draft: FileDraft, automatic: boolean) => Promise<void>;
}) {
  const [selection, setSelection] = useState<{ file: File; id: string }>();
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const client = register.clients.find(c => c.id === clientId);
  const stale = (clientId !== 0 && !client) || (!!request && !register.items.some(i => i.id === request.id && i.status === 'Missing'
    && i.updated_at === request.updated_at));
  const locked = uploading || busy;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selection || stale || locked) return;
    setUploading(true);
    setError('');
    const scope = clientId ? 'accounting:' + clientId : 'accounting';
    try {
      const result = await uploadDocument(String(register.sapien_id), selection.file, selection.id, scope);
      await ready({ reference_id: result.reference.id, source_scope: scope, client_id: clientId || undefined,
        work_month: request?.work_month, category: request?.request_category, last4: request?.request_last4 },
        !!request && result.status === 'ready' && result.extraction_complete &&
        !!request.request_category && !!request.work_month && !request.receipts?.length);
    } catch (reason) {
      setError((reason as Error)?.message || 'Upload failed. Please retry.');
      setUploading(false);
    }
  }

  return <AccountingDialog title="Upload file" className="client-review file-review" busy={locked} close={close}>
    <form onSubmit={submit}>
      <div className="review-scroll">
        <div className="filing-summary">
          <strong>{client?.name || 'General · No client selected'}{request?.work_month && ' · ' + dateLabel(request.work_month)}</strong>
          {request && <span>{request.title}</span>}
        </div>
        <label>Choose one file<input type="file" required accept={DOCUMENT_ACCEPT} disabled={locked || stale}
          onChange={event => {
            const file = event.target.files?.[0];
            setError('');
            setSelection(file ? { file, id: crypto.randomUUID() } : undefined);
          }}/></label>
        <label className="file-check" key={selection?.id}><input type="checkbox" required disabled={locked || stale}/>
          Store this file with this Sapien. Images, PDF pages and Excel range previews may be sent to OpenAI for visual reading.
          Read content may remain in chat history and memory after deletion.</label>
        <small>{request ? 'With automatic checking enabled, your Sapien will check the file after it’s marked received. Otherwise, you’ll review it here.'
          : 'This saves the file here. You can file it or match it to a missing document later.'}</small>
        {stale ? <p role="alert">This request changed. Reopen Waiting.</p> : error && <p role="alert">{error}</p>}
      </div>
      <footer>
        <button type="button" disabled={locked} onClick={close}>Cancel</button>
        <button className="ca-primary" disabled={!selection || stale || locked}>
          {uploading && busy ? 'Saving receipt…' : uploading ? 'Uploading…' : 'Upload file'}</button>
      </footer>
    </form>
  </AccountingDialog>;
}

type FileChoice = 'organise' | Item;

function FileOptions({ register, scope, preview, choose, close }: {
  register: Register; scope: string; preview: FilePreview; choose: (choice: FileChoice) => void; close: () => void;
}) {
  const [matching, setMatching] = useState(false);
  const general = scope === 'accounting';
  const clients = new Map(register.clients.map(c => [c.id, c.name]));
  const options = register.items.filter(i => i.kind === 'Document' && (general || scope === 'accounting:' + i.client_id)
    && !preview.rejected_requests?.includes(i.id) && !preview.matches.includes(i.id));
  const missing = options.filter(i => i.status === 'Missing');
  const received = options.filter(i => i.status === 'Received' && !currentReceipt(i)?.standalone);
  const row = (item: Item) => <button key={item.id} onClick={() => choose(item)}>
    <span>{item.title}<small>{[general && clients.get(item.client_id), item.work_month && dateLabel(item.work_month)]
      .filter(Boolean).join(' · ')}</small></span><ChevronRight size={18} aria-hidden="true"/>
  </button>;
  return <div className="review-scroll file-options">
    <small>{general ? 'General' : clients.get(Number(scope.split(':')[1]))}</small>
    <strong>{preview.name}</strong>
    {matching ? <>
      <p>{missing.length ? 'Which required document is this?' : 'Which document should this replace?'}</p>
      {missing.map(row)}
      {!!received.length && (missing.length
        ? <details><summary>Replace a received document</summary>{received.map(row)}</details>
        : received.map(row))}
      <button onClick={() => setMatching(false)}>Back</button>
    </> : <>
      <p>What would you like to do with this file?</p>
      {(missing.length > 0 || received.length > 0) && <button onClick={() => setMatching(true)}>
        <ListChecks size={20} aria-hidden="true"/><span>{missing.length ? 'Match to a required document' : 'Replace a received document'}
          <small>{missing.length ? 'Choose what to mark as received.' : 'The earlier file stays in history.'}</small></span><ChevronRight size={18} aria-hidden="true"/>
      </button>}
      {!!clients.size && <button onClick={() => choose('organise')}>
        <FolderOpen size={20} aria-hidden="true"/><span>{general ? 'Organise under a client' : 'Organise this file'}
          <small>Choose a type and optional month. Nothing is marked received.</small></span><ChevronRight size={18} aria-hidden="true"/>
      </button>}
      <button onClick={close}><span>Keep as uploaded<small>No changes needed. You can organise it later.</small></span></button>
    </>}
  </div>;
}

function ReviewUpload(props: ReviewProps) {
  const { draft, register, busy, close } = props;
  const { reference_id, source_scope, section_id } = draft;
  const firm = String(register.sapien_id);
  const [preview, setPreview] = useState<FilePreview>();
  const [choice, setChoice] = useState<FileChoice>();
  const [failure, setFailure] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    void loadRegister(firm, controller.signal, { action: 'preview_document', reference_id, source_scope, section_id })
      .then(result => { if (!controller.signal.aborted) setPreview(result); })
      .catch(reason => { if (!controller.signal.aborted) setFailure(reason instanceof Error ? reason.message : 'Upload unavailable.'); });
    return () => controller.abort();
  }, [firm, reference_id, source_scope, section_id]);

  const filings = register.items.filter(i => currentReceipt(i)?.reference_id === reference_id);
  // A reused file has two filings. Only edit the request's own receipt here.
  const linked = filings.find(i => !i.receipts?.[0]?.standalone) ?? filings[0];
  const optional = !linked && !props.requested && !preview?.draft && !draft.category;
  const requested = typeof choice === 'object' ? choice : props.requested;
  const title = requested ? (requested.status === 'Received' ? 'Replace the current file?' : 'Use this file for the request?') : choice === 'organise' ? 'Organise file'
    : linked && !linked.receipts?.[0]?.standalone ? 'Update document details' : optional ? 'File options' : 'Review document';
  return <AccountingDialog className="client-review file-review" title={title} busy={busy} close={close}>
    {failure ? <p role="alert">{failure}</p> : !preview ? <p role="status">Opening upload…</p> :
      draft.review_version && !preview.draft ? <p role="alert">This review has closed. Refresh Files.</p> :
      optional && !choice ? <FileOptions register={register} scope={source_scope} preview={preview} choose={setChoice} close={close}/> :
      <ReviewForm {...props} requested={requested} linked={linked} preview={preview} draft={preview.draft ?? draft}
        back={optional ? () => setChoice(undefined) : undefined} />}
  </AccountingDialog>;
}

function ReviewForm({ draft, requested, register, busy, error, save, close, refresh, preview, linked, back }: ReviewProps & {
  preview: FilePreview; linked?: Register['items'][number]; back?: () => void;
}) {
  const { reference_id, source_scope } = draft;
  const firm = String(register.sapien_id);
  const original = linked && currentReceipt(linked);
  const reuse = !!requested && !!linked && !!original?.standalone;
  const standalone = original?.standalone && linked?.receipts?.every(r => r.reference_id === reference_id);
  const general = source_scope === 'accounting';
  const [selected, setSelected] = useState(() => {
    if (linked) return linked.client_id;
    if (requested) return requested.client_id;
    if (!general) return Number(source_scope.split(':')[1]);
    return register.clients.find(c => c.id === draft.client_id)?.id ?? 0;
  });
  const client = register.clients.find(c => c.id === selected);
  const requests = register.items.filter(i => i.kind === 'Document' && i.client_id === selected &&
    !preview.rejected_requests?.includes(i.id) &&
    (i.status === 'Missing' || (i.status === 'Received' && !i.receipts?.[0]?.standalone)));
  const [request, setRequest] = useState(() => {
    if (requested) return requested;
    if (linked || !draft.category || draft.warning) return linked;
    const matches = requests.filter(i => i.status === 'Missing' && i.work_month === draft.work_month
      && (!i.request_last4 || i.request_last4 === draft.last4));
    if (draft.request_id) return matches.find(i => i.id === draft.request_id
      && (!i.request_category || i.request_category === draft.category));
    if (!draft.work_month || !preview.complete) return undefined;
    const sameType = matches.filter(i => i.request_category === draft.category);
    return sameType.length === 1 ? sameType[0] : undefined;
  });
  const target = request?.id || 0;
  const stale = request && register.items.find(i => i.id === target)?.updated_at !== request.updated_at;
  const [start, setStart] = useState(original?.covered_from || draft.covered_from || '');
  const [end, setEnd] = useState(original?.covered_to || draft.covered_to || '');
  const [period, setPeriod] = useState(linked?.work_month ?? draft.work_month ?? '');
  const month = request && !standalone ? request.work_month : period;
  const conflict = month && ((start && start.slice(0, 7) > month) || (end && end.slice(0, 7) < month));
  const duplicate = !linked && register.items.find(i => i.client_id === selected && preview.matches.includes(i.id));
  const accounts = client?.bank_accounts || [];
  const suffix = original?.last4 || draft.last4 || requested?.request_last4;
  const matching = accounts.filter(a => a.last4 === suffix && (!original || a.bank === original.bank));
  const [category, setCategory] = useState(original?.category || draft.category || requested?.request_category || '');
  const [chosenBank, setChosenBank] = useState(matching.length === 1 ? matching[0] : undefined);
  const account = accounts.findIndex(a => a.bank === chosenBank?.bank && a.last4 === chosenBank?.last4);
  const bank = accounts[account];
  const unchangedConcern = linked?.document_review_open && original && category === original.category &&
    (bank?.bank || '') === original.bank && (bank?.last4 || '') === original.last4 &&
    start === original.covered_from && end === original.covered_to;
  const mismatch = !!request && ((!!request.request_category && request.request_category !== category)
    || (!!request.request_last4 && request.request_last4 !== bank?.last4));
  const [editing, setEditing] = useState(!client || !category || !!linked || !!conflict || (!!suffix && !bank));
  const [verified, setVerified] = useState(false);
  const workPeriod = month && new Date(month + '-01T12:00:00').toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
  const replacing = request?.status === 'Received' && request.receipts?.[0] && request.receipts[0].reference_id !== reference_id;
  const locked = busy || !!refresh;
  const changed = stale || (linked && !reuse && linked.id !== target) ||
    (reuse && (linked?.client_id !== requested?.client_id || linked?.work_month !== requested?.work_month)) ||
    (linked && (linked.status !== 'Received' || linked.receipts?.[0]?.reference_id !== reference_id));
  const rejected = preview.rejected_requests?.includes(target);
  const unavailable = !!changed || rejected || request?.status === 'Processed' || !!(requested && duplicate);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (locked || !client || !category || unavailable || conflict || mismatch || unchangedConcern) return;
    const form = new FormData(event.currentTarget);
    save({ action: 'confirm_document', client_id: client.id, source_scope, reference_id,
      review_version: draft.review_version,
      reuse_version: reuse ? linked?.updated_at : undefined,
      category, bank: bank?.bank || '', last4: bank?.last4 || '',
      covered_from: start, covered_to: end, work_month: month, verified_original: form.has('verified'),
      ...(request ? { item_id: request.id, updated_at: request.updated_at } : {}) });
  }

  const correcting = !!linked && !requested && !standalone;
  const accountDates = <>
    {!!accounts.length && <label>Account<select value={account} onChange={e => setChosenBank(accounts[Number(e.target.value)])}>
      <option value="-1">No account linked</option>
      {accounts.map((a, i) => <option value={i} key={i}>{a.bank} ••{a.last4}</option>)}
    </select></label>}
    <div className="review-grid">
      <label>Covered from<input type="date" value={start} onChange={e => setStart(e.target.value)}/></label>
      <label>Covered to<input type="date" min={start || undefined} value={end} onChange={e => setEnd(e.target.value)}/></label>
    </div>
  </>;
  const fields = <fieldset disabled={locked} className={correcting ? "correction-fields" : undefined}>
    {general && !requested && !correcting && <label>Client<select required disabled={!!request && !standalone} value={selected || ''}
      onChange={e => { setSelected(Number(e.target.value)); setChosenBank(undefined); }}>
      <option value="">Choose a client</option>
      {register.clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
    </select>{!register.clients.length && <small>Add a client first, then return to Documents.</small>}</label>}
    {general && request && !linked && !requested && <small>Choose “File separately” below to change the client.</small>}
    <label>Document type<select required value={category} onChange={e => setCategory(e.target.value)}>
      <option value="">Choose type</option>{categories.map(name => <option key={name}>{name}</option>)}
    </select></label>
    {((!request && !linked) || standalone) && <label>Work month (optional)<input type="month" value={period} onChange={e => setPeriod(e.target.value)}/></label>}
    {correcting ? accountDates : <details open={!!suffix || !!conflict || !!start || !!end}>
      <summary>{accounts.length ? 'Account and dates' : 'Dates covered'}{!request?.request_last4 && ' (optional)'}</summary>
      {accountDates}
    </details>}
  </fieldset>;

  return <form onSubmit={submit} onChange={event => {
      if (event.target instanceof HTMLSelectElement || (event.target instanceof HTMLInputElement && event.target.type !== 'checkbox')) {
        setVerified(false);
      }
    }} onKeyDown={event => {
      if (event.key === 'Enter' && event.target instanceof HTMLInputElement) event.preventDefault();
    }}>
      <div className="review-scroll" data-match={!!requested || correcting}>
        {(requested || correcting) && <div className="match-file">
          <FileText size={22} aria-hidden="true"/>
          <div><strong>{preview.name}</strong>
            <small>{correcting ? [client?.name, workPeriod].filter(Boolean).join(' · ')
              : `Uploaded ${dateLabel(preview.observed_at)}${general ? ' in General' : ''}`}</small>
          </div>
          <Original compact firm={firm} scope={source_scope} reference={reference_id} name={preview.name}/>
        </div>}
        {!correcting && <div className="filing-summary">
          {requested ? <dl className="match-target">
            <dt>Client</dt><dd>{client?.name || 'Unavailable'}</dd>
            <dt>Requested</dt><dd>{requested.title}</dd>
            {workPeriod && <><dt>Period</dt><dd>{workPeriod}</dd></>}
            {category && <><dt>File as</dt><dd>{category}{bank && ` · ${bank.bank} ••${bank.last4}`}</dd></>}
          </dl> : <>
            {client && <strong>{client.name}</strong>}
            {category && <span>{category}{bank && ` · ${bank.bank} ••${bank.last4}`}</span>}
            {workPeriod && <span>Work month · {workPeriod}</span>}
          </>}
          {back && !requested && <small>This saves the file under the client without marking any document received.</small>}
          {(start || end) && <small>Coverage · {start ? dateLabel(start) : 'Unknown'} – {end ? dateLabel(end) : 'Unknown'}</small>}
        </div>}
        {correcting && linked.document_review_open && original?.review_issue && <details>
          <summary>Why this needs review</summary>
          <p className="ca-details">{original.review_issue}</p>
        </details>}
        {draft.warning && <p role="alert">{draft.warning}</p>}
        {!preview.complete && <p role="alert">Only part of the file could be read. Check the original.</p>}
        {!requested && !correcting && <Original firm={firm} scope={source_scope} reference={reference_id} name={preview.name}/>}
        {general && !correcting && <small>The original stays in General.</small>}
        {correcting ? fields : !reuse && <details open={editing} onToggle={event => setEditing(event.currentTarget.open)}>
          <summary>{back && !requested ? 'Document details' : 'Edit details'}</summary>
          {fields}
        </details>}
        <details className="source-samples">
          <summary>Preview file contents</summary>
          <small>Uploaded {dateLabel(preview.observed_at)} · Selected rows and columns</small>
          {preview.examples.map((row, index) => <p key={index}><strong>{row.location}</strong> {row.text}</p>)}
          {!preview.examples.length && <p>No readable examples. Check the original.</p>}
          {preview.warnings.map((warning, index) => <small key={index}>{warning}</small>)}
        </details>
        <fieldset disabled={locked}>
          {suffix && !bank && client && <small role="alert">Check the account ending {suffix}.</small>}
          {duplicate && <p role="alert">Identical content previously received for {duplicate.title}. Check Files before saving.</p>}
          {changed ? <p role="alert">The register changed. Close this review and check the saved entry in Files.</p>
            : request?.status === 'Processed' ? <p role="alert">Reopen the processed entry before correcting it.</p> :
            rejected ? <p role="alert">This file was rejected for this request. Choose a different file.</p> :
            reuse ? <p>The original filing stays unchanged.</p> :
            linked ? !correcting && <p>Linked to {linked.title} · {linked.work_month || 'No period'}</p> :
            !requested && !back && !!requests.length && <label>Which document does this cover?<select value={target}
              onChange={e => {
                const next = requests.find(i => i.id === Number(e.target.value));
                setRequest(next);
                if (!next || draft.category || original) return;
                const matches = accounts.filter(a => a.last4 === next.request_last4);
                if (next.request_category) setCategory(next.request_category);
                setChosenBank(matches.length === 1 ? matches[0] : undefined);
              }}>
              <option value={0}>File separately</option>
              {requests.map(i => <option key={i.id} value={i.id}>{i.title} · {i.work_month || 'No period'} · {i.status}</option>)}
            </select></label>}
          {linked && linked.client_id !== selected && <label className="file-check"><input type="checkbox" required key={selected}/>
            Move this filing to {client?.name} and use their default assignee. Keep the previous classification in history.</label>}
          {conflict && <p role="alert">Coverage falls outside {dateLabel(month)}. Check the dates or choose another entry.</p>}
          {replacing && <label className="file-check"><input type="checkbox" required key={target}/>
            Replace the current file and keep the earlier version in history.</label>}
          {(requested || !preview.complete || !preview.examples.length) && <label className="file-check">
            <input type="checkbox" name="verified" required checked={verified} onChange={e => setVerified(e.target.checked)}/>
            {requested ? (workPeriod ? 'I checked the file and it matches the request and period.' : 'I checked the file and it matches the request.') : 'I checked the original file.'}</label>}
          {mismatch ? <p role="alert">Check the document type and account against the selected request.</p>
            : request && !replacing && !unavailable && (!linked || reuse) &&
              <small>This marks the document as received. Its contents still need to be checked.</small>}
        </fieldset>
        {draft.review_version && !changed && <button type="button" className="dismiss-filing" disabled={busy}
          onClick={() => save({ action: 'dismiss_document_review', reference_id, review_version: draft.review_version! })}>
          Dismiss suggestion</button>}
      </div>
      {error && <p role="alert">{error}</p>}
      <footer><button type="button" disabled={busy} onClick={back ?? close}>{back ? 'Back' : 'Cancel'}</button>
        {refresh ? <button type="button" disabled={busy} onClick={refresh}>Refresh register</button> :
          <button className="ca-primary" disabled={locked || !client || !category || !!conflict || unavailable || mismatch || !!unchangedConcern || (!!requested && !verified)}>
            {busy ? 'Saving…' : replacing ? 'Replace file' : linked && !reuse ? 'Save changes' : request ? 'Mark as received' : general ? 'Link to client' : 'Save details'}</button>}
      </footer>
    </form>;
}
