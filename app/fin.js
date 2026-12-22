/* Fonte — records, fin de séance.
   Les fichiers de app/ partagent la même portée et se chargent dans l'ordre d'index.html. */
'use strict';

/* ---------------- Records ---------------- */
/** Record d'un exercice dans une séance, comparé aux meilleures valeurs d'avant. */
function prOf(e, best) {
  const ws = e.sets.filter(isWork); if (!ws.length) return null;
  const bE = Math.max(...ws.map(s => e1rm(s.w, s.r))), bM = Math.max(...ws.map(s => s.w || 0)), v = ws.reduce((x, s) => x + (s.w || 0) * s.r, 0);
  const o = (kind, val) => ({ exId: e.exId, kind, val, name: exById(e.exId).name });
  if (bM > best.max) return o('Charge max', fwu(bM));
  if (bE > best.e1rm) return o('1RM estimé', fwu(bE));
  if (v > best.vol && best.vol > 0) return o('Volume', fmtK(v));
  return null;
}
/** Après une correction : recalcule les records des exercices touchés, à partir de la date donnée. */
function refreshPrs(exIds, from) {
  const ids = new Set(exIds), best = {};
  S.workouts.slice().sort((a, b) => a.start - b.start).forEach(w => {
    const redo = w.start >= from, add = [];
    w.exercises.filter(e => ids.has(e.exId)).forEach(e => {
      const ws = e.sets.filter(isWork); if (!ws.length) return;
      const b = best[e.exId];
      if (b && redo) { const r = prOf(e, b); if (r) add.push(r); }
      const n = best[e.exId] = b || { e1rm: 0, max: 0, vol: 0 };
      n.vol = Math.max(n.vol, ws.reduce((x, s) => x + (s.w || 0) * s.r, 0));
      ws.forEach(s => { n.max = Math.max(n.max, s.w || 0); n.e1rm = Math.max(n.e1rm, e1rm(s.w, s.r)); });
    });
    if (redo) w.prs = (w.prs || []).filter(x => !ids.has(x.exId)).concat(add);
  });
}

/* ---------------- Fin de séance ---------------- */
function finishWorkout() {
  const a = S.active;
  a.exercises.forEach(e => { e.sets = e.sets.filter(s => s.done).map(s => Object.assign({ w: s.w || 0, r: s.r, done: true }, s.t ? { t: s.t } : {})); });
  a.exercises = a.exercises.filter(e => e.sets.length);
  if (!a.exercises.length) {
    confirmSheet('Aucune série validée', 'Coche au moins une série pour enregistrer la séance. Veux-tu l\'abandonner ?', 'Abandonner', () => { S.active = null; save(true); FX.letSleep(); render(true); }, true);
    return;
  }
  a.end = Date.now();
  const prs = a.exercises.map(e => hasHistory(e.exId) ? prOf(e, bestFor(e.exId)) : null).filter(Boolean);
  const prevSame = sorted().find(w => w.name === a.name);
  const w = { id: a.id, name: a.name, start: a.start, end: a.end, note: a.note || '', exercises: a.exercises.map(e => Object.assign({ exId: e.exId, note: e.note || '', sets: e.sets }, e.ss ? { ss: e.ss } : {})), prs };
  const rk0 = rankAt(points(S.workouts));
  S.workouts.push(w); S.active = null; invalidate(); clearInterval(clockLoop); FX.letSleep(); save(true);
  render(true);
  const vol = volume(w);
  const cmp = prevSame && volume(prevSame) > 0 ? (vol - volume(prevSame)) / volume(prevSame) * 100 : null;
  const volTxt = volParts(vol);
  const recap = w.exercises.map(e => {
    const ws = e.sets.filter(isWork); if (!ws.length) return null;
    const best = ws.reduce((x, y) => e1rm(y.w, y.r) > e1rm(x.w, x.r) || (!x.w && y.r > x.r) ? y : x);
    const pw = sorted().find(x => x !== w && x.start < w.start && x.exercises.some(y => y.exId === e.exId && y.sets.some(isWork)));
    let d = null;
    if (pw && best.w) {
      const pb = Math.max(...pw.exercises.find(y => y.exId === e.exId).sets.filter(isWork).map(z => e1rm(z.w, z.r)));
      if (pb > 0) d = (e1rm(best.w, best.r) - pb) / pb * 100;
    }
    return { ex: exById(e.exId), best, d, pr: prs.some(x => x.exId === e.exId) };
  }).filter(Boolean);
  const exRows = recap.map((x, i) => `<div class="fin-ex" style="--d:${.55 + i * .08}s"><i style="background:${mcolor(x.ex)}"></i><b>${esc(x.ex.name)}</b>
    <span class="num">${x.best.w ? esc(fwu(x.best.w)) + ' × ' : ''}${esc(x.best.r)}${x.best.w ? '' : ' rép.'}</span>
    ${x.pr ? '<em class="fx-pr">Record</em>' : x.d != null && Math.abs(x.d) >= 0.5 ? `<em class="${x.d > 0 ? 'up' : 'down'}">${x.d > 0 ? '+' : ''}${fmtN(x.d)} %</em>` : x.d != null ? '<em class="flat">=</em>' : ''}</div>`).join('');
  const sess = muscleSets([w]), rk = rankAt(points(S.workouts));
  const s = openSheet(`
    <div class="celebrate">
      <div class="${prs.length ? 'medal3d' : 'trophy'}">${prs.length ? `<div class="m-face">${ICON.trophy}</div><div class="m-n num">${prs.length}</div>` : ICON.trophy}</div>
      <h3>${prs.length ? `${prs.length} record${prs.length > 1 ? 's' : ''} battu${prs.length > 1 ? 's' : ''} !` : 'Séance terminée !'}</h3>
      <p>${esc(w.name)} · ${durLong(w.end - w.start)}</p>
      ${S.settings.ranks && rk > rk0 ? `<div class="rk-up">${rankSvg(rk)} Nouveau rang : ${RANKS[rk][0]}</div>` : ''}
      <div class="fin-stats"><div><b>${odoSpan(String(doneSets(w)))}</b><span>séries</span></div><div><b>${odoSpan(volTxt[0])} <small>${volTxt[1]}</small></b><span>volume</span></div><div><b>${odoSpan(String(w.exercises.length))}</b><span>exercices</span></div></div>
      ${cmp != null && Math.abs(cmp) >= 0.5 ? `<div class="fin-cmp ${cmp > 0 ? 'up' : 'down'}">${cmp > 0 ? ICON.arrowUp : ICON.arrowDown}<span>${cmp > 0 ? '+' : ''}${fmtN(cmp)} % de volume par rapport à ta dernière séance « ${esc(w.name)} »</span></div>` : ''}
      <div class="fin-grid"><div class="fin-body">${BODY.figure(scaleSets(sess, 1.6), { small: true })}</div>
        <div class="fin-list">${exRows}</div></div>
      ${prs.length ? `<div class="pr-list">${prs.map((p, i) => `<div class="pr-line" style="animation-delay:${.9 + i * .09}s"><span class="ic">🏆</span><b>${esc(p.name)}</b><span>${esc(p.kind)} · ${esc(p.val)}</span></div>`).join('')}</div>` : `<p class="faint" style="margin:6px 0 8px">Chaque séance compte. À la prochaine !</p>`}
    </div>`, { title: '', foot: `<div class="cs-foot"><button class="btn btn-ghost" data-a="fin-share">${ICON.share} Partager</button><button class="btn btn-primary" data-a="close-sheet">Super</button></div>` });
  let file = null;
  const wo = S.workouts.find(x => x.id === w.id);
  makeShareImage({
    eyebrow: cap(DF.format(new Date(w.start))) + ' · ' + durLong(w.end - w.start), title: w.name, color: (S.programs.find(p => p.name === w.name) || {}).color || '#FF6A3D',
    stats: [[volTxt[0], volTxt[1], 'de volume'], [String(doneSets(w)), '', 'séries'], [String(w.exercises.length), '', 'exercices']].concat(cmp != null && cmp >= 0.5 ? [[`${cmp > 0 ? '+' : ''}${fmtN(cmp)} %`, '', 'vs la dernière fois']] : []),
    lines: prs.map(p => `${p.name} · ${p.kind} ${p.val}`), body: scaleSets(sess, 1.6), file: `fonte-${new Date(w.start - new Date(w.start).getTimezoneOffset() * 6e4).toISOString().slice(0, 10)}.png`,
  }).then(f => { file = f; }).catch(() => { });
  s.onAction = a => { if (a === 'fin-share') { shareFile(file, wo ? wo.name : 'Fonte'); return true; } };
  setTimeout(() => $$('#sheets [data-odo]').forEach(el => { el.classList.remove('odo-pending'); FX.odo(el, el.dataset.odo); }), 250);
  haptic('success');
  confetti(prs.length ? 160 : 70);
}

/* ---------------- Confetti ---------------- */
function confetti(n) {
  if (FX.reduced()) return;
  const c = document.createElement('canvas'); c.id = 'confetti'; document.body.appendChild(c);
  const dpr = window.devicePixelRatio || 1; c.width = innerWidth * dpr; c.height = innerHeight * dpr;
  const g = c.getContext('2d'); if (!g) { c.remove(); return; } g.scale(dpr, dpr);
  const cols = ['#FF6A3D', '#FFB23D', '#FF3D6E', '#3DDC97', '#8B7CFF', '#ffffff'];
  const P = [...Array(n)].map(() => ({ x: innerWidth / 2 + (Math.random() - .5) * 80, y: innerHeight * .32, vx: (Math.random() - .5) * 13, vy: -Math.random() * 13 - 4, s: 5 + Math.random() * 6, r: Math.random() * 6, vr: (Math.random() - .5) * .35, c: cols[Math.floor(Math.random() * cols.length)], o: 1 }));
  let f = 0;
  (function step() {
    g.clearRect(0, 0, innerWidth, innerHeight);
    P.forEach(p => { p.vy += .32; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.r += p.vr; if (f > 70) p.o -= .015; g.save(); g.globalAlpha = Math.max(0, p.o); g.translate(p.x, p.y); g.rotate(p.r); g.fillStyle = p.c; g.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); g.restore(); });
    if (++f < 160) requestAnimationFrame(step); else c.remove();
  })();
}
