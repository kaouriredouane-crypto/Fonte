/* Fonte — feuilles glissantes.
   Les fichiers de app/ partagent la même portée et se chargent dans l'ordre d'index.html. */
'use strict';

/* ---------------- Feuilles (glisser pour fermer, avec ressort) ---------------- */
const stack = [];
function openSheet(html, o = {}) {
  const wrap = document.createElement('div');
  const hid = 'sh-' + uid();
  wrap.innerHTML = `<div class="scrim" data-a="close-sheet"></div>
    <div class="sheet ${o.full ? 'full' : ''}" role="dialog" aria-modal="true" ${o.title ? `aria-labelledby="${hid}"` : 'aria-label="Fenêtre"'} tabindex="-1"><div class="grab" aria-hidden="true"></div>
      ${o.title !== '' ? `<div class="sheet-head"><h3 id="${hid}">${o.title || ''}</h3>${o.right || '<button class="x" data-a="close-sheet">Fermer</button>'}</div>` : ''}
      <div class="sheet-body">${html}</div>${o.foot ? `<div class="sheet-foot">${o.foot}</div>` : ''}</div>`;
  if (!stack.length) {
    const v = $('#view');
    v.style.transformOrigin = `50% ${window.scrollY + innerHeight * 0.45}px`;
    document.body.classList.add('sheet-open');
  }
  $('#sheets').appendChild(wrap);
  const s = { el: wrap, onAction: null, onClose: o.onClose, opener: document.activeElement };
  stack.push(s);
  enableSwipe(s);
  document.body.style.overflow = 'hidden';
  const sh = $('.sheet', wrap); setTimeout(() => { if (stack[stack.length - 1] === s && !sh.contains(document.activeElement)) sh.focus({ preventScroll: true }); }, 60);
  return s;
}
function closeSheet(target) {
  const k = target ? stack.indexOf(target) : stack.length - 1;
  if (k < 0) return;
  const s = stack.splice(k, 1)[0]; Ecran.release(s.el);
  const sh = $('.sheet', s.el), sc = $('.scrim', s.el);
  sh.classList.add('out'); sc.classList.add('out');
  setTimeout(() => s.el.remove(), 320);
  if (!stack.length) { document.body.style.overflow = ''; document.body.classList.remove('sheet-open'); }
  if (s.opener && s.opener.focus && document.contains(s.opener) && !stack.length) try { s.opener.focus({ preventScroll: true }); } catch (e) { }
  if (s.onClose) s.onClose();
}
function enableSwipe(s) {
  const sh = $('.sheet', s.el), sc = $('.scrim', s.el), body = $('.sheet-body', sh);
  let g = null;
  sh.addEventListener('touchstart', e => {
    const t = e.touches[0];
    const onBody = body.contains(e.target);
    if (onBody && body.scrollTop > 0) { g = null; return; }
    if (e.target.closest('input, textarea, .chips, .seg')) { g = null; return; }
    g = { y0: t.clientY, x0: t.clientX, y: t.clientY, t: performance.now(), v: 0, dy: 0, onBody, mode: null };
  }, { passive: true });
  sh.addEventListener('touchmove', e => {
    if (!g) return;
    const t = e.touches[0]; const dy = t.clientY - g.y0, dx = t.clientX - g.x0;
    if (!g.mode) {
      if (Math.abs(dy) < 6 && Math.abs(dx) < 6) return;
      if (Math.abs(dx) > Math.abs(dy) || (g.onBody && dy < 0)) { g = null; return; }
      g.mode = 'y'; sh.style.transition = 'none'; sh.style.animation = 'none';
    }
    e.preventDefault();
    const now = performance.now();
    g.v = (t.clientY - g.y) / Math.max(1, now - g.t); g.y = t.clientY; g.t = now;
    g.dy = dy;
    const y = dy > 0 ? dy : -Math.pow(-dy, 0.7); // élastique vers le haut
    sh.style.transform = `translateY(${y}px)`;
    sc.style.opacity = String(Math.max(0, 1 - Math.max(0, dy) / (sh.offsetHeight || 600)));
  }, { passive: false });
  const end = () => {
    if (!g || !g.mode) { g = null; return; }
    const { dy, v } = g; g = null;
    if (dy > 120 || (v > 0.55 && dy > 30)) { closeSheet(s); haptic('light'); }
    else {
      sh.style.transition = 'transform .55s var(--spring)'; sh.style.transform = '';
      sc.style.transition = 'opacity .3s'; sc.style.opacity = '';
    }
  };
  sh.addEventListener('touchend', end); sh.addEventListener('touchcancel', end);
}
function confirmSheet(title, text, label, fn, danger) {
  const s = openSheet(`<p class="muted" style="margin:0 0 6px;line-height:1.45">${esc(text)}</p>`,
    { title: esc(title), foot: `<div style="display:grid;gap:8px"><button class="btn ${danger ? 'btn-danger' : 'btn-primary'} btn-block" data-a="cf-ok">${esc(label)}</button><button class="btn btn-ghost btn-block" data-a="close-sheet">Annuler</button></div>` });
  s.onAction = a => { if (a === 'cf-ok') { closeSheet(s); fn(); return true; } };
}
