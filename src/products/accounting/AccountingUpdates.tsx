import { useEffect, useState } from 'react';
import { Reply } from 'lucide-react';
import { AccountingDialog } from './EntryDialog';
import { authenticatedFetch } from '../../app/core/auth/authSession';
import { apiConfig } from '../../app/core/config/apiConfig';
import { sampleUpdates } from './sampleUpdates';
import { dateLabel, type Item } from './register';
import { parseUpdates, updateReplyDraft, updateActions, updateStatuses, updateTypes, updatesPath,
  type AccountingUpdate, type UpdatePage, type UpdateScope } from './updates';

const preview = import.meta.env.VITE_ACCOUNTING_LIVE_UPDATES !== 'true';

const timestamp = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
});

type Props = UpdateScope & {
  clients: Map<number, string>;
  items: Item[];
  openItem: (item: Item) => void;
  reply: (draft: string) => void;
  replyPending: boolean;
  select: (id: number, tab: typeof updateActions[keyof typeof updateActions]) => void;
};

function SampleReply({ row, subject, close }: { row: AccountingUpdate; subject: string; close: () => void }) {
  const [answer, setAnswer] = useState('');
  const [review, setReview] = useState(false);
  return <AccountingDialog title="Sample chat reply" className="update-reply" busy={false} close={close}>
    <p>Private preview · Nothing will be sent or changed.</p>
    <blockquote><strong>{subject} · {updateTypes[row.type]}</strong><p>{row.description}</p></blockquote>
    {review ? <>
      <p className="sample-answer" role="status">{answer}</p>
      <footer>
        <button onClick={() => setReview(false)}>Edit reply</button>
        <button className="ca-primary" onClick={close}>Done</button>
      </footer>
    </> : <>
      <label>Your reply<textarea autoFocus rows={3} value={answer} placeholder="Reply to this update…"
        onChange={event => setAnswer(event.target.value)}/></label>
      <footer>
        <button onClick={close}>Cancel</button>
        <button className="ca-primary" disabled={!answer.trim()} onClick={() => setReview(true)}>Preview reply</button>
      </footer>
    </>}
  </AccountingDialog>;
}

// The parent keys the overview by firm, conversation and period.
export function AccountingUpdates({ firm, clientId, month, clients, items, openItem, select, reply, replyPending }: Props) {
  const [previewReply, setPreviewReply] = useState<{ row: AccountingUpdate; subject: string }>();
  const [request, setRequest] = useState<{ cursor?: string }>({});
  const [sample] = useState(() => preview ? sampleUpdates(clientId, month) : undefined);
  const [page, setPage] = useState<UpdatePage | undefined>(() =>
    sample ? { updates: sample.updates, next_cursor: null } : undefined);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(!sample);

  useEffect(() => {
    if (sample) return;
    const controller = new AbortController();
    const scope = { firm, clientId, month };
    async function read() {
      const response = await authenticatedFetch(apiConfig.baseUrl + updatesPath(scope, request.cursor), {
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(20000)]), cache: 'no-store',
      });
      if (!response.ok) throw new Error();
      const result = parseUpdates(await response.json(), scope);
      if (controller.signal.aborted) return;
      if (result.next_cursor === request.cursor) throw new Error();
      setPage(previous => {
        if (!request.cursor || !previous) return result;
        const seen = new Set(previous.updates.map(row => row.id));
        return { ...result, updates: [...previous.updates, ...result.updates.filter(row => !seen.has(row.id))] };
      });
    }
    void read().catch(() => {
      if (!controller.signal.aborted) setError(request.cursor ? 'Could not load earlier updates.' : 'Updates are unavailable right now.');
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [firm, clientId, month, request, sample]);

  function load(cursor?: string) {
    if (!cursor) setPage(undefined);
    setLoading(true);
    setError('');
    setRequest({ cursor });
  }

  const records = new Map((sample ? [] : items).map(item => [item.id, item]));
  const names = sample && clientId === undefined ? sample.names : clients;
  const subject = clientId === undefined ? 'Whole firm' : clients.get(clientId);
  return <section className="ca-updates" aria-label="Sapien updates">
    <div className="overview-heading">
      <h3>{subject} · {month ? dateLabel(month) : 'All periods'}</h3>
      {sample && <small>Sample updates · Fictional activity</small>}
      {!sample && !error && <button disabled={loading} onClick={() => load()}>Refresh</button>}
    </div>
    {page?.updates.length === 0 && <p role="status">No updates yet. Commitments, issues and decisions will appear here.</p>}
    {page?.updates.map(row => {
      const client = row.client_id;
      const example = sample?.evidence.get(row.id);
      const available = !sample && client !== null && clients.has(client);
      const owner = client === null ? 'Firm' : names.get(client) || 'Client unavailable';
      const decision = row.type === 'decision' && row.status === 'open';
      return <article key={row.id} data-decision={decision}>
        <div className="update-context">
          {clientId === undefined && <b>{owner} · </b>}
          {sample && clientId !== undefined && 'Sample · '}
          {updateTypes[row.type]} · {updateStatuses[row.status]}
        </div>
        <h4>{row.description}</h4>
        <small><time dateTime={row.occurred_at}>{timestamp.format(new Date(row.occurred_at))}</time>
          {!month && row.work_month && ' · Work period ' + dateLabel(row.work_month)}</small>
        {example && <details>
          <summary>{example.source}</summary>
          <p>{example.evidence}</p>
        </details>}
        {row.evidence_item_ids.map(id => {
          const item = records.get(id);
          return item && available && item.client_id === client
            ? <button key={id} className="update-source" onClick={() => openItem(item)}>View record · {item.title}</button>
            : <small key={id}>Linked record unavailable</small>;
        })}
        {(sample || available || client === null) && <div className="overview-actions">
          <button disabled={replyPending} onClick={() => {
            if (sample) setPreviewReply({ row, subject: owner });
            else reply(updateReplyDraft(row, owner));
          }}>
            <Reply size={16} aria-hidden="true"/>{sample ? 'Try a chat reply' : 'Reply in chat'}
          </button>
          {available && row.actions.map(action => <button key={action} onClick={() => select(client, updateActions[action])}>
            {updateActions[action]}
          </button>)}
        </div>}
      </article>;
    })}
    {previewReply && <SampleReply {...previewReply} close={() => setPreviewReply(undefined)}/>}
    {loading && <p role="status">Loading updates…</p>}
    {error && <div role="alert">{error} <button onClick={() => load(request.cursor)}>Retry</button></div>}
    {!loading && !error && page?.next_cursor && <button onClick={() => load(page.next_cursor!)}>Earlier updates</button>}
  </section>;
}
