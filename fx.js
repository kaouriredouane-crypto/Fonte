/* Fonte — sensations : retour haptique, écran allumé, compteurs animés, apparition au défilement. */
window.FonteFX = (function () {
  'use strict';
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  /* ---------- Retour haptique ----------
     Safari iOS n'a pas navigator.vibrate. Depuis iOS 18, basculer un interrupteur natif
     (<input type="checkbox" switch>) produit un petit retour haptique : on en garde un
     invisible et on le bascule pendant le geste de l'utilisateur. */
  let hapticsOn = true, hl = null;
  function hapticEl() {
    if (hl) return hl;
    hl = document.createElement('label');
    hl.setAttribute('aria-hidden', 'true');
    hl.style.cssText = 'position:fixed;left:-100px;top:0;width:1px;height:1px;opacity:0;pointer-events:none;overflow:hidden';
    const i = document.createElement('input'); i.type = 'checkbox'; i.setAttribute('switch', ''); i.tabIndex = -1;
    hl.appendChild(i); document.body.appendChild(hl);
    return hl;
  }
  const PATTERNS = { light: 8, medium: 16, success: [16, 50, 22], warn: [30, 60, 30], heavy: 28 };
  function haptic(kind = 'light') {
    if (!hapticsOn) return;
    if (navigator.vibrate) { try { navigator.vibrate(PATTERNS[kind] || 8); } catch (e) { } return; }
    if (!isIOS) return;
    // WebKit donne la main à l'interrupteur basculé : on la rend aussitôt, sinon le texte tapé se perd
    const l = hapticEl(), tap = () => { const a = document.activeElement; l.click(); if (document.activeElement !== a) { if (a && a !== document.body) a.focus({ preventScroll: true }); else l.firstChild.blur(); } };
    tap();
    if (kind === 'success' || kind === 'warn') setTimeout(() => { if (!/INPUT|TEXTAREA/.test((document.activeElement || {}).tagName)) tap(); }, 70);
  }

  /* ---------- Écran allumé pendant la séance ---------- */
  let lock = null, want = false;
  async function keepAwake() {
    want = true;
    if (!('wakeLock' in navigator) || document.hidden || lock) return;
    try { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } catch (e) { lock = null; }
  }
  function letSleep() { want = false; if (lock) { lock.release().catch(() => { }); lock = null; } }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && want) keepAwake(); });

  /* ---------- Compteur à rouleaux ----------
     Chaque chiffre est une colonne 0-9 qui glisse jusqu'à sa valeur. */
  const DIG = '<span class="odo-s" aria-hidden="true">' + [...'0123456789'].map(d => `<span>${d}</span>`).join('') + '</span>';
  function odo(el, text, opts = {}) {
    if (!el) return;
    text = String(text);
    el.setAttribute('aria-label', text);
    if (reduced()) { el.textContent = text; el._odo = null; return; }
    const chars = [...text];
    const shape = chars.map(c => /\d/.test(c) ? 'd' : c).join('');
    let cols = el._odo;
    const fresh = !cols || el._shape !== shape;
    if (fresh) {
      el.innerHTML = chars.map(c => /\d/.test(c) ? `<span class="odo-d"><span class="odo-g" aria-hidden="true">0</span>${DIG}</span>` : `<span class="odo-c" aria-hidden="true">${c === ' ' ? '&nbsp;' : c.replace(/[<>&]/g, '')}</span>`).join('');
      el.classList.add('odo');
      cols = el._odo = Array.from(el.querySelectorAll('.odo-s'));
      el._shape = shape;
      if (opts.from !== 'same') cols.forEach(c => { c.style.transition = 'none'; c.style.transform = 'translateY(0)'; });
      void el.offsetWidth;
    }
    let k = 0;
    const n = cols.length;
    chars.forEach(c => {
      if (!/\d/.test(c)) return;
      const col = cols[k];
      const delay = fresh ? (opts.stagger != null ? opts.stagger : 45) * (n - 1 - k) : 0;
      col.style.transition = `transform ${opts.dur || (fresh ? 1.1 : .45)}s cubic-bezier(.2,.9,.25,1.04) ${delay}ms`;
      col.style.transform = `translateY(${-Number(c) * 10}%)`;
      k++;
    });
  }

  /* ---------- Apparition au défilement ---------- */
  let io = null; const cbs = new WeakMap();
  function onVisible(el, fn) {
    if (!el) return;
    if (!('IntersectionObserver' in window)) { fn(el); return; }
    if (!io) io = new IntersectionObserver(entries => entries.forEach(en => {
      if (!en.isIntersecting) return;
      io.unobserve(en.target); const fs = cbs.get(en.target) || []; cbs.delete(en.target); fs.forEach(f => f(en.target));
    }), { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });
    const list = cbs.get(el); if (list) list.push(fn); else cbs.set(el, [fn]);
    io.observe(el);
  }

  return {
    haptic, setHaptics: v => { hapticsOn = !!v; },
    keepAwake, letSleep, wakeSupported: 'wakeLock' in navigator,
    odo, onVisible, reduced,
  };
})();
