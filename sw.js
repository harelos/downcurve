// Halflife service worker v4 (23.12.2026, clearer trial, purchase confirmation): Halflife 3.0 (live decay curve). Same rules as v2:
// - Its own cache name (halflife-v4): several TBG apps share one origin (harelos.github.io),
//   so this worker never touches another app's cache.
// - Network first for this app's own files, the cached copy only when offline: an update
//   reaches existing installs on the next open (the v1 worker served its first copy forever).
// - On activate: deletes this app's older caches, removes this app's files from the legacy
//   shared cache (dc-v1), then takes control of open pages (clients.claim).
// - Never touches localStorage: saved data is not in caches.
const NAME = 'halflife-v5';
const PREFIX = 'halflife-';
const LEGACY = ["dc-v1"];
const SCOPE = new URL(self.registration.scope).pathname;
const CORE = ['./', './index.html', './manifest.json', './billing.js', './count.js', './tbg.js', './icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(NAME).then((c) => c.addAll(CORE)).catch(() => {}));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const names = await caches.keys();
    for (const n of names) {
      if (n === NAME) continue;
      if (n.startsWith(PREFIX)) { await caches.delete(n); continue; }
      if (LEGACY.includes(n)) {
        const c = await caches.open(n);
        const keys = await c.keys();
        const mine = keys.filter((r) => new URL(r.url).pathname.startsWith(SCOPE));
        await Promise.all(mine.map((r) => c.delete(r)));
        if (mine.length === keys.length) await caches.delete(n);
      }
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (u.origin !== location.origin || !u.pathname.startsWith(SCOPE)) return;
  e.respondWith(
    fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(NAME).then((c) => c.put(req, copy)); }
      return res;
    }).catch(() => caches.open(NAME).then((c) => c.match(req).then((r) => r || (req.mode === 'navigate' ? c.match('./index.html') : undefined))).then((r) => r || Response.error()))
  );
});

// Cutoff reminder: a tap on the notification opens (or focuses) Halflife.
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const mine = all.find((c) => new URL(c.url).pathname.startsWith(SCOPE));
    if (mine) return mine.focus();
    return self.clients.openWindow(SCOPE);
  })());
});
