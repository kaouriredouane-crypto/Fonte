/* Fonte — fonctionne hors ligne.
   L'app est servie depuis un cache complet : tous ses fichiers viennent de la même version.
   Une nouvelle version est téléchargée à part, chaque fichier est vérifié, puis elle attend l'accord de l'utilisateur. */
// --- bloc écrit par « npm run release », ne pas modifier à la main ---
const VERSION = 'fonte-1.14.1-219eaac1';
const FILES = {
  'index.html': '95c8cf23321861fe',
  'app.css': '7fe0c0238ae681ab',
  'app/accueil.js': '643957b1a4130da4',
  'app/actions.js': 'bdccc73eff19594c',
  'app/base.js': 'b7a9fd55eda78afc',
  'app/bilan.js': '252841d835703ce3',
  'app/ecran.js': 'edac06f6c417a4ff',
  'app/exercices.js': '8cd10e88eaebb741',
  'app/feuilles.js': 'aeefd31fbc7fa742',
  'app/fin.js': '6b44fc075845d1df',
  'app/historique.js': 'a2a8f90ec096fb5a',
  'app/partage.js': '9cad926bcbb0f766',
  'app/progres.js': '9c4d4dba4e367684',
  'app/reglages.js': '01a8e9849e15c701',
  'app/salle.js': '4289e1ae23dcdbb4',
  'app/seance.js': '0b836e243f458e64',
  'body.js': '3a0661f160de3284',
  'charts.js': '0e9fc2aa336761fb',
  'data.js': '05f2d4266abe649a',
  'diag.js': 'a57aa3f2efe0aeb6',
  'fx.js': 'db44d1083fa890ac',
  'gym.js': '685f0595a09964a3',
  'icons/apple-touch-icon.png': '03b4d6749304fb34',
  'icons/icon-192.png': 'd871403a1188eb0e',
  'illus.js': '412850bf522aca63',
  'machines.js': 'f31b0d0b8e72775f',
  'manifest.webmanifest': 'aab34b761bbdf8cd',
  'ruler.js': '73ad3b7c56cd454c',
  'store.js': '18f0564117c77f60',
  'vision.js': '7797028e0eb931c6',
};
// --- fin du bloc ---
// les modèles photo ont leur propre cache, gardé d'une version à l'autre (18 Mo à ne pas retélécharger)
const VENDOR = 'fonte-vendor-1';

async function sha(buf) {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', buf));
  return Array.from(h, b => b.toString(16).padStart(2, '0')).join('').slice(0, 16);
}
self.addEventListener('install', e => {
  e.waitUntil((async () => {
    // tout est vérifié avant d'écrire : un fichier absent ou d'une autre version annule l'installation
    const got = await Promise.all(Object.entries(FILES).map(async ([path, hash]) => {
      const res = await fetch(`${path}?v=${hash}`, { cache: 'reload' });
      if (!res.ok) throw new Error(`${path} : ${res.status}`);
      if (await sha(await res.clone().arrayBuffer()) !== hash) throw new Error(`${path} : autre version`);
      return [path, res];
    }));
    const cache = await caches.open(VERSION);
    await Promise.all(got.map(([path, res]) => cache.put(path, res)));
  })());
});
self.addEventListener('message', e => { if (e.data === 'activer') self.skipWaiting(); });
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    // reprend les modèles déjà téléchargés par une ancienne version
    const vendor = await caches.open(VENDOR);
    for (const k of keys) {
      if (k === VERSION || k === VENDOR || !k.startsWith('fonte')) continue;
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
  e.respondWith((async () => {
    if (req.url.includes('/vendor/')) {
      const cache = await caches.open(VENDOR);
      const hit = await cache.match(req, { ignoreSearch: true });
      if (hit) return hit;
      const res = await Promise.race([fetch(req), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 60000))]);
      if (res.ok && res.type === 'basic') e.waitUntil(cache.put(req, res.clone()).catch(() => { }));
      return res;
    }
    const cache = await caches.open(VERSION);
    const isHome = req.mode === 'navigate' && new URL(req.url).pathname === new URL('./', location.href).pathname;
    return (await cache.match(isHome ? 'index.html' : req, { ignoreSearch: true })) || fetch(req);
  })());
});
