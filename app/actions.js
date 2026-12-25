/* Fonte — gestes et démarrage.
   Les fichiers de app/ partagent la même portée et se chargent dans l'ordre d'index.html. */
'use strict';

/* ---------------- Actions ---------------- */
const actions = {
  'start-photo': () => { if (S.active) return resumeOrWarn(); newWorkout('Séance libre', []); photoFlow(); },
  'photo': () => photoFlow(),
  'gym': () => gymSheet(),
  'ranks': () => ranksSheet(),
  'adapt-prog': el => { const id = el.dataset.id; closeAll(); adaptSheet(id); },
  'forget-photos': el => { const V = window.FonteVision; if (V) V.forget(el.dataset.id); closeAll(); toast('Photos oubliées'); },
  'start-empty': () => { if (S.active) return resumeOrWarn(); newWorkout('Séance libre', []); },
  'start-prog': el => { closeAll(); if (S.active) return resumeOrWarn(); const p = S.programs.find(x => x.id === el.dataset.id); if (p) newWorkout(p.name, p.items, p.color); },
  'prog-menu': el => programMenu(el.dataset.id),
  'new-prog': () => editProgram(null),
  'edit-prog': el => { closeSheet(); editProgram(el.dataset.id); },
  'dup-prog': el => { closeSheet(); const p = S.programs.find(x => x.id === el.dataset.id); if (!p) return; const c = JSON.parse(JSON.stringify(p)); c.id = 'p-' + uid(); c.name = (p.name + ' (copie)').slice(0, 60); S.programs.push(c); save(); render(); toast('Programme dupliqué'); },
  'del-prog': el => { closeSheet(); deleteProgram(el.dataset.id); },
  'settings': () => openSettings(),
  'hide-install': () => { S.ui.hideInstall = true; save(); render(); },
  'apply-update': async () => { await flush(); Diag.applyUpdate(); },
  'snooze-backup': () => { S.meta.snoozeBackup = Date.now() + 7 * DAY; save(); render(); toast('Je te le rappellerai dans une semaine'); },
  'export': () => exportData(),
  'toast-undo': () => { const f = undoFn; undoFn = null; $('#toast').hidden = true; const again = $('#toast .t-undo').textContent !== 'Annuler'; if (f) { f(); haptic('medium'); if (!again) toast('Annulé'); } },
  'add-ex': () => pickExercises(ids => {
    ids.forEach(id => S.active.exercises.push(makeEx(id))); save();
    if (S.ui.sessView === 'focus') { fSet = null; S.active.focus = S.active.exercises[S.active.exercises.length - ids.length].uid; render(); window.scrollTo(0, 0); return; }
    const wrap = $('#ex-wrap'); if (wrap.querySelector('.empty')) wrap.innerHTML = '';
    ids.forEach((id, k) => wrap.insertAdjacentHTML('beforeend', exCard(S.active.exercises[S.active.exercises.length - ids.length + k], true)));
    updSummary(); setTimeout(() => { const last = $$('.ex-card').slice(-ids.length)[0]; if (last) last.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 60);
  }),
  'add-set': el => {
    const e = findEx(el.dataset.ex); if (!e) return; const last = e.sets[e.sets.length - 1];
    e.sets.push({ w: last ? last.w : null, r: last ? last.r : null, done: false }); save();
    const card = el.closest('.ex-card');
    $('.sets', card).insertAdjacentHTML('beforeend', setRow(e, e.sets[e.sets.length - 1], e.sets.length - 1, lastSetsFor(e.exId), 'new'));
    refreshCard(e, card); haptic('light');
  },
  'check': el => checkSet(el.closest('.set-row')),
  'sess-view': () => { S.ui.sessView = S.ui.sessView === 'focus' ? 'list' : 'focus'; save(); haptic('light'); render(true); window.scrollTo(0, 0); },
  'fo-go': el => { const l = S.active.exercises, d = +el.dataset.d, e = l[l.indexOf(fEx()) + d]; if (e) { haptic('light'); fGo(e, d > 0 ? 'from-r' : 'from-l'); } },
  'fo-set': el => { fSet = { uid: el.dataset.ex, i: +el.dataset.i }; S.active.focus = el.dataset.ex; haptic('light'); drawFocus(); },
  'fo-ok': () => fValidate(),
  'fo-resume': () => { fSet = null; drawFocus(); },
  'fo-next': () => { const n = fNext(fEx()); if (n) fGo(n, 'from-r'); },
  'fo-undo': () => { const e = fEx(), i = fIdx(e), s = e.sets[i]; s.done = false; s.pr = false; fSet = { uid: e.uid, i }; S.active.focus = e.uid; save(); haptic('light'); drawFocus(); },
  'fo-add': () => { const e = fEx(); e.sets.push({ w: null, r: null, done: false }); fSet = null; S.active.focus = e.uid; save(); haptic('light'); drawFocus(); },
  'fo-plates': () => { const e = fEx(); platesSheet(e.exId, e.uid); },
  'ex-toggle': el => {
    const e = findEx(el.dataset.ex); if (!e || !isComplete(e)) return;
    e.collapsed = !e.collapsed; save();
    const card = el.closest('.ex-card'); card.classList.toggle('collapsed', e.collapsed); haptic('light');
  },
  'rest-expand': () => { const bar = $('#restbar'); restExpand(bar.classList.contains('compact')); haptic('light'); },
  'set-menu': el => {
    const e = findEx(el.dataset.ex); if (!e) return; const i = +el.dataset.i;
    const cur = e.sets[i].t || '';
    const s = openSheet(`<div class="field"><label>Type de série</label><div class="seg wrap types">${[['', 'Normale'], ['w', 'Échauffement'], ['d', 'Dégressive'], ['f', 'Échec']].map(([t, l]) => `<button class="${t === cur ? 'on' : ''}" data-a="sm-type" data-t="${t}">${t ? `<span class="ty">${SET_TYPES[t].l}</span>` : ''}${l}</button>`).join('')}</div>
      <p class="faint fhelp">L'échauffement ne compte ni dans le volume ni dans les records.</p></div>
      <div class="menu"><button data-a="sm-dup">${ICON.copy} Dupliquer la série</button><button class="danger" data-a="sm-del">${ICON.trash} Supprimer la série</button></div>`, { title: `Série ${i + 1}` });
    s.onAction = (a, b) => {
      if (a === 'sm-type') { const t = b.dataset.t; if (t) e.sets[i].t = t; else delete e.sets[i].t; if (t === 'w') e.sets[i].pr = false; save(); closeSheet(s); rerenderEx(e.uid); updSummary(); haptic('light'); return true; }
      if (a === 'sm-dup') { const x = e.sets[i]; e.sets.splice(i + 1, 0, Object.assign({ w: x.w, r: x.r, done: false }, x.t ? { t: x.t } : {})); save(); closeSheet(s); rerenderEx(e.uid); updSummary(); return true; }
      if (a === 'sm-del') { closeSheet(s); deleteSet(e, i); return true; }
      return false;
    };
  },
  'ex-menu': el => {
    const e = findEx(el.dataset.ex); if (!e) return; const ex = exById(e.exId);
    const idx = S.active.exercises.indexOf(e);
    const s = openSheet(`<div class="menu">
      <button data-a="em-warm">${ICON.fire} Ajouter l'échauffement</button>
      ${['Barre', 'Machine'].includes(ex.equip) ? `<button data-a="em-plates">${ICON.plates} Calculer les disques</button>` : ''}
      <button data-a="em-prefs">${ICON.gear} Réglages de l'exercice</button>
      <button data-a="em-photo">${ICON.camera} Lire la charge en photo</button>
      <button data-a="em-note">${ICON.note} ${e.note ? 'Modifier la note' : 'Ajouter une note'}</button>
      <button data-a="em-swap">${ICON.swap} Machine prise ? Remplacer</button>
      ${idx > 0 ? `<button data-a="em-up">${ICON.up} Monter</button>` : ''}
      ${idx < S.active.exercises.length - 1 ? `<button data-a="em-ss">${ICON.link} ${ssInfo(e) && ssInfo(e).next ? 'Délier de l\'exercice suivant' : 'Supersérie avec l\'exercice suivant'}</button>` : ''}
      ${ssInfo(e) && !ssInfo(e).next ? `<button data-a="em-ss-out">${ICON.link} Sortir de la supersérie</button>` : ''}
      ${idx < S.active.exercises.length - 1 ? `<button data-a="em-down">${ICON.down} Descendre</button>` : ''}
      <button class="danger" data-a="em-del">${ICON.trash} Retirer de la séance</button></div>`, { title: esc(ex.name) });
    s.onAction = a => {
      const list = S.active.exercises;
      if (a === 'em-up') { [list[idx - 1], list[idx]] = [list[idx], list[idx - 1]]; }
      else if (a === 'em-down') { [list[idx + 1], list[idx]] = [list[idx], list[idx + 1]]; }
      else if (a === 'em-del') {
        list.splice(idx, 1); save(); closeSheet(s); render();
        toast(`${ex.name} retiré`, { undo: () => { if (!S.active) return; S.active.exercises.splice(Math.min(idx, S.active.exercises.length), 0, e); save(); render(); } });
        return true;
      }
      else if (a === 'em-ss') {
        const nx = list[idx + 1]; if (!nx) return true;
        if (e.ss && nx.ss === e.ss) {
          // délier : la suite du groupe reçoit un nouvel identifiant
          const g = uid().slice(-8); for (let k = idx + 1; k < list.length && list[k].ss === e.ss; k++) list[k].ss = g;
          [e, nx].forEach(x => { if (!ssInfo(x)) delete x.ss; });
          for (let k = idx + 1; k < list.length; k++) if (list[k].ss && !ssInfo(list[k])) delete list[k].ss;
          toast('Supersérie séparée');
        } else {
          const g = e.ss || nx.ss || uid().slice(-8);
          if (nx.ss && nx.ss !== g) { const old = nx.ss; list.forEach(x => { if (x.ss === old) x.ss = g; }); }
          e.ss = g; nx.ss = g; toast(`Supersérie : ${exById(e.exId).name} + ${exById(nx.exId).name}`);
        }
        haptic('success');
      }
      else if (a === 'em-ss-out') {
        const g = e.ss; delete e.ss; list.forEach(x => { if (x.ss === g && !ssInfo(x)) delete x.ss; });
        toast('Retiré de la supersérie');
      }
      else if (a === 'em-photo') { closeSheet(s); photoFlow(e.uid); return true; }
      else if (a === 'em-warm') { closeSheet(s); addWarmup(e); return true; }
      else if (a === 'em-plates') { closeSheet(s); platesSheet(e.exId, e.uid); return true; }
      else if (a === 'em-prefs') { closeSheet(s); exPrefsSheet(e.exId, () => render()); return true; }
      else if (a === 'em-swap') { closeSheet(s); swapSheet(e); return true; }
      else if (a === 'em-note') {
        closeSheet(s);
        const n = openSheet(`<div class="field"><textarea id="em-n" maxlength="500" placeholder="Réglage de la machine, sensation, consigne…">${esc(e.note || '')}</textarea></div>`, { title: 'Note', foot: `<button class="btn btn-primary btn-block" data-a="em-ns">Enregistrer</button>` });
        setTimeout(() => $('#em-n', n.el).focus(), 350);
        n.onAction = b => { if (b === 'em-ns') { e.note = $('#em-n', n.el).value.trim().slice(0, 500); save(); closeSheet(n); rerenderEx(e.uid); return true; } };
        return true;
      } else return false;
      save(); closeSheet(s); render(); return true;
    };
  },
  'wo-menu': () => {
    const s = openSheet(`<div class="menu">
      <button data-a="wm-rest">⏱ Lancer un repos (${S.settings.rest} s)</button>
      <button data-a="wm-note">${ICON.note} Note de séance</button>
      <button data-a="wm-saveprog">${ICON.copy} Enregistrer comme programme</button></div>`, { title: 'Séance en cours' });
    s.onAction = a => {
      if (a === 'wm-rest') { closeSheet(s); startRest(S.settings.rest); return true; }
      if (a === 'wm-saveprog') { closeSheet(s); editProgram(null, { id: 'p-' + uid(), name: S.active.name.slice(0, 60), color: safeColor(S.active.color) === '#888888' ? COLORS[S.programs.length % COLORS.length] : S.active.color, items: S.active.exercises.map(e => ({ exId: e.exId, sets: Math.min(12, e.sets.length) })) }); return true; }
      if (a === 'wm-note') {
        closeSheet(s);
        const n = openSheet(`<div class="field"><textarea id="wm-n" maxlength="2000" placeholder="Forme du jour, sommeil, objectifs…">${esc(S.active.note || '')}</textarea></div>`, { title: 'Note de séance', foot: `<button class="btn btn-primary btn-block" data-a="wm-ns">Enregistrer</button>` });
        n.onAction = b => { if (b === 'wm-ns') { S.active.note = $('#wm-n', n.el).value.trim().slice(0, 2000); save(); closeSheet(n); toast('Note enregistrée'); return true; } };
        return true;
      }
    };
  },
  'finish': () => {
    const a = S.active; const left = a.exercises.reduce((x, e) => x + e.sets.filter(s => !s.done).length, 0);
    if (left && doneSets(a)) confirmSheet('Terminer la séance ?', `${left} série${left > 1 ? 's' : ''} non validée${left > 1 ? 's' : ''} ne ${left > 1 ? 'seront' : 'sera'} pas enregistrée${left > 1 ? 's' : ''}.`, 'Terminer', finishWorkout);
    else finishWorkout();
  },
  'cancel-wo': () => confirmSheet('Abandonner la séance ?', 'Rien ne sera enregistré.', 'Abandonner', () => {
    const before = S.active; S.active = null; clearInterval(clockLoop); FX.letSleep(); save(true); render(true);
    toast('Séance abandonnée', { undo: () => { S.active = before; save(true); startClock(); awake(); render(true); } });
  }, true),
  'rest-plus': () => { const r = S.active.rest; if (!r) return; if (Date.now() > r.end) r.end = Date.now(); r.end += 15000; r.total += 15; r.fired = false; save(); renderRest(); restExpand(true); haptic('light'); },
  'rest-minus': () => { const r = S.active.rest; if (!r) return; r.end -= 15000; r.total = Math.max(15, r.total - 15); save(); renderRest(); restExpand(true); haptic('light'); },
  'rest-skip': () => { stopRest(); haptic('light'); },
  'hist-open': el => openHistory(el.dataset.id),
  'b-mus': el => showMuscle(el.dataset.m),
  'prog-view': el => { if (S.ui.progView === el.dataset.v) return; S.ui.progView = el.dataset.v; save(); haptic('light'); render(); },
  'body-add': () => bodySheet(),
  'body-del': el => {
    const k = S.body.findIndex(b => b.id === el.dataset.id); if (k < 0) return;
    const b = S.body[k]; S.body.splice(k, 1); save(); render();
    toast('Mesure supprimée', { undo: () => { S.body.splice(Math.min(k, S.body.length), 0, b); S.body.sort((x, y) => x.t - y.t); save(); render(); } });
  },
  'method': () => { closeAll(); methodSheet(); },
  'method-later': () => { S.meta.methodSet = true; save(); render(); },
  'recap': () => openRecap(),
  'prog-range': el => { S.ui.progRange = el.dataset.r; save(); $$('[data-a="prog-range"]').forEach(b => b.classList.toggle('on', b === el)); mountChart(); haptic('light'); },
  'redo': el => { const w = S.workouts.find(x => x.id === el.dataset.id); closeAll(); if (!w) return; if (S.active) return resumeOrWarn(); const p = S.programs.find(x => x.name === w.name); newWorkout(w.name, w.exercises.map(e => Object.assign({ exId: e.exId, sets: e.sets.length }, e.ss ? { ss: e.ss } : {})), p && p.color); },
  'save-as-prog': el => { const w = S.workouts.find(x => x.id === el.dataset.id); closeAll(); if (!w) return; editProgram(null, { id: 'p-' + uid(), name: w.name.slice(0, 60), color: COLORS[S.programs.length % COLORS.length], items: w.exercises.map(e => Object.assign({ exId: e.exId, sets: Math.min(12, e.sets.length) }, e.ss ? { ss: e.ss } : {})) }); },
  'past-wo': () => workoutEditor(null),
  'fix-wo': el => { const id = el.dataset.id; closeAll(); workoutEditor(id); },
  'del-wo': el => {
    const k = S.workouts.findIndex(w => w.id === el.dataset.id); if (k < 0) return;
    const w = S.workouts[k]; S.workouts.splice(k, 1); invalidate(); save(true); closeAll(); render();
    toast('Séance supprimée', { undo: () => { S.workouts.push(w); invalidate(); save(true); render(); } });
  },
  'metric': el => { S.ui.metric = el.dataset.m; save(); $$('[data-a="metric"]').forEach(b => b.classList.toggle('on', b === el)); mountChart(); haptic('light'); },
  'dash-range': el => { if (S.ui.range === el.dataset.r) return; S.ui.range = el.dataset.r; save(); haptic('light'); const y = window.scrollY; render(); window.scrollTo(0, Math.min(y, 120)); },
  'dash-goal': () => {
    const s = openSheet(`<p class="muted" style="margin:0 0 14px;line-height:1.45">Combien de séances vises-tu chaque semaine ? Le premier anneau se remplit à chaque séance.</p>
      <div class="seg">${[2, 3, 4, 5, 6].map(v => `<button class="${v === S.settings.weeklyGoal ? 'on' : ''}" data-a="goal-set" data-v="${v}">${v}</button>`).join('')}</div>`, { title: 'Objectif de la semaine' });
    s.onAction = (a, el) => { if (a === 'goal-set') { S.settings.weeklyGoal = +el.dataset.v; save(); closeSheet(s); render(); haptic('success'); return true; } };
  },
  'dash-table': el => {
    const t = $('#d-vol-table'), c = $('#d-vol'), on = t.hidden;
    t.hidden = !on; c.hidden = on; $('#d-vol-tip').hidden = on;
    el.setAttribute('aria-pressed', String(on)); el.querySelector('span').textContent = on ? 'Graphe' : 'Tableau'; haptic('light');
  },
  'pick-prog-ex': () => {
    const freq = exFrequency(); const ids = Object.keys(freq).sort((a, b) => freq[b] - freq[a]);
    const s = openSheet(`<div class="ex-list">${ids.map(id => { const e = exById(id); return `<div class="ex-item" data-a="pp" data-id="${esc(id)}" role="button" tabindex="0">${avatar(e)}<div class="tx"><b>${esc(e.name)}</b><span>${freq[id]} séance${freq[id] > 1 ? 's' : ''}</span></div><div class="chev">${ICON.chev}</div></div>`; }).join('')}</div>`, { title: 'Choisir un exercice', full: ids.length > 6 });
    s.onAction = (a, el) => { if (a === 'pp') { S.ui.progEx = el.dataset.id; save(); closeSheet(s); render(true); return true; } };
  },
  'set-prog-ex': el => { S.ui.progEx = el.dataset.id; save(); render(); window.scrollTo({ top: 0, behavior: 'smooth' }); },
  'see-progress': el => { S.ui.progEx = el.dataset.id; closeAll(); save(); setTab('progression'); },
  'add-to-active': el => { if (!S.active) return; const ne = makeEx(el.dataset.id); S.active.exercises.push(ne); S.active.focus = ne.uid; fSet = null; save(); closeAll(); S.ui.tab = 'seance'; render(true); toast('Ajouté à ta séance'); },
  'muscle': el => { S.ui.muscle = el.dataset.m; save(); $$('[data-a="muscle"]').forEach(b => b.classList.toggle('on', b === el)); $('#ex-list').innerHTML = exListHtml(exFilter, S.ui.muscle, 'open'); el.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' }); },
  'ex-open': el => openExercise(el.dataset.id),
  'ex-prefs': el => { const id = el.dataset.id; closeAll(); exPrefsSheet(id, () => { render(); openExercise(id); }); },
  'plates': el => { const id = el.dataset.id; closeAll(); platesSheet(id); },
  'coach-why': el => { const e = findEx(el.dataset.ex); const c = e && coachFor(e.exId); if (c) coachSheet(e, c); },
  'new-ex': () => newExerciseSheet(null),
  'ex-edit': el => { const ex = S.custom.find(e => e.id === el.dataset.id); if (!ex) return; closeAll(); newExerciseSheet(() => { render(); openExercise(ex.id); }, '', ex); },
  'del-ex': el => {
    const ex = S.custom.find(e => e.id === el.dataset.id); if (!ex) return;
    const progBefore = JSON.parse(JSON.stringify(S.programs));
    ex.archived = true; // archivé : l'historique garde son nom
    S.programs.forEach(p => { p.items = p.items.filter(i => i.exId !== ex.id); });
    invalidate(); save(); closeAll(); render();
    toast(`${ex.name} supprimé`, { undo: () => { ex.archived = false; S.programs = progBefore; invalidate(); save(); render(); } });
  },
  'close-sheet': el => { const s = stack.find(x => x.el.contains(el)); closeSheet(s); },
};
function closeAll() { while (stack.length) closeSheet(); }
function resumeOrWarn() { S.ui.tab = 'seance'; render(true); toast('Une séance est déjà en cours'); }

document.addEventListener('click', ev => {
  const tab = ev.target.closest('.tab');
  if (tab) { setTab(tab.dataset.tab); return; }
  const el = ev.target.closest('[data-a]'); if (!el) return;
  if (el.disabled) return;
  const a = el.dataset.a;
  const top = stack[stack.length - 1];
  if (top && top.el.contains(el) && top.onAction && top.onAction(a, el)) return;
  if (actions[a]) actions[a](el, ev);
});
// le bouton « lancer » d'une carte programme ne doit pas ouvrir le menu de la carte
document.addEventListener('click', ev => {
  const go = ev.target.closest('.go'); if (!go) return;
  ev.stopImmediatePropagation(); ev.preventDefault();
  actions['start-prog'](go);
}, true);
document.addEventListener('keydown', ev => {
  if (ev.key === 'Escape' && stack.length) { closeSheet(); return; }
  if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.matches && ev.target.matches('[role="button"][data-a]')) { ev.preventDefault(); ev.target.click(); return; }
  if (ev.key !== 'Enter') return;
  const t = ev.target; if (!t.classList || !t.classList.contains('set-in')) return;
  ev.preventDefault();
  if (t.dataset.f === 'w') { const r = t.closest('.set-row').querySelector('[data-f="r"]'); r.focus(); }
  else { t.blur(); checkSet(t.closest('.set-row')); }
});
document.addEventListener('input', ev => {
  const f = ev.target.dataset.f; if (!f) return;
  if (f === 'wo-name') { if (S.active) { S.active.name = ev.target.value.slice(0, 80); save(); } return; }
  if (f === 'ex-search') { exFilter = ev.target.value; $('#ex-list').innerHTML = exListHtml(exFilter, S.ui.muscle, 'open'); return; }
  if (f === 'w' || f === 'r') {
    const row = ev.target.closest('.set-row'); const e = findEx(row.dataset.ex); if (!e) return; const s = e.sets[+row.dataset.i]; if (!s) return;
    const v = num(ev.target.value);
    if (f === 'w') s.w = v == null ? null : Math.max(0, Math.min(2000, fromU(v))); else s.r = v == null ? null : Math.max(0, Math.min(1000, Math.round(v)));
    save();
  }
});
document.addEventListener('focusin', ev => {
  if (ev.target.classList && ev.target.classList.contains('set-in')) setTimeout(() => ev.target.select && ev.target.select(), 0);
});

/* ---------------- Démarrage ---------------- */
async function boot() {
  let d = null;
  try { d = await Store.load(); } catch (e) { Diag.add('lecture des données', e); d = null; }
  if (window.FonteVision) await window.FonteVision.ready.catch(e => Diag.add('photos apprises', e));
  await Gym.ready;
  S = d ? Store.sanitize(d, defaults) : defaults();
  invalidate(); applySettings(); bindSwipe();
  render(true);
  document.body.classList.add('ready');
  if (S.active) startClock();
  if (!d) save();
}
boot();
// la nouvelle version est proposée sur l'accueil, jamais pendant une séance
Diag.onUpdate = () => { if (S.ui.tab === 'seance' && !S.active && !stack.length && document.body.classList.contains('ready')) render(); };
Diag.watch();
window.__fonte = { get state() { return S; } };
