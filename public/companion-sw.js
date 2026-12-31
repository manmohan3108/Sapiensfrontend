// Notification-only worker. Never cache authenticated pages or API responses.
self.addEventListener('push', event => {
  const { companion, thread, group, count, event: message } = event.data.json();
  const data = { companion, thread, group };
  const notification = self.registration.showNotification('Companion', {
    body: 'You have a new message.',
    tag: 'companion-' + message,
    data,
  });
  const badge = self.navigator.setAppBadge?.(count);
  const refresh = self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(windows => {
    for (const client of windows) client.postMessage('companion-inbox-changed');
  });
  event.waitUntil(Promise.allSettled([notification, badge, refresh]));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const { companion, thread, group } = event.notification.data;
  if (group && /^[1-9]\d*$/.test(companion)) {
    event.waitUntil(self.clients.openWindow('/companion/groups/' + companion));
    return;
  }
  const url = new URL('/companion/home', self.location.origin);
  url.searchParams.set('open', companion);
  url.searchParams.set('thread', thread);
  event.waitUntil(self.clients.openWindow(url.href));
});
