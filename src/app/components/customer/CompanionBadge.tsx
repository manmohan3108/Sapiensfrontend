import { useContext, useEffect, useState, type ReactNode } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { apiClient } from '../../core/api/apiClient';
import { prepareWorker, pushEnabled, pushSupported, syncPush, turnOffPush, turnOnPush } from '../../core/services/companionPush';
import { BadgeCounts, INBOX_CHANGED, type Inbox } from '../../hooks/useCompanionUnread';

const installed = (window.matchMedia('(display-mode: standalone)').matches
  || (navigator as Navigator & { standalone?: boolean }).standalone === true)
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
  return user ? <BadgeSetting key={user.user_id} user={user.user_id} /> : null;
}

function BadgeSetting({ user }: { user: string }) {
  const { publicKey } = useContext(BadgeCounts);
  const [worker, setWorker] = useState<ServiceWorkerRegistration>();
  const [push, setPush] = useState(() => pushEnabled(user));
  const [badge, setBadge] = useState(() => installed && enabled(user));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!pushSupported || !publicKey) return;
    prepareWorker().then(setWorker).catch(() => setError('Could not prepare notifications. Reopen Companion and try again.'));
  }, [publicKey]);
  useEffect(() => {
    const sync = () => {
      setPush(pushEnabled(user));
      setBadge(installed && enabled(user));
    };
    document.addEventListener('visibilitychange', sync);
    window.addEventListener('storage', sync);
    window.addEventListener(INBOX_CHANGED, sync);
    return () => {
      document.removeEventListener('visibilitychange', sync);
      window.removeEventListener('storage', sync);
      window.removeEventListener(INBOX_CHANGED, sync);
    };
  }, [user]);

  async function toggle(kind: 'push' | 'badge') {
    setBusy(true);
    setError('');
    try {
      if (kind === 'push') {
        if (push) await turnOffPush();
        else if (worker) await turnOnPush(worker, user, publicKey);
      } else {
        if (!badge && Notification.permission !== 'granted' && await Notification.requestPermission() !== 'granted') {
          setError('Allow notifications and badges in Settings, then try again.');
          return;
        }
        localStorage.setItem(preference(user), badge ? 'off' : 'on');
      }
      window.dispatchEvent(new Event(INBOX_CHANGED));
    } catch {
      setError(Notification.permission === 'denied' ? 'Allow notifications in Settings, then try again.'
        : 'Could not update notifications. Check your connection and try again.');
    } finally { setBusy(false); }
  }

  return <section className="mt-8 border-t pt-5" aria-label="Message notifications">
    <h2 className="text-lg font-semibold">Message notifications</h2>
    {!pushSupported ? <p>On iPhone, add Companion to your Home Screen and open it there to enable notifications.</p>
      : <>
        <p>Get notified on this device when a companion or group member sends a message, even with the app closed. Message text stays private.</p>
        {push || publicKey ? <button type="button" disabled={busy || (!push && !worker)} onClick={() => toggle('push')}>
          {push ? 'Turn off notifications' : 'Turn on notifications'}
        </button> : <p role="status">Push notifications are currently unavailable.</p>}
      </>}
    {installed && <>
      <h2 className="mt-6 text-lg font-semibold">Home Screen badge</h2>
      {push ? <p>Notifications include the unread count. You can hide the badge in device settings.</p> : <>
        <p>Show the unread count without message alerts. This updates while Companion is open.</p>
        <button type="button" disabled={busy} onClick={() => toggle('badge')}>{badge ? 'Turn off badge' : 'Turn on badge'}</button>
      </>}
    </>}
    {error && <p role="alert">{error}</p>}
  </section>;
}

const empty: Inbox = { counts: {}, publicKey: '' };

export function CompanionBadgeProvider({ active, children }: { active: boolean; children: ReactNode }) {
  const { user, status } = useAuth();
  const account = user?.user_id;
  const [snapshot, setSnapshot] = useState<{ account: string; inbox: Inbox }>();

  useEffect(() => {
    if (status === 'loading') return;
    if (!account) {
      setSnapshot(undefined);
      void turnOffPush().catch(() => {});
      if (installed) void navigator.clearAppBadge().catch(() => {});
      return;
    }
    if (!active) return;
    let disposed = false;
    let timer: number | undefined;
    let request: AbortController | undefined;
    async function refresh() {
      window.clearTimeout(timer);
      request?.abort();
      if (document.hidden || disposed || !account) return;
      const controller = new AbortController();
      request = controller;
      try {
        const { data } = await apiClient.get<Inbox>('/companion/unread', { signal: controller.signal });
        if (controller.signal.aborted) return;
        setSnapshot({ account, inbox: data });
        if (installed) {
          const total = Object.values(data.counts).reduce((sum, count) => sum + count, 0);
          if (total && (enabled(account) || pushEnabled(account))) await navigator.setAppBadge(total);
          else await navigator.clearAppBadge();
        }
      } catch { /* Retain the last known count until a successful refresh. */ }
      if (!controller.signal.aborted) timer = window.setTimeout(refresh, 60000);
    }
    const onPush = (event: MessageEvent) => { if (event.data === INBOX_CHANGED) void refresh(); };
    void refresh();
    void syncPush(account).then(changed => {
      if (changed && !disposed) window.dispatchEvent(new Event(INBOX_CHANGED));
    }).catch(() => {});
    window.addEventListener(INBOX_CHANGED, refresh);
    window.addEventListener('online', refresh);
    navigator.serviceWorker?.addEventListener('message', onPush);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      disposed = true;
      request?.abort();
      window.clearTimeout(timer);
      window.removeEventListener(INBOX_CHANGED, refresh);
      window.removeEventListener('online', refresh);
      navigator.serviceWorker?.removeEventListener('message', onPush);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [account, active, status]);
  return <BadgeCounts.Provider value={snapshot && snapshot.account === account ? snapshot.inbox : empty}>{children}</BadgeCounts.Provider>;
}
