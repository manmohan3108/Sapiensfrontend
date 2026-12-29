import { useState } from 'react';
import { ChevronRight, Ellipsis, FileSpreadsheet, FileText, MessageCircle, Plus, Search, SlidersHorizontal, Upload } from 'lucide-react';
import type { StoredDocument } from '../../app/core/services/documentService';
import { AccountingDialog } from './EntryDialog';
import type { FileSelection } from './FileReview';
import { Original, useUploads } from './WorkspaceRecords';
import { categories, currentReceipt, dateLabel, type FileDraft, type Item, type Register } from './register';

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

function fileClient(group: FileGroup) {
  return group.entry?.client_id || group.pending?.client_id || Number(group.copies[0]?.source.workspace_scope?.split(':')[1]) || 0;
}

function canUse(group: FileGroup, request: Item) {
  const { entry, pending } = group;
  const owner = fileClient(group);
  if (owner && owner !== request.client_id) return false;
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
  if (group.entry?.document_review_open) return 'Received · Needs review';
  if (group.pending) return 'Needs confirmation';
  if (group.entry?.status === 'Received' && !currentReceipt(group.entry)?.standalone) return 'Received';
  return group.entry ? 'Filed' : 'Uploaded';
}

function fileName(group: FileGroup) {
  const receipt = group.entry?.receipts?.[0];
  if (receipt && receipt.category !== 'Other') {
    return [receipt.category, receipt.bank, receipt.last4 && '••' + receipt.last4].filter(Boolean).join(' · ');
  }
  return group.entry?.title || group.pending?.name || group.copies[0].source.name;
}

export function ClientFiles({ firm, clientId, clients, askFile, sapienName, entries, reviews, month, staff, busy, live, canUpload,
  reviewing, review, open, add, refresh, ask }: {
  firm: string; clientId?: number; clients: Map<number, string>; entries: Item[]; reviews: Pending[]; month: string; staff: Map<number, string>;
  sapienName: string; askFile?: (id: string, name: string, origin: string) => void;
  busy: boolean; live: boolean; canUpload: boolean; reviewing: boolean;
  review: (file: FileSelection) => void; open: (item: Item) => void; add: (clientId: number) => void;
  refresh: () => void; ask?: (followUp: boolean) => void;
}) {
  const scope = clientId ? 'accounting:' + clientId : 'accounting';
  const { items, next, loading, error, deleting, remove, more } = useUploads(firm, scope, refresh, live && !reviewing);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('');
  const [category, setCategory] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [owner, setOwner] = useState('');
  const [required, setRequired] = useState(false);
  const [picking, setPicking] = useState<Item>();
  const [menu, setMenu] = useState('');
  const groups = groupFiles(entries, items, reviews);
  const selected = groups.find(group => group.key === menu);
  const current = selected?.entry?.receipts?.[0];
  const needed = entries.filter(i => i.status === 'Missing' && (!month || i.work_month === month)
    && (!owner || Number(owner) === i.client_id));
  const candidates = picking ? groups.filter(g => canUse(g, picking)) : [];
  const matches = (...values: (string | undefined)[]) =>
    values.join(' ').toLocaleLowerCase().includes(query.trim().toLocaleLowerCase());
  const available = groups.filter(g => {
    const period = g.entry?.work_month || g.pending?.work_month;
    return (!owner || Number(owner) === fileClient(g)) && (!month || !period || month === period)
      && (!filter || filter === fileState(g)) && (!category || category === (g.entry?.receipts?.[0]?.category || g.pending?.category))
      && matches(fileName(g), clients.get(fileClient(g)), g.entry?.title, g.entry?.receipts?.[0]?.name, g.pending?.name, ...g.copies.map(d => d.source.name));
  });
  const locked = busy || !!deleting;
  function choose(group: FileGroup, request?: Item) {
    const file: FileDraft = (request && group.entry?.receipts?.[0]) || group.pending || {
      reference_id: group.copies[0].reference.id, source_scope: group.copies[0].source.workspace_scope || scope,
      client_id: request?.client_id || fileClient(group) || clientId,
      work_month: request?.work_month, category: request?.request_category, last4: request?.request_last4,
    };
    setPicking(undefined);
    setMenu('');
    review(request ? { file, request } : file);
  }

  const target = clientId || Number(owner) || 0;
  const original = current || selected?.pending;
  const copy = selected?.copies[0];
  const reference = original?.reference_id || copy?.reference.id;
  const name = original?.name || copy?.source.name;
  const origin = original?.source_scope || copy?.source.workspace_scope || scope;
  const changedFilters = !!(filter || category);

  return <section className="case-pane client-files" aria-label="Files">
    <div className="files-heading">
      <div>
        <small>{clientId ? clients.get(clientId) : sapienName}</small>
        <h1>{clientId ? 'Client files' : 'All files'}</h1>
      </div>
      {required ? <button className="ca-primary" disabled={locked} onClick={() => add(target)}>
        <Plus size={17} aria-hidden="true"/>Add requirement</button>
        : canUpload && <button className="ca-primary" disabled={locked} onClick={() => review({ clientId: target })}>
          <Upload size={17} aria-hidden="true"/>Upload file</button>}
    </div>
    <div className="library-tools">
    {!clientId && !!clients.size && <select className="file-owner" aria-label="Filter by client" value={owner}
      onChange={e => { setOwner(e.target.value); if (e.target.value === '0') setRequired(false); }}>
      <option value="">All clients &amp; General</option>
      <option value="0">General only</option>
      {Array.from(clients, ([id, label]) => <option key={id} value={id}>{label}</option>)}
    </select>}
    {!!clients.size && owner !== '0' && <div className="file-views" role="group" aria-label="File view">
      <button aria-pressed={!required} onClick={() => setRequired(false)}>Available</button>
      <button aria-pressed={required} onClick={() => setRequired(true)}>Still needed <span>{needed.length}</span></button>
    </div>}
    </div>
    {required ? <section className="files-section" aria-label="Documents needed">
      {needed.map(item => <div key={item.id} className="needed-file">
        <button className="file-title" onClick={() => open(item)}>
          <span>{item.title}</span><ChevronRight size={16} aria-hidden="true"/>
        </button>
        <small>{[!clientId && clients.get(item.client_id), item.work_month && dateLabel(item.work_month),
          item.member_id && staff.get(item.member_id), item.due && 'Due ' + dateLabel(item.due)].filter(Boolean).join(' · ')}</small>
        {canUpload && <div className="needed-actions">
          <button className="request-upload" disabled={locked} aria-label={'Upload for ' + item.title}
            onClick={() => review(item)}><Upload size={15} aria-hidden="true"/>Upload</button>
          {(groups.some(g => canUse(g, item)) || next) && <button disabled={locked} onClick={() => setPicking(item)}>Use existing file</button>}
        </div>}
      </div>)}
      {!needed.length && <p>No documents outstanding.</p>}
      {ask && !owner && !!needed.length && <button className="file-ask" onClick={() => ask(true)}>Draft follow-up</button>}
    </section> : <section className="files-section" aria-label="Available files">
      <div className="file-filters">
        <label><Search size={17} aria-hidden="true"/><input type="search" aria-label="Search files" placeholder="Search files"
          value={query} onChange={e => setQuery(e.target.value)}/></label>
        <button aria-expanded={showFilters} data-active={changedFilters} onClick={() => setShowFilters(!showFilters)}>
          <SlidersHorizontal size={16} aria-hidden="true"/>Filters{changedFilters && ' •'}</button>
      </div>
      {showFilters && <div className="file-options-row">
        <select aria-label="File status" value={filter} onChange={e => setFilter(e.target.value)}>
          <option value="">All statuses</option><option>Uploaded</option><option>Needs confirmation</option>
          <option>Received · Needs review</option><option>Received</option><option>Filed</option>
        </select>
        <select aria-label="Document type" value={category} onChange={e => setCategory(e.target.value)}>
          <option value="">All types</option>{categories.map(type => <option key={type}>{type}</option>)}
        </select>
      </div>}
      {!!available.length && <div className="file-columns" aria-hidden="true">
        <span>Document</span><span>Client</span><span>Period or upload date</span><span>Status</span>
      </div>}
      {available.map(group => {
        const { entry, pending, copies } = group;
        const receipt = entry?.receipts?.[0];
        const period = entry?.work_month || pending?.work_month;
        const uploaded = copies[0]?.observed_at || receipt?.observed_at;
        const count = copies.length + (receipt ? 1 : 0);
        const status = entry && !receipt ? entry.status + ' · No file attached' : fileState(group);
        const filename = receipt?.name || pending?.name || copies[0]?.source.name;
        const Icon = /\.(csv|xlsx?)$/i.test(filename || '') ? FileSpreadsheet : FileText;
        const title = fileName(group);
        return <div key={group.key} className="available-file">
          <button className="file-title" disabled={locked} onClick={() => pending ? choose(group) : entry ? open(entry) : choose(group)}>
            <Icon size={20} aria-hidden="true"/>
            <span className="file-name">{title}
              {filename && filename !== title && <small>{filename}</small>}
              {(count > 1 || receipt?.status === 'partial') && <small>{[count > 1 && count + ' identical copies',
                receipt?.status === 'partial' && 'Partial read'].filter(Boolean).join(' · ')}</small>}
            </span>
            <small className="file-client">{clients.get(fileClient(group) || clientId || 0) || 'General'}</small>
            <small>{period ? dateLabel(period) : uploaded ? 'Uploaded ' + dateLabel(uploaded) : 'No period'}</small>
            <small data-attention={!!pending || !!entry?.document_review_open || receipt?.status === 'unavailable'}>
              {status}{receipt?.status === 'unavailable' && ' · Original unavailable'}</small>
          </button>
          <button className="file-menu" aria-label={'Actions for ' + title} aria-haspopup="dialog"
            onClick={() => setMenu(group.key)}><Ellipsis aria-hidden="true"/></button>
        </div>;
      })}
      {error && <p role="alert">{error}</p>}
      {live && loading && <p role="status">Loading files…</p>}
      {!available.length && (!live || !loading) && !error && <p>{next ? 'No matches in loaded files.' :
        query || changedFilters || owner || month ? 'No matching files.' : 'No files uploaded yet.'}</p>}
      {next && <button disabled={locked || loading} onClick={more}>Load more files</button>}
      {ask && !owner && !query && !changedFilters && entries.some(i => !month || i.work_month === month) &&
        <button className="file-ask" onClick={() => ask(false)}>Ask for summary</button>}
    </section>}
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
      {askFile && reference && name && current?.status !== 'unavailable' && <button className="file-ask"
        disabled={locked} onClick={() => { setMenu(''); askFile(reference, name, origin); }}>
        <MessageCircle size={17} aria-hidden="true"/>Ask {sapienName} in {clients.get(Number(origin.split(':')[1])) || 'General'}
      </button>}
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
        <Original firm={firm} scope={doc.source.workspace_scope || scope} reference={doc.reference.id} name={doc.source.name}/>
        {!selected.entry && <button disabled={locked} onClick={() => {
          setMenu(''); review({ reference_id: doc.reference.id, source_scope: doc.source.workspace_scope || scope });
        }}>{selected.pending ? 'Review filing' : 'Match or organise'}</button>}
        <button className="delete-copy" disabled={locked || loading} onClick={() => void remove(doc.reference.id, doc.source.name, doc.source.workspace_scope)}>Delete this copy</button>
      </div>)}
      {error && <p role="alert">{error}</p>}
    </AccountingDialog>}
  </section>;
}
