import type { ChatAttachment, ChatDetail, ChatMessage } from '../../types/sapiensTypes';

function suggestions(source?: Record<string, unknown>) {
  const rows = source?.suggestions;
  if (!Array.isArray(rows)) return [];
  return rows.slice(0, 3).flatMap(row => {
    if (!row || typeof row.action !== 'string' || typeof row.question !== 'string') return [];
    return [{ action: row.action as string, question: row.question as string, data: row.data as unknown }];
  });
}

function documentAttachments(source?: Record<string, unknown>): ChatAttachment[] {
  const links = source?.origin_references;
  if (!Array.isArray(links)) return [];
  return links.flatMap(link => {
    if (!link || typeof link !== 'object' || link.reference?.memory_source !== 'document_version'
      || typeof link.reference?.id !== 'string') return [];
    return [{ id: link.reference.id, name: typeof link.label === 'string' && link.label ? link.label : 'Attached document' }];
  });
}

type Turn = NonNullable<ChatDetail['turns']>[number];

function turnFields(turn?: Turn) {
  return { turnStatus: turn?.status, waitingForMessageId: turn?.waiting_for_message_id,
    canRetry: turn?.can_retry, retrying: turn?.retrying,
    quota: turn?.quota, recoveryStatus: turn?.recovery_status };
}

/** Project complete version families supplied by the history API. */
export function chatMessages(detail: ChatDetail, previous: ChatMessage[] = []): ChatMessage[] {
  const turns = new Map((detail.turns ?? []).map(turn => [turn.message_id, turn]));
  const prior = new Map(previous.map(message => [message.id, message]));
  const rows = new Map<string, ChatMessage>();
  const seen = new Set<string>();
  for (const [index, message] of detail.messages.entries()) {
    if (seen.has(message.id)) continue;
    seen.add(message.id);
    const revision = message.source?.revision as { root_message_id?: string; edited_at?: string } | undefined;
    const rootId = message.role === 'user' && revision?.root_message_id ? revision.root_message_id : message.id;
    const root = rows.get(rootId);
    const content = typeof message.content === 'string' ? message.content : '';
    const position = message.position ?? index;
    const version = { id: message.id, content, timestamp: message.occurred_at };
    rows.set(rootId, {
      ...prior.get(rootId), id: rootId, role: message.role, content,
      attachments: documentAttachments(message.source),
      workMonth: typeof message.source?.workspace_period === 'string' ? message.source.workspace_period
        : typeof message.source?.work_month === 'string' ? message.source.work_month : '',
      workspaceItems: Array.isArray(message.source?.workspace_links) ? message.source.workspace_links
        .filter(link => Number.isSafeInteger(link?.item)).map(link => link.item) : [],
      workspaceScope: typeof message.source?.workspace_scope === 'string' ? message.source.workspace_scope : undefined,
      workspaceRevision: typeof message.source?.workspace_revision === 'string' ? message.source.workspace_revision : undefined,
      suggestions: message.role === 'assistant' ? suggestions(message.source) : undefined,
      replyPreview: message.reply_preview,
      canReply: detail.message_replying_supported === true,
      displayPosition: message.display_position, latestMessageId: message.id, position: root?.position ?? position, latestPosition: position,
      ...turnFields(turns.get(message.id)),
      editable: detail.message_editing_supported === true && message.role === 'user'
        && message.source?.type === 'chat' && typeof message.source?.actor_ref === 'string',
      timestamp: root?.timestamp ?? message.occurred_at, recordedTimestamp: true,
      sessionId: detail.thread_id, isLoading: false,
      isError: message.role === 'assistant' && !content.trim(),
      emptyResponse: message.role === 'assistant' && !content.trim(),
      editedAt: revision?.edited_at,
      revisions: [...(root?.revisions ?? []), version],
    });
  }
  return [...rows.values()];
}

/** Keep unchanged row references so typing and status polling do not reformat history. */
function reuseMessage(previous: ChatMessage, next: ChatMessage): ChatMessage {
  const same = (Object.keys(next) as (keyof ChatMessage)[]).every(key => {
    if (key === 'revisions') return previous.revisions?.length === next.revisions?.length
      && next.revisions?.every((item, index) => {
        const old = previous.revisions![index];
        return item.id === old.id && item.content === old.content && item.timestamp === old.timestamp;
      });
    if (key === 'workspaceItems' || key === 'suggestions' || key === 'quota' || key === 'attachments' || key === 'replyPreview') return JSON.stringify(previous[key]) === JSON.stringify(next[key]);
    return previous[key] === next[key];
  });
  return same ? previous : next;
}

export function mergeChatMessages(detail: ChatDetail, previous: ChatMessage[], refreshStatuses = true): ChatMessage[] {
  const receivedIds = new Set(detail.messages.map(message => message.id));
  const acceptedRequests = new Set(detail.turns?.filter(turn => receivedIds.has(turn.message_id)).map(turn => turn.request_id));
  const rows = new Map(previous.filter(message => !acceptedRequests.has(message.id)).map(message => [message.id, message]));
  for (const incoming of chatMessages(detail, previous)) {
    const old = rows.get(incoming.id);
    // A slower history request must not undo a newer edit or status poll.
    if (old && (old.latestPosition ?? -1) > (incoming.latestPosition ?? -1)) continue;
    if (old && !refreshStatuses && old.latestMessageId === incoming.latestMessageId) continue;
    rows.set(incoming.id, old ? reuseMessage(old, incoming) : incoming);
  }
  if (refreshStatuses) {
    const turns = new Map(detail.turns?.map(turn => [turn.message_id, turn]));
    for (const [id, message] of rows) {
      const turn = turns.get(message.latestMessageId ?? id);
      if (turn) rows.set(id, reuseMessage(message, { ...message, ...turnFields(turn) }));
    }
  }
  // An incremental page can contain an edit without the older messages quoting it.
  const replaced = new Set(detail.messages.flatMap(message => {
    const revision = message.source?.revision as { replaces_message_id?: string } | undefined;
    return revision?.replaces_message_id ? [revision.replaces_message_id] : [];
  }));
  if (replaced.size) {
    for (const [id, message] of rows) {
      const quote = message.replyPreview;
      if (quote && !quote.earlier_version && replaced.has(quote.id)) {
        rows.set(id, { ...message, replyPreview: { ...quote, earlier_version: true } });
      }
    }
  }
  const result = [...rows.values()].sort((a, b) => (a.position ?? Infinity) - (b.position ?? Infinity));
  return result.length === previous.length && result.every((item, index) => item === previous[index]) ? previous : result;
}

export const pendingTurn = (status: ChatMessage['turnStatus'] | null):
  status is 'queued' | 'processing' | 'replying' | 'waiting' =>
  status === 'queued' || status === 'processing' || status === 'replying' || status === 'waiting';
