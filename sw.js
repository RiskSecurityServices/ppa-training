const CACHE = 'risk-training-v5';

const OFFLINE_FILES = [
  './ppa.html',
  './icon.png',
  './manifest.json',
  './manifest.json?v=2',
  './apple-touch-icon.png?v=2',
  './icon-192.png?v=2',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
  './apple-touch-icon.png'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(cache => cache.addAll(OFFLINE_FILES))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(key =>
          key !== CACHE &&
          (key.startsWith('risk-training-') ||
           key.startsWith('ppa-'))
        ).map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);

  if (
    request.method !== 'GET' ||
    url.origin !== self.location.origin ||
    !url.pathname.startsWith(
      new URL(self.registration.scope).pathname
    )
  ) return;

  if (url.pathname.endsWith('/ppa.html')) {
    event.respondWith(
      fetch(request, { cache: 'no-store' })
        .then(response => {
          if (response.ok) {
            const copy = response.clone();
            return caches.open(CACHE)
              .then(cache => cache.put(request, copy))
              .then(() => response);
          }
          return response;
        })
        .catch(() => caches.match(request)
          .then(response => response || caches.match('./ppa.html'))
          .then(response => response || Response.error()))
    );
    return;
  }

  event.respondWith(
    fetch(request, { cache: 'no-store' })
      .catch(() => caches.match(request)
        .then(response => response || Response.error()))
  );
});
