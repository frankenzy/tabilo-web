/*
 * Service worker TABILO — volontairement minimal.
 * Il ne met en cache que la coquille statique (JS/CSS/polices versionnés par Next) et affiche
 * une page hors ligne. Les appels API ne sont JAMAIS mis en cache : une demande affichée
 * doit toujours refléter l'état du serveur.
 */
// v2 : l'activation supprime le cache v1, qui a pu garder une réponse en erreur (page sans style).
const CACHE = 'tabilo-static-v2';
const OFFLINE = '/offline.html';

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.add(OFFLINE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))).then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/_next/static/')) {
    event.respondWith(
      caches.match(request).then(
        (hit) => hit || fetch(request).then((response) => {
          // Une erreur (404 pendant un déploiement…) mise en cache serait servie pour toujours.
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        }),
      ),
    );
    return;
  }
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(() => caches.match(OFFLINE)));
  }
});
