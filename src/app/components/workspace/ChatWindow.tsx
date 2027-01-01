import { useLocation, useSearchParams } from 'react-router';
import { useCompanionRead } from '../../hooks/useCompanionUnread';
import { Close as PopoverClose, Trigger as PopoverTrigger } from '@radix-ui/react-popover';
import { Popover, PopoverContent } from '../ui/popover';
import { Tooltip, TooltipContent, TooltipTrigger } from '../ui/tooltip';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '../ui/dialog';
import { MessageOptions } from './MessageOptions';
import { useSpokenReplies } from '../../hooks/useSpokenReplies';
import { SpokenReplyPlayer } from './SpokenReplyPlayer';
import { useVoiceInput } from '../../hooks/useVoiceInput';
import { VoiceInputButton, VoiceInputStatus } from './VoiceInput';
import { ChatMessageEditor, type EditChatMessage } from './ChatMessageEditor';
import { DocumentDownloadLink } from '../shared/DocumentDownloadLink';
import { referencedFiles } from '../shared/documentLinks';
import { FormattedText } from '../shared/FormattedText';
import { useRateLimitCountdown } from '../../core/api/rateLimits';
import { quotaSummary, quotaReset, quotaRecovery } from '../../utils/quotaPresentation';
import { ConversationHistory } from './ConversationHistory';
import { useNavigationMemory, useRememberedState } from '../navigation/NavigationState';
import { ScienceDetail } from '../customer/ScienceDetail';
import { Fragment, memo, useState, useRef, useEffect, useLayoutEffect, useCallback, useId, useSyncExternalStore } from 'react';
import {
  AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle,
  AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction,
} from '../ui/alert-dialog';
import {
  Send, Brain, User, AlertCircle, Volume2,
  Loader2, ChevronDown, Sparkles, Copy, Check,
  ThumbsUp, ThumbsDown, Star, BookMarked, MinusCircle,
  Database, ChevronRight,
  History, Plus, PanelLeftOpen,
  Paperclip, Reply, X,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { resourceSession } from '../../core/auth/authSession';
import { useSapiens, type ChatConfirmation } from '../../hooks/useSapiens';
import { useChatUpdates } from '../../hooks/useChatUpdates';
import { useSapiensStore } from '../../core/state/sapiensStore';
import { sapiensService } from '../../core/services/sapiensService';
import { formatTime } from '../../utils/formatters';
import { datedMessages } from '../../utils/chatDates';
import { useWorkspaceClock } from './WorkspaceClock';
import { usePresentation } from '../../contexts/PresentationContext';
import { ChatHistoryItem, ChatMessage, ChatQuote, UserSignalType } from '../../types/sapiensTypes';
import { ApiError } from '../../types/apiTypes';
import { DOCUMENT_ACCEPT, MAX_CHAT_ATTACHMENTS } from '../../core/services/documentService';
import { pastedFiles } from './chatClipboard';
import { AttachmentPrivacy, useAttachmentPrivacy } from './AttachmentPrivacy';
import { AttachmentStrip, DocumentAttachments } from './DocumentAttachments';
import { ChatPhoto, isPhoto } from './ChatPhoto';
import { ChatSuggestions, type ChatWorkspace } from './ChatSuggestions';
import { pendingTurn } from '../../core/services/chatMessages';
import { QueuedMessages } from './QueuedMessages';
import { draftScope, nextQueuedMessage, queueScopeFor, type QueuedMessage } from '../../core/state/chatDraftStore';
import { useDocumentAttachments } from '../../hooks/useDocumentAttachments';
import { CompanionOrb } from '../../../products/memory/CompanionOrb';
import { ReplyWait } from '../../../products/memory/ReplyWait';
import { SapiensPresence } from '../customer/SapiensPresence';

// Tab-local fallback also avoids repeat warnings when browser storage is blocked.
const seenPausedChatWarnings = new Set<string>();

function hasSeenPausedChatWarning(key: string): boolean {
  if (seenPausedChatWarnings.has(key)) return true;
  try { return sessionStorage.getItem(key) === 'seen'; }
  catch { return false; }
}

function rememberPausedChatWarning(key: string): void {
  seenPausedChatWarnings.add(key);
  try { sessionStorage.setItem(key, 'seen'); }
  catch { /* The current page still remembers that the warning was shown. */ }
}

// ─── Typing dots ──────────────────────────────────────────────────────────────
function TypingDots({ name }: { name: string }) {
  return (
    <span className="workspace-thinking" role="status" aria-live="polite" aria-label={`${name} is typing…`}>
      <span className="workspace-thinking-dots" aria-hidden="true">
        {[0, 140, 280].map((delay) => (
          <span key={delay} className="workspace-thinking-dot" style={{ animationDelay: `${delay}ms` }} />
        ))}
      </span>
    </span>
  );
}

// ─── Copy button ──────────────────────────────────────────────────────────────
function CopyBtn({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }}
      className="inline-flex min-h-10 items-center gap-1.5 rounded-md px-2 text-sm text-sp-muted hover:text-sp-ink hover:bg-sp-ink/10 focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50"
    >
      {copied ? <Check aria-hidden="true" className="w-3.5 h-3.5 text-sp-success" /> : <Copy aria-hidden="true" className="w-3.5 h-3.5" />}
      <span aria-live="polite">{copied ? 'Copied' : 'Copy'}</span>
    </button>
  );
}

// ─── Transparency strip ───────────────────────────────────────────────────────
function TransparencyStrip({ msg }: { msg: ChatMessage }) {
  const [showIds, setShowIds] = useState(false);
  const memCount = msg.memoryUnits?.length ?? 0;
  const ctxCount = msg.contextUsed ?? 0;

  if (!memCount && !ctxCount) return null;

  return (
    <div
      className="flex flex-col gap-1.5 px-2.5 py-2 rounded-xl mt-1"
      style={{
        background: 'rgba(245,158,11,0.04)',
        border: '1px solid rgba(245,158,11,0.12)',
      }}
    >
      <div className="flex items-center gap-2 flex-wrap">
        {memCount > 0 && (
          <span className="flex items-center gap-1 text-[10px]" style={{ color: 'var(--sp-warning, rgba(245,158,11,0.7))' }}>
            <Database className="w-2.5 h-2.5" />
            {memCount} memor{memCount !== 1 ? 'ies' : 'y'} used
          </span>
        )}
        {ctxCount > 0 && (
          <>
            {memCount > 0 && <span style={{ color: 'var(--sp-muted, rgb(var(--sp-ink-rgb, 255 255 255) / 0.1))' }}>·</span>}
            <span className="flex items-center gap-1 text-[10px]" style={{ color: 'var(--sp-accent, rgb(var(--sp-accent-rgb, 6 182 212) / 0.65))' }}>
              <Brain className="w-2.5 h-2.5" />
              {ctxCount} context
            </span>
          </>
        )}
        {memCount > 0 && (
          <button
            onClick={() => setShowIds(!showIds)}
            className="flex items-center gap-0.5 text-[9px] ml-auto transition-colors"
            style={{ color: 'var(--sp-warning, rgba(245,158,11,0.4))' }}
            onMouseEnter={e => { (e.currentTarget as HTMLElement).style.color = 'var(--sp-warning, rgba(245,158,11,0.75))'; }}
            onMouseLeave={e => { (e.currentTarget as HTMLElement).style.color = 'var(--sp-warning, rgba(245,158,11,0.4))'; }}
          >
            <ChevronRight
              className="w-2.5 h-2.5 transition-transform"
              style={{ transform: showIds ? 'rotate(90deg)' : 'none' }}
            />
            IDs
          </button>
        )}
      </div>

      {showIds && msg.memoryUnits && (
        <div className="flex flex-wrap gap-1">
          {msg.memoryUnits.map((u) => (
            <span
              key={u.id}
              className="px-1.5 py-0.5 rounded text-[9px] font-mono"
              style={{
                background: 'rgba(245,158,11,0.08)',
                border: '1px solid rgba(245,158,11,0.15)',
                color: 'var(--sp-warning, rgba(252,211,77,0.65))',
              }}
            >
              {u.id.slice(0, 14)}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Signal controls (icon-only, label on active) ─────────────────────────────
const SIGNALS: {
  id: UserSignalType;
  icon: React.ReactNode;
  label: string;
  color: string;
}[] = [
  { id: 'thumbs_up',    icon: <ThumbsUp   className="w-3 h-3" />, label: 'Helpful',      color: 'var(--sp-success, #34d399)' },
  { id: 'thumbs_down',  icon: <ThumbsDown  className="w-3 h-3" />, label: 'Not helpful',  color: 'var(--sp-danger, #f87171)' },
  { id: 'important',    icon: <Star        className="w-3 h-3" />, label: 'Important',    color: 'var(--sp-warning, #fbbf24)' },
  { id: 'remember',     icon: <BookMarked  className="w-3 h-3" />, label: 'Remember',     color: 'var(--sp-accent, #a78bfa)' },
  { id: 'not_relevant', icon: <MinusCircle className="w-3 h-3" />, label: 'Not relevant', color: 'var(--sp-muted, #64748b)' },
];

function SignalControls({ msg, onSignal }: { msg: ChatMessage; onSignal: (s: UserSignalType) => void }) {
  const active = msg.userSignal;

  return (
    <div className="flex items-center gap-1 mt-0.5 opacity-100 transition-opacity">
      {SIGNALS.map((s) => {
        const isActive = active === s.id;
        return (
          <button
            key={s.id}
            onClick={() => onSignal(s.id)}
            title={s.label}
            className="flex items-center gap-1 rounded-lg transition-all duration-150"
            style={
              isActive
                ? {
                    padding: '3px 8px',
                    background: `color-mix(in srgb, ${s.color} 9.41%, transparent)`,
                    border: `1px solid color-mix(in srgb, ${s.color} 27.06%, transparent)`,
                    color: s.color,
                  }
                : {
                    padding: '3px 6px',
                    background: 'transparent',
                    border: '1px solid transparent',
                    color: 'var(--sp-muted, rgb(var(--sp-ink-rgb, 255 255 255) / 0.22))',
                  }
            }
            onMouseEnter={e => {
              if (!isActive) {
                (e.currentTarget as HTMLElement).style.background = `color-mix(in srgb, ${s.color} 7.06%, transparent)`;
                (e.currentTarget as HTMLElement).style.borderColor = `color-mix(in srgb, ${s.color} 20.78%, transparent)`;
                (e.currentTarget as HTMLElement).style.color = s.color;
              }
            }}
            onMouseLeave={e => {
              if (!isActive) {
                (e.currentTarget as HTMLElement).style.background = 'transparent';
                (e.currentTarget as HTMLElement).style.borderColor = 'transparent';
                (e.currentTarget as HTMLElement).style.color = 'var(--sp-muted, rgb(var(--sp-ink-rgb, 255 255 255) / 0.22))';
              }
            }}
          >
            {s.icon}
            {/* Show label only when active */}
            {isActive && (
              <span className="text-[9px] font-medium">{s.label}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

function RetryReply({ message, refresh }: { message: ChatMessage; refresh: () => void }) {
  const { simulation, paused } = useWorkspaceClock();
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  if (message.retrying) {
    return <span className="block">{simulation && paused
      ? 'Retry queued. Resume the simulation to continue.' : 'Retry requested…'}</span>;
  }
  const retry = async () => {
    const { currentSapiens, chatSessionId } = useSapiensStore.getState();
    if (!currentSapiens || !chatSessionId || chatSessionId !== message.sessionId) return;
    setSending(true);
    setError('');
    try {
      await sapiensService.retryChatReply(currentSapiens.id, chatSessionId, message.latestMessageId ?? message.id);
    } catch (failure) {
      const apiError = failure as ApiError;
      setError(apiError.status === 409 ? apiError.message : 'Couldn’t confirm the retry. Refresh to see its status.');
    } finally {
      setSending(false);
      refresh();
    }
  };
  return <span className="block">
    {error}
    <button type="button" onClick={retry} disabled={sending}
      className="block min-h-11 rounded-sm font-semibold text-sp-accent underline underline-offset-4 focus-visible:outline-2 disabled:opacity-60">
      {sending ? 'Requesting retry…' : 'Try again'}
    </button>
  </span>;
}

function TurnStatus({ message, refresh }: { message: ChatMessage; refresh: () => void }) {
  const { turnStatus: status, quota, recoveryStatus, rejectionReason } = message;
  if (!status || status === 'completed') return null;
  const labels: Partial<Record<NonNullable<ChatMessage['turnStatus']>, string>> = {
    rejected: rejectionReason
      ? `Message was not accepted. ${rejectionReason}`
      : 'Message was not accepted. Please try again.',
    failed: message.canRetry ? 'I couldn’t finish my reply. You can try again or add more details.'
      : 'I couldn’t finish my reply. If you requested an action, check whether it went through before asking again.',
    unknown: 'Couldn’t confirm acceptance. Check conversation history before sending again.',
  };
  const retry = (status === 'failed' && message.canRetry) || (status === 'waiting' && message.retrying);
  if (!quota && !labels[status] && !retry) return null;
  return <p role="status" aria-live="polite" className="px-1 text-xs leading-relaxed text-sp-muted break-words">
    {quota ? <>
      <span className="block">Message saved · {quotaSummary(quota)}</span>
      <span className="block">{quotaReset(quota)}</span>
      <span className="block">{quotaRecovery(recoveryStatus)}</span>
    </> : labels[status]}
    {retry && <RetryReply key={message.latestMessageId ?? message.id} message={message} refresh={refresh} />}
  </p>;
}

// ─── Message Bubble ───────────────────────────────────────────────────────────
function ReplyPreview({ quote, sapienName, drafting = false }: {
  quote: ChatQuote; sapienName: string; drafting?: boolean;
}) {
  const jump = useSapiensStore(state => state.setJumpToMessageId);
  const name = quote.role === 'user' ? 'You' : sapienName;
  return <button type="button" onClick={() => jump(quote.id)} title="Go to quoted message"
    className="block w-full min-w-0 overflow-hidden rounded-sm border-l-2 border-sp-accent px-2 py-1 text-left text-sm hover:bg-sp-ink/5 focus-visible:outline-2">
    <span className="sr-only">Go to quoted message from </span>
    <span className="block truncate font-semibold text-sp-ink">
      {drafting ? 'Replying to ' : ''}{drafting && quote.role === 'user' ? 'yourself' : name}{quote.earlier_version ? ' · Earlier version' : ''}
    </span>
    <span className="block truncate text-sp-muted">{quote.content || 'Attachment'}</span>
  </button>;
}

function RecordCitation({ number, label, open }: { number: number; label: string; open: () => void }) {
  const mouse = useRef(false);
  const title = 'Referenced record [' + number + ']';
  const preview = <><strong className="block">{title}</strong>{label}</>;
  return <Popover>
    <Tooltip delayDuration={150}>
      <TooltipTrigger asChild>
        <PopoverTrigger asChild>
          <button type="button" aria-label={title + ' · ' + label}
            className="min-h-10 min-w-10 rounded-lg text-sm font-semibold text-sp-accent hover:bg-sp-recessed focus-visible:outline-2"
            onPointerDown={event => { mouse.current = event.pointerType === 'mouse'; }}
            onClick={event => {
              if (mouse.current && event.detail > 0) {
                event.preventDefault();
                open();
              }
            }}>[{number}]</button>
        </PopoverTrigger>
      </TooltipTrigger>
      <TooltipContent side="top" collisionPadding={12} className="max-w-72 text-left text-sm [overflow-wrap:anywhere]">
        {preview}
      </TooltipContent>
    </Tooltip>
    <PopoverContent aria-label={title} side="top" collisionPadding={12}
      className="max-w-[calc(100vw-24px)] text-sm [overflow-wrap:anywhere]">
      {preview}
      <PopoverClose asChild>
        <button type="button" className="mt-2 block min-h-11 w-full rounded-lg bg-primary font-semibold text-primary-foreground"
          onClick={open}>View record</button>
      </PopoverClose>
    </PopoverContent>
  </Popover>;
}

function RecordCitations({ workspace, ids }: { workspace: ChatWorkspace; ids: number[] }) {
  const records = ids.flatMap(id => {
    const label = workspace.itemLabel(id);
    return label ? [{ id, label }] : [];
  });
  if (!records.length) return null;
  return <div className="mt-1 flex flex-wrap items-center text-sm text-sp-muted">
    <span>{records.length === 1 ? 'Reference' : 'References'}</span>
    {records.map(({ id, label }, index) =>
      <RecordCitation key={id} number={index + 1} label={label} open={() => workspace.openItem(id)} />)}
  </div>;
}

function CompanionFiles({ message }: { message: ChatMessage }) {
  const sapienId = useSapiensStore(state => state.currentSapiens?.id);
  if (!sapienId) return null;
  const files = referencedFiles(sapienId, message.attachments ?? [], message.content ?? '');
  if (!files.length) return null;
  return <div className="mt-2">
    <p className="text-sm text-sp-muted">Referenced {files.length === 1 ? 'file' : 'files'}</p>
    {files.map(file => <DocumentDownloadLink key={file.id} sapienId={sapienId} reference={file.id} preview>
      {file.name}
    </DocumentDownloadLink>)}
  </div>;
}

const MessageBubble = memo(function MessageBubble({
  msg, sapienName, onSignal, highlightId, showTime, onEdit, onReply, refresh, editDisabled, companion = false, playback, playbackDisabled = false, citations, replyActions, attachmentAction,
}: {
  msg: ChatMessage;
  citations?: React.ReactNode;
  replyActions?: React.ReactNode;
  attachmentAction?: ChatWorkspace['attachmentAction'];
  refresh: () => void;
  onEdit: EditChatMessage;
  onReply: (msg: ChatMessage) => void;
  editDisabled: boolean;
  sapienName: string;
  onSignal: (id: string, s: UserSignalType) => void;
  highlightId?: string;
  showTime: boolean; companion?: boolean; playback?: ReturnType<typeof useSpokenReplies>; playbackDisabled?: boolean;
}) {
  const { user } = useAuth();
  const { adminView } = usePresentation();
  const isUser = msg.role === 'user';
  const hasFiles = companion && !isUser && !msg.isLoading && !!msg.attachments?.length;
  const isError = !msg.isLoading && msg.role === 'assistant' && ((msg.isError && !(hasFiles && msg.emptyResponse)) || (msg.content ?? '').startsWith('An error occurred'));

  const replyButton = msg.canReply && !msg.isLoading && !isError && !msg.emptyResponse ?
    <button type="button" disabled={editDisabled} onClick={() => onReply(msg)}
      className="inline-flex min-h-10 items-center gap-1.5 rounded-md px-2 text-sm text-sp-muted hover:text-sp-ink hover:bg-sp-ink/10 focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50">
      <Reply aria-hidden="true" size={15} /> Reply
    </button> : null;
  const isHighlighted = !!highlightId;
  const replyAction = companion && replyButton ? <PopoverClose asChild>{replyButton}</PopoverClose> : replyButton;
  const canListen = companion && !isUser && playback?.available && msg.recordedTimestamp && !msg.isLoading
    && !isError && !msg.emptyResponse && !!msg.content.trim();
  const messageOptions = companion && !isUser && !msg.isLoading ? <MessageOptions timestamp={showTime ? msg.timestamp : undefined} align="end">
    {showTime && <time dateTime={msg.timestamp}>{new Date(msg.timestamp).toLocaleString()}</time>}
    {canListen && playback && <PopoverClose asChild>
      <button type="button" className="inline-flex items-center gap-1.5 px-2 text-sp-muted"
        disabled={playbackDisabled || (playback.selectedMessageId === msg.id && playback.loading)}
        onClick={() => void playback.listen(msg)}>
        <Volume2 aria-hidden="true" size={17} /> Listen
      </button>
    </PopoverClose>}
    {replyAction}
    {msg.content && !msg.emptyResponse && <CopyBtn text={msg.content} />}
    {adminView && !isError && <div className="companion-feedback">
      {SIGNALS.map(signal => <button type="button" key={signal.id} aria-pressed={msg.userSignal === signal.id}
        onClick={() => onSignal(msg.id, signal.id)}>{signal.icon}<span>{signal.label}</span></button>)}
    </div>}
    <TransparencyStrip msg={msg} />
  </MessageOptions> : null;
  return (
    <div
      data-message-id={msg.id}
      data-companion-role={companion ? msg.role : undefined}
      className={`flex gap-3 group rounded-2xl ${isUser ? 'flex-row-reverse' : ''}`}
      style={{
        contentVisibility: 'auto', containIntrinsicSize: 'auto 160px',
        ...(isHighlighted ? { background: 'rgb(var(--sp-accent-rgb, 124 58 237) / 0.08)', padding: '8px', margin: '-8px', boxShadow: '0 0 0 1px rgb(var(--sp-accent-rgb, 124 58 237) / 0.2)' } : {}),
      }}
    >
      {/* Avatar */}
      <div className="chat-message-avatar flex-shrink-0 mt-1">
        {isUser ? (
          <div
            className="w-7 h-7 rounded-full flex items-center justify-center"
            style={{ background: 'var(--sp-action, #7434ce)', boxShadow: 'none' }}
          >
            <User className="w-3.5 h-3.5 text-sp-on-action" />
          </div>
        ) : isError ? (
          <div className="w-7 h-7 rounded-full flex items-center justify-center"
            style={{ background: 'rgba(239,68,68,0.15)', border: '1px solid rgba(239,68,68,0.3)' }}>
            <AlertCircle className="w-3.5 h-3.5 text-sp-danger" />
          </div>
        ) : (
          <SapiensPresence size={28} tone="orange" />
        )}
      </div>

      {/* Bubble + metadata */}
      <div data-message-content className={`flex min-w-0 flex-col gap-1 max-w-[78%] ${isUser ? 'items-end' : 'items-start'}`}>
        {isUser ? (
          <ChatMessageEditor compact={companion} message={msg} disabled={editDisabled} onSave={onEdit}
            highlightVersionId={highlightId}
            actions={<>{replyAction}{!msg.isLoading && msg.content && !msg.emptyResponse && <CopyBtn text={msg.content} />}</>}
            timestamp={!msg.isLoading && showTime ? <time dateTime={msg.timestamp} title={new Date(msg.timestamp).toLocaleString()} className="text-[10px] text-sp-muted font-mono whitespace-nowrap">{formatTime(msg.timestamp)}</time> : null}
          >
            <div
              data-message-body className="min-w-0 max-w-full px-4 py-3 rounded-2xl rounded-tr-sm text-sm leading-relaxed text-sp-ink"
              style={companion ? undefined : { background: 'var(--sp-recessed)', border: '1px solid var(--sp-line)' }}
            >
              {msg.replyPreview && <div className="mb-2"><ReplyPreview quote={msg.replyPreview} sapienName={sapienName} /></div>}
              <FormattedText text={msg.content ?? ''} />
              {!!msg.attachments?.length && <ul className="mt-2 space-y-1">
                {msg.attachments.map(file => {
                  const action = attachmentAction?.(file.id);
                  return <li key={file.id} className="flex min-w-0 flex-wrap items-center gap-2 break-words">
                    {isPhoto(file.name)
                      ? <ChatPhoto reference={file.id} scope={msg.workspaceScope} name={file.name} />
                      : <><Paperclip aria-hidden="true" className="h-4 w-4 shrink-0" /><span className="min-w-0">{file.name}</span></>}
                    {action && <button type="button" onClick={action.open} aria-label={action.label + ' · ' + file.name}
                      className="min-h-11 rounded-lg px-3 text-sm font-semibold focus-visible:outline-2"
                      style={{ background: 'var(--sp-action)', color: 'var(--sp-on-action)' }}>{action.label}</button>}
                  </li>;
                })}
              </ul>}
            </div>
          </ChatMessageEditor>
        ) : (
          <>
            <div
              data-message-body data-message-error={isError || undefined}
              role={isError ? 'alert' : undefined}
              className={`min-w-0 max-w-full px-4 py-3 rounded-2xl rounded-tl-sm text-sm leading-relaxed ${isError ? 'text-sp-danger' : 'text-sp-ink'}`}
              style={isError
                ? { background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.25)' }
                : companion ? undefined : { background: 'rgb(var(--sp-ink-rgb, 255 255 255) / 0.05)', border: '1px solid rgb(var(--sp-ink-rgb, 255 255 255) / 0.1)', backdropFilter: 'blur(8px)' }
              }
            >
              {msg.isLoading
                ? <TypingDots name={sapienName} />
                : <FormattedText text={msg.content ?? ''} previewFiles={companion} />
              }
              {hasFiles && <CompanionFiles message={msg} />}
              {messageOptions}
              {!msg.isLoading && !isError && citations}
              {!msg.isLoading && !isError && replyActions}
            </div>

            {!companion && !msg.isLoading && <TransparencyStrip msg={msg} />}

            {/* Overloaded inline hint */}
            {!msg.isLoading && !isUser && msg.overloaded && (
              <div
                className="flex items-center gap-2 px-3 py-2 rounded-lg text-[11px] mt-1"
                style={{
                  background: 'rgba(251,191,36,0.07)',
                  border: '1px solid rgba(251,191,36,0.2)',
                  color: 'var(--sp-warning, rgba(251,191,36,0.75))',
                }}
              >
                <span style={{ fontSize: 13 }}>⏳</span>
                Sapien is a bit overworked right now — give it a moment before introducing new goals.
              </div>
            )}

            {!companion && adminView && !msg.isLoading && !isError && (
              <SignalControls msg={msg} onSignal={(s) => onSignal(msg.id, s)} />
            )}
          </>
        )}

        {canListen && playback && <SpokenReplyPlayer playback={playback} message={msg} disabled={playbackDisabled} />}
        {isUser && <TurnStatus message={msg} refresh={refresh} />}
        {!companion && !isUser && !msg.isLoading && <div className="flex flex-wrap items-center gap-2 px-1">
          {showTime && <time dateTime={msg.timestamp} title={new Date(msg.timestamp).toLocaleString()} className="text-[10px] text-sp-muted font-mono opacity-100 transition-opacity">{formatTime(msg.timestamp)}</time>}
          {replyAction}
          {msg.content && !msg.emptyResponse && <CopyBtn text={msg.content} />}
        </div>}
      </div>
    </div>
  );
});

// ─── Empty state ──────────────────────────────────────────────────────────────
function EmptyState({ name, onHint, recent, onResume, loading, companion = false }: { name: string; onHint: (h: string) => void; recent?: ChatHistoryItem; onResume: () => void; loading: boolean; companion?: boolean }) {
  if (companion) return <div className="companion-welcome">
    <CompanionOrb compact />
    <h2>Hi, I’m {name}.</h2>
    <p>What’s on your mind today? Type or tap the microphone to get started.</p>
    <div className="companion-prompts">{recent && <button type="button" onClick={onResume} disabled={loading}>Continue your last conversation</button>}
      <button type="button" onClick={() => onHint('Today I ')}>Talk about my day</button>
      <button type="button" onClick={() => onHint('What do you remember about me?')}>Ask about a memory</button>
    </div>
  </div>;
  const hints = [
    'I have an idea I’d like to explore.',
    'Help me think through a question.',
  ];
  return (
    <div className="workspace-welcome">
      <div className="workspace-welcome-heading">
        <div className="workspace-welcome-art"><ScienceDetail variant="surround" /><SapiensPresence tone="orange" size={70} animated /></div>
        <div className="workspace-welcome-copy">
          <p className="workspace-welcome-title">{recent ? 'Continue with' : 'Talk with'}{' '}
            <span style={{ background: 'linear-gradient(90deg, var(--sp-accent, #c4b5fd), var(--sp-accent, #a5b4fc))', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
              {name}
            </span>
          </p>
          <p className="workspace-welcome-description text-sm text-sp-muted leading-relaxed">
            {recent ? "Pick up a conversation, or start with something new." : "Share an idea, ask a question, or tell your Sapien what matters to you."}
          </p>
        </div>
      </div>

      {recent && <button className="workspace-resume" onClick={onResume} disabled={loading}><span>Continue your last conversation <span aria-hidden="true">→</span></span><small>{recent.title || 'Untitled conversation'}</small></button>}
      <div className="grid grid-cols-2 gap-2 w-full max-w-sm">
        {hints.map((h) => (
          <button key={h} onClick={() => onHint(h)}
            className="flex items-start gap-2 px-3 py-2.5 rounded-xl text-left text-sm leading-relaxed text-sp-muted
              hover:text-sp-ink transition-all duration-200 group"
            style={{ background: 'rgb(var(--sp-ink-rgb, 255 255 255) / 0.03)', border: '1px solid rgb(var(--sp-ink-rgb, 255 255 255) / 0.07)' }}
            onMouseEnter={e => { (e.currentTarget as HTMLElement).style.borderColor = 'rgb(var(--sp-accent-rgb, 124 58 237) / 0.3)'; }}
            onMouseLeave={e => { (e.currentTarget as HTMLElement).style.borderColor = 'rgb(var(--sp-ink-rgb, 255 255 255) / 0.07)'; }}
          >
            <Sparkles className="w-3 h-3 mt-0.5 flex-shrink-0 text-sp-accent group-hover:text-sp-accent transition-colors" />
            {h}
          </button>
        ))}
      </div>
    </div>
  );
}

const MessageList = memo(function MessageList({ workspace, actionsDisabled, messages, now, simulation, sapienName, onSignal, onEdit, onReply, refresh, editDisabled, highlightedId, onLoadBefore, historyLoading, playback, playbackDisabled, companion }: {
  refresh: () => void;
  workspace?: ChatWorkspace;
  actionsDisabled: boolean;
  messages: ChatMessage[]; now: number | null; simulation: boolean; sapienName: string;
  onSignal: (id: string, signal: UserSignalType) => void; onEdit: EditChatMessage;
  onReply: (msg: ChatMessage) => void;
  editDisabled: boolean; highlightedId: string | null;
  onLoadBefore: (messageId: string) => void; historyLoading: boolean; companion: boolean; playback?: ReturnType<typeof useSpokenReplies>; playbackDisabled: boolean;
}) {
  const dateRows = datedMessages(messages, now === null ? null : new Date(now), simulation);
  return <>
    {dateRows.map(({ message, separator, showTime }, index) => {
      const previous = messages[index - 1]?.displayPosition;
      const gap = previous !== undefined && message.displayPosition !== undefined && message.displayPosition > previous + 1;
      return <Fragment key={message.id}>
        {gap && <div className="flex justify-center">
          <button type="button" disabled={historyLoading} onClick={() => onLoadBefore(message.id)}
            className="min-h-10 rounded-md px-3 text-sm text-sp-muted hover:text-sp-ink focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50">
            Load missing messages
          </button>
        </div>}
        {separator && <div className="flex items-center gap-3 py-1" role="separator" aria-label={separator.exact}>
          {!companion && <span className="h-px flex-1 bg-sp-line" aria-hidden="true" />}
          <span className="shrink-0 text-sm font-medium text-sp-muted" title={separator.exact}>{separator.label}</span>
          {!companion && <span className="h-px flex-1 bg-sp-line" aria-hidden="true" />}
        </div>}
        <MessageBubble msg={message} showTime={showTime} sapienName={sapienName}
          citations={workspace && message.workspaceScope === workspace.scope && !!message.workspaceItems?.length &&
            <RecordCitations workspace={workspace} ids={message.workspaceItems} />}
          attachmentAction={workspace && message.workspaceScope === workspace.scope ? workspace.attachmentAction : undefined}
          replyActions={workspace && !!message.suggestions?.length &&
            <ChatSuggestions workspace={workspace} reply={message} disabled={actionsDisabled} />}
          onSignal={onSignal} onEdit={onEdit} editDisabled={editDisabled}
          onReply={onReply} companion={companion} refresh={refresh}
          highlightId={highlightedId && (highlightedId === message.id || message.revisions?.some(row => row.id === highlightedId))
            ? highlightedId : undefined}
          playback={playback} playbackDisabled={playbackDisabled} />
      </Fragment>;
    })}
  </>;
});

// ─── Main ─────────────────────────────────────────────────────────────────────
export function ChatWindow({ workspace, personalChat = false, companion = false, draftSuggestion, onDraftSuggestionApplied, onDraftConflict }: {
  workspace?: ChatWorkspace;
  personalChat?: boolean; companion?: boolean; draftSuggestion?: string | null; onDraftSuggestionApplied?: () => void; onDraftConflict?: () => void;
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const retrySeconds = useRateLimitCountdown('api_write');
  const { user } = useAuth();
  const sending = useRef(false);
  const chatUpdates = useChatUpdates(companion);
  const draftSapienId = useSapiensStore(state => state.currentSapiens?.id);
  const [focused, setFocused] = useState(false);
  const [showScroll, setShowScroll] = useState(false);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);

  const [historyCollapsed, setHistoryCollapsed] = useRememberedState(`conversation:${draftSapienId}:collapsed`, false);
  const [history, setHistory] = useState<ChatHistoryItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [chatReady, setChatReady] = useState(false);
  const appliedSuggestion = useRef<string | null>(null);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [openingError, setOpeningError] = useState<string | null>(null);
  const [openingAttempt, setOpeningAttempt] = useState(0);
  const [pastedName, setPastedName] = useState('');
  const [attachmentsOpen, setAttachmentsOpen] = useState(false);
  const [chatWarning, setChatWarning] = useState<{
    key: string; sessionId: string | null; version: number; confirmation?: ChatConfirmation; queuedId?: string;
  } | null>(null);
  const pausedNoticeId = useId();

  const { sendTextInput, editMessage, sendUserSignal, loadChat, startNewChat } = useSapiens();
  const storedMessages = useSapiensStore((s) => s.chatMessages);
  const msgs = workspace && !chatReady ? [] : storedMessages;
  useLayoutEffect(() => {
    if (!workspace) return;
    const clear = useSapiensStore.getState().clearChatMessages;
    clear();
    return () => clear();
  }, [workspace?.scope]);
  const currentSapiens = useSapiensStore((s) => s.currentSapiens);
  const chatClock = useWorkspaceClock();
  const chatBefore = useSapiensStore(state => state.chatBefore);
  const chatSessionId = useSapiensStore((s) => s.chatSessionId);
  const draftKey = draftScope(draftSapienId, chatSessionId, workspace?.scope, workspace?.month).key;
  const [input, setInput] = useRememberedState(draftKey + ':draft', '');
  const [quote, setQuote] = useRememberedState<ChatQuote | null>(draftKey + ':reply', null);
  const documents = useDocumentAttachments(currentSapiens?.id, chatSessionId, workspace?.scope, workspace?.month);
  const documentsUnavailable = !currentSapiens || (!workspace && currentSapiens.simulationEnabled)
    || currentSapiens.activityUnavailableReason === 'simulation_owned';
  const hasFiles = documents.rows.length > 0;
  const hasContent = !!input.trim() || hasFiles;
  const uploading = documents.rows.some(row => row.status === 'uploading');
  const privacy = useAttachmentPrivacy(JSON.stringify([draftSapienId, workspace?.scope]), draftKey);
  const generation = useRef(0);
  const attachmentButton = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    setAttachmentsOpen(false);
    privacy.close();
    return () => { generation.current++; sending.current = false; };
  }, [draftKey, chatSessionId]);
  const status = useSapiensStore((s) => s.status);
  const jumpToMessageId = useSapiensStore((s) => s.jumpToMessageId);
  const setJumpToMessageId = useSapiensStore((s) => s.setJumpToMessageId);

  const scrollRef = useRef<HTMLDivElement>(null);
  const readPosition = companion && chatReady && !detailLoading && !historyOpen && chatSessionId
    ? msgs.reduce((end, msg) => msg.recordedTimestamp && msg.sessionId === chatSessionId
      ? Math.max(end, (msg.latestPosition ?? -1) + 1) : end, 0)
    : undefined;
  useCompanionRead(scrollRef, chatSessionId, readPosition);
  const notificationThread = useLocation().state?.notificationThread;
  const contentRef = useRef<HTMLDivElement>(null);
  const openedChat = useRef<string | null | undefined>(undefined);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const beginReply = useCallback((message: ChatMessage) => {
    if (!chatSessionId || message.sessionId !== chatSessionId || !message.latestMessageId) return;
    setQuote({ id: message.latestMessageId, role: message.role,
      content: message.content.slice(0, 160) + (message.content.length > 160 ? '…' : ''),
      occurred_at: message.revisions?.[message.revisions.length - 1]?.timestamp ?? message.timestamp });
    textareaRef.current?.focus();
  }, [chatSessionId, setQuote]);
  const atBottomRef = useRef(true);
  const scrollAnchor = useRef<{ id: string; top: number } | null>(null);
  const requestedJump = useRef<string | null>(null);

  useLayoutEffect(() => {
    const element = textareaRef.current;
    if (!element) return;
    element.style.height = 'auto';
    element.style.height = Math.min(element.scrollHeight, 140) + 'px';
  }, [input]);
  const isProcessing = status === 'processing';
  const inactive = currentSapiens?.chatAvailable === false;
  const voice = useVoiceInput(currentSapiens?.id,
    JSON.stringify([user?.user_id, currentSapiens?.id, chatSessionId, workspace?.scope, resourceSession.version]),
    !uploading && !inactive && !detailLoading && !isProcessing && !openingError,
    text => setInput(previous => previous + (previous && !/\s$/.test(previous) ? ' ' : '') + text));
  const playback = useSpokenReplies(currentSapiens?.id, chatSessionId,
    JSON.stringify([user?.user_id, currentSapiens?.id, chatSessionId, workspace?.scope, resourceSession.version]), companion);
  useEffect(() => {
    if (voice.busy || detailLoading || openingError) playback.stop();
  }, [voice.busy, detailLoading, openingError, playback.stop]);
  const paused = currentSapiens?.activityState === 'paused' && !inactive
    && currentSapiens.activityUnavailableReason !== 'simulation_owned';
  const uploadBlocked = inactive || documentsUnavailable ? 'File uploads are unavailable for this Sapien right now.'
    : paused ? 'Uploads require an active Sapien. Choose Resume to enable uploads and autonomous work, or keep chatting without files.'
    : undefined;
  const pausedWarningKey = `sapiens.paused-chat-warning.v1:${user?.user_id}:${currentSapiens?.id}`;
  const warningOpen = chatWarning?.key === pausedWarningKey && (paused || !!chatWarning.confirmation)
    && chatWarning.sessionId === chatSessionId && chatWarning.version === resourceSession.version;
  const replying = !companion && !chatUpdates.error && msgs.some(message => message.turnStatus === 'replying');
  const pendingReply = companion && chatReady && !detailLoading && !openingError && !chatUpdates.error
    ? msgs.find(message => message.role === 'user' && pendingTurn(message.turnStatus) && !message.quota && !message.retrying)
    : undefined;
  const { chatDrafts } = useNavigationMemory();
  const queues = useSyncExternalStore(chatDrafts.subscribe, chatDrafts.getQueues);
  const queueScope = queueScopeFor(draftSapienId, chatSessionId, workspace?.scope, workspace?.month);
  const queue = !companion && chatSessionId ? queues[queueScope] : undefined;
  const waitingForReply = !companion && !!chatSessionId && msgs.some(message => pendingTurn(message.turnStatus));
  const sendingQueued = queue?.some(item => item.state === 'sending');
  const shouldQueue = waitingForReply || !!queue?.length;
  const historyRequest = useRef(0);

  useEffect(() => {
    setChatWarning(null);
  }, [paused, pausedWarningKey, chatSessionId]);

  const refreshHistory = useCallback(async (signal?: AbortSignal) => {
    if (!currentSapiens) return;
    const request = ++historyRequest.current;
    const version = resourceSession.version;
    const isCurrent = () => !signal?.aborted && request === historyRequest.current && version === resourceSession.version
      && useSapiensStore.getState().currentSapiens?.id === currentSapiens.id;
    setHistoryLoading(true);
    setHistoryError(null);
    try {
      const result = await sapiensService.getChatHistory(currentSapiens.id, undefined, signal);
      if (!isCurrent()) return;
      setHistory(result.chats ?? []);
      return result.chats ?? [];
    } catch (error) {
      if (!isCurrent()) return;
      setHistoryError((error as ApiError).message || 'Could not load chat history.');
    } finally {
      if (isCurrent()) setHistoryLoading(false);
    }
  }, [currentSapiens]);

  useEffect(() => {
    const controller = new AbortController();
    setHistory([]);
    setHistoryOpen(false);
    setOpeningError(null);
    setChatReady(false);
    if (!currentSapiens) {
      setDetailLoading(false);
      setHistoryLoading(false);
      return;
    }
    setDetailLoading(true);
    setHistoryLoading(true);
    const version = resourceSession.version;
    const current = () => !controller.signal.aborted && resourceSession.version === version;
    void (async () => {
      try {
        // Keep an explicitly opened conversation or an in-progress local message.
        const state = useSapiensStore.getState();
        if (!workspace && (state.chatSessionId || state.chatMessages.length)) return;
        await loadChat(companion ? notificationThread ?? null : null, controller.signal, workspace?.scope);
      } catch (error) {
        if (current()) setOpeningError((error as ApiError).message || 'Could not open the latest conversation. Please retry.');
      } finally {
        if (current()) {
          setDetailLoading(false);
          setChatReady(true);
          // The conversation becomes usable before loading the history sidebar.
          if (!workspace) void refreshHistory(controller.signal);
          else setHistoryLoading(false);
        }
      }
    })();
    return () => { controller.abort(); historyRequest.current += 1; };
  }, [currentSapiens?.id, openingAttempt]); // History refresh never reopens the current conversation.

  useEffect(() => {
    if (!companion || searchParams.get('history') !== '1') return;
    setHistoryOpen(true);
    setSearchParams(previous => { const next = new URLSearchParams(previous); next.delete('history'); next.delete('view'); return next; },
      { replace: true, state: { companionId: currentSapiens?.id } });
  }, [companion, currentSapiens?.id, searchParams, setSearchParams]);

  useEffect(() => {
    if (!draftSuggestion) { appliedSuggestion.current = null; return; }
    if (!chatReady || detailLoading || openingError || appliedSuggestion.current === draftSuggestion) return;
    appliedSuggestion.current = draftSuggestion;
    if (onDraftConflict && (hasContent || quote)) {
      onDraftConflict();
      textareaRef.current?.focus();
      return;
    }
    setInput(previous => previous + (previous ? '\n\n' : '') + draftSuggestion);
    onDraftSuggestionApplied?.();
    textareaRef.current?.focus();
  }, [draftSuggestion, chatReady, detailLoading, openingError, setInput, onDraftSuggestionApplied, onDraftConflict, hasContent, quote]);

  const selectChat = async (threadId: string) => {
    if (detailLoading || isProcessing) return;
    setDetailLoading(true);
    setHistoryError(null);
    try {
      if (!await loadChat(threadId)) return;
      setOpeningError(null);
      // Explicit reopening goes to the latest message even when the thread is unchanged.
      scrollAnchor.current = null;
      atBottomRef.current = true;
      setJumpToMessageId(null);
      setShowScroll(false);
      scrollToBottom();
      setHistoryOpen(false);
    } catch (error) {
      const apiError = error as ApiError;
      if (apiError.status === 404) {
        if (user?.role === 'admin') {
          setOpeningError(null);
          startNewChat();
        }
        setHistory((items) => items.filter((item) => item.thread_id !== threadId));
        setHistoryError(user?.role === 'admin' ? 'That chat is no longer available. A new chat is ready.' : 'That conversation is unavailable. Your current conversation is unchanged.');
      } else {
        setHistoryError(apiError.message || 'Could not open this chat.');
      }
    } finally {
      setDetailLoading(false);
    }
  };

  const scrollToBottom = useCallback(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'instant' });
  }, []);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const dist = el.scrollHeight - el.scrollTop - el.clientHeight;
    // Only allow for fractional scrollTop rounding. Even a small upward
    // scroll must stop message updates and resizes from pulling the reader back.
    atBottomRef.current = dist <= 1;
    setShowScroll(dist > 120);
  };

  useLayoutEffect(() => {
    if (openedChat.current !== chatSessionId) {
      openedChat.current = chatSessionId;
      scrollAnchor.current = null;
      atBottomRef.current = true;
      setShowScroll(false);
    }
    if (atBottomRef.current) scrollToBottom();
    else setShowScroll(true);
  }, [chatSessionId, msgs, scrollToBottom]);

  useLayoutEffect(() => {
    const content = contentRef.current;
    const viewport = scrollRef.current;
    if (!content || !viewport) return;
    // Deferred message layout can change height after the initial scroll.
    const observer = new ResizeObserver(() => {
      if (atBottomRef.current && !scrollAnchor.current) scrollToBottom();
    });
    observer.observe(content);
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [scrollToBottom]);

  const captureScrollAnchor = useCallback(() => {
    const container = scrollRef.current;
    if (!container) return;
    const top = container.getBoundingClientRect().top;
    const anchor = [...container.querySelectorAll<HTMLElement>('[data-message-id]')]
      .find(element => element.getBoundingClientRect().bottom >= top);
    if (anchor) scrollAnchor.current = { id: anchor.dataset.messageId!, top: anchor.getBoundingClientRect().top };
    atBottomRef.current = false;
  }, []);

  const loadBefore = useCallback((messageId: string) => {
    // Capture the owner's current position immediately before inserting the page.
    void chatUpdates.loadBefore(messageId, captureScrollAnchor);
  }, [chatUpdates.loadBefore, captureScrollAnchor]);

  useLayoutEffect(() => {
    const saved = scrollAnchor.current;
    if (!saved || chatUpdates.loadingHistory) return;
    const element = scrollRef.current?.querySelector<HTMLElement>(`[data-message-id="${CSS.escape(saved.id)}"]`);
    if (element && scrollRef.current) scrollRef.current.scrollTop += element.getBoundingClientRect().top - saved.top;
    scrollAnchor.current = null;
  }, [msgs, chatBefore, chatUpdates.loadingHistory]);

  useEffect(() => {
    scrollAnchor.current = null;
    requestedJump.current = null;
  }, [chatSessionId]);

  // A memory link can point to an older page or an earlier version of a message.
  useEffect(() => {
    if (!jumpToMessageId) { requestedJump.current = null; return; }
    const message = msgs.find(item => item.id === jumpToMessageId
      || item.revisions?.some(version => version.id === jumpToMessageId));
    const element = message && scrollRef.current?.querySelector(`[data-message-id="${CSS.escape(message.id)}"]`);
    if (message && element) {
      atBottomRef.current = false;
      element.scrollIntoView({ behavior: 'instant', block: 'center' });
      setHighlightedId(jumpToMessageId);
      setTimeout(() => setHighlightedId(id => id === jumpToMessageId ? null : id), 2500);
      setJumpToMessageId(null);
    } else if (!chatUpdates.loadingHistory && requestedJump.current !== jumpToMessageId) {
      requestedJump.current = jumpToMessageId;
      // Retain the target on failure; the existing retry can finish navigation.
      void chatUpdates.loadAround(jumpToMessageId);
    }
  }, [jumpToMessageId, msgs, chatUpdates.loadingHistory, chatUpdates.loadAround, setJumpToMessageId]);

  const sendBlocked = !currentSapiens || !!openingError || detailLoading || isProcessing || inactive ||
    retrySeconds > 0 || (!!workspace && !chatReady) || voice.busy || uploading;
  const filesBlocked = documents.pending && !!uploadBlocked;
  const cannotSend = sendBlocked || !hasContent || filesBlocked;
  const sendLabel = uploading ? 'Uploading attachments' : shouldQueue ? 'Queue message' : 'Send message';
  const showFollowUpHint = waitingForReply && !queue?.length && !sendBlocked && !warningOpen &&
    !hasFiles && !chatUpdates.error;
  const clearDraft = () => {
    setInput('');
    setQuote(null);
    documents.clear();
    setAttachmentsOpen(false);
  };

  const send = async (confirmed = false, queued?: QueuedMessage, consent = false) => {
    if (sendBlocked || sending.current || (warningOpen && !confirmed)) return;
    if (!queued && cannotSend) return;
    if (!queued) setAttachmentsOpen(false);
    if (!queued && documents.pending && !consent && !privacy.request()) return;
    if (queued && (companion || queued.edit !== undefined || queued.state === 'sending' ||
      !chatDrafts.getQueues()[queueScope]?.includes(queued))) return;
    const version = resourceSession.version;
    const attempt = generation.current;
    let attachments = queued?.attachments ?? documents.attachments;
    if (!queued && documents.pending) {
      const epoch = useSapiensStore.getState().chatEpoch;
      const current = () => {
        const state = useSapiensStore.getState();
        return attempt === generation.current && resourceSession.version === version &&
          state.chatEpoch === epoch && state.chatSessionId === chatSessionId &&
          state.currentSapiens?.id === draftSapienId && state.status !== 'processing' &&
          state.currentSapiens?.chatAvailable !== false && state.currentSapiens?.activityState !== 'paused' &&
          state.currentSapiens?.activityUnavailableReason !== 'simulation_owned';
      };
      sending.current = true;
      try {
        const prepared = await documents.prepare(current);
        if (!prepared || !current()) return;
        attachments = prepared;
      } finally {
        if (attempt === generation.current) sending.current = false;
      }
    }
    if (!queued && shouldQueue) {
      chatDrafts.enqueue(queueScope, { id: crypto.randomUUID(), text: input.trim(), state: 'queued',
        attachments, quote: quote ?? undefined });
      clearDraft();
      textareaRef.current?.focus();
      return;
    }

    const ref = queued && { scope: queueScope, id: queued.id };
    if (paused && !companion && !confirmed && !hasSeenPausedChatWarning(pausedWarningKey)) {
      rememberPausedChatWarning(pausedWarningKey);
      if (ref) chatDrafts.updateQueued(ref, { state: 'held' });
      setChatWarning({ key: pausedWarningKey, sessionId: chatSessionId, version: resourceSession.version, queuedId: queued?.id });
      return;
    }
    sending.current = true;
    if (ref) chatDrafts.updateQueued(ref, { state: 'sending' });
    if (!queued && textareaRef.current) textareaRef.current.style.height = 'auto';
    atBottomRef.current = true;
    setShowScroll(false);
    try {
      const accepted = await sendTextInput(queued ? queued.text : input.trim(), attachments,
        confirmed ? chatWarning?.confirmation : undefined, queued ? queued.quote : quote ?? undefined,
        workspace?.scope, workspace?.month, ref);
      if (ref) chatDrafts.updateQueued(ref, accepted === true ? null : { state: 'held' });
      if (resourceSession.version === version && useSapiensStore.getState().currentSapiens?.id === currentSapiens?.id) {
        if (typeof accepted === 'object') {
          setChatWarning({ key: pausedWarningKey, sessionId: chatSessionId, version, confirmation: accepted, queuedId: queued?.id });
          return;
        }
        if (accepted && !queued) clearDraft();
        if (!workspace) {
          if (companion) await refreshHistory();
          else void refreshHistory();
        }
      }
    } finally {
      if (attempt === generation.current) sending.current = false;
    }
  };

  // Only the open conversation advances. A failed or unconfirmed send needs an explicit retry.
  useEffect(() => {
    const next = nextQueuedMessage(queue, waitingForReply);
    if (!next || !chatReady || sendBlocked || warningOpen || chatUpdates.error || chatUpdates.loadingHistory) return;
    const state = useSapiensStore.getState();
    if (state.chatSessionId !== chatSessionId || state.currentSapiens?.id !== draftSapienId ||
      state.chatMessages !== msgs || state.status === 'processing') return;
    void send(false, next);
  }, [queue, chatReady, sendBlocked, warningOpen, waitingForReply, chatUpdates.error, chatUpdates.loadingHistory,
    chatSessionId, draftSapienId, msgs]);

  const onKey = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void send();
    }
  };

  const onPaste = (event: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const files = pastedFiles(event.clipboardData);
    if (!files.length) {
      const text = event.clipboardData.getData('text/plain').trim();
      const looksLikeFile = !/[\r\n\t]/.test(text) && DOCUMENT_ACCEPT.split(',').some(ext => text.toLowerCase().endsWith(ext));
      setPastedName(looksLikeFile ? text : '');
      return;
    }

    setPastedName('');
    event.preventDefault();
    if (uploadBlocked) setAttachmentsOpen(true);
    else if (!detailLoading && !isProcessing && !uploading) {
      documents.add(files);
      setAttachmentsOpen(false);
    }
  };

  const onInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent instanceof InputEvent && e.nativeEvent.inputType !== 'insertFromPaste') setPastedName('');
    setInput(e.target.value);
  };

  const handleSignal = useCallback(async (messageId: string, signal: UserSignalType) => {
    const msg = useSapiensStore.getState().chatMessages.find((m) => m.id === messageId);
    await sendUserSignal(messageId, signal, msg?.content);
  }, [sendUserSignal]);

  const latestChat = [...history].sort((a,b) => (Date.parse(b.updated_at) || 0) - (Date.parse(a.updated_at) || 0))[0];

  return (
    <div className="workspace-conversation h-full flex rounded-2xl overflow-hidden relative"
      style={{
        background: 'rgb(var(--sp-panel-rgb, 8 12 22) / 0.85)',
        border: '1px solid rgb(var(--sp-accent-rgb, 124 58 237) / 0.22)',
        boxShadow: '0 0 0 1px rgb(var(--sp-accent-rgb, 124 58 237) / 0.08), inset 0 1px 0 rgb(var(--sp-accent-rgb, 124 58 237) / 0.15), 0 30px 60px rgb(var(--sp-shadow-rgb, 0 0 0) / var(--sp-shadow-opacity, 0.5))',
        backdropFilter: 'blur(24px)',
      }}
    >
      <AlertDialog open={warningOpen} onOpenChange={open => { if (!open) setChatWarning(null); }}>
        <AlertDialogContent className="product-surface science-product-theme product-dialog gap-4 border-sp-line p-5 text-sp-ink sm:max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain motion-reduce:animate-none"
          onCloseAutoFocus={event => { event.preventDefault(); textareaRef.current?.focus(); }}>
          <AlertDialogHeader className="text-left">
            <AlertDialogTitle className="break-words leading-snug">
              {chatWarning?.confirmation ? 'Send a message during this evaluation?' : `${currentSapiens?.name ?? 'This Sapien'} is paused`}
            </AlertDialogTitle>
            <AlertDialogDescription className="text-sp-muted leading-relaxed">
              {chatWarning?.confirmation
                ? 'Your message may change what this Sapien remembers and how it answers. This run will be marked as assisted and excluded from the overall score.'
                : <>Replies use stored knowledge. External tools and autonomous work are disabled.{' '}
                  To use tools, resume the Sapien from the activity controls. This also enables autonomous work.</>}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="border-sp-line bg-sp-panel text-sp-ink hover:bg-[var(--sp-recessed)] hover:text-sp-ink dark:border-sp-line dark:bg-sp-panel dark:hover:bg-[var(--sp-recessed)]">Cancel</AlertDialogCancel>
            <AlertDialogAction className="bg-sp-action text-sp-on-action hover:bg-sp-action/90"
              onClick={() => {
                if (!warningOpen) return;
                setChatWarning(null);
                const target = queue?.find(item => item.id === chatWarning?.queuedId);
                if (!chatWarning?.queuedId || target) void send(true, target);
              }}>{chatWarning?.confirmation ? 'Send anyway' : 'Continue with limited chat'}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {!personalChat && <aside className={`workspace-history ${historyCollapsed ? 'is-collapsed' : ''}`}>
        {historyCollapsed ? (
          <div className="flex h-full flex-col items-center gap-2 py-3">
            <button onClick={() => setHistoryCollapsed(false)} title="Expand chat history" aria-label="Expand chat history" className="p-2.5 rounded-xl text-sp-accent bg-sp-accent/10 hover:bg-sp-accent/20 border border-sp-accent/20">
              <PanelLeftOpen className="w-4 h-4" />
            </button>
            <button onClick={() => { setOpeningError(null); startNewChat(); }} disabled={isProcessing || detailLoading} title="New chat" aria-label="New chat" className="p-2.5 rounded-xl text-sp-ink hover:text-sp-ink hover:bg-sp-ink/[0.08]">
              <Plus className="w-4 h-4" />
            </button>
          </div>
        ) : <ConversationHistory history={history} historyLoading={historyLoading} historyError={historyError}
          detailLoading={detailLoading} isProcessing={isProcessing} chatSessionId={chatSessionId}
          onRefresh={() => void refreshHistory()} onNewChat={() => { setOpeningError(null); startNewChat(); }} onSelectChat={(id) => void selectChat(id)} onCollapse={() => setHistoryCollapsed(true)} />}
      </aside>}
      <div className="min-w-0 flex-1 flex flex-col relative">
      {!workspace && !companion && <div className="workspace-chat-heading">
        <div className="workspace-chat-title"><h2>{personalChat ? 'Chat' : 'Conversation'}</h2>{!personalChat && <p>With {currentSapiens?.name ?? 'Sapiens'}</p>}</div>
        <div className="flex items-center gap-2">
          {isProcessing && <span role="status" className="text-sm text-sp-muted">Sending…</span>}
          <button onClick={() => setHistoryOpen(open => !open)} aria-expanded={historyOpen} className="workspace-history-toggle"><History size={16} />History</button>
        </div>
        {historyOpen && <div className="workspace-history-popover" onKeyDown={e => { if (e.key === 'Escape') { setHistoryOpen(false); e.currentTarget.parentElement?.querySelector<HTMLButtonElement>('.workspace-history-toggle')?.focus(); } }}>
          <ConversationHistory history={history} historyLoading={historyLoading} historyError={historyError} detailLoading={detailLoading} isProcessing={isProcessing} chatSessionId={chatSessionId} onRefresh={() => void refreshHistory()} onNewChat={() => { setOpeningError(null); startNewChat(); setHistoryOpen(false); }} onSelectChat={id => void selectChat(id)} onCollapse={() => setHistoryOpen(false)} />
        </div>}
      </div>}
      {companion && <Dialog open={historyOpen} onOpenChange={setHistoryOpen}>
        <DialogContent className="product-surface science-product-theme product-dialog companion-history-dialog"
          onCloseAutoFocus={event => { event.preventDefault(); document.querySelector<HTMLButtonElement>(".app-menu-button")?.focus(); }}>
          <DialogTitle>Chat history</DialogTitle>
          <DialogDescription className="sr-only">Open an earlier conversation or start a new chat.</DialogDescription>
          <ConversationHistory history={history} historyLoading={historyLoading} historyError={historyError}
            detailLoading={detailLoading} isProcessing={isProcessing} chatSessionId={chatSessionId}
            onRefresh={() => void refreshHistory()} onNewChat={() => { setOpeningError(null); startNewChat(); setHistoryOpen(false); }}
            onSelectChat={id => void selectChat(id)} onCollapse={() => setHistoryOpen(false)} />
        </DialogContent>
      </Dialog>}

      {(openingError || chatUpdates.error || chatUpdates.historyError) && <div role="status" aria-live="polite" className="flex flex-wrap items-center gap-3 border-b border-sp-line px-5 py-3 text-sm text-sp-muted">
        {openingError && <>
          <span>{openingError}</span>
          <button type="button" onClick={() => setOpeningAttempt(value => value + 1)} disabled={detailLoading || isProcessing}
            className="rounded px-2 py-1 text-sp-accent hover:bg-sp-accent/10 focus-visible:outline focus-visible:outline-2 disabled:opacity-50">Retry opening conversation</button>
        </>}
        {chatUpdates.error && <>
          <span>{chatUpdates.error}</span>
          <button type="button" onClick={chatUpdates.refresh} className="rounded px-2 py-1 text-sp-accent hover:bg-sp-accent/10 focus-visible:outline focus-visible:outline-2">Refresh conversation</button>
        </>}
        {chatUpdates.historyError && <>
          <span>{chatUpdates.historyError}</span>
          <button type="button" onClick={chatUpdates.retryHistory} disabled={chatUpdates.loadingHistory || isProcessing || detailLoading}
            className="rounded px-2 py-1 text-sp-accent hover:bg-sp-accent/10 focus-visible:outline focus-visible:outline-2 disabled:opacity-50">
            {chatUpdates.loadingHistory ? 'Loading messages…' : 'Retry loading messages'}
          </button>
        </>}
      </div>}
      {paused && companion && <p id={pausedNoticeId} className="sr-only">Chat only · External tools are off</p>}
      {paused && !companion && <p id={pausedNoticeId} role="status"
        className="mx-3 my-2 max-w-xl self-center rounded-lg border border-sp-warning/20 bg-sp-warning/5 px-3 py-2 text-center text-sm leading-snug text-sp-warning break-words">
        <AlertCircle className="mr-1.5 inline-block h-4 w-4 align-text-bottom" aria-hidden="true" />
        <span className="font-medium">{currentSapiens?.name ?? 'This Sapien'} is paused.</span>{' '}
        Chat uses stored knowledge; external tools are unavailable.
      </p>}
      {/* ── Messages ── */}
      <div className={companion ? 'companion-thread relative flex min-h-0 flex-1 flex-col' : 'flex-1 min-h-0 relative'}>
        {!companion && <div className="absolute top-0 left-0 right-0 h-8 z-10 pointer-events-none"
          style={{ background: 'linear-gradient(to bottom, rgb(var(--sp-panel-rgb, 8 12 22) / 0.6), transparent)' }} />}
        <div ref={scrollRef} onScroll={handleScroll}
          className="workspace-scrollbar h-full overflow-y-auto px-4 py-3">
          <div ref={contentRef} className={companion ? 'space-y-2' : 'space-y-4'}>
            {chatBefore && <div className="flex justify-center">
              <button type="button" onClick={() => chatBefore && void loadBefore(chatBefore)} disabled={chatUpdates.loadingHistory || isProcessing || detailLoading}
                className="min-h-10 rounded-md px-3 text-sm text-sp-muted hover:text-sp-ink focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50">
                {chatUpdates.loadingHistory ? 'Loading earlier messages…' : 'Load earlier messages'}
              </button>
            </div>}
            {(detailLoading || (companion && !chatReady)) && msgs.length === 0 ? <p role="status" className="px-2 py-4 text-sm text-sp-muted">Loading conversation…</p> : msgs.length === 0
              ? workspace ? <p className="p-5 text-sm text-sp-muted">{openingError ? '' : workspace.empty}</p> : companion && openingError ? null : <EmptyState companion={companion} name={currentSapiens?.name ?? 'Sapiens'} recent={latestChat} onResume={() => latestChat && void selectChat(latestChat.thread_id)} loading={detailLoading || isProcessing} onHint={(h) => { if (uploading) return; setInput(h); textareaRef.current?.focus(); }} />
              : (
                <>
                  <MessageList workspace={workspace} companion={companion} messages={msgs} now={chatClock.now?.getTime() ?? null} simulation={chatClock.simulation}
                    actionsDisabled={detailLoading || !!openingError || inactive || uploading || isProcessing || voice.busy}
                    sapienName={currentSapiens?.name ?? 'Sapiens'} onSignal={handleSignal} onEdit={editMessage} onReply={beginReply}
                    editDisabled={isProcessing || inactive || retrySeconds > 0} highlightedId={highlightedId}
                    onLoadBefore={loadBefore} historyLoading={chatUpdates.loadingHistory} refresh={chatUpdates.refresh}
                    playback={companion ? playback : undefined}
                    playbackDisabled={voice.busy || detailLoading || !!openingError} />
                  {pendingReply && pendingTurn(pendingReply.turnStatus) &&
                    <ReplyWait key={pendingReply.latestMessageId ?? pendingReply.id}
                      timestamp={pendingReply.editedAt ?? pendingReply.timestamp} status={pendingReply.turnStatus} />}
                  <div role="status" aria-live="polite" aria-atomic="true" className={companion ? "pl-1 text-sm text-sp-muted empty:hidden" : "min-h-6 pl-1 text-sm text-sp-muted"}>
                    {replying && <span className="italic">{currentSapiens?.name ?? 'Sapiens'} is typing…</span>}
                    {showFollowUpHint && <span> You can send more messages while you wait.</span>}
                  </div>
                </>
              )
            }
          </div>
        </div>
        {showScroll && (
          <button onClick={() => { atBottomRef.current = true; setShowScroll(false); scrollToBottom(); }}
            className={companion ? 'companion-latest' : 'absolute bottom-3 left-1/2 -translate-x-1/2 z-10 flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs transition-all hover:scale-105'}
            style={companion ? undefined : { background: 'rgb(var(--sp-panel-rgb, 8 12 22) / 0.9)', border: '1px solid rgb(var(--sp-accent-rgb, 124 58 237) / 0.3)', color: 'var(--sp-accent, #c4b5fd)', backdropFilter: 'blur(12px)', boxShadow: '0 4px 20px rgb(var(--sp-shadow-rgb, 0 0 0) / var(--sp-shadow-opacity, 0.4))' }}>
            <ChevronDown className="w-3 h-3" /> Latest
          </button>
        )}
      </div>

      {/* ── Input area ── */}
      {inactive && <p role="status" className="px-4 py-2 text-sm text-sp-muted">
        {currentSapiens?.activityUnavailableReason === 'deletion_pending'
          ? 'This Sapien is being deleted. New messages are unavailable.'
          : companion ? 'This companion is inactive. Tap its name above, then choose More → Chat only beside it to resume chatting.'
          : `This Sapien is inactive. Choose “Chat only” ${personalChat ? 'in the assistant menu' : 'above'} to talk without autonomous work, or “Activate” to resume all work.`}
      </p>}
      <div className="workspace-composer flex-shrink-0 relative p-2" style={{ background: 'var(--sp-recessed, rgba(0,0,0,0.25))', borderTop: '1px solid rgb(var(--sp-ink-rgb, 255 255 255) / 0.05)' }}>
        {queue?.length && <QueuedMessages items={queue} disabled={sendBlocked || warningOpen}
          sendNow={item => void send(false, item)}
          update={(id, change) => chatDrafts.updateQueued({ scope: queueScope, id }, change)} />}
        {!queue?.length && workspace && chatReady && !detailLoading && !openingError && !inactive && !isProcessing &&
          !hasContent && !quote && !voice.busy && !draftSuggestion &&
          <ChatSuggestions workspace={workspace} latest={msgs[msgs.length - 1]}
            ask={question => { setInput(question); textareaRef.current?.focus(); }} />}
        {quote && <div className="mb-1 flex min-w-0 items-center gap-2 px-2">
          <ReplyPreview quote={quote} sapienName={currentSapiens?.name ?? 'Sapiens'} drafting />
          <button type="button" aria-label="Cancel reply" disabled={isProcessing || uploading}
            onClick={() => { setQuote(null); textareaRef.current?.focus(); }}
            className="grid size-10 shrink-0 place-items-center rounded-md text-sp-muted hover:text-sp-ink focus-visible:outline-2">
            <X aria-hidden="true" size={18} />
          </button>
        </div>}
        {!attachmentsOpen && pastedName && input.includes(pastedName) && !uploadBlocked && !documents.rows.length && (
          <p role="status" className="px-3 py-1 text-sm text-sp-muted">
            Only text was pasted. Use the paperclip to attach the file.
          </p>
        )}
        {hasFiles && <AttachmentStrip rows={documents.rows} disabled={uploading || isProcessing}
          remove={documents.remove} review={privacy.review} retry={() => void send()} />}
        {filesBlocked && !attachmentsOpen && <p role="status" className="px-2 text-sm text-sp-muted">{uploadBlocked}</p>}
        <AttachmentPrivacy privacy={privacy} disabled={sendBlocked || filesBlocked}
          onConfirm={() => void send(false, undefined, true)} />
        {!attachmentsOpen && documents.error && <div role="alert" className="flex items-center justify-between px-2 text-sm text-sp-danger">
          {documents.error}
          <button type="button" onClick={documents.dismiss} className="min-h-11 px-2">Dismiss</button>
        </div>}
        {attachmentsOpen && (
          <div
            className="absolute z-30 bottom-[calc(100%-4px)] left-3 right-3 max-h-[70dvh] overflow-y-auto rounded-2xl border border-sp-line bg-sp-panel sm:right-auto sm:w-[390px]"
            onKeyDown={event => { if (event.key === 'Escape') { setAttachmentsOpen(false); textareaRef.current?.focus(); } }}
            style={{ background: 'var(--sp-panel)', boxShadow: '0 22px 60px rgb(var(--sp-shadow-rgb, 0 0 0) / var(--sp-shadow-opacity, 0.65))' }}
          >
            <div className="flex items-center justify-between gap-2 pl-4 pr-2 pt-1">
              <h3 className="text-base font-semibold text-sp-ink">{hasFiles ? 'Add more files' : 'Add to message'}</h3>
              <button type="button"
                onClick={() => { setAttachmentsOpen(false); textareaRef.current?.focus(); }}
                aria-label="Close attachments"
                className="flex min-h-11 min-w-11 items-center justify-center rounded-lg px-2 font-semibold text-sp-accent hover:bg-sp-ink/10 focus-visible:outline-2"
              >
                <X aria-hidden="true" size={20} />
              </button>
            </div>
            {uploadBlocked || documents.rows.length >= MAX_CHAT_ATTACHMENTS
              ? <p className="p-3 text-sp-muted" role="status">{uploadBlocked || 'Remove a file to add another. You can attach up to 8.'}</p>
              : <DocumentAttachments key={queueScope} disabled={detailLoading || isProcessing || uploading}
                add={files => {
                  if (documents.add(files)) {
                    setAttachmentsOpen(false);
                    attachmentButton.current?.focus({ preventScroll: true });
                  }
                }} />}
            <button type="button" className="min-h-11 px-4 text-sm font-semibold text-sp-accent underline focus-visible:outline-2"
              onClick={() => { setAttachmentsOpen(false); privacy.review(); }}>Attachment privacy</button>
            {documents.error && <p role="alert" className="p-3 text-sp-danger">{documents.error}</p>}
          </div>
        )}
        <div data-companion-composer={companion ? (hasContent && !voice.busy ? 'send' : 'voice') : undefined} className="flex items-end gap-2 rounded-xl p-1.5 transition-all duration-200"
          style={companion ? undefined : {
            background: 'rgb(var(--sp-ink-rgb, 255 255 255) / 0.03)',
            border: `1px solid ${focused ? 'rgb(var(--sp-accent-rgb, 124 58 237) / 0.45)' : 'rgb(var(--sp-ink-rgb, 255 255 255) / 0.07)'}`,
            boxShadow: focused ? '0 0 0 3px rgb(var(--sp-accent-rgb, 124 58 237) / 0.07)' : 'none',
          }}>
          <button
            ref={attachmentButton}
            onClick={() => setAttachmentsOpen((open) => !open)}
            disabled={detailLoading || uploading || isProcessing || inactive || documentsUnavailable}
            title="Attach files"
            aria-label="Attach files"
            aria-expanded={attachmentsOpen}
            className="flex-shrink-0 w-11 h-11 rounded-lg flex items-center justify-center hover:bg-sp-ink/10 focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-35"
            style={companion ? undefined : {
              background: attachmentsOpen ? 'rgba(16,185,129,0.14)' : 'rgb(var(--sp-ink-rgb, 255 255 255) / 0.04)',
              border: `1px solid ${attachmentsOpen ? 'rgba(16,185,129,0.35)' : 'rgb(var(--sp-ink-rgb, 255 255 255) / 0.07)'}`,
              color: attachmentsOpen ? 'var(--sp-success, #6ee7b7)' : 'rgb(var(--sp-ink-rgb, 255 255 255) / 0.38)',
            }}
          >
            <Paperclip aria-hidden="true" className="w-4 h-4" />
          </button>

          <textarea ref={textareaRef} value={input} onChange={onInputChange} onPaste={onPaste} onKeyDown={onKey}
            onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
            placeholder={inactive ? 'Enable chat or activate this Sapien…' : companion
              ? (isProcessing ? 'Sending…' : 'Message…')
              : `Message ${currentSapiens?.name ?? 'Sapiens'}…`}
            aria-label={`Message ${currentSapiens?.name ?? 'Sapiens'}`}
            aria-describedby={paused ? pausedNoticeId : undefined}
            disabled={!!openingError || uploading || detailLoading || (isProcessing && !sendingQueued) || inactive} rows={1}
            className="flex-1 min-w-0 resize-none overflow-y-auto bg-transparent border-none outline-none
              min-h-[36px] max-h-[140px] px-2 py-2 text-sm text-sp-ink placeholder:text-sp-muted
              leading-relaxed disabled:opacity-40"
            style={{ height: 'auto' }}
          />

          <VoiceInputButton voice={voice} onStart={companion ? playback.stop : undefined} disabled={uploading || detailLoading || isProcessing || inactive || !!openingError} />

          {/* Chat button — /api/chat */}
          <button
            onClick={() => send()}
            disabled={cannotSend}
            aria-describedby={retrySeconds > 0 ? 'chat-rate-limit' : undefined}
            title={sendLabel}
            aria-label={sendLabel}
            className="flex-shrink-0 w-11 h-11 rounded-lg flex items-center justify-center focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed"
            data-companion-send={companion || undefined}
            style={{
              background: !cannotSend ? 'var(--sp-action)' : 'rgb(var(--sp-ink-rgb) / 0.05)',
              opacity: cannotSend ? 0.3 : 1,
            }}
          >
            {isProcessing || uploading ? <Loader2 aria-hidden="true" className="w-4 h-4 text-sp-muted animate-spin motion-reduce:animate-none" /> : <Send aria-hidden="true" className={hasContent ? 'w-4 h-4 text-sp-on-action' : 'w-4 h-4 text-sp-muted'} />}
          </button>
        </div>

        <VoiceInputStatus voice={voice} />

        {retrySeconds > 0 && <p id="chat-rate-limit" role="timer" aria-live="off" className="px-3 py-2 text-sm text-sp-ink tabular-nums">Try again in {retrySeconds} seconds. Your next message will not be sent automatically.</p>}
      </div>
      </div>
    </div>
  );
}
