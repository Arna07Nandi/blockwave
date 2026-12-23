/* Blockwave service worker: lets the game run offline after the first visit. */

const CACHE = 'blockwave-v3';
const FILES = [
  './',
  'index.html',
  'style.css',
  'game.js',
  'manifest.webmanifest',
  'icon-192.png',
  'icon-512.png',
  'apple-touch-icon.png',
  'screenshot-mobile.png',
  'screenshot-wide.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE).then((cache) => {
      return Promise.all(FILES.map((url) =>
        fetch(url, { cache: 'reload' })
          .then((res) => {
            if (!res.ok) throw new Error('bad status ' + res.status + ' for ' + url);
            return cache.put(url, res);
          })
      ));
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  if (new URL(req.url).origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((res) => {
          const type = res.headers.get('content-type') || '';
          if (!res.ok || type.indexOf('text/html') === -1) {
            return caches.match('index.html').then((hit) => hit || res);
          }
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put('index.html', copy)).catch(() => {});
          return res;
        })
        .catch(() => caches.match('index.html').then((hit) => hit || caches.match('./')))
    );
    return;
  }

  e.respondWith(
    caches.match(req).then((hit) => {
      const net = fetch(req)
        .then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => hit);
      return hit || net;
    })
  );
});
