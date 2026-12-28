import { ArrowRight } from 'lucide-react';
import type { ChatMessage, ChatSuggestion } from '../../types/sapiensTypes';

export type ChatWorkspace = {
  scope: string;
  revision: string;
  month: string;
  empty: string;
  itemLabel: (id: number) => string | undefined;
  openItem: (id: number) => void;
  attachmentAction?: (id: string) => { label: string; open: () => void } | undefined;
  actions: Record<string, { label: string; open: (data?: unknown) => void }>;
  starters: ChatSuggestion[];
};

type SuggestionProps = { workspace: ChatWorkspace } & (
  | { reply: ChatMessage; disabled: boolean }
  | { latest?: ChatMessage; ask: (question: string) => void }
);

export function ChatSuggestions(props: SuggestionProps) {
  const { workspace } = props;
  const { actions, scope, starters } = workspace;
  const inline = 'reply' in props;
  const message = inline ? props.reply : props.latest;
  const proposed = message?.workspaceScope === scope && message.workspaceRevision === workspace.revision
    && message.workMonth === workspace.month && message.role === 'assistant' ? message.suggestions : undefined;
  const supported = ({ action, question }: ChatSuggestion) => action === 'ask'
    ? !inline && !!question.trim() && question.length <= 150
    : (inline || !message) && Object.prototype.hasOwnProperty.call(actions, action);
  const choices = proposed?.filter(supported) ?? [];
  if (!inline && !choices.length) choices.push(...starters.filter(supported));
  if (!choices.length) return null;
  return <div key={message?.id} role="group" aria-label={inline ? 'Reply actions' : 'Suggested next steps'}
    className={inline ? 'mt-3 flex min-w-0 flex-wrap gap-2' : 'flex min-w-0 gap-2 overflow-x-auto p-1'}>
    {choices.slice(0, 3).map(({ action, question, data }) => <button type="button" key={action + question}
      disabled={inline && props.disabled}
      className={inline
        ? 'inline-flex min-h-11 max-w-full items-center gap-2 rounded-lg px-4 py-2 text-left text-sm font-semibold enabled:hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50'
        : 'min-h-11 max-w-full shrink-0 [overflow-wrap:anywhere] rounded-2xl border border-sp-line px-3 py-1 text-left text-sm text-sp-ink hover:bg-sp-panel focus-visible:outline-2'}
      style={inline ? { background: 'var(--sp-action)', color: 'var(--sp-on-action)' } : undefined}
      onClick={() => action === 'ask' && !inline ? props.ask(question) : actions[action].open(data)}>
      {inline ? <><span className="min-w-0 [overflow-wrap:anywhere]">{actions[action].label}</span>
        <ArrowRight size={16} className="shrink-0" aria-hidden="true" /></>
        : action === 'ask' ? question : actions[action].label}
    </button>)}
  </div>;
}
