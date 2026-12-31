import { useEffect, useState, type ReactNode } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { BadgeCounts, companionCount, readKey } from '../../hooks/useCompanionUnread';
import { sapiensService } from '../../core/services/sapiensService';

const installed = (window.matchMedia('(display-mode: standalone)').matches
  || (navigator as Navigator & { standalone?: boolean }).standalone === true)
  && /^\/companion(?:\/|$)/.test(location.pathname)
  && typeof navigator.setAppBadge === 'function' && typeof navigator.clearAppBadge === 'function'
  && typeof Notification !== 'undefined' && typeof Notification.requestPermission === 'function';

function preference(user: string) {
  return 'companion.badge.v1:' + user;
}

function enabled(user: string) {
  try {
    return Notification.permission === 'granted' && localStorage.getItem(preference(user)) === 'on';
  } catch { return false; }
}

export function CompanionBadgeSetting() {
  const { user } = useAuth();
  return installed && user ? <BadgeSetting key={user.user_id} user={user.user_id} /> : null;
}

function BadgeSetting({ user }: { user: string }) {
  const [on, setOn] = useState(() => enabled(user));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    const sync = () => { if (!document.hidden) setOn(enabled(user)); };
    document.addEventListener('visibilitychange', sync);
    return () => document.removeEventListener('visibilitychange', sync);
  }, [user]);
  async function toggle() {
    setBusy(true);
    setError('');
    try {
      if (!on && Notification.permission !== 'granted' && await Notification.requestPermission() !== 'granted') {
        setError('Allow notifications and badges for Companion in Settings, then try again.');
        return;
      }
      localStorage.setItem(preference(user), on ? 'off' : 'on');
      setOn(!on);
      window.dispatchEvent(new Event('companion-badge-change'));
    } catch {
      setError('Could not change the badge setting. Check notification and storage permissions.');
    } finally { setBusy(false); }
  }
  return <section className="mt-8 border-t pt-5" aria-label="Home Screen badge">
    <h2 className="text-lg font-semibold">Home Screen badge</h2>
    <p>Show the unread total on this device’s Companion icon. It updates while the app is open. Allow notifications to show the badge.</p>
    <button type="button" disabled={busy} onClick={toggle}>{on ? 'Turn off badge' : 'Turn on badge'}</button>
    {error && <p role="alert">{error}</p>}
  </section>;
}

export function CompanionBadgeProvider({ children }: { children: ReactNode }) {
  const { user, status } = useAuth();
  const account = user?.user_id;
  const [counts, setCounts] = useState<Record<string, number>>({});
  useEffect(() => {
    if (!installed || status === 'loading') return;
    let request: AbortController | undefined;
    let timer: number | undefined;
    let disposed = false;
    async function refresh() {
      window.clearTimeout(timer);
      request?.abort();
      if (!account || !enabled(account)) {
        setCounts({});
        void navigator.clearAppBadge().catch(() => {});
        return;
      }
      if (document.hidden || disposed) return;
      const controller = new AbortController();
      request = controller;
      const { signal } = controller;
      try {
        const companions = await sapiensService.listSapiens('memory');
        const next: Record<string, number> = {};
        // Include companions outside the visible or filtered directory, one at a time.
        for (const item of companions) {
          if (signal.aborted) return;
          const group = !!item.memberChat;
          const key = readKey(account, item.id, group);
          next[key] = await companionCount(item.id, group, key, signal);
        }
        if (signal.aborted) return;
        setCounts(next);
        const total = Object.values(next).reduce((sum, value) => sum + value, 0);
        if (total) await navigator.setAppBadge(total);
        else await navigator.clearAppBadge();
      } catch {
        // Keep the icon's last total but let visible rows refresh independently.
        if (!signal.aborted) setCounts({});
      }
      if (!signal.aborted) timer = window.setTimeout(refresh, 60000);
    }
    function afterRead() {
      if (!account || !enabled(account) || document.hidden) return;
      request?.abort();
      window.clearTimeout(timer);
      timer = window.setTimeout(refresh, 200);
    }
    void refresh();
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('companion-badge-change', refresh);
    window.addEventListener('companion-read', afterRead);
    return () => {
      disposed = true;
      request?.abort();
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('companion-badge-change', refresh);
      window.removeEventListener('companion-read', afterRead);
      void navigator.clearAppBadge().catch(() => {});
    };
  }, [account, status]);
  return <BadgeCounts.Provider value={counts}>{children}</BadgeCounts.Provider>;
}
