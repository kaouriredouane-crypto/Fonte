/* Fonte — séance en cours, repos, coach, disques.
   Les fichiers de app/ partagent la même portée et se chargent dans l'ordre d'index.html. */
'use strict';

/* ---------------- Séance en cours ---------------- */
function newWorkout(name, items, color) {
  S.active = { id: uid(), name, start: Date.now(), note: '', color: color || null, exercises: items.map(it => Object.assign(makeEx(it.exId, it.sets), it.ss ? { ss: it.ss } : {})), rest: null };
  S.ui.tab = 'seance'; save(true); render(true); window.scrollTo(0, 0); startClock(); awake();
  haptic('medium');
}
function awake() { if (S.active && S.settings.wakeLock) FX.keepAwake(); else FX.letSleep(); }
function makeEx(exId, n) {
  const prev = lastSetsFor(exId);
  const count = n || Math.max(prev.length, 3);
  return { uid: uid(), exId, note: '', collapsed: false, sets: [...Array(count)].map(() => ({ w: null, r: null, done: false })) };
}
// rang d'une série parmi les séries de travail (l'échauffement est compté à part)
const workIndex = (e, i) => e.sets.slice(0, i).filter(s => s.t !== 'w').length;
function placeholderFor(ex, i) {
  const s0 = ex.sets[i];
  if (s0 && s0.t === 'w') return { w: s0.w, r: s0.r };
  const k = workIndex(ex, i);
  const c = coachFor(ex.exId);
  if (c) return { w: c.w, r: c.reps[k] != null ? c.reps[k] : c.reps[c.reps.length - 1] };
  const prev = lastSetsFor(ex.exId);
  const p = prev[k] || prev[prev.length - 1];
  if (p) return { w: p.w, r: p.r };
  for (let k = i - 1; k >= 0; k--) { const s = ex.sets[k]; if (s.w != null || s.r != null) return { w: s.w, r: s.r }; }
  return { w: null, r: null };
}
function viewActive() {
  const a = S.active, focus = S.ui.sessView === 'focus';
  const exs = focus ? '' : a.exercises.map(e => exCard(e)).join('');
  return `
    <div class="wo-head">
      <div class="t"><input class="name" data-f="wo-name" value="${esc(a.name)}" aria-label="Nom de la séance" maxlength="80">
        <div class="clock num"><i></i><span id="clock">${dur(Date.now() - a.start)}</span></div></div>
      <button class="icon-btn cam" data-a="photo" aria-label="Ajouter par photo">${ICON.camera}</button>
      <button class="icon-btn" data-a="wo-menu" aria-label="Options de la séance">${ICON.dots.replace('<svg', '<svg style="fill:#F4F4F7;stroke:none"')}</button>
      <button class="finish" data-a="finish">Terminer</button>
    </div>
    <div class="wo-bar"><div class="wo-summary" id="wo-sum">${summaryHtml()}</div>
      <button class="view-tg" data-a="sess-view">${focus ? ICON.table + ' Liste' : ICON.focus + ' Un par un'}</button></div>
    ${focus ? '' : '<p class="swipe-hint">Glisse une série vers la droite pour la valider, vers la gauche pour la supprimer.</p>'}
    <div id="${focus && a.exercises.length ? 'focus' : 'ex-wrap'}">${exs || (focus && a.exercises.length) ? (focus ? focusHtml() : exs) : `<div class="card empty"><div class="big">🏋️</div><h3>Séance vide</h3><p>Ajoute ton premier exercice pour commencer.</p></div>`}</div>
    <div class="wo-actions">
      <div class="two"><button class="btn btn-ghost" data-a="add-ex">${ICON.plus} Exercice</button><button class="btn btn-ghost" data-a="photo">${ICON.camera} Par photo</button></div>
      <button class="btn btn-danger btn-block" data-a="cancel-wo">Abandonner la séance</button>
    </div>`;
}
function summaryHtml() {
  const a = S.active; if (!a) return '';
  return `<span><b class="num" id="sum-s">${doneSets(a)}</b>séries</span><span><b id="sum-v">${Math.round(toU(volume(a))).toLocaleString('fr-FR')}</b>${uL()}</span><span><b id="sum-e">${a.exercises.length}</b>exercices</span>`;
}
function updSummary() {
  const a = S.active; if (!a || !$('#wo-sum')) return;
  FX.odo($('#sum-s'), String(doneSets(a)), { from: 'same' });
  FX.odo($('#sum-v'), Math.round(toU(volume(a))).toLocaleString('fr-FR'), { from: 'same' });
  FX.odo($('#sum-e'), String(a.exercises.length), { from: 'same' });
}
const isComplete = e => e.sets.length > 0 && e.sets.every(s => s.done);
function exSummary(e) {
  const d = e.sets.filter(isWork);
  const v = d.reduce((a, s) => a + (s.w || 0) * (s.r || 0), 0);
  const top = d.reduce((b, s) => (!b || e1rm(s.w, s.r) > e1rm(b.w, b.r)) ? s : b, null);
  return `${d.length} série${d.length > 1 ? 's' : ''} · ${fmtK(v)}${top ? ` · top ${fw(top.w)} × ${top.r}` : ''}`;
}
/** Place d'un exercice dans sa supersérie (exercices voisins partageant le même groupe). */
function ssInfo(e, list) {
  list = list || (S.active ? S.active.exercises : []);
  if (!e.ss) return null;
  const i = list.indexOf(e); if (i < 0) return null;
  const same = x => x && x.ss === e.ss;
  if (!same(list[i - 1]) && !same(list[i + 1])) return null;
  let a = i; while (same(list[a - 1])) a--;
  let z = i; while (same(list[z + 1])) z++;
  const groups = list.map((x, k) => x.ss && !(list[k - 1] && list[k - 1].ss === x.ss) && list[k + 1] && list[k + 1].ss === x.ss ? k : -1).filter(k => k >= 0);
  const letter = 'ABCDEFGH'[Math.max(0, groups.indexOf(a))] || 'A';
  return { first: i === a, last: i === z, n: z - a + 1, next: i < z ? list[i + 1] : null, letter };
}
function exCard(e, enter) {
  const ex = exById(e.exId);
  const prev = lastSetsFor(e.exId);
  const rows = e.sets.map((s, i) => setRow(e, s, i, prev)).join('');
  const done = isComplete(e);
  const pf = prefs(e.exId), c = coachFor(e.exId);
  const sg = ssInfo(e);
  return `<div class="card ex-card ${enter ? 'enter' : ''} ${done ? 'complete' : ''} ${done && e.collapsed ? 'collapsed' : ''} ${sg ? `ss${sg.first ? ' ss-first' : ''}${sg.last ? ' ss-last' : ''}` : ''}" data-ex="${esc(e.uid)}">
    ${sg && sg.first ? `<div class="ss-tag">${ICON.link} Supersérie ${sg.letter}<span>repos après ${sg.n > 2 ? 'le dernier' : 'le second'}</span></div>` : ''}
    <div class="ex-top" data-a="ex-toggle" data-ex="${esc(e.uid)}">
      <div class="ex-done" aria-hidden="true">${ICON.check}</div>
      <div class="nm"><b>${esc(ex.name)}</b><span class="ex-sub">${esc((MUSCLE[ex.muscle] || {}).name || '')}${ex.equip ? ' · ' + esc(ex.equip) : ''}</span><span class="ex-sum">${esc(exSummary(e))}</span></div>
      <button class="more" data-a="ex-menu" data-ex="${esc(e.uid)}" aria-label="Options de ${esc(ex.name)}">${ICON.dots}</button></div>
    <div class="ex-body"><div class="ex-inner">
      ${pf.gear || pf.note ? `<div class="ex-pin">📌 ${esc([pf.gear, pf.note].filter(Boolean).join(' · '))}</div>` : ''}
      ${e.note ? `<div class="ex-note">📝 ${esc(e.note)}</div>` : ''}
      ${c ? `<button class="coach-tip ${c.kind}" data-a="coach-why" data-ex="${esc(e.uid)}"><span class="ct-ic">✦</span><span class="ct-tx">Objectif <b>${c.w ? esc(fwu(c.w)) + ' × ' : ''}${esc(c.reps[0])}${c.reps.some(r => r !== c.reps[0]) ? '…' : ''}</b></span><em>${esc(c.label)}</em></button>` : ''}
      <div class="set-grid set-head"><div>Série</div><div>Précédent</div><div>${uL()}</div><div>Reps</div><div></div></div>
      <div class="sets">${rows}</div>
      <button class="add-set" data-a="add-set" data-ex="${esc(e.uid)}">${ICON.plus} Ajouter une série</button>
    </div></div>
  </div>`;
}
function setRow(e, s, i, prev, extra = '') {
  const warm = s.t === 'w';
  const k = workIndex(e, i);
  const p = warm ? null : prev[k];
  const ph = placeholderFor(e, i);
  const ty = SET_TYPES[s.t];
  return `<div class="set-row ${s.done ? 'done' : ''} ${s.pr ? 'pr' : ''} ${s.t ? 'ty-' + s.t : ''} ${extra}" data-ex="${esc(e.uid)}" data-i="${i}">
    <div class="set-bg" aria-hidden="true"><span class="sb-ok">${ICON.check}</span><span class="sb-del">${ICON.trash}</span></div>
    <div class="set-grid set-fg">
      <button class="idx" data-a="set-menu" data-ex="${esc(e.uid)}" data-i="${i}" aria-label="${ty ? ty.name : 'Série ' + (k + 1)} : options">${ty ? `<span class="ty">${ty.l}</span>` : k + 1}</button>
      <div class="prev num">${warm ? '<span class="faint">Échauff.</span>' : p ? `${esc(fw(p.w || 0))} × ${esc(p.r)}` : '—'}</div>
      <input class="set-in" data-f="w" inputmode="decimal" enterkeyhint="next" aria-label="Charge en ${uL()}, série ${i + 1}" placeholder="${ph.w != null ? esc(fw(ph.w)) : '0'}" value="${s.w != null ? esc(fw(s.w)) : ''}">
      <input class="set-in" data-f="r" inputmode="numeric" enterkeyhint="done" aria-label="Répétitions, série ${i + 1}" placeholder="${ph.r != null ? esc(ph.r) : '—'}" value="${s.r != null ? esc(s.r) : ''}">
      <button class="check" data-a="check" aria-label="${s.done ? 'Annuler la validation' : 'Valider la série'} ${i + 1}">${ICON.check}</button>
      ${s.pr ? '<span class="pr-flag">PR</span>' : ''}
    </div>
  </div>`;
}
const findEx = u => S.active && S.active.exercises.find(e => e.uid === u);
function rerenderEx(u, enter) {
  const e = findEx(u); const el = $(`.ex-card[data-ex="${CSS.escape(u)}"]`);
  if (!e || !el) return render();
  el.outerHTML = exCard(e, enter);
}
function refreshCard(e, card) {
  const done = isComplete(e);
  card.classList.toggle('complete', done);
  if (!done) { e.collapsed = false; card.classList.remove('collapsed'); }
  const sum = $('.ex-sum', card); if (sum) sum.textContent = exSummary(e);
}

/** Enregistre et valide une série (records compris), quelle que soit la vue. */
function commitSet(e, i, w, r) {
  const s = e.sets[i];
  s.w = Math.max(0, Math.min(2000, w)); s.r = Math.max(1, Math.min(1000, Math.round(r))); s.done = true;
  const best = bestFor(e.exId);
  const sessionBest = Math.max(0, ...e.sets.filter((x, k) => k !== i && isWork(x)).map(x => e1rm(x.w, x.r)));
  s.pr = s.t !== 'w' && best.e1rm > 0 && e1rm(s.w, s.r) > best.e1rm && e1rm(s.w, s.r) > sessionBest;
  if (s.pr) e.sets.forEach((x, k) => { if (k !== i) x.pr = false; });
  save();
  return s;
}
/** Vibration, record, puis repos. Renvoie la supersérie s'il faut enchaîner sans repos. */
function afterSet(e, s) {
  haptic(s.pr ? 'success' : 'medium');
  if (s.pr) { toast('🏆 Nouveau record sur ' + exById(e.exId).name); announce('Nouveau record'); }
  const sg = ssInfo(e);
  if (sg && sg.next && s.t !== 'w') { toast(`Enchaîne : ${exById(sg.next.exId).name}`); return sg; }
  if (S.settings.autoRest) { const rs = prefs(e.exId).rest || S.settings.rest; startRest(s.t === 'w' ? Math.min(rs, 60) : rs); }
  return null;
}
function checkSet(row) {
  const e = findEx(row.dataset.ex); if (!e) return;
  const i = +row.dataset.i; const s = e.sets[i];
  const card = row.closest('.ex-card');
  if (s.done) {
    s.done = false; s.pr = false; save();
    row.outerHTML = setRow(e, s, i, lastSetsFor(e.exId));
    refreshCard(e, card); updSummary(); haptic('light'); return;
  }
  const wi = row.querySelector('[data-f="w"]'), ri = row.querySelector('[data-f="r"]');
  const ph = placeholderFor(e, i);
  let w = fromU(num(wi.value)), r = num(ri.value);
  if (w == null) w = ph.w != null ? ph.w : 0;
  if (r == null) r = ph.r;
  if (!r) { ri.focus(); toast('Indique le nombre de répétitions'); haptic('warn'); return; }
  commitSet(e, i, w, r);
  const prev = lastSetsFor(e.exId);
  row.outerHTML = setRow(e, s, i, prev, 'flash');
  if (s.pr) $$('.set-row', card).forEach((r2, k) => { if (k !== i) { r2.classList.remove('pr'); const f = r2.querySelector('.pr-flag'); if (f) f.remove(); } });
  // met à jour les valeurs proposées des séries suivantes
  $$('.set-row', card).forEach((r2, k) => {
    if (k <= i) return; const x = e.sets[k]; if (x.done) return;
    const p2 = placeholderFor(e, k);
    r2.querySelector('[data-f="w"]').placeholder = p2.w != null ? fw(p2.w) : '0';
    r2.querySelector('[data-f="r"]').placeholder = p2.r != null ? p2.r : '—';
  });
  updSummary(); refreshCard(e, card);
  const sg = afterSet(e, s);
  if (sg) {
    const nc = $(`.ex-card[data-ex="${CSS.escape(sg.next.uid)}"]`);
    if (nc) setTimeout(() => nc.scrollIntoView({ behavior: FX.reduced() ? 'auto' : 'smooth', block: 'center' }), 250);
  }
  if (isComplete(e)) {
    // exercice fini : la carte se replie et la suivante remonte
    setTimeout(() => {
      if (!isComplete(e)) return;
      e.collapsed = true; save();
      const c = $(`.ex-card[data-ex="${CSS.escape(e.uid)}"]`); if (!c) return;
      c.classList.add('collapsed');
      const next = S.active.exercises.find(x => !isComplete(x));
      const nc = next && $(`.ex-card[data-ex="${CSS.escape(next.uid)}"]`);
      if (nc) setTimeout(() => nc.scrollIntoView({ behavior: 'smooth', block: 'start' }), 260);
    }, 700);
  }
}
function deleteSet(e, i) {
  const before = JSON.parse(JSON.stringify(e.sets));
  e.sets.splice(i, 1);
  if (!e.sets.length) e.sets.push({ w: null, r: null, done: false });
  save(); rerenderEx(e.uid); updSummary();
  toast(`Série ${i + 1} supprimée`, { undo: () => { const x = findEx(e.uid); if (!x) return; x.sets = before; save(); rerenderEx(x.uid); updSummary(); } });
}

/* ---------------- Vue « un par un » : un exercice, une série, deux règles ---------------- */
let fSet = null, fRul = null; // série choisie à la main { uid, i } ; règles affichées
const fEx = () => { const l = S.active.exercises; return l.find(e => e.uid === S.active.focus) || l.find(e => !isComplete(e)) || l[0]; };
function fIdx(e) {
  if (fSet && fSet.uid === e.uid && e.sets[fSet.i]) return fSet.i;
  const k = e.sets.findIndex(s => !s.done); return k < 0 ? e.sets.length - 1 : k;
}
/** Valeurs proposées : la saisie en cours, sinon l'objectif, sinon un départ raisonnable. */
function fValues(e, i) {
  const s = e.sets[i], ex = exById(e.exId), ph = placeholderFor(e, i);
  let w = s.w, r = s.r;
  if (w == null) {
    w = ph.w;
    // charge changée sur la série précédente : on la garde pour la suite
    const k = e.sets.slice(0, i).findLastIndex(x => isWork(x));
    if (s.t !== 'w' && k >= 0 && e.sets[k].w !== placeholderFor(e, k).w) w = e.sets[k].w;
  }
  if (w == null) w = ex.equip === 'Poids du corps' ? 0 : ex.equip === 'Barre' ? fromU(S.settings.bar) : fromU(isLb() ? 45 : ex.equip === 'Haltères' ? 10 : 20);
  if (r == null) r = ph.r != null ? ph.r : prefs(e.exId).lo;
  return { w, r };
}
function focusHtml() {
  const e = fEx(), l = S.active.exercises, n = l.indexOf(e), i = fIdx(e), s = e.sets[i];
  const ex = exById(e.exId), pf = prefs(e.exId), c = coachFor(e.exId), sg = ssInfo(e);
  const k = workIndex(e, i), last = lastSetsFor(e.exId), p = s.t === 'w' ? null : last[k] || last[last.length - 1], top = bestFor(e.exId).top;
  const wr = x => x ? (x.w ? `${esc(fw(x.w))} × ${esc(x.r)}` : `${esc(x.r)} rép.`) : '—';
  const all = l.every(isComplete), done = isComplete(e);
  const label = s.t ? SET_TYPES[s.t].name : `Série ${k + 1}`;
  return `<div class="card fo ${s.done ? 'is-done' : ''}" data-ex="${esc(e.uid)}">
    <div class="fo-nav"><button class="fo-ar" data-a="fo-go" data-d="-1" aria-label="Exercice précédent" ${n === 0 ? 'disabled' : ''}>${ICON.chev}</button>
      <div class="fo-nm">${Illus.has(ex.id) ? `<button class="fo-il" data-a="ex-open" data-id="${esc(ex.id)}" aria-label="Voir le mouvement">${drawing(ex, true)}</button>` : ''}<div><h2>${esc(ex.name)}</h2><span>${n + 1} sur ${l.length} · ${esc((MUSCLE[ex.muscle] || {}).name || '')}${sg ? ` · Supersérie ${sg.letter}` : ''}</span></div></div>
      <button class="fo-ar" data-a="fo-go" data-d="1" aria-label="Exercice suivant" ${n === l.length - 1 ? 'disabled' : ''}>${ICON.chev}</button></div>
    ${pf.gear || pf.note || e.note ? `<div class="ex-pin">📌 ${esc([pf.gear, pf.note, e.note].filter(Boolean).join(' · '))}</div>` : ''}
    <div class="fo-ref"><div><span>Dernière fois</span><b class="num">${wr(p)}</b></div><div class="best"><span>Meilleur poids</span><b class="num">${wr(top)}</b></div>
      ${c && s.t !== 'w' ? `<button data-a="coach-why" data-ex="${esc(e.uid)}"><span>✦ Objectif</span><b class="num">${wr({ w: c.w, r: c.reps[Math.min(k, c.reps.length - 1)] })}</b></button>` : ''}</div>
    <div class="fo-sets">${e.sets.map((x, j) => {
      const ty = SET_TYPES[x.t], nm = ty ? ty.name : 'Série ' + (workIndex(e, j) + 1);
      return `<button class="${x.done ? 'done' : ''} ${j === i ? 'on' : ''} ${x.pr ? 'pr' : ''}" data-a="${j === i ? 'set-menu' : 'fo-set'}" data-ex="${esc(e.uid)}" data-i="${j}" ${j === i ? 'aria-current="step"' : ''} aria-label="${nm}${x.done ? ', validée' : ''}${j === i ? ' : options' : ''}"><b>${ty ? ty.l : workIndex(e, j) + 1}</b>${x.done ? `<small class="num">${esc(fw(x.w))}×${esc(x.r)}</small>` : ''}</button>`;
    }).join('')}<button class="add" data-a="fo-add" aria-label="Ajouter une série">${ICON.plus}</button></div>
    <div id="fo-w"></div>
    <div id="fo-r"></div>
    ${s.done
      ? `<div class="fo-foot">${done ? `<button class="btn btn-primary btn-block" data-a="${all ? 'finish' : 'fo-next'}">${all ? 'Terminer la séance' : 'Exercice suivant'}</button>` : `<button class="btn btn-primary btn-block" data-a="fo-resume">Continuer</button>`}
        <button class="btn btn-ghost btn-block" data-a="fo-undo">Annuler la validation</button></div>`
      : `<button class="btn btn-primary btn-block fo-ok" data-a="fo-ok">${ICON.check} Valider · ${esc(label)}</button>`}
    <div class="fo-tools">${['Barre', 'Machine'].includes(ex.equip) ? `<button data-a="fo-plates">${ICON.plates} Disques</button>` : ''}<button data-a="ex-menu" data-ex="${esc(e.uid)}">${ICON.dots} Options</button></div>
  </div>`;
}
function mountFocus() {
  fRul = null; if (!$('#fo-w')) return;
  const e = fEx(), i = fIdx(e), s = e.sets[i], ex = exById(e.exId), v = fValues(e, i);
  const lb = isLb(), step = incFor(ex), w = Math.round(toU(v.w) * 100) / 100;
  const tick = () => haptic('light');
  fRul = {
    w: Ruler.create($('#fo-w'), { label: ex.equip === 'Poids du corps' ? 'Lest' : 'Charge', unit: uL(), value: lb ? Math.round(w * 10) / 10 : w, min: 0, max: Math.ceil(Math.max(lb ? 300 : 120, w * 1.5) / step) * step, limit: lb ? 4400 : 2000, step, gap: 13,
      onChange: x => { s.w = fromU(x); save(); updSummary(); }, onTick: tick }),
    r: Ruler.create($('#fo-r'), { label: 'Répétitions', value: v.r, min: 1, max: Math.max(30, v.r + 10), limit: 1000, step: 1, gap: 22, integer: true,
      onChange: x => { s.r = x; save(); updSummary(); }, onTick: tick }),
  };
}
function drawFocus(anim) {
  const f = $('#focus'); if (!f || !S.active || !S.active.exercises.length) { render(); return; }
  f.innerHTML = focusHtml(); mountFocus(); updSummary();
  if (anim) f.firstElementChild.classList.add(anim);
}
function fGo(e, anim) { S.active.focus = e.uid; fSet = null; save(); drawFocus(anim); }
const fNext = e => { const l = S.active.exercises, n = l.indexOf(e); return l.slice(n + 1).concat(l.slice(0, n)).find(x => !isComplete(x)); };
function fValidate() {
  const e = fEx(), i = fIdx(e); if (!fRul || e.sets[i].done) return;
  // la charge affichée peut être arrondie en livres : sans modification, on garde la valeur exacte
  const v = fValues(e, i), s = commitSet(e, i, v.w, v.r);
  const sg = afterSet(e, s); S.active.focus = e.uid; fSet = null;
  if (sg && !isComplete(sg.next)) { fGo(sg.next, 'from-r'); return; }
  // fin d'un tour de supersérie : retour au premier exercice du groupe qui a encore des séries
  const back = e.ss && !sg && S.active.exercises.find(x => x.ss === e.ss && !isComplete(x));
  if (back && back !== e) { fGo(back, 'from-l'); return; }
  if (!isComplete(e)) { drawFocus('ok'); return; }
  fSet = { uid: e.uid, i }; drawFocus('ok');
  const next = fNext(e);
  if (next) setTimeout(() => { if (S.active && S.active.focus === e.uid && isComplete(e) && !stack.length && $('#focus')) fGo(next, 'from-r'); }, 900);
}

/* ---------------- Balayage des séries ---------------- */
let sw = null;
function bindSwipe() {
  const v = $('#view');
  v.addEventListener('touchstart', ev => {
    const row = ev.target.closest('.set-row'); if (!row || ev.touches.length > 1) { sw = null; return; }
    const t = ev.touches[0];
    sw = { row, fg: row.querySelector('.set-fg'), x0: t.clientX, y0: t.clientY, dx: 0, mode: null, armed: false };
  }, { passive: true });
  v.addEventListener('touchmove', ev => {
    if (!sw) return;
    const t = ev.touches[0]; const dx = t.clientX - sw.x0, dy = t.clientY - sw.y0;
    if (!sw.mode) {
      if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.4) {
        sw.mode = 'x'; sw.row.classList.add('swiping');
        if (document.activeElement && sw.row.contains(document.activeElement)) document.activeElement.blur();
      } else if (Math.abs(dy) > 10) { sw = null; return; } else return;
    }
    ev.preventDefault();
    const lim = 96; let x = dx;
    if (Math.abs(x) > lim) x = Math.sign(x) * (lim + (Math.abs(x) - lim) * 0.25);
    sw.dx = dx; sw.fg.style.transform = `translateX(${x}px)`;
    const armed = Math.abs(dx) > 78;
    sw.row.classList.toggle('dir-ok', dx > 0); sw.row.classList.toggle('dir-del', dx < 0);
    sw.row.classList.toggle('armed', armed);
  }, { passive: false });
  const end = () => {
    if (!sw) return; const { row, fg, dx, mode } = sw; sw = null;
    if (mode !== 'x') return;
    row.classList.remove('swiping');
    fg.style.transition = 'transform .5s var(--spring)'; fg.style.transform = '';
    setTimeout(() => { fg.style.transition = ''; row.classList.remove('dir-ok', 'dir-del', 'armed'); }, 500);
    const e = findEx(row.dataset.ex); if (!e) return;
    const i = +row.dataset.i;
    if (dx > 78) { if (!e.sets[i].done) checkSet(row); else haptic('light'); }
    else if (dx < -78) { haptic('heavy'); row.classList.add('leaving'); setTimeout(() => deleteSet(e, i), 220); }
  };
  v.addEventListener('touchend', end); v.addEventListener('touchcancel', end);
}

/* ---------------- Repos : pastille flottante ---------------- */
let restLoop = null, restCompactT = null, restText = '', restExpandedAt = 0;
function startRest(sec) {
  if (!S.active) return;
  S.active.rest = { end: Date.now() + sec * 1000, total: sec, fired: false };
  save(); renderRest(true);
}
function stopRest() {
  if (!S.active || !S.active.rest) return;
  const bar = $('#restbar');
  S.active.rest = null; save(); clearInterval(restLoop); clearTimeout(restCompactT);
  bar.classList.add('out');
  setTimeout(() => { bar.hidden = true; bar.classList.remove('out', 'finished', 'ending'); $('#view').classList.remove('with-rest'); }, 300);
}
function restExpand(on) {
  const bar = $('#restbar'); if (bar.hidden) return;
  bar.classList.toggle('compact', !on);
  clearTimeout(restCompactT);
  if (on) { restExpandedAt = Date.now(); restCompactT = setTimeout(() => restExpand(false), 4500); }
}
function renderRest(fresh) {
  const bar = $('#restbar');
  const r = S.active && S.active.rest;
  clearInterval(restLoop);
  if (!r) { bar.hidden = true; return; }
  if (fresh || bar.hidden) {
    bar.hidden = false; restText = '';
    bar.className = 'restbar';
    bar.innerHTML = `
      <button class="ring" data-a="rest-expand" aria-label="Afficher le repos"><svg viewBox="0 0 50 50"><defs><linearGradient id="restgrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFB23D"/><stop offset="1" stop-color="#FF3D6E"/></linearGradient></defs>
        <circle class="bg" cx="25" cy="25" r="21"/><circle class="fg" cx="25" cy="25" r="21" stroke-dasharray="131.95" stroke-dashoffset="0"/></svg></button>
      <div class="rt" data-a="rest-expand"><b id="rest-t" class="rest-t">0:00</b><span id="rest-l">Repos</span></div>
      <div class="rbs"><button class="rb" data-a="rest-minus" aria-label="Moins 15 secondes">−15</button>
      <button class="rb" data-a="rest-plus" aria-label="Plus 15 secondes">+15</button>
      <button class="rb skip" data-a="rest-skip">Passer</button></div>`;
    bar.style.animation = 'none'; void bar.offsetWidth; bar.style.animation = '';
    $('#view').classList.add('with-rest');
    restExpand(true);
  }
  const upd = () => {
    const rr = S.active && S.active.rest; if (!rr) { clearInterval(restLoop); return; }
    const left = rr.end - Date.now();
    const fg = bar.querySelector('.fg'), t = $('#rest-t'), l = $('#rest-l');
    if (!t) return;
    let txt;
    if (left <= 0) {
      if (!bar.classList.contains('finished')) { bar.classList.add('finished'); bar.classList.remove('ending'); restExpand(true); }
      txt = '+' + dur(-left); l.textContent = 'C\'est reparti !';
      if (fg) fg.setAttribute('stroke-dashoffset', '131.95');
      if (!rr.fired) { rr.fired = true; save(); beep(); announce('Repos terminé'); }
      if (-left > 30000) stopRest();
    } else {
      bar.classList.remove('finished'); bar.classList.toggle('ending', left <= 5000);
      txt = dur(left + 999); l.textContent = 'Repos · ' + dur(rr.total * 1000);
      if (fg) fg.setAttribute('stroke-dashoffset', String(131.95 * (1 - left / (rr.total * 1000))));
    }
    if (txt !== restText) { restText = txt; FX.odo(t, txt, { from: 'same' }); }
  };
  upd(); restLoop = setInterval(upd, 250);
}
window.addEventListener('scroll', () => {
  const bar = $('#restbar');
  if (!bar.hidden && !bar.classList.contains('compact') && !bar.classList.contains('finished') && Date.now() - restExpandedAt > 900) restExpand(false);
}, { passive: true });

/* ---------------- Chrono de séance ---------------- */
let clockLoop = null;
function startClock() {
  clearInterval(clockLoop);
  clockLoop = setInterval(() => { const c = $('#clock'); if (c && S.active) c.textContent = dur(Date.now() - S.active.start); }, 1000);
}

/* ---------------- Coach : outils ---------------- */
function detailSets(sets) {
  let k = 0;
  return sets.map(s => {
    const ty = SET_TYPES[s.t]; if (!s.t || s.t !== 'w') k++;
    return `<div class="detail-set num ${s.t === 'w' ? 'warm' : ''}"><span class="k">${ty ? `<span class="ty">${ty.l}</span>` : k}</span><span class="v">${fwu(s.w)} × ${esc(s.r)}</span><span class="e">${s.t === 'w' ? 'échauffement' : '1RM ≈ ' + fw(e1rm(s.w, s.r))}</span></div>`;
  }).join('');
}
const RANGES_REPS = [[3, 5], [5, 8], [6, 10], [8, 12], [10, 15], [12, 20]];
const RESTS = [null, 60, 90, 120, 180, 240];
const restLabel = v => v == null ? 'Défaut' : v < 120 ? v + ' s' : v / 60 + ' min';
function prefsCard(exId) {
  const p = prefs(exId);
  return `<div class="prefs-card"><div><span>Fourchette</span><b>${p.lo}–${p.hi} rép.</b></div><div><span>Repos</span><b>${p.rest ? restLabel(p.rest) : restLabel(S.settings.rest)}</b></div>${p.note ? `<div class="pc-note"><span>Réglage</span><b>📌 ${esc(p.note)}</b></div>` : ''}</div>`;
}
function exPrefsSheet(exId, onDone) {
  const p = prefs(exId), ex = exById(exId);
  let lo = p.lo, hi = p.hi, rest = p.rest, inc = p.inc;
  const s = openSheet(`
    <div class="field"><label>Fourchette de répétitions</label><p class="faint fhelp">Le coach monte la charge quand tu atteins le haut de la fourchette à chaque série.</p>
      <div class="seg wrap">${RANGES_REPS.map(([a, b]) => `<button class="${a === lo && b === hi ? 'on' : ''}" data-a="xp-range" data-lo="${a}" data-hi="${b}">${a}–${b}</button>`).join('')}</div></div>
    <div class="field"><label>Repos après une série</label>
      <div class="seg wrap">${RESTS.map(v => `<button class="${v === rest ? 'on' : ''}" data-a="xp-rest" data-v="${v == null ? '' : v}">${restLabel(v)}</button>`).join('')}</div></div>
    ${isLb() ? '' : `<div class="field"><label>Pas de la charge</label><p class="faint fhelp">Écart entre deux crans de la pile ou deux haltères. Sert à la règle et au coach.</p>
      <div class="seg wrap">${[null, ...Store.STEPS].map(v => `<button class="${v === inc ? 'on' : ''}" data-a="xp-inc" data-v="${v == null ? '' : v}">${v == null ? 'Défaut' : Ruler.fmt(v) + ' kg'}</button>`).join('')}</div></div>`}
    <div class="field"><label for="xp-note">Réglage de la machine</label><input id="xp-note" maxlength="200" placeholder="Ex. siège cran 4, dossier 2" value="${esc(p.note)}"><p class="faint fhelp">Affiché à chaque séance sur cet exercice.</p></div>`,
    { title: esc(ex.name), foot: `<button class="btn btn-primary btn-block" data-a="xp-save">Enregistrer</button>` });
  s.onAction = (a, el) => {
    const pick = sel => $$(sel, s.el).forEach(b => b.classList.toggle('on', b === el));
    if (a === 'xp-range') { lo = +el.dataset.lo; hi = +el.dataset.hi; pick('[data-a="xp-range"]'); haptic('light'); return true; }
    if (a === 'xp-rest') { rest = el.dataset.v ? +el.dataset.v : null; pick('[data-a="xp-rest"]'); haptic('light'); return true; }
    if (a === 'xp-inc') { inc = el.dataset.v ? +el.dataset.v : null; pick('[data-a="xp-inc"]'); haptic('light'); return true; }
    if (a === 'xp-save') {
      const note = $('#xp-note', s.el).value.trim().slice(0, 200);
      const out = {}; if (lo !== 8 || hi !== 12) { out.lo = lo; out.hi = hi; } if (rest) out.rest = rest; if (note) out.note = note;
      const o0 = S.exPrefs[exId] || {}; ['inc', 'base', 'one'].forEach(k => { if (o0[k]) out[k] = o0[k]; });
      if (Object.keys(out).length) S.exPrefs[exId] = out; else delete S.exPrefs[exId];
      if (inc !== p.inc) setGear(exId, { inc });
      save(); closeSheet(s); haptic('success'); toast('Réglages enregistrés');
      if (onDone) onDone(); return true;
    }
  };
}
// disques disponibles et couleurs (code couleur des disques de compétition)
const PLATES = {
  kg: [[25, '#E5484D', 1], [20, '#3E7BFA', .94], [15, '#F5C542', .86], [10, '#3DBE7A', .76], [5, '#ECECF2', .6], [2.5, '#2E2E3A', .5], [1.25, '#B4B4C4', .42]],
  lb: [[45, '#3E7BFA', 1], [35, '#F5C542', .9], [25, '#3DBE7A', .8], [10, '#ECECF2', .64], [5, '#E5484D', .54], [2.5, '#B4B4C4', .44]],
};
function platesFor(total, bar, sides = 2) {
  let side = (total - bar) / sides; const out = [];
  if (side < 0) return { out, rest: 0, under: true };
  for (const [v, c, h] of PLATES[uL()]) { while (side >= v - 1e-9) { out.push({ v, c, h }); side -= v; } }
  return { out, rest: Math.round(side * sides * 100) / 100, under: false };
}
function barbellSvg(list) {
  const W = 320, H = 150, cy = H / 2, sleeve = 172;
  let x = sleeve;
  const plates = list.map((p, i) => {
    const w = p.v >= 10 ? 15 : p.v >= 5 ? 11 : 8, h = 120 * p.h;
    const r = `<rect class="plate" x="${x}" y="${cy - h / 2}" width="${w}" height="${h}" rx="3" fill="${p.c}" style="animation-delay:${120 + i * 70}ms"/>`;
    x += w + 2; return r;
  }).join('');
  return `<svg class="barbell" viewBox="0 0 ${W} ${H}" width="100%" aria-hidden="true">
    <rect x="4" y="${cy - 4}" width="${W - 8}" height="8" rx="4" fill="#6E6E80"/>
    <rect x="150" y="${cy - 9}" width="20" height="18" rx="3" fill="#8D8DA0"/>
    <rect x="${sleeve - 2}" y="${cy - 6}" width="${W - sleeve - 4}" height="12" rx="4" fill="#9A9AAE"/>
    <rect x="4" y="${cy - 6}" width="70" height="12" rx="4" fill="#9A9AAE" opacity=".35"/>
    ${plates}</svg>`;
}
/** Disques : on règle le total et l'app dit quoi charger, ou on touche les disques posés et l'app additionne. */
function platesSheet(exId, targetUid) {
  const ex = exById(exId), bar = ex.equip === 'Barre', pf = prefs(exId);
  const e = targetUid ? findEx(targetUid) : null;
  const chosen = e && S.ui.sessView === 'focus' && fEx() === e ? fIdx(e) : -1;
  const k = !e ? -1 : chosen >= 0 && !e.sets[chosen].done ? chosen : e.sets.findIndex(x => !x.done && x.t !== 'w');
  const r2 = v => Math.round(v * 100) / 100;
  const step = isLb() ? 5 : 2.5;
  let base = bar ? S.settings.bar : r2(toU(pf.base)), sides = !bar && pf.one ? 1 : 2;
  let total = toU(k >= 0 ? (e.sets[k].w != null ? e.sets[k].w : placeholderFor(e, k).w) : (coachFor(exId) || {}).w) || (bar ? (isLb() ? 135 : 60) : base);
  total = r2(isLb() ? Math.round(total) : total);
  let list = platesFor(total, base, sides).out;
  const s = openSheet('<div id="pl"></div>', { title: 'Disques', full: true, foot: k >= 0 ? `<button class="btn btn-primary btn-block" data-a="pl-apply">Utiliser pour les séries restantes</button>` : '' });
  const sum = () => r2(base + sides * list.reduce((x, y) => x + y.v, 0));
  const draw = () => {
    const under = total < base, gap = r2(total - sum());
    $('#pl', s.el).innerHTML = `
      <div class="pl-total"><button class="pl-step" data-a="pl-minus" aria-label="Moins ${step}">−</button>
        <div><input id="pl-in" class="num" inputmode="decimal" value="${esc(Ruler.fmt(total))}" aria-label="Charge totale"><span>${uL()} au total</span></div>
        <button class="pl-step" data-a="pl-plus" aria-label="Plus ${step}">+</button></div>
      ${barbellSvg(list)}
      <div class="pl-side">${under ? `Moins que ${bar ? 'la barre seule' : 'la machine à vide'} (${fmtN(base)} ${uL()})` : list.length ? `<span>${sides === 2 ? 'Par côté' : 'Disques posés'}</span><b>${esc(list.map(x => Ruler.fmt(x.v)).join(' + '))}</b>` : `<b>${bar ? 'Barre seule' : 'Aucun disque'}</b>`}</div>
      ${gap > 0 && !under ? `<p class="pl-warn">Il manque ${Ruler.fmt(gap)} ${uL()} : pas de combinaison exacte avec tes disques.</p>` : ''}
      <div class="pl-pick"><span>Touche les disques posés${sides === 2 ? ' d\'un côté' : ''}</span>
        <div>${PLATES[uL()].map(([v, c]) => `<button data-a="pl-add" data-v="${v}" style="--c:${c}" aria-label="Ajouter un disque de ${Ruler.fmt(v)}">${Ruler.fmt(v)}</button>`).join('')}</div>
        <div class="two"><button class="btn btn-ghost btn-sm" data-a="pl-pop" ${list.length ? '' : 'disabled'}>Retirer le dernier</button><button class="btn btn-ghost btn-sm" data-a="pl-clear" ${list.length ? '' : 'disabled'}>Tout retirer</button></div></div>
      ${bar ? `<p class="faint pl-bar">Barre de ${fmtN(base)} ${uL()} · modifiable dans les réglages</p>` : `
      <div class="field"><label>Disques chargés</label><div class="seg"><button class="${sides === 2 ? 'on' : ''}" data-a="pl-sides" data-v="2">Des deux côtés</button><button class="${sides === 1 ? 'on' : ''}" data-a="pl-sides" data-v="1">D'un seul côté</button></div></div>
      <div class="field"><label for="pl-base">Poids de la machine à vide (${uL()})</label><input id="pl-base" class="num" inputmode="decimal" value="${base ? esc(Ruler.fmt(base)) : ''}" placeholder="0"><p class="faint fhelp">Facultatif, retenu pour cette machine. Laisse vide pour ne compter que les disques.</p></div>`}`;
    $('#pl-in', s.el).addEventListener('change', ev => { const v = num(ev.target.value); if (v != null && v >= 0 && v <= 2000) setTotal(r2(v)); });
    const bi = $('#pl-base', s.el); if (bi) bi.addEventListener('change', () => { const v = num(bi.value) || 0; base = r2(Math.max(0, Math.min(isLb() ? 660 : 300, v))); keep(); total = sum(); draw(); });
  };
  const setTotal = v => { total = v; list = platesFor(total, base, sides).out; draw(); };
  // réglages propres à la machine
  const keep = () => {
    setGear(exId, { base: base ? r2(fromU(base)) : 0, one: sides === 1 }); save();
  };
  draw();
  s.onAction = (a, el) => {
    if (a === 'pl-minus') { setTotal(r2(Math.max(0, total - step))); haptic('light'); return true; }
    if (a === 'pl-plus') { setTotal(r2(Math.min(2000, total + step))); haptic('light'); return true; }
    if (a === 'pl-add') { const v = +el.dataset.v, d = PLATES[uL()].find(x => x[0] === v); if (list.length < 14) { list = list.concat({ v, c: d[1], h: d[2] }).sort((x, y) => y.v - x.v); total = sum(); draw(); haptic('medium'); } return true; }
    if (a === 'pl-pop') { list = list.slice(0, -1); total = sum(); draw(); haptic('light'); return true; }
    if (a === 'pl-clear') { list = []; total = sum(); draw(); haptic('light'); return true; }
    if (a === 'pl-sides') { sides = +el.dataset.v; keep(); total = sum(); draw(); haptic('light'); return true; }
    if (a === 'pl-apply') {
      const kg = fromU(total), t = e.sets[k].t;
      e.sets.forEach((x, j) => { if (j === k || (!x.done && t !== 'w' && x.t !== 'w' && j >= k)) x.w = kg; });
      save(); closeSheet(s); rerenderEx(e.uid); toast(`${fwu(kg)} pour les séries restantes`); haptic('success'); return true;
    }
  };
}
function coachSheet(e, c) {
  const p = prefs(e.exId), work = e.sets.filter(x => x.t !== 'w');
  const rows = c.reps.map((r, i) => `<div class="cs-row"><span>Série ${i + 1}</span><b class="num">${c.w ? esc(fwu(c.w)) + ' × ' : ''}${esc(r)}</b></div>`).join('');
  const s = openSheet(`
    <div class="cs-head ${c.kind}"><span class="ct-ic">✦</span><div><b>${esc(c.label)}</b><p>${esc(c.msg)}</p></div></div>
    <div class="cs-list">${rows}</div>
    <p class="faint fhelp">Fourchette : ${p.lo}–${p.hi} répétitions · modifiable dans les réglages de l'exercice.</p>`,
    { title: 'Objectif du jour', foot: `<div class="cs-foot"><button class="btn btn-ghost" data-a="cs-prefs">Réglages</button><button class="btn btn-primary" data-a="cs-apply">Remplir les séries</button></div>` });
  s.onAction = a => {
    if (a === 'cs-prefs') { closeSheet(s); exPrefsSheet(e.exId, () => render()); return true; }
    if (a === 'cs-apply') {
      let j = 0;
      work.forEach(x => { if (!x.done) { const r = c.reps[Math.min(j, c.reps.length - 1)]; if (c.w) x.w = c.w; x.r = r; } j++; });
      save(); closeSheet(s); rerenderEx(e.uid); updSummary(); haptic('success'); toast('Séries remplies'); return true;
    }
  };
  haptic('light');
}
/** Séries d'échauffement calculées depuis la charge de travail (40 %, 60 %, 80 %). */
function addWarmup(e) {
  const ex = exById(e.exId);
  const first = e.sets.findIndex(x => x.t !== 'w');
  const target = first >= 0 ? (e.sets[first].w != null ? e.sets[first].w : placeholderFor(e, first).w) : null;
  if (!target) { toast('Indique d\'abord la charge de ta première série'); return; }
  const bar = ex.equip === 'Barre' ? fromU(S.settings.bar) : 0;
  const plan = [[0.4, 10], [0.6, 6], [0.8, 3]].map(([f, r]) => ({ w: Math.max(bar, roundW(target * f, ex)), r }))
    .filter((x, i, a) => x.w < target && (!i || x.w > a[i - 1].w));
  if (!plan.length) plan.push({ w: bar || roundW(target * 0.5, ex), r: 10 });
  e.sets = e.sets.filter(x => x.t !== 'w' || x.done);
  const at = e.sets.findIndex(x => x.t !== 'w');
  e.sets.splice(at < 0 ? e.sets.length : at, 0, ...plan.map(x => ({ w: x.w, r: x.r, done: false, t: 'w' })));
  e.collapsed = false; save(); rerenderEx(e.uid);
  toast(`${plan.length} série${plan.length > 1 ? 's' : ''} d'échauffement ajoutée${plan.length > 1 ? 's' : ''}`); haptic('success');
}
