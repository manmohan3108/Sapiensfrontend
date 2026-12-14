import { Loader2, Mic, Square } from 'lucide-react';
import type { useVoiceInput } from '../../hooks/useVoiceInput';

type VoiceInput = ReturnType<typeof useVoiceInput>;

export function VoiceInputButton({ voice, disabled, prominent = false, onStart }: {
  voice: VoiceInput; disabled: boolean; prominent?: boolean; onStart?: () => void;
}) {
  const recording = voice.phase === 'recording';
  const waiting = voice.phase === 'starting' || voice.phase === 'transcribing';
  const label = recording ? (prominent ? 'Done: stop recording and transcribe' : 'Stop recording and transcribe')
    : voice.retrySeconds ? 'Voice input is temporarily limited' : prominent ? 'Talk: use voice input' : 'Use voice input';
  return (
    <button type="button"
      onClick={() => { if (recording) voice.stop(); else { onStart?.(); void voice.start(); } }}
      disabled={waiting || (!recording && (disabled || voice.retrySeconds > 0))}
      title={label} aria-label={label} aria-pressed={recording}
      className={prominent ? "companion-talk-button" : "shrink-0 w-10 h-10 rounded-lg flex items-center justify-center text-sp-muted hover:text-sp-ink hover:bg-sp-ink/10 focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-35"}
      style={recording ? { background: 'var(--sp-action)', color: 'var(--sp-on-action)' } : undefined}
    >
      {waiting ? <Loader2 aria-hidden="true" className="w-4 h-4 animate-spin motion-reduce:animate-none" />
        : recording ? <Square aria-hidden="true" className="w-4 h-4" />
        : <Mic aria-hidden="true" className="w-4 h-4" />}
      {prominent && <span>{recording ? 'Done' : waiting ? 'Please wait…' : 'Talk'}</span>}
    </button>
  );
}

export function VoiceInputStatus({ voice }: { voice: VoiceInput }) {
  if (!voice.busy && !voice.notice && !voice.retrySeconds) return null;
  const status = voice.phase === 'starting' ? 'Waiting for microphone…'
    : voice.phase === 'recording' ? 'Listening… Stop when you’re done.'
    : voice.phase === 'transcribing' ? 'Turning speech into text…'
    : voice.retrySeconds ? 'Voice input is temporarily limited. You can still type.'
    : voice.notice;
  return (
    <div className="flex items-center gap-2 px-2 pt-1 text-sm text-sp-muted">
      <span className="min-w-0 flex-1 break-words" role="status">{status}</span>
      {voice.phase === 'recording' && (
        <span className="shrink-0 tabular-nums" aria-hidden="true">{voice.seconds}/{voice.maxSeconds}s</span>
      )}
      {voice.retrySeconds > 0 && <span className="tabular-nums" aria-label="Seconds until voice input is available">{voice.retrySeconds}s</span>}
      {voice.busy ? (
        <button type="button" onClick={voice.cancel} className="shrink-0 min-h-10 px-2 rounded-lg hover:text-sp-ink focus-visible:outline-2">
          Cancel
        </button>
      ) : voice.notice && (
        <button type="button" onClick={voice.cancel} aria-label="Dismiss voice input notice"
          className="shrink-0 min-h-10 px-2 rounded-lg hover:text-sp-ink focus-visible:outline-2">
          Dismiss
        </button>
      )}
    </div>
  );
}
