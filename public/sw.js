/* PDF Studio Suite — Lightweight PWA Service Worker
 *
 * Strategies:
 *  - Navigation + HTML/JS/CSS: network-first (Vercel deploys appear immediately).
 *  - Static assets (/icons/, /pdf.worker.min.mjs, fonts): cache-first with revalidate.
 *  - Never caches cross-origin requests or non-GET requests.
 */

const CACHE_NAME = 'pdf-studio-v2';
const PRECACHE_URLS = [
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
  '/icons/apple-touch-icon.png',
  '/manifest.webmanifest',
];

const CACHE_FIRST_PREFIXES = ['/icons/', '/pdf.worker.min.mjs'];
const CACHE_FIRST_EXTENSIONS = ['.woff', '.woff2', '.ttf'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .catch(() => undefined)
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

function isCacheFirstAsset(url) {
  const pathname = new URL(url).pathname;
  if (CACHE_FIRST_PREFIXES.some((prefix) => pathname.startsWith(prefix))) return true;
  return CACHE_FIRST_EXTENSIONS.some((ext) => pathname.endsWith(ext));
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);

  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  // Network-first for navigations and build assets
  if (request.mode === 'navigate' || !isCacheFirstAsset(url.href)) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && (response.ok || response.type === 'opaque')) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          }
          return response;
        })
        .catch(() =>
          caches.match(request).then((cached) => cached ?? caches.match('/'))
        )
    );
    return;
  }

  // Cache-first for icons, pdf worker, and fonts
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) {
        // Revalidate in the background
        fetch(request)
          .then((response) => {
            if (response && response.ok) {
              const clone = response.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
            }
          })
          .catch(() => undefined);
        return cached;
      }
      return fetch(request).then((response) => {
        if (response && response.ok) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
        }
        return response;
      });
    })
  );
});
