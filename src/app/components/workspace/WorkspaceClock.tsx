import { createContext, useContext, type ReactNode } from 'react';
import { useWorkspaceChatClock } from '../../hooks/useWorkspaceChatClock';
import type { Sapiens } from '../../types/sapiensTypes';

const Clock = createContext<ReturnType<typeof useWorkspaceChatClock> | null>(null);

export function WorkspaceClockProvider({ sapien, canReadRuns, children }: {
  sapien: Sapiens | null;
  canReadRuns: boolean;
  children: ReactNode;
}) {
  const clock = useWorkspaceChatClock(sapien, canReadRuns);
  return <Clock.Provider value={clock}>{children}</Clock.Provider>;
}

export function useWorkspaceClock() {
  const value = useContext(Clock);
  if (!value) throw new Error('Workspace clock provider is missing');
  return value;
}

// Use the same local calendar as the message timestamps and date separators.
const displayTime = new Intl.DateTimeFormat(undefined, {
  day: 'numeric', month: 'short', year: 'numeric',
  hour: '2-digit', minute: '2-digit', timeZoneName: 'short',
});

export function WorkspaceTime() {
  const { simulation, now, paused, loading } = useWorkspaceClock();
  return <div className="workspace-time">
    <span>{simulation ? 'Simulated time' : 'Local time'}{simulation && now && paused && ' · Paused'}</span>
    {now ? <time dateTime={now.toISOString()}>{displayTime.format(now)}</time>
      : <strong>{loading ? 'Loading…' : 'Unavailable'}</strong>}
  </div>;
}
