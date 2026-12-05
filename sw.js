const STATIC_CACHE = 'lagraffa-static-v1';
const DATA_CACHE = 'lagraffa-data-v1';
const STATIC_ASSETS = [
  '/style.css?v=6',
  '/app.js?v=9',
  '/refresh.js?v=1',
  '/theme-init.js?v=1',
  '/manifest.webmanifest',
  '/icon-192.png',
  '/icon-512.png',
  '/fonts/newsreader-latin.woff2',
  '/fonts/inter-latin.woff2'
];
const DATA_PATHS = new Set(['/', '/index.html', '/privacy.html', '/news.js', '/news.json']);

function isStaticAsset(pathname) {
  return pathname.startsWith('/fonts/')
    || pathname === '/style.css'
    || pathname === '/app.js'
    || pathname === '/refresh.js'
    || pathname === '/theme-init.js'
    || pathname === '/manifest.webmanifest'
    || pathname.startsWith('/icon-')
    || pathname === '/og.png';
}

function isCacheable(response) {
  return Boolean(response && response.ok && response.type === 'basic');
}

async function networkFirst(request, cacheKey) {
  const cache = await caches.open(DATA_CACHE);
  try {
    const response = await fetch(request);
    if (isCacheable(response)) {
      await cache.put(cacheKey, response.clone());
    }
    return response;
  } catch (_) {
    const cached = await cache.match(cacheKey);
    if (cached) return cached;
    if (request.mode === 'navigate' || cacheKey === '/index.html') {
      const home = await cache.match('/');
      if (home) return home;
    }
    return Response.error();
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(STATIC_CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (isCacheable(response)) {
    await cache.put(request, response.clone());
  }
  return response;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE)
      .then((cache) => cache.addAll(STATIC_ASSETS))
      .catch(() => {})
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => key !== STATIC_CACHE && key !== DATA_CACHE)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || request.cache === 'no-store') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;

  if (DATA_PATHS.has(url.pathname)) {
    event.respondWith(networkFirst(request, url.pathname));
    return;
  }
  if (isStaticAsset(url.pathname)) {
    event.respondWith(cacheFirst(request));
  }
});
