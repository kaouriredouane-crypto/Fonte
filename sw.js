/* Fonte — fonctionne hors ligne. L'app se met à jour toute seule en arrière-plan. */
const VERSION = 'fonte-v6';
// les modèles photo ont leur propre cache, gardé d'une version à l'autre (18 Mo à ne pas retélécharger)
const VENDOR = 'fonte-vendor-1';
const SHELL = ['./', 'index.html', 'app.css', 'data.js', 'store.js', 'fx.js', 'charts.js', 'body.js', 'vision.js', 'app.js', 'manifest.webmanifest', 'icons/apple-touch-icon.png', 'icons/icon-192.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    // reprend les modèles déjà téléchargés par une ancienne version
    const vendor = await caches.open(VENDOR);
    for (const k of keys) {
      if (k === VERSION || k === VENDOR) continue;
      const old = await caches.open(k);
      for (const req of await old.keys()) if (req.url.includes('/vendor/')) { const r = await old.match(req); if (r) await vendor.put(req, r); }
      await caches.delete(k);
    }
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  const isVendor = req.url.includes('/vendor/');
  e.respondWith(caches.open(isVendor ? VENDOR : VERSION).then(async cache => {
    const hit = await cache.match(req, { ignoreSearch: true });
    // modèles et bibliothèques : servis depuis le cache, jamais retéléchargés
    if (isVendor && hit) return hit;
    // app : la version en ligne d'abord (pour recevoir les mises à jour), le cache si pas de réseau
    try {
      const res = await Promise.race([fetch(req), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), isVendor ? 60000 : 3500))]);
      if (res && res.ok && res.type === 'basic') cache.put(req, res.clone());
      return res;
    } catch (err) {
      if (hit) return hit;
      throw err;
    }
  }));
});
