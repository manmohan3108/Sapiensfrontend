export const updateTypes = {
  commitment: 'Commitment', issue: 'Issue', completion: 'Work completed',
  decision: 'Decision needed', suggestion: 'Suggestion',
};
export const updateStatuses = { open: 'Open', waiting: 'Waiting', resolved: 'Resolved', completed: 'Completed' };
export const updateActions = { details: 'Details', files: 'Files', work: 'Work' } as const;

export type UpdateScope = { firm: string; clientId?: number; month: string };
export type AccountingUpdate = {
  id: string;
  client_id: number | null;
  work_month: string | null;
  type: keyof typeof updateTypes;
  status: keyof typeof updateStatuses;
  description: string;
  occurred_at: string;
  evidence_item_ids: number[];
  actions: (keyof typeof updateActions)[];
};
export type UpdatePage = { updates: AccountingUpdate[]; next_cursor: string | null };

export function updatesPath({ firm, clientId, month }: UpdateScope, cursor?: string) {
  const query = new URLSearchParams();
  if (clientId !== undefined) query.set('client_id', String(clientId));
  if (month) query.set('work_month', month);
  if (cursor) query.set('cursor', cursor);
  return '/sapien/' + encodeURIComponent(firm) + '/accounting/updates' + (query.size ? '?' + query : '');
}

const object = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);
const text = (value: unknown): value is string => typeof value === 'string' && !!value.trim();
const id = (value: unknown) => typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
const known = (labels: object, value: unknown) => text(value) && Object.prototype.hasOwnProperty.call(labels, value);

function validUpdate(row: unknown, scope: UpdateScope): row is AccountingUpdate {
  return object(row) && text(row.id) && text(row.description)
    && (row.client_id === null || id(row.client_id))
    && (scope.clientId === undefined || row.client_id === scope.clientId)
    && (row.work_month === null || (text(row.work_month) && /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(row.work_month)))
    && (!scope.month || row.work_month === scope.month)
    && known(updateTypes, row.type) && known(updateStatuses, row.status)
    && text(row.occurred_at) && /^\d{4}-\d\d-\d\dT.+(Z|[+-]\d\d:\d\d)$/.test(row.occurred_at)
    && Number.isFinite(Date.parse(row.occurred_at))
    && Array.isArray(row.evidence_item_ids) && row.evidence_item_ids.every(id)
    && Array.isArray(row.actions) && row.actions.every(action => known(updateActions, action))
    && (row.client_id !== null || (!row.actions.length && !row.evidence_item_ids.length));
}

export function parseUpdates(data: unknown, scope: UpdateScope): UpdatePage {
  if (!object(data) || data.sapien_id !== Number(scope.firm)
    || data.client_id !== (scope.clientId ?? null) || data.work_month !== (scope.month || null)
    || !Array.isArray(data.updates) || data.updates.length > 20
    || !data.updates.every(row => validUpdate(row, scope))
    || !(data.next_cursor === null || (text(data.next_cursor) && data.updates.length > 0))) {
    throw new Error('Invalid accounting updates response');
  }
  return { updates: data.updates, next_cursor: data.next_cursor };
}

// Keep the quoted context visible and editable in the ordinary chat message.
export function updateReplyDraft(row: AccountingUpdate, subject: string) {
  const period = row.work_month ? ' · ' + row.work_month : '';
  return [
    subject + period + ' · ' + updateTypes[row.type] + ' · Update ' + row.id,
    ...row.description.split(/\r?\n/).map(line => '> ' + line),
    '',
    'My reply: ',
  ].join('\n');
}
