import { useEffect, useState } from 'react';
import type { ChatTurnStatus } from '../../app/types/sapiensTypes';
import '../../styles/companion-reply-wait.css';

const thinkingAt = 10;
const reassureAt = 45;
const longWaitAt = 120;
const elapsedAt = 180;

function waitLabel(seconds: number, status: ChatTurnStatus) {
  if (seconds < thinkingAt) return '';
  if (seconds >= longWaitAt) return 'This is taking a little longer than usual.';
  if (status === 'queued') return seconds < reassureAt ? 'Waiting to start…' : 'Your message is still in the queue…';
  if (seconds >= reassureAt) return 'Working on your reply…';
  return status === 'replying' ? 'Writing a reply…' : 'Thinking…';
}

export function ReplyWait({ timestamp, status }: { timestamp?: string; status: ChatTurnStatus }) {
  // Shared chat starts timing when the first reply hint appears, excluding time spent listening.
  const [mounted] = useState(Date.now);
  const [now, setNow] = useState(mounted);
  const sent = timestamp ? Date.parse(timestamp) : mounted;
  const start = Number.isFinite(sent) ? Math.min(sent, mounted) : mounted;
  const seconds = Math.max(0, Math.floor((now - start) / 1000));
  const next = [thinkingAt, reassureAt, longWaitAt, elapsedAt].find(time => time > seconds)
    ?? (Math.floor(seconds / 60) + 1) * 60;
  useEffect(() => {
    const update = () => setNow(Date.now());
    const timer = window.setTimeout(update, Math.max(0, start + next * 1000 - Date.now()));
    document.addEventListener('visibilitychange', update);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', update);
    };
  }, [start, next]);

  const label = waitLabel(seconds, status);
  return <div className="companion-reply-wait">
    <span role="status" aria-live="polite" aria-atomic="true">
      {label ? <span className="companion-reply-label">{label}</span> : <><span className="sr-only">Waiting for a reply…</span>
        <span className="companion-reply-dots" aria-hidden="true"><i /><i /><i /></span></>}
    </span>
    {seconds >= elapsedAt && <span> · {Math.floor(seconds / 60)} min elapsed</span>}
  </div>;
}
