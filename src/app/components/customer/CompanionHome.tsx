import { ArrowUpRight, MessageCircle } from 'lucide-react';
import type { ChatMessage } from '../../types/sapiensTypes';
import { FormattedText } from '../shared/FormattedText';
import { SapiensPresence } from './SapiensPresence';

type CompanionHomeProps = {
  name: string;
  status: string;
  busy: boolean;
  loading: boolean;
  unavailable: boolean;
  disabled: boolean;
  hasMessages: boolean;
  message?: ChatMessage;
  onTalk: () => void;
  onOpenConversation: () => void;
};

/** A presentation of the already-loaded conversation; it does not fetch or send. */
export function CompanionHome({
  name, status, busy, loading, unavailable, disabled, hasMessages, message, onTalk, onOpenConversation,
}: CompanionHomeProps) {
  const content = message?.content.trim() ?? '';
  const shortened = content.length > 440;
  const preview = shortened ? content.slice(0, 440).trimEnd() + '…' : content;
  const timestamp = message?.recordedTimestamp && Number.isFinite(Date.parse(message.timestamp))
    ? new Date(message.timestamp) : null;

  return <section className="companion-home" aria-labelledby="companion-home-title">
    <div className="companion-home-layout">
      <div className="companion-home-intro">
        <div className="companion-home-art" data-busy={busy}>
          <SapiensPresence tone="orange" size={128} />
        </div>
        <p className="companion-home-status" role="status"><span aria-hidden="true" />{status}</p>
        <h2 id="companion-home-title">A moment with {name}</h2>
        <p className="companion-home-invitation">A thought, a story, a little of your day. Start wherever you like.</p>
        <button type="button" className="companion-talk-button" onClick={onTalk} disabled={disabled}>
          <MessageCircle size={19} aria-hidden="true" />Let’s talk
        </button>
      </div>
      <article className="companion-note" aria-label="Current conversation preview">
        <header className="companion-note-heading">
          <h3>{message ? 'From ' + name : 'Room for a conversation'}</h3>
          {!loading && !unavailable && timestamp && <time dateTime={timestamp.toISOString()}>
            {timestamp.toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })}
          </time>}
        </header>
        {loading ? <p className="companion-note-empty" role="status">Opening your conversation…</p>
          : unavailable ? <p className="companion-note-empty">Your conversation couldn’t be refreshed. Use the retry control above to reconnect.</p>
          : message ? <>
            <div className="companion-note-text"><FormattedText text={preview} /></div>
            <p className="companion-note-footnote">{shortened ? 'An excerpt from this conversation.' : 'From this conversation.'}</p>
          </>
          : <p className="companion-note-empty">{hasMessages
            ? 'Your messages are in the conversation. A recorded reply from your companion will appear here.'
            : 'Share something small, or a question you’ve been carrying. Your conversation starts with you.'}</p>}
        {!loading && hasMessages && <button type="button" className="companion-note-link" onClick={onOpenConversation}>
          Open conversation <ArrowUpRight size={17} aria-hidden="true" />
        </button>}
      </article>
    </div>
  </section>;
}
