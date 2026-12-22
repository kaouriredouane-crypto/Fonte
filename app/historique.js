/* Fonte — historique, correction d'une séance.
   Les fichiers de app/ partagent la même portée et se chargent dans l'ordre d'index.html. */
'use strict';

/* ---------------- Historique ---------------- */
const HIST_PAGE = 30;
let histShown = HIST_PAGE, histIO = null; // séances affichées ; gardé quand l'écran se redessine
function viewHistory() {
  if (histIO) { histIO.disconnect(); histIO = null; }
  const ws = sorted();
  if (!ws.length) return `<div class="header"><div><div class="eyebrow">Ton parcours</div><h1>Historique</h1></div></div>
    <div class="card empty"><div class="big">📅</div><h3>Pas encore de séance</h3><p>Tes séances terminées apparaîtront ici, avec le détail de chaque série.</p>
      <button class="btn btn-ghost btn-block" data-a="past-wo" style="margin-top:14px">${ICON.plus} Ajouter une séance passée</button></div>`;
  const weeks = 18;
  const end = startOfWeek(Date.now()); end.setDate(end.getDate() + 7);
  const start = new Date(end); start.setDate(start.getDate() - weeks * 7);
  const perDay = {};
  const dayId = {};
  ws.forEach(w => { const k = dayKey(w.start); perDay[k] = (perDay[k] || 0) + volume(w); if (!dayId[k]) dayId[k] = w.id; });
  const vals = Object.values(perDay).sort((a, b) => a - b);
  const q = p => vals[Math.floor((vals.length - 1) * p)] || 0;
  const cells = [];
  const now = Date.now();
  for (let i = 0; i < weeks * 7; i++) {
    const d = new Date(start); d.setDate(d.getDate() + i);
    const v = perDay[dayKey(d)];
    let cl = '';
    if (d.getTime() > now) cl = 'fut';
    else if (v != null) cl = v >= q(.66) ? 'l3' : v >= q(.33) ? 'l2' : 'l1';
    const id = dayId[dayKey(d)];
    cells.push(id ? `<i class="${cl}" data-a="hist-open" data-id="${esc(id)}" role="button" tabindex="-1" aria-label="${esc(cap(DF.format(d)))}" style="animation-delay:${Math.floor(i / 7) * 18}ms"></i>` : `<i class="${cl}" style="animation-delay:${Math.floor(i / 7) * 18}ms"></i>`);
  }
  const last30 = ws.filter(w => w.start > now - 30 * DAY);
  const totalT = ws.reduce((a, w) => a + (w.end - w.start), 0);

  return `<div class="header"><div><div class="eyebrow">Ton parcours</div><h1>Historique</h1></div>
      <button class="icon-btn" data-a="past-wo" aria-label="Ajouter une séance passée">${ICON.plus}</button></div>
    <div class="card heat"><div class="heat-grid">${cells.join('')}</div>
      <div class="heat-foot num"><span><b>${ws.length}</b> séances au total</span><span><b>${last30.length}</b> sur 30 jours</span><span><b>${Math.round(totalT / 36e5)}</b> h</span></div></div>
    <div class="stagger" id="hist-list">${histRows(ws, 0, histShown)}</div>${histShown < ws.length ? '<div id="hist-more"></div>' : ''}`;
}
/** Lignes de l'historique de a à b, avec un titre à chaque changement de mois. */
function histRows(ws, a, b) {
  const month = w => cap(DM.format(new Date(w.start)));
  let prev = a ? month(ws[a - 1]) : '', list = '';
  ws.slice(a, b).forEach(w => {
    const m = month(w), d = new Date(w.start), names = w.exercises.map(e => exById(e.exId).name);
    if (m !== prev) { list += `<div class="month">${m}</div>`; prev = m; }
    list += `<div class="hist press" data-a="hist-open" data-id="${esc(w.id)}">
      <div class="date"><b class="num">${d.getDate()}</b><span>${WD.format(d).replace('.', '')}</span></div>
      <div class="card"><h4>${esc(w.name)}${w.prs && w.prs.length ? `<span class="pr-badge">${w.prs.length} PR</span>` : ''}</h4>
        <div class="pills num"><span>⏱ ${durLong(w.end - w.start)}</span><span>🏋️ ${fmtK(volume(w))}</span><span>${doneSets(w)} série${doneSets(w) > 1 ? 's' : ''}</span></div>
        <div class="exs">${esc(names.slice(0, 4).join(' · '))}${names.length > 4 ? ` · +${names.length - 4}` : ''}</div></div>
    </div>`;
  });
  return list;
}
/** La suite de l'historique s'ajoute un écran avant d'arriver en bas. */
function mountHistory() {
  const more = $('#hist-more'); if (!more) return;
  histIO = new IntersectionObserver(en => {
    if (!en.some(x => x.isIntersecting)) return;
    const ws = sorted(), from = histShown; histShown += HIST_PAGE;
    $('#hist-list').insertAdjacentHTML('beforeend', histRows(ws, from, histShown));
    // l'observateur ne signale que les changements : on le relance tant que le repère reste proche
    histIO.disconnect(); if (histShown < ws.length) histIO.observe(more); else more.remove();
  }, { rootMargin: '900px 0px' });
  histIO.observe(more);
}
function openHistory(id) {
  const w = S.workouts.find(x => x.id === id); if (!w) return;
  const body = w.exercises.map(e => {
    const ex = exById(e.exId);
    const sg = ssInfo(e, w.exercises);
    return `<div class="detail-ex ${sg ? 'ss' : ''}"><h5>${esc(ex.name)}${sg ? `<span class="ss-mini">Supersérie ${sg.letter}</span>` : ''}</h5>${e.note ? `<div class="ex-note">📝 ${esc(e.note)}</div>` : ''}
      ${detailSets(e.sets)}</div>`;
  }).join('');
  openSheet(`
    <p class="muted" style="margin:0 0 14px">${cap(DF.format(new Date(w.start)))} · ${durLong(w.end - w.start)} · ${fmtK(volume(w))}</p>
    ${w.prs && w.prs.length ? `<div class="pr-list" style="margin-bottom:16px">${w.prs.map(p => `<div class="pr-line"><span class="ic">🏆</span><b>${esc(p.name)}</b><span>${esc(p.kind)} · ${esc(p.val)}</span></div>`).join('')}</div>` : ''}
    ${w.note ? `<div class="card" style="margin-bottom:16px">📝 ${esc(w.note)}</div>` : ''}
    ${body}
    <div class="menu" style="margin-top:8px">
      <button data-a="redo" data-id="${esc(w.id)}">${ICON.play.replace('<svg', '<svg style="fill:currentColor;stroke:none"')} Refaire cette séance</button>
      <button data-a="fix-wo" data-id="${esc(w.id)}">${ICON.note} Corriger la séance</button>
      <button data-a="save-as-prog" data-id="${esc(w.id)}">${ICON.copy} Enregistrer comme programme</button>
      <button class="danger" data-a="del-wo" data-id="${esc(w.id)}">${ICON.trash} Supprimer la séance</button>
    </div>`, { title: esc(w.name), full: true });
}

/* ---------------- Corriger ou ajouter une séance passée ---------------- */
const localIso = t => new Date(t - new Date(t).getTimezoneOffset() * 6e4).toISOString();
function workoutEditor(id, draft) {
  const old = id ? S.workouts.find(x => x.id === id) : null; if (id && !old) return;
  const d = draft || (old ? JSON.parse(JSON.stringify(old)) : { id: uid(), name: 'Séance', start: Date.now() - DAY, end: Date.now() - DAY + 36e5, note: '', exercises: [], prs: [] });
  let dirty = !!draft, saved = false;
  const today = localIso(Date.now()).slice(0, 10);
  const s = openSheet('<div id="we"></div>', { title: old ? 'Corriger la séance' : 'Séance passée', full: true, foot: `<button class="btn btn-primary btn-block" data-a="we-save">Enregistrer</button>`,
    onClose: () => { if (dirty && !saved) toast('Modifications non enregistrées', { undo: () => workoutEditor(id, d), label: 'Reprendre' }); } });
  const draw = () => {
    const iso = localIso(d.start);
    $('#we', s.el).innerHTML = `
      <div class="field"><label for="we-name">Nom</label><input id="we-name" maxlength="80" value="${esc(d.name)}"></div>
      <div class="we-when"><div class="field"><label for="we-date">Date</label><input id="we-date" type="date" max="${today}" value="${iso.slice(0, 10)}"></div>
        <div class="field"><label for="we-time">Début</label><input id="we-time" type="time" value="${iso.slice(11, 16)}"></div>
        <div class="field"><label for="we-min">Minutes</label><input id="we-min" class="num" inputmode="numeric" value="${Math.max(1, Math.round((d.end - d.start) / 6e4))}"></div></div>
      ${!d.exercises.length && S.programs.length ? `<div class="field"><label>Partir d'un programme</label><div class="we-prog">${S.programs.map(x => `<button class="chip" data-a="we-prog" data-id="${esc(x.id)}">${esc(x.name)}</button>`).join('')}</div></div>` : ''}
      ${d.exercises.map((e, i) => `<div class="card we-ex"><div class="we-top"><b>${esc(exById(e.exId).name)}</b><button class="we-x" data-a="we-delex" data-e="${i}" aria-label="Retirer ${esc(exById(e.exId).name)}">${ICON.trash}</button></div>
        ${e.sets.map((x, j) => `<div class="we-set"><span>${x.t ? SET_TYPES[x.t].l : e.sets.slice(0, j).filter(y => y.t !== 'w').length + 1}</span>
          <label><input class="set-in" data-we="w" data-e="${i}" data-s="${j}" inputmode="decimal" placeholder="0" aria-label="Charge en ${uL()}, série ${j + 1}" value="${x.w != null ? esc(fw(x.w)) : ''}"><em>${uL()}</em></label>
          <label><input class="set-in" data-we="r" data-e="${i}" data-s="${j}" inputmode="numeric" placeholder="—" aria-label="Répétitions, série ${j + 1}" value="${x.r != null ? esc(x.r) : ''}"><em>rép.</em></label>
          <button class="we-x" data-a="we-delset" data-e="${i}" data-s="${j}" aria-label="Supprimer la série ${j + 1}">${ICON.x}</button></div>`).join('')}
        <button class="add-set" data-a="we-addset" data-e="${i}">${ICON.plus} Ajouter une série</button></div>`).join('')}
      <button class="btn btn-ghost btn-block" data-a="we-addex">${ICON.plus} Ajouter un exercice</button>
      <div class="field" style="margin-top:16px"><label for="we-note">Note</label><textarea id="we-note" maxlength="2000">${esc(d.note || '')}</textarea></div>`;
  };
  // les champs sont relus à chaque frappe : rien n'est perdu quand la feuille se redessine ou se ferme
  s.el.addEventListener('input', ev => {
    const t = ev.target; dirty = true;
    if (t.dataset.we) { const x = d.exercises[+t.dataset.e].sets[+t.dataset.s], v = num(t.value); if (t.dataset.we === 'w') x.w = v == null ? null : Math.max(0, Math.min(2000, fromU(v))); else x.r = v == null ? null : Math.max(0, Math.min(1000, Math.round(v))); return; }
    if (t.id === 'we-name') { d.name = t.value; return; }
    if (t.id === 'we-note') { d.note = t.value; return; }
    const dv = $('#we-date', s.el).value, tv = $('#we-time', s.el).value || '12:00', len = Math.max(1, Math.min(1440, num($('#we-min', s.el).value) || 60)) * 6e4;
    const st = dv ? new Date(`${dv}T${tv}`).getTime() : NaN; if (isFinite(st)) { d.start = st; d.end = st + len; }
  });
  const blank = (exId, n) => ({ exId, note: '', sets: [...Array(n)].map(() => ({ w: null, r: null, done: true })) });
  s.onAction = (a, el) => {
    const e = d.exercises[+el.dataset.e];
    if (a === 'we-save') {
      if (d.start > Date.now()) { toast('La date est dans le futur'); haptic('warn'); return true; }
      const o = JSON.parse(JSON.stringify(d)); o.name = o.name.trim() || 'Séance'; o.note = (o.note || '').trim();
      const skipped = o.exercises.reduce((n, x) => n + x.sets.filter(y => !y.r && y.w).length, 0);
      if (skipped) { toast(`Répétitions manquantes sur ${skipped} série${skipped > 1 ? 's' : ''}`); haptic('warn'); return true; }
      const clean = Store.sanitize(Object.assign({}, S, { workouts: [o] }), defaults).workouts[0];
      if (!clean) { toast('Ajoute au moins une série avec ses répétitions'); haptic('warn'); return true; }
      const before = JSON.parse(JSON.stringify(S.workouts));
      const ids = clean.exercises.concat(old ? old.exercises : []).map(x => x.exId);
      S.workouts = S.workouts.filter(x => x.id !== clean.id).concat(clean);
      refreshPrs(ids, Math.min(clean.start, old ? old.start : clean.start));
      saved = true; invalidate(); save(true); closeAll(); render(); haptic('success');
      toast(old ? 'Séance corrigée' : 'Séance ajoutée', { undo: () => { S.workouts = before; invalidate(); save(true); render(); } });
      return true;
    }
    if (a === 'we-addex') { pickExercises(ids => { dirty = true; ids.forEach(x => d.exercises.push(blank(x, 3))); draw(); }); return true; }
    if (a === 'we-prog') { const g = S.programs.find(x => x.id === el.dataset.id); if (g) { dirty = true; d.name = g.name; d.exercises = g.items.map(x => Object.assign(blank(x.exId, x.sets), x.ss ? { ss: x.ss } : {})); draw(); } return true; }
    if (a === 'we-addset') { dirty = true; const l = e.sets[e.sets.length - 1]; e.sets.push({ w: l ? l.w : null, r: l ? l.r : null, done: true }); draw(); haptic('light'); return true; }
    if (a === 'we-delset') { dirty = true; e.sets.splice(+el.dataset.s, 1); if (!e.sets.length) d.exercises.splice(+el.dataset.e, 1); draw(); haptic('light'); return true; }
    if (a === 'we-delex') { dirty = true; d.exercises.splice(+el.dataset.e, 1); draw(); haptic('light'); return true; }
  };
  draw();
}
