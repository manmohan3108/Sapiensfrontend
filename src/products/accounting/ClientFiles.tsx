import { useState } from 'react';
import { ChevronRight, Ellipsis, FileText, Plus, Search, Upload } from 'lucide-react';
import type { StoredDocument } from '../../app/core/services/documentService';
import { AccountingDialog } from './EntryDialog';
import type { FileSelection } from './FileReview';
import { Original, useUploads } from './WorkspaceRecords';
import { currentReceipt, dateLabel, type FileDraft, type Item, type Register } from './register';

type Pending = Register['pending_uploads'][number];
type FileGroup = { key: string; entry?: Item; pending?: Pending; copies: StoredDocument[] };

function groupFiles(entries: Item[], uploads: StoredDocument[], pending: Pending[]) {
  const groups = new Map<string, FileGroup>();
  const inHistory = new Set<string>();
  const keys = new Map<string, string>();
  for (const item of entries) {
    const current = currentReceipt(item);
    const key = current?.copy_key || current?.reference_id || 'entry-' + item.id;
    // A request using an existing filing owns the decision shown on this row.
    if (item.status !== 'Missing' && item.status !== 'Cancelled' && (!current?.standalone || !groups.has(key))) {
      groups.set(key, { key, entry: item, copies: [] });
    }
    if (current) keys.set(current.reference_id, key);
    for (const receipt of item.receipts || []) {
      if (!receipt.rejected) inHistory.add(receipt.reference_id);
    }
  }
  for (const doc of uploads) {
    const id = doc.reference.id;
    if (inHistory.has(id)) continue; // Older versions remain in the filing history.
    const key = doc.copy_key || id;
    keys.set(id, key);
    const group: FileGroup = groups.get(key) || { key, copies: [] };
    group.copies.push(doc);
    groups.set(key, group);
  }
  for (const draft of pending) {
    const key = keys.get(draft.reference_id) || draft.copy_key || draft.reference_id;
    const group: FileGroup = groups.get(key) || { key, copies: [] };
    group.pending = draft;
    groups.set(key, group);
  }
  return Array.from(groups.values());
}

function canUse(group: FileGroup, request: Item) {
  const { entry, pending } = group;
  if (request.receipts?.some(r => r.rejected && (r.copy_key === group.key || r.reference_id === group.key
    || r.reference_id === pending?.reference_id || group.copies.some(doc => doc.reference.id === r.reference_id)))) return false;
  if (!entry) return (!pending?.work_month || !request.work_month || pending.work_month === request.work_month)
    && (!pending?.category || !request.request_category || pending.category === request.request_category)
    && (!pending?.last4 || !request.request_last4 || pending.last4 === request.request_last4);
  const file = entry.receipts?.[0];
  return entry.status === 'Received' && file?.standalone && file.status !== 'unavailable'
    && entry.work_month === request.work_month
    && (!request.request_category || request.request_category === file.category)
    && (!request.request_last4 || request.request_last4 === file.last4);
}

function fileState(group: FileGroup) {
  if (group.entry?.status === 'In review') return 'Check file';
  if (group.pending) return 'Needs confirmation';
  return group.entry ? 'Filed' : 'Uploaded';
}

function fileName(group: FileGroup) {
  const receipt = group.entry?.receipts?.[0];
  if (receipt && receipt.category !== 'Other') {
    return [receipt.category, receipt.bank, receipt.last4 && '••' + receipt.last4].filter(Boolean).join(' · ');
  }
  return group.entry?.title || group.pending?.name || group.copies[0].source.name;
}

export function ClientFiles({ firm, clientId, entries, reviews, month, staff, busy, live, canUpload,
  reviewing, review, open, add, refresh, ask }: {
  firm: string; clientId: number; entries: Item[]; reviews: Pending[]; month: string; staff: Map<number, string>;
  busy: boolean; live: boolean; canUpload: boolean; reviewing: boolean;
  review: (file: FileSelection) => void; open: (item: Item) => void; add: () => void;
  refresh: () => void; ask?: (followUp: boolean) => void;
}) {
  const scope = 'accounting:' + clientId;
  const { items, next, loading, error, deleting, remove, more } = useUploads(firm, scope, refresh, live && !reviewing);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('');
  const [picking, setPicking] = useState<Item>();
  const [menu, setMenu] = useState('');
  const groups = groupFiles(entries, items, reviews);
  const selected = groups.find(group => group.key === menu);
  const current = selected?.entry?.receipts?.[0];
  const needed = entries.filter(i => i.status === 'Missing' && (!month || i.work_month === month));
  const candidates = picking ? groups.filter(g => canUse(g, picking)) : [];
  const matches = (...values: (string | undefined)[]) =>
    values.join(' ').toLocaleLowerCase().includes(query.trim().toLocaleLowerCase());
  const available = groups.filter(g => {
    const period = g.entry?.work_month || g.pending?.work_month;
    return (!month || !period || month === period) && (!filter || filter === fileState(g))
      && matches(fileName(g), g.entry?.title, g.entry?.receipts?.[0]?.name, g.pending?.name, ...g.copies.map(d => d.source.name));
  });
  const locked = busy || !!deleting;
  function choose(group: FileGroup, request?: Item) {
    const file: FileDraft = (request && group.entry?.receipts?.[0]) || group.pending || {
      reference_id: group.copies[0].reference.id, source_scope: scope, client_id: clientId,
      work_month: request?.work_month, category: request?.request_category, last4: request?.request_last4,
    };
    setPicking(undefined);
    setMenu('');
    review(request ? { file, request } : file);
  }

  return <section className="case-pane client-files" aria-label="Client files">
    <div className="files-heading">
      <h2>Client files</h2>
      {canUpload && <button className="ca-primary" disabled={locked} onClick={() => review({ clientId })}>
        <Upload size={17} aria-hidden="true"/>Upload file</button>}
    </div>
    <section className="files-section" aria-label="Documents needed">
      <div className="files-heading"><h3>Documents needed <span>{needed.length}</span></h3>
        {ask && !!needed.length && <button onClick={() => ask(true)}>Draft follow-up</button>}
      </div>
      {needed.map(item => <div key={item.id} className="needed-file">
        <button className="file-title" onClick={() => open(item)}>
          <span>{item.title}</span><ChevronRight size={16} aria-hidden="true"/>
        </button>
        <small>{[!month && item.work_month && dateLabel(item.work_month), item.member_id && staff.get(item.member_id),
          item.due && 'Due ' + dateLabel(item.due)].filter(Boolean).join(' · ')}</small>
        {canUpload && <div className="needed-actions">
          <button className="request-upload" disabled={locked} aria-label={'Upload for ' + item.title}
            onClick={() => review(item)}><Upload size={15} aria-hidden="true"/>Upload</button>
          {(groups.some(g => canUse(g, item)) || next) && <button disabled={locked} onClick={() => setPicking(item)}>Use existing file</button>}
        </div>}
      </div>)}
      {!needed.length && <p>No documents outstanding.</p>}
      <button className="add-required" disabled={locked} onClick={add}><Plus size={17} aria-hidden="true"/>Add required document</button>
    </section>

    <section className="files-section" aria-label="Available files">
      <div className="files-heading"><h3>Available files</h3>
        {ask && entries.some(i => !month || i.work_month === month) && <button onClick={() => ask(false)}>Ask for summary</button>}
      </div>
      <div className="file-filters">
        <label><Search size={16} aria-hidden="true"/><input type="search" aria-label="Search files" placeholder="Search files"
          value={query} onChange={e => setQuery(e.target.value)}/></label>
        <select aria-label="Filter files" value={filter} onChange={e => setFilter(e.target.value)}>
          <option value="">All files</option><option>Uploaded</option><option>Needs confirmation</option>
          <option>Check file</option><option>Filed</option>
        </select>
      </div>
      {available.map(group => {
        const { entry, pending, copies } = group;
        const receipt = entry?.receipts?.[0];
        const period = entry?.work_month || pending?.work_month;
        const count = copies.length + (receipt ? 1 : 0);
        const status = entry && !receipt ? entry.status + ' · No file attached' : fileState(group);
        return <div key={group.key} className="available-file">
          <button className="file-title" disabled={locked} onClick={() => pending ? choose(group) : entry ? open(entry) : setMenu(group.key)}>
            <FileText size={19} aria-hidden="true"/>
            <span>{fileName(group)}
              <small data-attention={!!pending || entry?.status === 'In review' || receipt?.status === 'unavailable'}>
                {status}{receipt?.status === 'unavailable' && ' · Original unavailable'}</small>
              <small>{[period && dateLabel(period), count > 1 && count + ' identical copies',
                receipt?.status === 'partial' && 'Partial read'].filter(Boolean).join(' · ')}</small>
            </span>
          </button>
          <button className="file-menu" aria-label={'Actions for ' + fileName(group)} aria-haspopup="dialog"
            onClick={() => setMenu(group.key)}><Ellipsis aria-hidden="true"/></button>
        </div>;
      })}
      {error && <p role="alert">{error}</p>}
      {live && loading && <p role="status">Loading files…</p>}
      {!available.length && (!live || !loading) && !error && <p>{query || filter ? 'No matching files.' : 'No files to show.'}</p>}
      {next && <button disabled={locked || loading} onClick={more}>More files</button>}
    </section>
    {picking && <AccountingDialog title="Use existing file" busy={locked} close={() => setPicking(undefined)}>
      <p>{picking.title}</p>
      {loading && <p role="status">Loading files…</p>}
      {!loading && !error && !candidates.length && <p>No eligible files found{next ? ' on this page' : ''}.</p>}
      {candidates.map(group => <button className="file-title" key={group.key} disabled={locked}
        onClick={() => choose(group, picking)}>
        <span>{fileName(group)}<small>{group.entry ? 'Filed · ' + group.entry.receipts?.[0].name :
          group.copies.length > 1 ? group.copies.length + ' identical copies' : 'Review before linking'}</small></span>
        <ChevronRight size={16} aria-hidden="true"/>
      </button>)}
      {next && <button disabled={locked || loading} onClick={more}>More files</button>}
      {error && <p role="alert">{error}</p>}
    </AccountingDialog>}
    {selected && <AccountingDialog title={fileName(selected)} busy={locked} close={() => setMenu('')}>
      {selected.entry && <button onClick={() => { setMenu(''); open(selected.entry!); }}>View filing details</button>}
      {selected.pending && <button disabled={locked} onClick={() => choose(selected)}>Review suggested details</button>}
      {current && current.status !== 'unavailable' && <div>
        <Original firm={firm} scope={current.source_scope} reference={current.reference_id} name={current.name!}/>
        {selected.entry?.status === 'Received' && <button disabled={locked} onClick={() => {
          setMenu(''); review({ reference_id: current.reference_id, source_scope: current.source_scope });
        }}>Edit filing</button>}
        {live && current.name && <button className="delete-copy" disabled={locked || loading}
          onClick={() => void remove(current.reference_id, current.name!, current.source_scope)}>Delete original file</button>}
      </div>}
      {selected.copies.map(doc => <div className="file-copy" key={doc.reference.id}>
        <small>Uploaded {new Date(doc.observed_at).toLocaleString('en-IN')}</small>
        <Original firm={firm} scope={scope} reference={doc.reference.id} name={doc.source.name}/>
        {!selected.entry && <button disabled={locked} onClick={() => {
          setMenu(''); review({ reference_id: doc.reference.id, source_scope: scope });
        }}>{selected.pending ? 'Review filing' : 'File document'}</button>}
        <button className="delete-copy" disabled={locked || loading} onClick={() => void remove(doc.reference.id, doc.source.name)}>Delete this copy</button>
      </div>)}
      {error && <p role="alert">{error}</p>}
    </AccountingDialog>}
  </section>;
}
