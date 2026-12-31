import { createContext, useCallback, useContext, useEffect, useState, type ReactNode, type SetStateAction } from 'react';
import { ChatDraftStore } from '../../core/state/chatDraftStore';
import { useAuth } from '../../contexts/AuthContext';

type NavigationMemory = { reloadApproved: boolean; views: Map<string, unknown>; destinations: Map<string, string>; scroll: Map<string, number>; chatDrafts: ChatDraftStore };
const NavigationContext = createContext<NavigationMemory | null>(null);
function SessionNavigationState({ children }: { children: ReactNode }) {
  const [memory] = useState<NavigationMemory>(() => ({ reloadApproved: false, views: new Map(), destinations: new Map(), scroll: new Map(), chatDrafts: new ChatDraftStore() }));
  useEffect(() => {
    const warnBeforeLeaving = (event: BeforeUnloadEvent) => {
      if (memory.reloadApproved || !hasUnsentChat(memory)) return;
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warnBeforeLeaving);
    return () => window.removeEventListener('beforeunload', warnBeforeLeaving);
  }, [memory]);
  return <NavigationContext.Provider value={memory}>{children}</NavigationContext.Provider>;
}
export function NavigationStateProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  // Only UI state in memory. Signing out or changing accounts drops it all.
  return <SessionNavigationState key={user ? `${user.user_id}:${user.role}` : 'guest'}>{children}</SessionNavigationState>;
}
export function hasUnsentChat(memory: NavigationMemory) {
  if (memory.chatDrafts.hasUnsentWork()) return true;
  for (const [key, value] of memory.views) {
    if (key.startsWith('conversation:') && (key.endsWith(':draft') || key.endsWith(':reply')) && value) return true;
  }
  return false;
}

export function useNavigationMemory() {
  const memory = useContext(NavigationContext);
  if (!memory) throw new Error('NavigationStateProvider is missing');
  return memory;
}
export function useRememberedState<T>(key: string, initial: T): [T, (next: SetStateAction<T>) => void] {
  const memory = useNavigationMemory();
  const [, render] = useState(0);
  // Initial arrays/objects must keep their identity across renders, just like useState.
  if (!memory.views.has(key)) memory.views.set(key, initial);
  const value = memory.views.get(key) as T;
  const setValue = useCallback((next: SetStateAction<T>) => {
    const previous = memory.views.get(key) as T;
    memory.views.set(key, typeof next === 'function' ? (next as (value: T) => T)(previous) : next);
    render(count => count + 1);
  }, [memory, key]);
  return [value, setValue];
}
