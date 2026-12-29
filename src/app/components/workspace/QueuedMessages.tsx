import { useRef } from 'react';
import type { QueuedMessage } from '../../core/state/chatDraftStore';

interface Props {
  items: QueuedMessage[];
  disabled: boolean;
  sendNow: (item: QueuedMessage) => void;
  update: (id: string, change: Partial<QueuedMessage>) => void;
}

function QueueRow({ item, disabled, sendNow, update }: Omit<Props, 'items'> & { item: QueuedMessage }) {
  const editButton = useRef<HTMLButtonElement>(null);
  const editing = item.edit !== undefined;
  const valid = !!item.edit?.trim() || !!item.attachments.length;
  const finishEdit = (save: boolean) => {
    if (save && !valid) return;
    update(item.id, { edit: undefined, text: save ? item.edit!.trim() : item.text });
    editButton.current?.focus();
  };
  const action = 'min-h-10 rounded px-2 text-sm font-semibold text-sp-accent hover:underline focus-visible:outline-2 disabled:opacity-50';
  return <li className="flex flex-wrap items-center gap-x-2 border-t border-sp-line px-2 py-1">
    <div className="min-w-0 flex-[1_1_12rem]">
      <span role="status" className="text-sm text-sp-muted">
        {item.state === 'sending' ? 'Sending…' : item.state === 'held' ? 'Send not confirmed' : editing ? 'Editing queued message' : 'Queued'}
      </span>
      {item.quote && <p className="truncate text-sm text-sp-muted">Reply to {item.quote.content || 'attachment'}</p>}
      {editing ? <textarea autoFocus aria-label="Edit queued message" rows={2} value={item.edit}
        className="block w-full rounded border border-sp-line bg-transparent p-1 text-sp-ink focus-visible:ring-2 focus-visible:ring-sp-accent"
        onChange={event => update(item.id, { edit: event.target.value })}
        onKeyDown={event => {
          if (event.nativeEvent.isComposing) return;
          if (event.key === 'Escape' || (event.key === 'Enter' && !event.shiftKey)) {
            event.preventDefault();
            finishEdit(event.key === 'Enter');
          }
        }} /> : item.text && <p className="line-clamp-2 whitespace-pre-wrap break-words text-sp-ink">{item.text}</p>}
      {item.attachments.map(file => <p className="truncate text-sm text-sp-muted" key={file.id}>{file.name}</p>)}
    </div>
    <div className="ml-auto flex">
      {editing ? <button type="button" className={action} onClick={() => finishEdit(false)}>Cancel</button>
        : <button type="button" className={action} disabled={disabled || item.state === 'sending'}
          onClick={() => sendNow(item)}>Send now</button>}
      <button type="button" ref={editButton} className={action} disabled={item.state === 'sending' || (editing && !valid)}
        onClick={() => editing ? finishEdit(true) : update(item.id, { edit: item.text })}>{editing ? 'Save' : 'Edit'}</button>
    </div>
  </li>;
}

export function QueuedMessages({ items, ...actions }: Props) {
  return <ol aria-label="Queued messages" className="mb-1 max-h-[25dvh] overflow-y-auto overscroll-contain">
    {items.map(item => <QueueRow key={item.id} item={item} {...actions} />)}
  </ol>;
}
