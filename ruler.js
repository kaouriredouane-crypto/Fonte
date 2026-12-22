/* Fonte — règle graduée : on la fait glisser, on touche − / +, ou on tape le nombre.
   La valeur peut tomber entre deux crans (71 kg sur un pas de 2,5) : seul un geste de l'utilisateur l'arrondit. */
window.FonteRuler = (function () {
  'use strict';
  const fmt = v => (Math.round(v * 100) / 100).toLocaleString('fr-FR', { maximumFractionDigits: 2 });
  const parse = t => { const n = parseFloat(String(t).replace(/\s/g, '').replace(',', '.')); return isFinite(n) ? n : null; };

  /** o : { label, unit, value, min, max, limit, step, gap, integer, onChange(v), onTick() } */
  function create(host, o) {
    let { value, max } = o; const { min, step, gap } = o;
    const pos = v => (v - min) / step * gap;
    const major = [4, 5, 8, 10].find(k => Number.isInteger(k * step / 5) && k * step >= 5) || 5;
    host.classList.add('rg');
    host.innerHTML = `
      <div class="rg-top"><button type="button" class="rg-b" data-d="-1" aria-label="${o.label} : moins">−</button>
        <label class="rg-v"><span>${o.label}</span><b><input class="rg-in num" inputmode="${o.integer ? 'numeric' : 'decimal'}" enterkeyhint="done" aria-label="${o.label}${o.unit ? ' en ' + o.unit : ''}">${o.unit ? `<em>${o.unit}</em>` : ''}</b></label>
        <button type="button" class="rg-b" data-d="1" aria-label="${o.label} : plus">+</button></div>
      <div class="rg-win"><div class="rg-track" role="slider" tabindex="0" aria-label="Règle : ${o.label}"><div class="rg-pad"><div class="rg-ticks"></div></div></div><i class="rg-mark" aria-hidden="true"></i></div>`;
    const track = host.querySelector('.rg-track'), ticks = host.querySelector('.rg-ticks'), input = host.querySelector('.rg-in');

    function build() {
      const n = Math.round((max - min) / step); let h = '';
      for (let k = 0; k <= n; k++) {
        const v = min + k * step, r = v / (major * step), big = Math.abs(r - Math.round(r)) < 1e-6;
        if (big) h += `<i style="left:${k * gap}px"><u>${fmt(v)}</u></i>`;
      }
      ticks.style.width = n * gap + 'px'; ticks.style.setProperty('--gap', gap + 'px'); ticks.innerHTML = h;
      track.setAttribute('aria-valuemin', min); track.setAttribute('aria-valuemax', max);
    }
    function show(skipInput) {
      if (!skipInput) { input.value = fmt(value); input.style.width = Math.max(2, input.value.length) + 'ch'; }
      track.setAttribute('aria-valuenow', Math.round(value * 100) / 100);
      track.setAttribute('aria-valuetext', fmt(value) + (o.unit ? ' ' + o.unit : ''));
    }
    // défilement : « user » n'est vrai que pendant un geste (élan compris), pour ignorer nos propres déplacements
    let user = false, down = false, idle = null;
    const align = smooth => track.scrollTo({ left: pos(value), behavior: smooth && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'instant' });
    function set(v, how = {}) {
      v = Math.min(o.limit, Math.max(min, o.integer ? Math.round(v) : Math.round(v * 100) / 100));
      if (v > max) { max = Math.min(o.limit, Math.ceil(v * 1.25 / step) * step); if (max < v) max = v; build(); }
      const moved = v !== value; value = v; show(how.typing);
      if (!how.scroll) { user = false; align(how.smooth); }
      if (moved && !how.silent) { o.onChange(v); if (!how.typing && o.onTick) o.onTick(); }
    }
    const settle = () => { clearTimeout(idle); idle = setTimeout(() => { if (!down && user) { user = false; align(true); } }, 140); };
    const grab = () => { user = true; down = true; if (document.activeElement === input) input.blur(); };
    const drop = () => { down = false; settle(); };
    track.addEventListener('touchstart', grab, { passive: true }); track.addEventListener('touchend', drop); track.addEventListener('touchcancel', drop);
    track.addEventListener('wheel', () => { user = true; }, { passive: true });
    track.addEventListener('scroll', () => {
      if (!user) return;
      const k = Math.round(track.scrollLeft / gap), v = min + k * step;
      if (Math.abs(v - value) > 1e-6 && Math.abs(track.scrollLeft - pos(value)) > gap / 2) set(v, { scroll: true });
      settle();
    }, { passive: true });
    // souris : pas de défilement natif au glisser
    track.addEventListener('pointerdown', e => {
      if (e.pointerType !== 'mouse') return;
      const x = e.clientX, l = track.scrollLeft; grab(); track.setPointerCapture(e.pointerId);
      const mv = m => { track.scrollLeft = l - (m.clientX - x); };
      track.addEventListener('pointermove', mv);
      track.addEventListener('pointerup', () => { track.removeEventListener('pointermove', mv); drop(); }, { once: true });
    });
    const next = d => { const k = (value - min) / step; set(min + (d > 0 ? Math.floor(k + 1e-6) + 1 : Math.ceil(k - 1e-6) - 1) * step, { smooth: true }); };
    track.addEventListener('keydown', e => {
      const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (!d) return;
      e.preventDefault(); next(d);
    });
    // − / + : un appui = un cran, appui long = défilement
    host.querySelectorAll('.rg-b').forEach(b => {
      const d = +b.dataset.d; let t = null, held = false;
      const stop = () => { clearTimeout(t); t = null; };
      b.addEventListener('pointerdown', () => { held = false; const go = () => { if (!b.isConnected) return; held = true; next(d); t = setTimeout(go, 90); }; stop(); t = setTimeout(go, 420); });
      ['pointerup', 'pointerleave', 'pointercancel'].forEach(k => b.addEventListener(k, stop));
      b.addEventListener('click', () => { if (held) { held = false; return; } next(d); });
      b.addEventListener('contextmenu', e => e.preventDefault());
    });
    const typed = () => { const v = parse(input.value); if (v != null) set(v, { typing: true }); };
    input.addEventListener('input', () => { input.style.width = Math.max(2, input.value.length) + 'ch'; typed(); });
    input.addEventListener('focus', () => setTimeout(() => input.select(), 0));
    input.addEventListener('blur', () => show());
    input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); input.blur(); } });

    if (value > max) max = Math.ceil(value * 1.25 / step) * step;
    build(); show(); align();
    return { get: () => value, set: v => set(v, { silent: true, smooth: true }), align };
  }
  return { create, fmt };
})();
