/* global self, caches, BUILD, ASSETS, Request, Response, URL, fetch */

// The generated manifest contains only immutable build-time distribution files.
const scope = self.registration.scope;
const prefix = 'sine-web:' + scope + ':';
const cacheName = prefix + BUILD;
const files = new Map(
  ASSETS.map(({ path, integrity }) => [new URL(path, scope).href, integrity]),
);
const index = new URL('index.html', scope).href;

function verifiedRequest(url) {
  return new Request(url, {
    cache: 'reload',
    integrity: files.get(url),
    credentials: 'same-origin',
  });
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(cacheName);
      try {
        await cache.addAll([...files.keys()].map(verifiedRequest));
      } catch (error) {
        await caches.delete(cacheName);
        throw error;
      }
    })(),
  );
});

// A waiting update activates only after the previous worker has no clients.
// No skipWaiting and no reload of a lesson, quiz or recording.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) {
        if (name.startsWith(prefix) && name !== cacheName)
          await caches.delete(name);
      }
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  const navigation =
    event.request.mode === 'navigate' &&
    (url.pathname === new URL(scope).pathname ||
      url.pathname === new URL(index).pathname) &&
    url.origin === new URL(scope).origin;
  const key = navigation ? index : url.href;
  if (!files.has(key)) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(cacheName);
      let response = await cache.match(key);
      if (!response) {
        try {
          response = await fetch(verifiedRequest(key));
          if (!response.ok) throw new Error();
          await cache.put(key, response.clone());
        } catch {
          response = undefined;
        }
      }
      // Never mix an older page with an unversioned asset from a later build.
      return (
        response ??
        new Response(
          'Offline soubory SINE chybí. Připojte se k internetu a zavřete všechny karty SINE. Pokud potíže trvají, odregistrujte service worker ve vývojářských nástrojích a otevřete stránku znovu.',
          {
            status: 503,
            headers: { 'Content-Type': 'text/plain; charset=utf-8' },
          },
        )
      );
    })(),
  );
});

self.addEventListener('message', (event) => {
  if (event.data !== 'sine-offline-status' || !event.ports[0]) return;
  event.waitUntil(
    (async () => {
      const cache = await caches.open(cacheName);
      const missing = (
        await Promise.all(
          [...files.keys()].map(async (key) =>
            (await cache.match(key)) ? null : key,
          ),
        )
      ).filter(Boolean);
      if (missing.length) await cache.addAll(missing.map(verifiedRequest));
      event.ports[0].postMessage({ build: BUILD, available: true });
    })().catch(() =>
      event.ports[0].postMessage({ build: BUILD, available: false }),
    ),
  );
});
