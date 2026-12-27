import type { ChatMessage, ChatSuggestion } from '../../types/sapiensTypes';

export type ChatWorkspace = {
  scope: string;
  revision: string;
  month: string;
  empty: string;
  itemLabel: (id: number) => string | undefined;
  openItem: (id: number) => void;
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
    className={inline ? 'flex min-w-0 flex-wrap gap-2 px-1' : 'flex min-w-0 gap-2 overflow-x-auto p-1'}>
    {choices.slice(0, 3).map(({ action, question, data }) => <button type="button" key={action + question}
      disabled={inline && props.disabled}
      className="min-h-11 max-w-full shrink-0 [overflow-wrap:anywhere] rounded-2xl border border-sp-line px-3 py-1 text-left text-sm text-sp-ink hover:bg-sp-panel focus-visible:outline-2 disabled:opacity-50"
      onClick={() => action === 'ask' && !inline ? props.ask(question) : actions[action].open(data)}>
      {action === 'ask' ? question : actions[action].label}
    </button>)}
  </div>;
}
