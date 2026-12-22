// Sahlahaly demo menu - HTML is never served from cache (a deploy must never be shadowed);
// static assets fall back to cache only when the network fails.
const CACHE = 'sahlahaly-menu-v3';
const SHELL = ['./icon-192.png', './manifest.webmanifest'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).catch(() => {}).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return; // never touch the Supabase API
  if (req.mode === 'navigate') {
    // network only: a stale HTML shell is exactly the failure we must avoid
    e.respondWith(fetch(req, { cache: 'no-store' }).catch(() => caches.match('./icon-192.png')));
    return;
  }
  e.respondWith(
    fetch(req).then(res => {
      const copy = res.clone();
      caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {});
      return res;
    }).catch(() => caches.match(req))
  );
});
