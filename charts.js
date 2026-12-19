/* Fonte — graphes du tableau de bord, en SVG fait main (aucune bibliothèque).
   Règles : barres ≤ 24 px arrondies en haut et carrées à la base, lignes de 2 px,
   grille fine et discrète, ligne de référence en pointillés avec son nom et sa valeur,
   info-bulle au toucher. Les textes restent dans les couleurs de texte. */
window.FonteCharts = (function () {
  'use strict';
  const RING = ['#EE5A2A', '#24B3A8', '#A07CFF']; // palette validée sur la carte sombre (#15151E)
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // rectangle arrondi en haut uniquement (base carrée)
  function topRounded(x, y, w, h, r) {
    r = Math.min(r, w / 2, h);
    if (h <= 0) return '';
    return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
  }
  function niceMax(v) {
    if (v <= 0) return 1;
    const p = Math.pow(10, Math.floor(Math.log10(v)));
    const n = v / p;
    return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
  }

  /**
   * Colonnes avec ligne de moyenne et info-bulle au toucher.
   * data : [{ label, tip, v }] ; opts : { fmt(v), axis(v), refLabel, height, current }
   */
  function columns(host, tipEl, data, opts = {}) {
    if (!host) return;
    const W = Math.max(280, host.clientWidth || 320), H = opts.height || 190;
    const pl = 36, pr = 8, pt = 14, pb = 24;
    const n = data.length;
    const max = niceMax(Math.max(...data.map(d => d.v), 0) * 1.08);
    const band = (W - pl - pr) / Math.max(1, n);
    const bw = Math.max(4, Math.min(24, band * 0.62));
    const Y = v => pt + (H - pt - pb) * (1 - v / max);
    const nz = data.filter(d => d.v > 0);
    const avg = nz.length ? nz.reduce((a, d) => a + d.v, 0) / nz.length : 0;
    const ticks = [0, max / 2, max];
    const every = Math.ceil(n / 6);
    const bars = data.map((d, i) => {
      const x = pl + band * i + (band - bw) / 2;
      const h = (H - pt - pb) - (Y(d.v) - pt);
      const cur = opts.current != null && i === opts.current;
      return `<path class="col ${cur ? 'cur' : ''}" data-i="${i}" d="${topRounded(x, Y(d.v), bw, h, 4)}" style="animation-delay:${80 + i * 35}ms"/>`;
    }).join('');
    const labels = data.map((d, i) => (n - 1 - i) % every === 0 ? `<text x="${pl + band * i + band / 2}" y="${H - 7}" text-anchor="middle">${esc(d.label)}</text>` : '').join('');
    host.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(opts.aria || 'Graphique')}">
      <g class="grid">${ticks.map(v => `<line x1="${pl}" x2="${W - pr}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${pl - 6}" y="${Y(v) + 3.5}" text-anchor="end">${esc(opts.axis ? opts.axis(v) : Math.round(v))}</text>`).join('')}</g>
      <g class="cols">${bars}</g>
      ${avg > 0 ? `<g class="ref"><line x1="${pl}" x2="${W - pr}" y1="${Y(avg)}" y2="${Y(avg)}"/><text x="${W - pr}" y="${Y(avg) - 6}" text-anchor="end">${esc(opts.refLabel || 'Moyenne')} ${esc(opts.fmt ? opts.fmt(avg) : Math.round(avg))}</text></g>` : ''}
      <g class="xl">${labels}</g>
      <rect class="hit" x="${pl}" y="0" width="${W - pl - pr}" height="${H}" fill="transparent"/>
    </svg>`;
    const svg = host.querySelector('svg');
    const cols = Array.from(svg.querySelectorAll('.col'));
    const idle = opts.idle || '';
    if (tipEl) tipEl.innerHTML = idle;
    let last = -1;
    const pick = ev => {
      const t = ev.touches ? ev.touches[0] : ev;
      const r = svg.getBoundingClientRect();
      const x = (t.clientX - r.left) * (W / r.width);
      const i = Math.max(0, Math.min(n - 1, Math.floor((x - pl) / band)));
      if (i === last) return; last = i;
      cols.forEach((c, k) => c.classList.toggle('dim', k !== i));
      if (tipEl) tipEl.innerHTML = `<b>${esc(opts.fmt ? opts.fmt(data[i].v) : data[i].v)}</b> · ${esc(data[i].tip || data[i].label)}`;
      if (opts.onPick) opts.onPick(i);
    };
    const leave = () => { last = -1; cols.forEach(c => c.classList.remove('dim')); if (tipEl) tipEl.innerHTML = idle; };
    svg.addEventListener('touchstart', pick, { passive: true });
    svg.addEventListener('touchmove', pick, { passive: true });
    svg.addEventListener('touchend', () => setTimeout(leave, 1600));
    svg.addEventListener('mousemove', pick);
    svg.addEventListener('mouseleave', leave);
  }

  /** Petite courbe de tendance : ligne discrète, dernier point mis en valeur. */
  function spark(values, opts = {}) {
    const W = opts.w || 92, H = opts.h || 30, p = 4;
    const v = values.length ? values : [0];
    const lo = Math.min(...v), hi = Math.max(...v);
    const X = i => v.length === 1 ? W - p : p + (W - 2 * p) * i / (v.length - 1);
    const Y = x => hi === lo ? H / 2 : p + (H - 2 * p) * (1 - (x - lo) / (hi - lo));
    const pts = v.map((x, i) => `${X(i).toFixed(1)},${Y(x).toFixed(1)}`);
    const lx = X(v.length - 1), ly = Y(v[v.length - 1]);
    return `<svg class="spark" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true">
      <polyline class="sp-ln" points="${pts.join(' ')}" pathLength="100"/>
      <circle class="sp-end" cx="${lx}" cy="${ly}" r="4"/></svg>`;
  }

  /** Anneaux concentriques. rings : [{ p (0..1+), label }]. Les couleurs suivent l'ordre fixe. */
  function rings(list, size = 132) {
    const c = size / 2, sw = 12, gap = 4;
    return `<svg class="rings" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" aria-hidden="true">${list.map((r, i) => {
      const rad = c - sw / 2 - i * (sw + gap);
      const L = 2 * Math.PI * rad;
      const p = Math.max(0, Math.min(1, r.p));
      return `<circle class="rg-bg" cx="${c}" cy="${c}" r="${rad}" stroke="${RING[i]}" stroke-width="${sw}"/>
        <circle class="rg-fg" cx="${c}" cy="${c}" r="${rad}" stroke="${RING[i]}" stroke-width="${sw}" stroke-dasharray="${L}" stroke-dashoffset="${L}" data-off="${L * (1 - p)}" style="transition-delay:${150 + i * 140}ms"/>
        ${r.p > 1 ? `<circle class="rg-over" cx="${c}" cy="${c}" r="${rad}" stroke="${RING[i]}" stroke-width="${sw}" stroke-dasharray="${L}" stroke-dashoffset="${L}" data-off="${L * (1 - Math.min(1, r.p - 1))}" style="transition-delay:${900 + i * 140}ms"/>` : ''}`;
    }).join('')}</svg>`;
  }
  function playRings(root) {
    root.querySelectorAll('.rg-fg, .rg-over').forEach(c => { c.style.strokeDashoffset = c.dataset.off; });
  }

  return { columns, spark, rings, playRings, RING, niceMax };
})();
