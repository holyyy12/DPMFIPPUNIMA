// Shows device notifications. It stores no pages and intercepts no requests.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) =>
  event.waitUntil(self.clients.claim()),
);

self.addEventListener('push', (event) => {
  let news = {};
  try {
    news = event.data.json();
  } catch {
    /* A message without readable content still shows the fallback text. */
  }
  event.waitUntil(
    self.registration.showNotification(news.title || 'DPM FIPP UNIMA', {
      body: news.body || 'Ada kabar baru untuk Anda.',
      icon: '/favicon-dpm.png',
      lang: 'id',
      data: { path: news.path },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const path = String(event.notification.data?.path || '/');
  const target = new URL(
    path.startsWith('/') ? path : '/',
    self.location.origin,
  );
  if (target.origin !== self.location.origin) return;
  event.waitUntil(
    (async () => {
      const pages = await self.clients.matchAll({ type: 'window' });
      const area = target.pathname.startsWith('/admin') ? '/admin' : '/ddas';
      const open = pages.find((page) =>
        new URL(page.url).pathname.startsWith(area),
      );
      if (open) {
        await open.focus();
        if (area === '/admin') await open.navigate(target.href);
        return;
      }
      await self.clients.openWindow(target.href);
    })(),
  );
});
