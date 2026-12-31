import { apiClient } from '../api/apiClient';

const ownerKey = 'companion.push.account';
const scope = '/companion/';

export const pushSupported = window.isSecureContext && 'serviceWorker' in navigator
  && 'PushManager' in window && 'Notification' in window;

const choiceKey = (account: string) => 'companion.push.choice:' + account;
let generation = 0;
let updating = false;

export function pushChoice(account: string) {
  try {
    // Existing subscribers predate the home prompt.
    return localStorage.getItem(choiceKey(account)) ?? (localStorage.getItem(ownerKey) === account ? 'on' : null);
  } catch { return 'off'; }
}

export function dismissPush(account: string) {
  localStorage.setItem(choiceKey(account), 'off');
}

export function pushEnabled(account: string) {
  try {
    return pushSupported && localStorage.getItem(ownerKey) === account && pushChoice(account) === 'on' && Notification.permission === 'granted';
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
  if (updating) return;
  updating = true;
  try {
    await subscribe(registration, account, publicKey);
  } finally {
    updating = false;
  }
}

async function subscribe(registration: ServiceWorkerRegistration, account: string, publicKey: string) {
  const current = ++generation;
  // Keep subscribe in the tap handler so Safari can request permission.
  const bytes = atob(publicKey.replace(/-/g, '+').replace(/_/g, '/'));
  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true, applicationServerKey: Uint8Array.from(bytes, byte => byte.charCodeAt(0)),
  });
  try {
    if (current !== generation) throw new Error('Account changed');
    localStorage.setItem(choiceKey(account), 'on');
    await save(subscription, account);
    if (current !== generation) throw new Error('Account changed');
    localStorage.setItem(ownerKey, account);
  } catch (error) {
    await subscription.unsubscribe();
    throw error;
  }
}

export async function turnOffPush(disableFor?: string) {
  generation++;
  if (!pushSupported) return;
  const owner = localStorage.getItem(ownerKey);
  if (!owner || (disableFor && owner !== disableFor)) {
    if (disableFor) dismissPush(disableFor);
    return;
  }
  // Sign-out detaches the endpoint but keeps this account's opt-in.
  const choice = pushChoice(owner);
  if (disableFor) dismissPush(owner);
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
  if (localStorage.getItem(ownerKey) === owner) {
    localStorage.setItem(choiceKey(owner), disableFor ? 'off' : (choice ?? 'on'));
    localStorage.removeItem(ownerKey);
  }
  for (const notification of (await registration?.getNotifications?.()) ?? []) notification.close();
}

export async function syncPush(account: string, publicKey: string) {
  if (!pushSupported || updating) return;
  const owner = localStorage.getItem(ownerKey);
  if (owner && !pushEnabled(account)) {
    await turnOffPush();
    if (localStorage.getItem(ownerKey)) return;
  }
  if (!publicKey || pushChoice(account) !== 'on' || Notification.permission !== 'granted') return;
  const current = generation;
  const worker = await prepareWorker();
  const subscription = await worker.pushManager.getSubscription();
  if (generation !== current || pushChoice(account) !== 'on' || Notification.permission !== 'granted') return;
  if (subscription && pushEnabled(account)) {
    await save(subscription, account);
    return;
  }
  if (!subscription) {
    localStorage.setItem(choiceKey(account), 'on');
    localStorage.removeItem(ownerKey);
  }
  await turnOnPush(worker, account, publicKey);
}
