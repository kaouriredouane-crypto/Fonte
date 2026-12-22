/* Fonte — version, mises à jour et journal des erreurs.
   Tout reste sur l'appareil : le journal ne part que si l'utilisateur le partage lui-même. */
window.FonteDiag = (function () {
  'use strict';
  const KEY = 'fonte.log', MAX = 30;
  const meta = document.querySelector('meta[name="fonte-version"]');
  const version = meta ? meta.content : '?';
  let log = [];
  try { log = JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) { log = []; }
  log = (Array.isArray(log) ? log : []).filter(x => x && typeof x.m === 'string' && typeof x.t === 'number').slice(-MAX);

  /** Ajoute une erreur au journal ; une erreur identique à la précédente est comptée, pas répétée. */
  function add(where, err) {
    const m = String((err && err.message) || err || 'erreur inconnue').slice(0, 300);
    const last = log[log.length - 1];
    if (last && last.m === m && last.w === where) { last.n = (last.n || 1) + 1; last.t = Date.now(); }
    else log.push({ t: Date.now(), w: String(where).slice(0, 80), m, v: version });
    log = log.slice(-MAX);
    try { localStorage.setItem(KEY, JSON.stringify(log)); } catch (e) { /* plein : le journal reste en mémoire */ }
  }
  function clear() { log = []; try { localStorage.removeItem(KEY); } catch (e) { } }

  window.addEventListener('error', e => { if (e.message) add(`${String(e.filename || '').split('/').pop()}:${e.lineno || 0}`, e.message); });
  window.addEventListener('unhandledrejection', e => add('promesse', e.reason));
  document.addEventListener('securitypolicyviolation', e => add('sécurité', `${e.effectiveDirective} : ${e.blockedURI}`));

  /* ---------- Mises à jour : la nouvelle version s'installe en bloc, puis attend l'accord ---------- */
  let reg = null, onReady = null, applying = false, checked = 0;
  const waiting = () => !!(reg && reg.waiting && navigator.serviceWorker.controller);
  const notify = () => { if (waiting() && onReady) onReady(); };
  function watch() {
    if (!('serviceWorker' in navigator)) return;
    if (location.protocol !== 'https:' && !new URLSearchParams(location.search).has('sw')) return;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (applying) location.reload(); });
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(r => {
      reg = r; checked = Date.now(); notify();
      r.addEventListener('updatefound', () => {
        const w = r.installing;
        if (w) w.addEventListener('statechange', () => { if (w.state === 'installed') notify(); });
      });
    }).catch(e => add('mise à jour', e));
    // l'app installée reste ouverte des jours : on revérifie au retour, au plus une fois par heure
    document.addEventListener('visibilitychange', () => { if (!document.hidden && reg && Date.now() - checked > 3600e3) check(); });
  }
  function check() { checked = Date.now(); return reg ? reg.update().catch(() => { }) : Promise.resolve(); }
  function applyUpdate() {
    if (!waiting()) { location.reload(); return; }
    applying = true;
    reg.waiting.postMessage('activer');
    setTimeout(() => location.reload(), 5000);
  }

  return {
    version, add, clear, watch, check, applyUpdate,
    list: () => log.slice().reverse(),
    updateReady: waiting,
    set onUpdate(fn) { onReady = fn; notify(); },
  };
})();
