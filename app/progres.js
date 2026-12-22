/* Fonte — courbes, poids et mensurations.
   Les fichiers de app/ partagent la même portée et se chargent dans l'ordre d'index.html. */
'use strict';

/* ---------------- Progrès ---------------- */
function seriesFor(exId, metric) {
  return S.workouts.slice().sort((a, b) => a.start - b.start).map(w => {
    const e = w.exercises.find(x => x.exId === exId); if (!e) return null;
    const d = e.sets.filter(isWork); if (!d.length) return null;
    const v = metric === 'max' ? Math.max(...d.map(s => s.w)) : metric === 'volume' ? d.reduce((a, s) => a + s.w * s.r, 0) : Math.max(...d.map(s => e1rm(s.w, s.r)));
    return { t: w.start, v };
  }).filter(Boolean);
}
const progSeg = () => `<div class="seg pview" role="tablist" aria-label="Affichage"><button class="${S.ui.progView !== 'body' ? 'on' : ''}" data-a="prog-view" data-v="ex" role="tab">Exercices</button><button class="${S.ui.progView === 'body' ? 'on' : ''}" data-a="prog-view" data-v="body" role="tab">Corps</button></div>`;
const MEAS = [['waist', 'Tour de taille', 'cm'], ['chest', 'Poitrine', 'cm'], ['arm', 'Bras', 'cm'], ['thigh', 'Cuisse', 'cm'], ['fat', 'Masse grasse', '%']];
function viewBody() {
  const B = S.body;
  const head = `<div class="header"><div><div class="eyebrow">Tes chiffres</div><h1>Progrès</h1></div><button class="icon-btn" data-a="body-add" aria-label="Ajouter une mesure">${ICON.plus}</button></div>${progSeg()}`;
  if (!B.length) return head + `<div class="card empty"><div class="big">⚖️</div><h3>Suis ton poids et tes mensurations</h3><p>Une pesée par semaine suffit : même heure, à jeun. Tout reste sur ton téléphone.</p><button class="btn btn-primary" data-a="body-add" style="margin-top:14px">${ICON.plus} Ajouter une mesure</button></div>`;
  const ws = B.filter(b => b.kg != null);
  const last = ws[ws.length - 1];
  const ref = last ? ws.slice().reverse().find(b => b.t <= last.t - 28 * DAY) : null;
  const d30 = last && ref ? last.kg - ref.kg : null;
  const meas = MEAS.map(([k, l, u]) => { const v = B.filter(b => b[k] != null); if (!v.length) return ''; const a = v[0][k], z = v[v.length - 1][k], d = z - a;
    return `<div class="pr-card"><div class="l">${l}</div><div class="v">${fmtN(z)}<small>${u}</small></div><div class="d">${v.length > 1 ? `${d > 0 ? '+' : ''}${fmtN(d)} ${u} depuis le ${DS.format(new Date(v[0].t))}` : DS.format(new Date(v[0].t))}</div></div>`; }).join('');
  const list = B.slice().reverse().slice(0, 30).map(b => `<div class="bd-row"><div><b>${cap(DS.format(new Date(b.t)))}</b><span>${[b.kg != null ? fwu(b.kg) : '', ...MEAS.filter(([k]) => b[k] != null).map(([k, l, u]) => `${l.toLowerCase()} ${fmtN(b[k])} ${u}`)].filter(Boolean).map(esc).join(' · ')}</span></div>
    <button class="icon-btn sm" data-a="body-del" data-id="${esc(b.id)}" aria-label="Supprimer la mesure du ${esc(DS.format(new Date(b.t)))}">${ICON.trash}</button></div>`).join('');
  return head + `
    ${last ? `<div class="card chart-card"><div class="chart-top"><div class="big"><span id="bd-big"></span><small>${uL()}</small></div>
      ${d30 != null && Math.abs(d30) >= 0.05 ? `<div class="delta flat num">${d30 > 0 ? '+' : ''}${fmtN(toU(d30))} ${uL()} sur 4 sem.</div>` : ''}</div>
      <div class="chart-sub">Poids de corps · ${ws.length} pesée${ws.length > 1 ? 's' : ''}</div>
      <div class="chart" id="bd-chart"></div><div class="chart-tip" id="bd-tip"></div></div>` : ''}
    ${meas ? `<div class="section-title"><h2>Mensurations</h2></div><div class="prs stagger">${meas}</div>` : ''}
    <div class="section-title"><h2>Historique</h2><button data-a="body-add">Ajouter</button></div>
    <div class="card bd-list">${list}</div>`;
}
function mountBody() {
  const host = $('#bd-chart'); if (!host) return;
  const pts = S.body.filter(b => b.kg != null).map(b => ({ t: b.t, v: b.kg }));
  FX.odo($('#bd-big'), fw(pts[pts.length - 1].v));
  drawLine(host, $('#bd-tip'), pts, v => fwu(v), v => fmtN(toU(v)), {});
}
function bodySheet() {
  const today = new Date(); const iso = d => new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  const last = S.body.slice().reverse().find(b => b.kg != null);
  const s = openSheet(`
    <div class="field"><label for="bd-date">Date</label><input id="bd-date" type="date" value="${iso(today)}" max="${iso(today)}"></div>
    <div class="field"><label for="bd-kg">Poids (${uL()})</label><input id="bd-kg" class="num" inputmode="decimal" placeholder="${last ? esc(fw(last.kg)) : (isLb() ? '170' : '75')}"></div>
    <div class="field"><label>Mensurations <span class="faint">(facultatif)</span></label>
      <div class="bd-grid">${MEAS.map(([k, l, u]) => `<label class="bd-in"><span>${l}</span><div><input data-m="${k}" class="num" inputmode="decimal" aria-label="${l} en ${u}"><em>${u}</em></div></label>`).join('')}</div></div>`,
    { title: 'Nouvelle mesure', foot: `<button class="btn btn-primary btn-block" data-a="bd-save">Enregistrer</button>` });
  setTimeout(() => $('#bd-kg', s.el).focus(), 350);
  s.onAction = a => {
    if (a !== 'bd-save') return false;
    const dv = $('#bd-date', s.el).value; const dt = dv ? new Date(dv + 'T' + new Date().toTimeString().slice(0, 8)) : new Date();
    const o = { id: uid(), t: Math.min(Date.now(), isFinite(dt) ? dt.getTime() : Date.now()) };
    const kg = num($('#bd-kg', s.el).value); if (kg != null && kg > 0) o.kg = Math.round(fromU(kg) * 10) / 10;
    $$('[data-m]', s.el).forEach(i => { const v = num(i.value); if (v != null && v > 0) o[i.dataset.m] = Math.round(v * 10) / 10; });
    if (Object.keys(o).length <= 2) { toast('Indique au moins une valeur'); haptic('warn'); return true; }
    const clean = Store.sanitize(Object.assign({}, S, { body: S.body.concat([o]) }), defaults).body;
    if (!clean.some(b => b.id === o.id)) { toast('Valeur hors limites'); haptic('warn'); return true; }
    S.body = clean; save(); closeSheet(s); S.ui.tab = 'progression'; S.ui.progView = 'body'; render(); haptic('success'); toast('Mesure enregistrée');
    return true;
  };
}
function viewProgress() {
  if (S.ui.progView === 'body') return viewBody();
  const freq = exFrequency();
  const ids = Object.keys(freq);
  if (!ids.length) return `<div class="header"><div><div class="eyebrow">Tes chiffres</div><h1>Progrès</h1></div></div>${progSeg()}
    <div class="card empty"><div class="big">📈</div><h3>Tes courbes arrivent</h3><p>Termine une ou deux séances et tu verras ici ta progression exercice par exercice.</p></div>`;
  if (!S.ui.progEx || !freq[S.ui.progEx]) S.ui.progEx = ids.slice().sort((a, b) => freq[b] - freq[a])[0];
  const ex = exById(S.ui.progEx);
  const best = bestFor(ex.id);
  const bestSet = (() => { let b = null; S.workouts.forEach(w => w.exercises.forEach(e => { if (e.exId !== ex.id) return; e.sets.filter(isWork).forEach(s => { if (!b || e1rm(s.w, s.r) > e1rm(b.w, b.r)) b = { ...s, t: w.start }; }); })); return b; })();
  const top = ids.slice().sort((a, b) => freq[b] - freq[a]).slice(0, 6);
  const maxF = freq[top[0]];
  const m = S.ui.metric;
  return `<div class="header"><div><div class="eyebrow">Tes chiffres</div><h1>Progrès</h1></div></div>${progSeg()}
    <div class="card picker press" data-a="pick-prog-ex"><div class="tx"><span>Exercice</span><b>${esc(ex.name)}</b></div>${ICON.down}</div>
    <div class="seg-wrap"><div class="seg">
      <button class="${m === 'e1rm' ? 'on' : ''}" data-a="metric" data-m="e1rm">1RM estimé</button>
      <button class="${m === 'max' ? 'on' : ''}" data-a="metric" data-m="max">Charge max</button>
      <button class="${m === 'volume' ? 'on' : ''}" data-a="metric" data-m="volume">Volume</button></div></div>
    <div class="seg range prange" role="tablist" aria-label="Période">${[['1m', '1 mois'], ['3m', '3 mois'], ['1y', '1 an'], ['all', 'Tout']].map(([k, l]) => `<button class="${S.ui.progRange === k ? 'on' : ''}" data-a="prog-range" data-r="${k}" role="tab" aria-selected="${S.ui.progRange === k}">${l}</button>`).join('')}</div>
    <div class="card chart-card"><div id="chart-top"></div><div class="chart" id="chart"></div><div class="chart-tip" id="chart-tip"></div></div>
    <div class="section-title"><h2>Records</h2></div>
    <div class="prs stagger">
      <div class="pr-card"><div class="l">Charge max</div><div class="v">${odoSpan(fw(best.max))}<small>${uL()}</small></div></div>
      <div class="pr-card"><div class="l">1RM estimé</div><div class="v">${odoSpan(fw(best.e1rm))}<small>${uL()}</small></div></div>
      <div class="pr-card"><div class="l">Meilleure série</div><div class="v">${bestSet ? `${fw(bestSet.w)}<small>${uL()}</small> × ${esc(bestSet.r)}` : '—'}</div>${bestSet ? `<div class="d">${DS.format(new Date(bestSet.t))}</div>` : ''}</div>
      <div class="pr-card"><div class="l">Volume max</div><div class="v">${volParts(best.vol)[0]}<small>${volParts(best.vol)[1]}</small></div><div class="d">en une séance</div></div>
    </div>
    <div class="section-title"><h2>Tes exercices phares</h2></div>
    <div class="card top-ex">${top.map((id, i) => `<div class="bar-row press" data-a="set-prog-ex" data-id="${esc(id)}"><span class="n">${esc(exById(id).name)}</span><span class="b"><i style="width:${freq[id] / maxF * 100}%;animation-delay:${i * 70}ms"></i></span><span class="c num">${freq[id]}</span></div>`).join('')}</div>`;
}
function mountChart() {
  const host = $('#chart'); if (!host) return;
  const m = S.ui.metric;
  const span = { '1m': 31, '3m': 92, '1y': 366 }[S.ui.progRange];
  const allPts = seriesFor(S.ui.progEx, m);
  const pts = span ? allPts.filter(p => p.t >= Date.now() - span * DAY) : allPts;
  const fmtV = v => m === 'volume' ? fmtK(v) : fwu(v);
  const lastV = pts.length ? pts[pts.length - 1].v : 0;
  const firstV = pts.length ? pts[0].v : 0;
  const delta = firstV ? (lastV - firstV) / firstV * 100 : 0;
  const dcls = Math.abs(delta) < 0.5 ? 'flat' : delta > 0 ? 'up' : 'down';
  const big = m === 'volume' ? volParts(lastV) : [fw(lastV), uL()];
  $('#chart-top').innerHTML = `<div class="chart-top"><div class="big"><span id="ct-big"></span><small>${big[1]}</small></div>
    ${pts.length > 1 ? `<div class="delta ${dcls} num">${delta > 0 ? '+' : ''}${fmtN(delta)} %</div>` : ''}</div>
    <div class="chart-sub">${pts.length > 1 ? `Depuis le ${DS.format(new Date(pts[0].t))} · ${pts.length} séances` : pts.length ? 'Une séance sur la période' : 'Aucune séance sur la période'}</div>`;
  FX.odo($('#ct-big'), big[0]);
  const yl = v => m === 'volume' ? axisVol(v) : Math.round(toU(v));
  drawLine(host, $('#chart-tip'), pts, fmtV, yl, { rec: 'Record' });
}
/** Courbe lissée avec aire, tendance, record éventuel et lecture au doigt. */
function drawLine(host, tip, pts, fmtV, yl, opts = {}) {
  const W = Math.max(260, host.clientWidth), H = 200, pl = 34, pr = 12, pt = 16, pb = 24;
  if (!pts.length) { host.innerHTML = ''; return; }
  let lo = Math.min(...pts.map(p => p.v)), hi = Math.max(...pts.map(p => p.v));
  if (hi === lo) { hi += hi * .1 || 1; lo -= lo * .1 || 1; }
  const pad = (hi - lo) * .15; lo = Math.max(0, lo - pad); hi += pad;
  const t0 = pts[0].t, t1 = pts[pts.length - 1].t;
  const X = i => pts.length === 1 ? (pl + W - pr) / 2 : pl + (W - pl - pr) * (t1 === t0 ? i / (pts.length - 1) : (pts[i].t - t0) / (t1 - t0));
  const Y = v => pt + (H - pt - pb) * (1 - (v - lo) / (hi - lo));
  const P = pts.map((p, i) => [X(i), Y(p.v)]);
  let d = `M${P[0][0]},${P[0][1]}`;
  for (let i = 0; i < P.length - 1; i++) {
    const p0 = P[i - 1] || P[i], p1 = P[i], p2 = P[i + 1], p3 = P[i + 2] || p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6], c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${c1[0]},${c1[1]} ${c2[0]},${c2[1]} ${p2[0]},${p2[1]}`;
  }
  const area = `${d} L${P[P.length - 1][0]},${H - pb} L${P[0][0]},${H - pb} Z`;
  const ticks = [0, .5, 1].map(f => lo + (hi - lo) * f);
  const dots = P.length <= 40;
  // tendance (régression linéaire) et record de la période
  let trend = '';
  if (pts.length >= 3) {
    const n = pts.length, xs = P.map(p => p[0]), vs = pts.map(p => p.v);
    const mx = xs.reduce((a, b) => a + b, 0) / n, mv = vs.reduce((a, b) => a + b, 0) / n;
    const sl = xs.reduce((a, x, k) => a + (x - mx) * (vs[k] - mv), 0) / (xs.reduce((a, x) => a + (x - mx) ** 2, 0) || 1);
    const ty = x => Y(mv + sl * (x - mx));
    trend = `<path class="trend" d="M${xs[0]},${ty(xs[0])} L${xs[n - 1]},${ty(xs[n - 1])}"/>`;
  }
  const rk = pts.reduce((b, p, k) => p.v > pts[b].v ? k : b, 0);
  host.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Courbe de progression">
    <defs>
      <linearGradient id="linegrad" x1="0" x2="1"><stop offset="0" stop-color="#FFB23D"/><stop offset="1" stop-color="#FF3D6E"/></linearGradient>
      <linearGradient id="areagrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FF6A3D" stop-opacity=".22"/><stop offset="1" stop-color="#FF6A3D" stop-opacity="0"/></linearGradient>
    </defs>
    <g class="grid">${ticks.map(v => `<line x1="${pl}" x2="${W - pr}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${pl - 6}" y="${Y(v) + 3}" text-anchor="end">${yl(v)}</text>`).join('')}
      <text x="${pl}" y="${H - 6}">${DS.format(new Date(t0))}</text>${pts.length > 1 ? `<text x="${W - pr}" y="${H - 6}" text-anchor="end">${DS.format(new Date(t1))}</text>` : ''}</g>
    ${pts.length > 1 ? `<path class="area" d="${area}"/>${trend}<path class="ln anim" d="${d}"/>` : ''}
    ${pts.length > 1 && opts.rec ? `<g class="rec" style="animation-delay:1.1s"><circle cx="${P[rk][0]}" cy="${P[rk][1]}" r="9"/><text x="${Math.min(W - pr - 22, Math.max(pl + 22, P[rk][0]))}" y="${Math.max(11, P[rk][1] - 14)}" text-anchor="middle">${opts.rec}</text></g>` : ''}
    ${P.map((p, i) => (dots || i === P.length - 1) ? `<circle class="pt ${i === P.length - 1 ? 'last' : ''}" cx="${p[0]}" cy="${p[1]}" r="${i === P.length - 1 ? 5.5 : 4}" style="animation-delay:${.35 + i / P.length * .8}s"/>` : '').join('')}
    <line class="cursor" id="cursor" x1="0" x2="0" y1="${pt}" y2="${H - pb}" style="display:none"/>
    <circle class="cur-dot" id="cur-dot" r="6" cx="0" cy="0" style="display:none"/>
  </svg>`;
  const ln = host.querySelector('.ln');
  if (ln) { const L = ln.getTotalLength(); ln.style.strokeDasharray = L; ln.style.setProperty('--len', L); }
  const cur = host.querySelector('.cursor'), cd = host.querySelector('.cur-dot');
  tip.innerHTML = '<span class="faint">Glisse sur la courbe pour voir le détail</span>';
  const svg = host.querySelector('svg');
  let lastK = -1;
  const scrub = ev => {
    const t = ev.touches ? ev.touches[0] : ev;
    const r = svg.getBoundingClientRect();
    const x = (t.clientX - r.left) * (W / r.width);
    let k = 0, bd = Infinity; P.forEach((p, i) => { const dd = Math.abs(p[0] - x); if (dd < bd) { bd = dd; k = i; } });
    if (k === lastK) return; lastK = k; if (ev.touches) haptic('light');
    cur.style.display = ''; cur.setAttribute('x1', P[k][0]); cur.setAttribute('x2', P[k][0]);
    cd.style.display = ''; cd.setAttribute('cx', P[k][0]); cd.setAttribute('cy', P[k][1]);
    tip.innerHTML = `<b class="num">${fmtV(pts[k].v)}</b> · ${cap(DF.format(new Date(pts[k].t)))}${opts.extra ? opts.extra(pts[k]) : ''}`;
  };
  svg.addEventListener('touchstart', scrub, { passive: true });
  svg.addEventListener('touchmove', scrub, { passive: true });
  svg.addEventListener('mousemove', scrub);
}
