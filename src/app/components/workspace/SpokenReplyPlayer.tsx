import type { ReactNode } from 'react';
import { Square, Volume2 } from 'lucide-react';
import type { useSpokenReplies } from '../../hooks/useSpokenReplies';
import type { ChatMessage } from '../../types/sapiensTypes';

type Playback = ReturnType<typeof useSpokenReplies>;

export function SpokenReplyPlayer({ playback, message, disabled, actions }: {
  playback: Playback; message: ChatMessage; disabled: boolean; actions?: ReactNode;
}) {
  const selected = playback.selectedMessageId === message.id;
  return <div className="companion-reply-voice">
    <div className="companion-reply-voice-actions">
      <button type="button" className="companion-listen" aria-label={selected && playback.clip ? "Replay reply" : "Listen to reply"} title={selected && playback.clip ? "Replay reply" : "Listen to reply"} disabled={disabled || (selected && playback.loading)}
        onClick={() => { void playback.listen(message); }}>
        <Volume2 aria-hidden="true" size={19} />
      </button>
      {selected && (playback.clip || playback.loading) && <button type="button" onClick={playback.stop} className="companion-audio-stop">
        <Square aria-hidden="true" size={16} /> {playback.loading ? 'Cancel' : 'Stop'}
      </button>}
      {actions}
    </div>
    {selected && <div className="companion-playback">
      <audio ref={playback.audio} src={playback.clip?.url} controls preload="none" hidden={!playback.clip || disabled}
        aria-label="AI-generated reading of this reply" onError={playback.playbackFailed} />
      {(playback.notice || playback.loading) && <p role="status">{playback.loading ? 'Preparing voice…' : playback.notice}</p>}
      {playback.clip && <small>AI-generated voice</small>}
      <details className="companion-voice-settings">
        <summary>Voice settings</summary>
        <label className="companion-voice-language">
          <span>Text language</span>
          <select value={playback.language} onChange={event => playback.selectLanguage(event.target.value)} disabled={disabled}>
            {Object.entries(playback.languages).map(([code, name]) => <option key={code} value={code}>{name}</option>)}
          </select>
        </label>
      </details>
    </div>}
  </div>;
}
