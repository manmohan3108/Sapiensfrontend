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

export function ChatSuggestions({ workspace, latest, ask }: {
  workspace: ChatWorkspace; latest?: ChatMessage; ask: (question: string) => void;
}) {
  const { actions, scope, starters } = workspace;
  const proposed = latest?.workspaceScope === scope && latest.workspaceRevision === workspace.revision
    && latest.workMonth === workspace.month && latest.role === 'assistant' ? latest.suggestions : undefined;
  const supported = ({ action, question }: ChatSuggestion) => action === 'ask'
    ? !!question.trim() && question.length <= 150
    : Object.prototype.hasOwnProperty.call(actions, action);
  const available = proposed?.filter(supported);
  const choices = available?.length ? available : starters.filter(supported);
  if (!choices.length) return null;
  return <div key={latest?.id} role="group" aria-label="Suggested next steps"
    className="flex min-w-0 gap-2 overflow-x-auto p-1">
    {choices.slice(0, 3).map(({ action, question, data }) => <button type="button" key={action + question}
      className="min-h-11 max-w-full shrink-0 [overflow-wrap:anywhere] rounded-2xl border border-sp-line px-3 py-1 text-left text-sm text-sp-ink hover:bg-sp-panel focus-visible:outline-2"
      onClick={() => action === 'ask' ? ask(question) : actions[action].open(data)}>
      {action === 'ask' ? question : actions[action].label}
    </button>)}
  </div>;
}
