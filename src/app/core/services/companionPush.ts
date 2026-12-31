import { apiClient } from '../api/apiClient';

const ownerKey = 'companion.push.account';
const scope = '/companion/';

export const pushSupported = window.isSecureContext && 'serviceWorker' in navigator
  && 'PushManager' in window && 'Notification' in window;

export function pushEnabled(account: string) {
  try {
    return pushSupported && localStorage.getItem(ownerKey) === account && Notification.permission === 'granted';
  } catch { return false; }
}

export async function prepareWorker() {
  await navigator.serviceWorker.register('/companion-sw.js', { scope });
  return navigator.serviceWorker.ready;
}

async function save(subscription: PushSubscription, account: string) {
  await apiClient.post('/companion/push', { action: 'subscribe', account, subscription: subscription.toJSON() });
}

export async function turnOnPush(registration: ServiceWorkerRegistration, account: string, publicKey: string) {
  // Subscribe directly from the profile button so Safari can show its permission prompt.
  const bytes = atob(publicKey.replace(/-/g, '+').replace(/_/g, '/'));
  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true, applicationServerKey: Uint8Array.from(bytes, byte => byte.charCodeAt(0)),
  });
  try {
    await save(subscription, account);
    localStorage.setItem(ownerKey, account);
  } catch (error) {
    await subscription.unsubscribe();
    throw error;
  }
}

export async function turnOffPush() {
  if (!pushSupported || !localStorage.getItem(ownerKey)) return;
  const registration = await navigator.serviceWorker.getRegistration(scope);
  if (registration && registration.scope !== new URL(scope, location.origin).href) return;
  const subscription = await registration?.pushManager.getSubscription();
  if (subscription) {
    // Revoking the browser endpoint also stops delivery if the backend is unreachable.
    const revoked = await subscription.unsubscribe().catch(() => false);
    try {
      await apiClient.post('/companion/push', { action: 'unsubscribe', endpoint: subscription.endpoint },
        { signal: AbortSignal.timeout(4000) });
    } catch (error) {
      if (!revoked) throw error;
    }
  }
  localStorage.removeItem(ownerKey);
  for (const notification of (await registration?.getNotifications?.()) ?? []) notification.close();
}

export async function syncPush(account: string) {
  if (!pushSupported || !localStorage.getItem(ownerKey)) return false;
  if (!pushEnabled(account)) {
    await turnOffPush();
    return true;
  }
  const worker = await prepareWorker();
  const subscription = await worker.pushManager.getSubscription();
  if (subscription) await save(subscription, account);
  else localStorage.removeItem(ownerKey);
  return !subscription;
}
