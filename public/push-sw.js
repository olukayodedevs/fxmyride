// Admin-only Web Push service worker. Always display a notification (required on iOS).
self.addEventListener('push', event => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = {}; }
  const title = typeof data.title === 'string' ? data.title : 'FxMyRide';
  const body = typeof data.body === 'string' ? data.body : 'New quote request received.';
  const url = typeof data.url === 'string' && data.url.startsWith('/admin') ? data.url : '/admin';
  event.waitUntil(self.registration.showNotification(title, {
    body, icon: '/favicon.svg', badge: '/favicon.svg',
    tag: typeof data.tag === 'string' ? data.tag : 'fxmyride-alert',
    data: { url }
  }));
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const url = event.notification.data?.url || '/admin';
  event.waitUntil((async () => {
    const windows = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    const current = windows.find(client => new URL(client.url).pathname === '/admin');
    if (current) { await current.focus(); await current.navigate(url); }
    else await clients.openWindow(url);
  })());
});
