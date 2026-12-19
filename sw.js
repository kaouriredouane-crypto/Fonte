/* Fonte — fonctionne hors ligne. L'app se met à jour toute seule en arrière-plan. */
const VERSION = 'fonte-v2';
const SHELL = ['./', 'index.html', 'app.css', 'data.js', 'vision.js', 'app.js', 'manifest.webmanifest', 'icons/apple-touch-icon.png', 'icons/icon-192.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  const isVendor = req.url.includes('/vendor/');
  e.respondWith(caches.open(VERSION).then(async cache => {
    const hit = await cache.match(req, { ignoreSearch: true });
    // modèles et bibliothèques : servis depuis le cache, jamais retéléchargés
    if (isVendor && hit) return hit;
    // app : la version en ligne d'abord (pour recevoir les mises à jour), le cache si pas de réseau
    try {
      const res = await Promise.race([fetch(req), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), isVendor ? 60000 : 3500))]);
      if (res && res.ok) cache.put(req, res.clone());
      return res;
    } catch (err) {
      if (hit) return hit;
      throw err;
    }
  }));
});
