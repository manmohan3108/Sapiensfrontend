import { MessageOptions } from './MessageOptions';
import { useEffect, useId, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useNavigationMemory } from '../navigation/NavigationState';
import { ChevronDown, ChevronRight, Pencil } from 'lucide-react';
import { FormattedText } from '../shared/FormattedText';
import type { ChatMessage } from '../../types/sapiensTypes';

export type EditChatMessage = (messageId: string, text: string, requestId: string) => Promise<void>;

/** Keep edits with the original thread and message across navigation and revisions. */
export function ChatMessageEditor({ message, disabled, onSave, actions, timestamp, children, compact = false, highlightVersionId }: {
  message: ChatMessage; disabled: boolean; onSave: EditChatMessage;
  actions?: ReactNode; timestamp?: ReactNode; children: ReactNode; compact?: boolean;
  highlightVersionId?: string;
}) {
  const store = useNavigationMemory().chatDrafts;
  const key = JSON.stringify([message.sessionId, message.id]);
  const edit = useSyncExternalStore(store.subscribe, () => store.getEdit(key));
  const editing = !!edit;
  const { draft = '', baseId = '', saving = false, error } = edit ?? {};
  const [historyOpen, setHistoryOpen] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const optionsTrigger = useRef<HTMLButtonElement>(null);
  const inputId = useId();
  const historyId = useId();
  const quotedVersion = useRef<HTMLLIElement>(null);
  const showEarlier = highlightVersionId && highlightVersionId !== message.latestMessageId;
  useEffect(() => {
    if (showEarlier) setHistoryOpen(true);
  }, [showEarlier, highlightVersionId]);
  useEffect(() => {
    if (historyOpen && showEarlier) quotedVersion.current?.scrollIntoView({ block: 'nearest' });
  }, [historyOpen, showEarlier, highlightVersionId]);
  const restoreFocus = useRef(false);
  const buttonClass = 'min-h-10 rounded-md px-3 text-sm text-sp-muted hover:text-sp-ink focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50';
  useEffect(() => {
    if (editing && !saving) input.current?.focus();
    else if (!editing && !saving && !disabled && restoreFocus.current) {
      (compact ? optionsTrigger : trigger).current?.focus();
      restoreFocus.current = false;
    }
  }, [editing, saving, disabled, compact]);

  function close() {
    restoreFocus.current = true;
    store.setEdit(key, null);
  }

  async function save() {
    if (!edit || saving || disabled || !draft.trim()) return;
    const text = draft.trim();
    const requestId = edit.requestId ?? crypto.randomUUID();
    store.setEdit(key, { baseId, draft, requestId, saving: true });
    try {
      await onSave(baseId, text, requestId);
      close();
    } catch (failure) {
      store.setEdit(key, { baseId, draft, requestId,
        error: (failure as { message?: string }).message || 'Could not save the edit. Check conversation history.' });
    }
  }

  const controls = (<div className="flex flex-wrap items-center justify-end gap-x-1">
      <div className="flex flex-wrap items-center gap-1">
        {message.editable && <button ref={trigger} type="button"
          className="inline-flex min-h-10 items-center gap-1.5 rounded-md px-2 text-sm text-sp-muted hover:text-sp-ink hover:bg-sp-ink/10 focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50"
          disabled={disabled || saving || editing} aria-expanded={editing}
          aria-label="Edit message"
          onClick={() => store.setEdit(key, { draft: message.content, baseId: message.latestMessageId ?? message.id })}>
          <Pencil aria-hidden="true" className="h-3.5 w-3.5" />
          Edit
        </button>}
        {actions}
      </div>
      {(message.revisions?.length ?? 0) > 1 && <button type="button"
        className="inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-md px-2 text-sm text-sp-muted hover:text-sp-ink hover:bg-sp-ink/10 focus-visible:outline-2 focus-visible:outline-offset-2"
        aria-expanded={historyOpen} aria-controls={historyId}
        aria-label={`Edited message: ${message.revisions!.length} versions`}
        onClick={() => setHistoryOpen(value => !value)}>
        {historyOpen ? <ChevronDown aria-hidden="true" className="h-3.5 w-3.5" /> : <ChevronRight aria-hidden="true" className="h-3.5 w-3.5" />}
        Edited
      </button>}
      {timestamp}
    </div>);

  return <div className="flex min-w-0 max-w-full flex-col items-end gap-1">
    {compact ? <div className="companion-user-row" hidden={editing}>
      {!editing && children}
      <MessageOptions timestamp={timestamp ? message.timestamp : undefined} hidden={editing} triggerRef={optionsTrigger} align="end">{controls}</MessageOptions>
    </div> : !editing && children}
    {message.waitingForMessageId && <p role="status" className="text-sm text-sp-muted">Edit saved. Waiting for earlier work to finish or recover before continuing.</p>}
    {!compact && !editing && controls}
    {editing && <div className="w-full min-w-0 space-y-2 rounded-lg border border-sp-line bg-sp-panel p-3">
      <label htmlFor={inputId} className="block text-sm text-sp-ink">Edit your message</label>
      <textarea ref={input} id={inputId} name="message_edit" autoComplete="off" value={draft} disabled={saving} rows={4}
        aria-describedby={`${inputId}-help`} onChange={event => store.setEdit(key, { baseId, draft: event.target.value })}
        onKeyDown={event => { if (event.key === 'Escape' && !saving) { event.preventDefault(); close(); } }}
        className="w-full resize-y rounded-md border border-sp-line bg-[var(--sp-recessed)] p-3 text-base text-sp-ink focus-visible:outline-2 focus-visible:outline-offset-2" />
      <p id={`${inputId}-help`} className="text-sm text-sp-muted">The earlier version stays in history. Completed actions and replies are preserved.</p>
      {baseId !== (message.latestMessageId ?? message.id) && <p role="status" className="text-sm text-sp-muted">A newer edit is available. Cancel and reopen the editor to use it.</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={buttonClass} disabled={disabled || saving || !draft.trim() || baseId !== (message.latestMessageId ?? message.id)} onClick={() => void save()}>
          {saving ? 'Saving…' : 'Save edit'}
        </button>
        <button type="button" className={buttonClass} disabled={saving} onClick={close}>Cancel</button>
      </div>
      {error && <p role="alert" className="text-sm text-sp-danger">{error}</p>}
    </div>}
    {!editing && (message.revisions?.length ?? 0) > 1 && historyOpen && <div id={historyId} role="region" aria-label="Message versions" tabIndex={0}
      className="max-h-80 w-full min-w-0 overflow-y-auto rounded-lg border border-sp-line bg-sp-panel p-3 text-sm text-sp-muted focus-visible:outline-2 focus-visible:outline-offset-2">
      <p className="pb-2">Earlier replies may refer to an older version.</p>
      <ol className="space-y-3 border-l border-sp-line pl-3">
        {message.revisions!.map((version, index) => <li key={version.id}
          ref={highlightVersionId === version.id ? quotedVersion : undefined}
          className={highlightVersionId === version.id ? 'rounded-md bg-sp-ink/10' : undefined}>
          <span>{index === 0 ? 'Original' : `Version ${index + 1}`}</span>
          {version.timestamp && <time dateTime={version.timestamp} className="ml-2">{new Date(version.timestamp).toLocaleString()}</time>}
          <FormattedText text={version.content} className="text-sp-ink" />
        </li>)}
      </ol>
    </div>}
  </div>;
}
