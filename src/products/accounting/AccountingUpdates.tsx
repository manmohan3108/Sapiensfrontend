import { useEffect, useState } from 'react';
import { Reply } from 'lucide-react';
import { authenticatedFetch } from '../../app/core/auth/authSession';
import { apiConfig } from '../../app/core/config/apiConfig';
import { dateLabel, type Item } from './register';
import { parseUpdates, updateReplyDraft, updateActions, updateStatuses, updateTypes, updatesPath,
  type UpdatePage, type UpdateScope } from './updates';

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

// The parent keys the overview by firm, conversation and period.
export function AccountingUpdates({ firm, clientId, month, clients, items, openItem, select, reply, replyPending }: Props) {
  const [request, setRequest] = useState<{ cursor?: string }>({});
  const [page, setPage] = useState<UpdatePage>();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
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
  }, [firm, clientId, month, request]);

  function load(cursor?: string) {
    if (!cursor) setPage(undefined);
    setLoading(true);
    setError('');
    setRequest({ cursor });
  }

  const records = new Map(items.map(item => [item.id, item]));
  const subject = clientId === undefined ? 'Whole firm' : clients.get(clientId);
  return <section className="ca-updates" aria-label="Sapien updates">
    <div className="overview-heading">
      <h3>{subject} · {month ? dateLabel(month) : 'All periods'}</h3>
      {!error && <button disabled={loading} onClick={() => load()}>Refresh</button>}
    </div>
    {page?.updates.length === 0 && <p role="status">No updates yet. Commitments, issues and decisions will appear here.</p>}
    {page?.updates.map(row => {
      const client = row.client_id;
      const available = client !== null && clients.has(client);
      const owner = client === null ? 'Firm' : clients.get(client) || 'Client unavailable';
      const decision = row.type === 'decision' && row.status === 'open';
      return <article key={row.id} data-decision={decision}>
        <div className="update-context">
          {clientId === undefined && <b>{owner} · </b>}
          {updateTypes[row.type]} · {updateStatuses[row.status]}
        </div>
        <h4>{row.description}</h4>
        <small><time dateTime={row.occurred_at}>{timestamp.format(new Date(row.occurred_at))}</time>
          {!month && row.work_month && ' · Work period ' + dateLabel(row.work_month)}</small>
        {row.evidence_item_ids.map(id => {
          const item = records.get(id);
          return item && available && item.client_id === client
            ? <button key={id} className="update-source" onClick={() => openItem(item)}>View record · {item.title}</button>
            : <small key={id}>Linked record unavailable</small>;
        })}
        {(available || client === null) && <div className="overview-actions">
          <button disabled={replyPending} onClick={() => reply(updateReplyDraft(row, owner))}>
            <Reply size={16} aria-hidden="true"/>Reply in chat
          </button>
          {available && row.actions.map(action => <button key={action} onClick={() => select(client, updateActions[action])}>
            {updateActions[action]}
          </button>)}
        </div>}
      </article>;
    })}
    {loading && <p role="status">Loading updates…</p>}
    {error && <div role="alert">{error} <button onClick={() => load(request.cursor)}>Retry</button></div>}
    {!loading && !error && page?.next_cursor && <button onClick={() => load(page.next_cursor!)}>Earlier updates</button>}
  </section>;
}
