import { Square } from 'lucide-react';
import type { useSpokenReplies } from '../../hooks/useSpokenReplies';

type Playback = ReturnType<typeof useSpokenReplies>;

export function SpokenReplyPlayer({ playback, disabled }: { playback: Playback; disabled: boolean }) {
  if (!playback.available) return null;
  return <div className="companion-playback">
    <label className="companion-voice-language">
      <span>Text language</span>
      <select value={playback.language} onChange={event => playback.selectLanguage(event.target.value)} disabled={disabled}>
        {Object.entries(playback.languages).map(([code, name]) => <option key={code} value={code}>{name}</option>)}
      </select>
    </label>
    {(playback.hasAudio || playback.loading) && <button type="button" onClick={playback.stop} className="companion-audio-stop">
      <Square aria-hidden="true" size={16} /> Stop
    </button>}
    <audio ref={playback.audio} controls preload="none" hidden={!playback.hasAudio || disabled}
      aria-label="AI-generated reading of the selected reply" onError={playback.playbackFailed} />
    {(playback.notice || playback.loading) && <p role="status">{playback.loading ? 'Preparing voice…' : playback.notice}</p>}
    {playback.hasAudio && <small>AI-generated voice · Replay uses this audio again.</small>}
  </div>;
}
