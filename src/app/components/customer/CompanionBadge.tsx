import { apiConfig } from '../../core/config/apiConfig';
import { companionLive, RECONCILE_MS } from '../../core/services/companionLive';
import { useContext, useEffect, useState, type ReactNode } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { apiClient } from '../../core/api/apiClient';
import { dismissPush, prepareWorker, pushChoice, pushEnabled, pushSupported, syncPush, turnOffPush, turnOnPush } from '../../core/services/companionPush';
import { BadgeCounts, INBOX_CHANGED, type Inbox } from '../../hooks/useCompanionUnread';

export function CompanionBadgeSetting({ prompt = false }: { prompt?: boolean }) {
  const { user } = useAuth();
  return user ? <NotificationSetting key={user.user_id} user={user.user_id} prompt={prompt} /> : null;
}

function NotificationSetting({ user, prompt }: { user: string; prompt: boolean }) {
  const { publicKey } = useContext(BadgeCounts);
  const [worker, setWorker] = useState<ServiceWorkerRegistration>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [, refresh] = useState(0);
  const push = pushEnabled(user);
  const blocked = pushSupported && Notification.permission === 'denied';
  const offer = pushSupported && !!publicKey && !blocked && !pushChoice(user);

  useEffect(() => {
    const sync = () => refresh(value => value + 1);
    document.addEventListener('visibilitychange', sync);
    window.addEventListener('storage', sync);
    window.addEventListener(INBOX_CHANGED, sync);
    return () => {
      document.removeEventListener('visibilitychange', sync);
      window.removeEventListener('storage', sync);
      window.removeEventListener(INBOX_CHANGED, sync);
    };
  }, []);

  useEffect(() => {
    if (!pushSupported || !publicKey || push || blocked || (prompt && !offer)) return;
    prepareWorker().then(setWorker).catch(() => setError('Could not prepare notifications. Reopen Companion and try again.'));
  }, [publicKey, prompt, offer, push, blocked]);

  async function toggle() {
    setBusy(true);
    setError('');
    try {
      if (push) await turnOffPush(user);
      else if (worker) {
        if (prompt) dismissPush(user);
        await turnOnPush(worker, user, publicKey);
      }
      window.dispatchEvent(new Event(INBOX_CHANGED));
    } catch {
      setError(Notification.permission === 'denied' ? 'Allow notifications for Companion in your device settings.'
        : Notification.permission !== 'granted' ? 'Notifications are off. You can change this in My profile.'
        : 'Could not update notifications. Check your connection and try again.');
    } finally { setBusy(false); }
  }

  if (prompt) {
    if (push || (!offer && !busy && !error)) return null;
    if (!worker && !error) return null;
    return <section className="customer-notice" aria-label="Message notifications">
      <strong>Get notified about new messages?</strong>
      <p>See alerts and an unread count on your Home Screen even when Companion is closed. Message text stays private.</p>
      {error && <p role="alert">{error}</p>}
      <div className="flex flex-wrap items-center gap-x-4">
        {!error && <button type="button" className="customer-primary" disabled={busy} onClick={toggle}>Turn on notifications</button>}
        <button type="button" className="min-h-11" disabled={busy} onClick={() => {
          if (!pushChoice(user)) dismissPush(user);
          setError('');
          refresh(value => value + 1);
        }}>{error ? 'Close' : 'No thanks'}</button>
      </div>
    </section>;
  }

  return <section className="mt-8 border-t pt-5" aria-label="Message notifications">
    <h2 className="text-lg font-semibold">Message notifications</h2>
    {!pushSupported ? <p>On iPhone, add Companion to your Home Screen and open it there to enable notifications.</p>
      : blocked ? <p>Allow notifications for Companion in your device settings.</p>
      : <>
        <p>Get alerts and an unread count on this device, even when Companion is closed.</p>
        {push || publicKey ? <button type="button" className="min-h-11" disabled={busy || (!push && !worker)} onClick={toggle}>
          {push ? 'Turn off notifications' : 'Turn on notifications'}
        </button> : <p role="status">Push notifications are currently unavailable.</p>}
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
      if (typeof navigator.clearAppBadge === 'function') void navigator.clearAppBadge().catch(() => {});
      return;
    }
    if (!active) return;
    let disposed = false;
    let timer: number | undefined;
    let liveTimer: number | undefined;
    let request: AbortController | undefined;
    let refreshPending = false;
    let maintain = true;
    let syncing = false;
    let disconnect: (() => void) | undefined;
    function connect() {
      disconnect?.();
      disconnect = undefined;
      if (!account || disposed || document.hidden || navigator.onLine === false) return;
      const base = new URL(apiConfig.baseUrl, window.location.origin).href;
      disconnect = companionLive.connect(base, account, async signal =>
        (await apiClient.get<{ account: string; ticket: string }>('/companion/live-ticket', { signal })).data);
    }
    async function refresh() {
      window.clearTimeout(timer);
      window.clearTimeout(liveTimer);
      liveTimer = undefined;
      if (document.hidden || disposed || !account) {
        request?.abort();
        request = undefined;
        return;
      }
      if (request) {
        refreshPending = true;
        return;
      }
      refreshPending = false;
      const controller = new AbortController();
      request = controller;
      let delay = 60000;
      try {
        const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]);
        const { data } = await apiClient.get<Inbox>('/companion/unread', { signal });
        if (controller.signal.aborted) return;
        setSnapshot({ account, inbox: data });
        if (maintain && !syncing && data.publicKey) {
          syncing = true;
          maintain = false;
          const previous = pushEnabled(account);
          void syncPush(account, data.publicKey).catch(() => { maintain = true; }).finally(() => {
            syncing = false;
            if (!disposed && previous !== pushEnabled(account)) window.dispatchEvent(new Event(INBOX_CHANGED));
          });
        }
        if (typeof navigator.setAppBadge === 'function') {
          const total = Object.values(data.counts).reduce((sum, count) => sum + count, 0);
          if (total && pushEnabled(account)) await navigator.setAppBadge(total);
          else await navigator.clearAppBadge();
        }
        if (companionLive.online) delay = RECONCILE_MS;
      } catch {
        // Keep the last count and retry on the shorter interval.
      } finally {
        if (request === controller) {
          request = undefined;
          if (!disposed && !document.hidden) {
            timer = window.setTimeout(refresh, refreshPending ? 0 : delay);
          }
        }
      }
    }
    const unsubscribe = companionLive.subscribe(() => {
      liveTimer ??= window.setTimeout(refresh, 200);
    });
    connect();
    const onPush = (event: MessageEvent) => { if (event.data === INBOX_CHANGED) void refresh(); };
    void refresh();
    const resume = () => {
      maintain = true;
      connect();
      void refresh();
    };
    window.addEventListener(INBOX_CHANGED, refresh);
    window.addEventListener('online', resume);
    window.addEventListener('offline', connect);
    navigator.serviceWorker?.addEventListener('message', onPush);
    document.addEventListener('visibilitychange', resume);
    return () => {
      disposed = true;
      unsubscribe();
      disconnect?.();
      request?.abort();
      window.clearTimeout(timer);
      window.clearTimeout(liveTimer);
      window.removeEventListener(INBOX_CHANGED, refresh);
      window.removeEventListener('online', resume);
      window.removeEventListener('offline', connect);
      navigator.serviceWorker?.removeEventListener('message', onPush);
      document.removeEventListener('visibilitychange', resume);
    };
  }, [account, active, status]);
  return <BadgeCounts.Provider value={snapshot && snapshot.account === account ? snapshot.inbox : empty}>{children}</BadgeCounts.Provider>;
}
