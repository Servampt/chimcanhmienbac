// Only handle a failed storefront navigation. Never intercept API or asset requests.
const cacheName = 'ccmb-offline-20261230-ccmb29';
self.addEventListener('install', event => event.waitUntil((async () => {
  const cache = await caches.open(cacheName);
  await cache.addAll(['/offline.html', '/assets/icon-192.png'].map(url => new Request(url, { cache: 'reload' })));
  await self.skipWaiting();
})()));
self.addEventListener('activate', event => event.waitUntil((async () => {
  for (const name of await caches.keys()) {
    if (name.startsWith('ccmb-offline-') && name !== cacheName) await caches.delete(name);
  }
  await self.clients.claim();
})()));
self.addEventListener('fetch', event => {
  const req = event.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  const home = req.mode === 'navigate' && ['/', '/index.html'].includes(url.pathname);
  const icon = req.destination === 'image' && url.pathname === '/assets/icon-192.png';
  if (!home && !icon) return;
  event.respondWith(fetch(req).catch(async () => {
    const cache = await caches.open(cacheName);
    return await cache.match(home ? '/offline.html' : '/assets/icon-192.png') || Response.error();
  }));
});
