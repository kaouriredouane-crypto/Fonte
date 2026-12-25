/* Fonte — liste, fiche, sélecteur, programmes.
   Les fichiers de app/ partagent la même portée et se chargent dans l'ordre d'index.html. */
'use strict';

/* ---------------- Exercices ---------------- */
function exListHtml(filter, muscle, mode, picked, gymOnly) {
  const flat = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''), words = flat(filter || '').split(/\s+/).filter(Boolean);
  // chaque mot doit être dans le nom, ou commencer un mot du muscle ou des synonymes (« obliques », « swiss ball »)
  const hit = e => { const n = flat(e.name), k = ' ' + flat(`${(MUSCLE[e.muscle] || {}).name || ''} ${e.kw || ''}`); return words.every(w => n.includes(w) || k.includes(' ' + w)); };
  const list = listEx().filter(e => (!gymOnly || inGym(e)) && (muscle === 'all' || e.muscle === muscle) && hit(e));
  const freq = exFrequency();
  let html = '';
  MUSCLES.forEach(m => {
    const items = list.filter(e => e.muscle === m.id).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
    if (!items.length) return;
    html += `<div class="ex-group">${esc(m.name)}</div>`;
    items.forEach(e => {
      const on = picked && picked.includes(e.id);
      html += `<div class="ex-item ${on ? 'picked' : ''}" data-a="${mode === 'pick' ? 'pick-toggle' : mode === 'one' ? 'pick-one' : 'ex-open'}" data-id="${esc(e.id)}" role="button" tabindex="0">
        ${avatar(e)}
        <div class="tx"><b>${esc(e.name)}</b><span>${esc(e.equip || '')}${/^obliques/.test(e.kw || '') ? ' · obliques' : ''}${freq[e.id] ? ` · ${freq[e.id]} séance${freq[e.id] > 1 ? 's' : ''}` : ''}${e.custom ? ' · perso' : ''}</span></div>
        ${mode === 'pick' ? `<div class="sel">${ICON.check}</div>` : `<div class="chev">${ICON.chev}</div>`}</div>`;
    });
  });
  return html || `<div class="empty"><h3>Aucun résultat</h3><p>${gymOnly ? 'Aucune machine de ta salle ne correspond. Retire le filtre « Ma salle » pour tout voir.' : 'Crée cet exercice avec le bouton +.'}</p></div>`;
}
function chipsHtml(sel, action = 'muscle', withAll = true) {
  return `<div class="chips">${withAll ? `<button class="chip ${sel === 'all' ? 'on' : ''}" data-a="${action}" data-m="all">Tous</button>` : ''}${MUSCLES.map(m => `<button class="chip ${sel === m.id ? 'on' : ''}" data-a="${action}" data-m="${m.id}">${esc(m.name)}</button>`).join('')}</div>`;
}
let exFilter = '';
function viewExercises() {
  return `<div class="header"><div><div class="eyebrow">${listEx().length} exercices</div><h1>Exercices</h1></div>
      <button class="icon-btn" data-a="new-ex" aria-label="Créer un exercice">${ICON.plus}</button></div>
    <div class="search">${ICON.search}<input data-f="ex-search" placeholder="Rechercher un exercice" value="${esc(exFilter)}" autocomplete="off" aria-label="Rechercher un exercice"></div>
    ${gymCard()}
    ${chipsHtml(S.ui.muscle)}
    <div class="ex-list" id="ex-list">${exListHtml(exFilter, S.ui.muscle, 'open')}</div>`;
}
function openExercise(id) {
  const ex = exById(id); const best = bestFor(id);
  const hist = sorted().filter(w => w.exercises.some(e => e.exId === id)).slice(0, 8);
  const body = hist.length ? hist.map(w => {
    const e = w.exercises.find(x => x.exId === id);
    return `<div class="detail-ex"><h5 style="color:var(--text-2);font-size:14px">${cap(DF.format(new Date(w.start)))}</h5>${detailSets(e.sets)}</div>`;
  }).join('') : `<div class="empty"><h3>Jamais fait pour l'instant</h3><p>Ajoute-le à une séance pour suivre tes charges.</p></div>`;
  const V = window.FonteVision; const nPh = V ? V.countFor(id) : 0;
  openSheet(`
    ${Illus.has(id) ? `<div class="ex-hero">${drawing(ex, true)}</div>` : ''}
    <div class="ex-meta"><p class="muted">${esc((MUSCLE[ex.muscle] || {}).name || '')}${ex.equip ? ' · ' + esc(ex.equip) : ''}</p>${ex.custom ? `<button class="chip" data-a="ex-edit" data-id="${esc(id)}">Modifier</button>` : ''}</div>
    ${prefsCard(id)}
    ${hist.length ? `<div class="prs" style="margin-bottom:18px"><div class="pr-card"><div class="l">Charge max</div><div class="v">${fw(best.max)}<small>${uL()}</small></div></div><div class="pr-card"><div class="l">1RM estimé</div><div class="v">${fw(best.e1rm)}<small>${uL()}</small></div></div></div>` : ''}
    ${body}
    <div class="menu" style="margin-top:8px">
      ${ex.custom ? `<button data-a="ex-edit" data-id="${esc(id)}">${ICON.edit} Modifier l'exercice</button>` : ''}
      <button data-a="ex-prefs" data-id="${esc(id)}">${ICON.gear} Réglages de l'exercice</button>
      ${['Barre', 'Machine'].includes(ex.equip) ? `<button data-a="plates" data-id="${esc(id)}">${ICON.plates} Calculer les disques</button>` : ''}
      ${hist.length ? `<button data-a="see-progress" data-id="${esc(id)}">${ICON.flag} Voir la courbe de progression</button>` : ''}
      ${S.active ? `<button data-a="add-to-active" data-id="${esc(id)}">${ICON.plus} Ajouter à la séance en cours</button>` : ''}
      ${nPh ? `<button data-a="forget-photos" data-id="${esc(id)}">${ICON.camera} Oublier ${nPh} photo${nPh > 1 ? 's' : ''} de la machine</button>` : ''}
      ${ex.custom ? `<button class="danger" data-a="del-ex" data-id="${esc(id)}">${ICON.trash} Supprimer cet exercice</button>` : ''}
    </div>`, { title: esc(ex.name), full: true });
}
/** Création, ou modification si `edit` (exercice perso). Les séances ne gardent que l'identifiant : changer le muscle vaut donc aussi pour tout l'historique. */
function newExerciseSheet(onDone, presetName, edit = null) {
  let muscle = edit ? edit.muscle : ''; // rien de coché d'avance : un oubli rangerait l'exercice dans le mauvais muscle
  const eq0 = edit ? edit.equip : 'Barre', nW = edit ? exFrequency()[edit.id] || 0 : 0;
  const s = openSheet(`
    <div class="field"><label for="nx-name">Nom</label><input id="nx-name" maxlength="60" placeholder="Ex. Développé Larsen" value="${esc(edit ? edit.name : presetName || '')}"></div>
    <div class="field"><label>Muscle principal</label>${chipsHtml(muscle, 'nx-muscle', false)}</div>
    <div class="field"><label>Matériel</label><div class="seg" id="nx-eq">${['Barre', 'Haltères', 'Machine', 'Poulie', 'Poids du corps'].map(e => `<button class="${e === eq0 ? 'on' : ''}" data-a="nx-eq" data-v="${e}" style="font-size:12.5px">${e === 'Poids du corps' ? 'Corps' : e}</button>`).join('')}</div></div>${nW ? `<p class="muted">${nW > 1 ? `Les ${nW} séances déjà enregistrées suivront` : 'La séance déjà enregistrée suivra'} : bilan, silhouette et tableau de bord sont recalculés. Charges et records ne changent pas.</p>` : ''}`,
    { title: edit ? 'Modifier l\'exercice' : 'Nouvel exercice', foot: `<button class="btn btn-primary btn-block" data-a="nx-save">${edit ? 'Enregistrer' : 'Créer l\'exercice'}</button>` });
  s.onAction = (a, el) => {
    if (a === 'nx-muscle') { muscle = el.dataset.m; $$('[data-a="nx-muscle"]', s.el).forEach(b => b.classList.toggle('on', b === el)); haptic('light'); return true; }
    if (a === 'nx-eq') { $$('[data-a="nx-eq"]', s.el).forEach(b => b.classList.toggle('on', b === el)); haptic('light'); return true; }
    if (a === 'nx-save') {
      const name = $('#nx-name', s.el).value.trim().slice(0, 60);
      if (!name) { $('#nx-name', s.el).focus(); toast('Donne un nom à l\'exercice'); return true; }
      if (!muscle) { toast('Choisis le muscle principal'); return true; }
      const eq = ($('[data-a="nx-eq"].on', s.el) || {}).dataset;
      if (edit) {
        const put = v => { const x = S.custom.find(e => e.id === edit.id); if (x) Object.assign(x, v); invalidate(); save(); };
        const before = { name: edit.name, muscle: edit.muscle, equip: edit.equip };
        put({ name, muscle, equip: eq ? eq.v : edit.equip }); closeSheet(s); haptic('success');
        toast(before.muscle === muscle ? 'Exercice modifié' : `Rangé dans ${MUSCLE[muscle].name}`, { undo: () => { put(before); closeAll(); render(); } });
        if (onDone) onDone(edit); else render();
        return true;
      }
      const ex = { id: 'c-' + uid(), name, muscle, equip: eq ? eq.v : '', custom: true, archived: false };
      S.custom.push(ex); invalidate(); save(); closeSheet(s); toast('Exercice créé'); haptic('success');
      if (onDone) onDone(ex); else render();
      return true;
    }
  };
  setTimeout(() => { const i = $('#nx-name', s.el); if (i && !presetName && !edit) i.focus(); }, 350);
}

/* ---------------- Sélecteur d'exercices ---------------- */
function pickExercises(onDone, opts = {}) {
  const picked = []; let filter = '', muscle = 'all';
  const multi = opts.multi !== false;
  let only = !opts.any && gymOn();
  const s = openSheet(`
    <div class="search">${ICON.search}<input id="pk-search" placeholder="Rechercher" autocomplete="off" aria-label="Rechercher"></div>
    ${chipsHtml('all', 'pk-muscle')}
    ${S.gym.length && !opts.any ? `<button class="chip gym-chip ${only ? 'on' : ''}" data-a="pk-gym" aria-pressed="${only}">Ma salle seulement</button>` : ''}
    <div class="ex-list" id="pk-list">${exListHtml('', 'all', multi ? 'pick' : 'one', picked, only)}</div>`,
    { title: esc(opts.title || 'Ajouter des exercices'), full: true, right: `<button class="x" data-a="pk-new">Créer</button>`, foot: multi ? `<button class="btn btn-primary btn-block" data-a="pk-done" id="pk-done" disabled style="opacity:.45">Ajouter</button>` : '' });
  const refresh = () => { $('#pk-list', s.el).innerHTML = exListHtml(filter, muscle, multi ? 'pick' : 'one', picked, only); };
  const updBtn = () => { const b = $('#pk-done', s.el); if (!b) return; b.disabled = !picked.length; b.style.opacity = picked.length ? 1 : .45; b.textContent = picked.length ? `Ajouter ${picked.length} exercice${picked.length > 1 ? 's' : ''}` : 'Ajouter'; };
  $('#pk-search', s.el).addEventListener('input', e => { filter = e.target.value; refresh(); });
  s.onAction = (a, el) => {
    if (a === 'pk-gym') { only = !only; el.classList.toggle('on', only); el.setAttribute('aria-pressed', only); refresh(); haptic('light'); return true; }
    if (a === 'pk-muscle') { muscle = el.dataset.m; $$('[data-a="pk-muscle"]', s.el).forEach(b => b.classList.toggle('on', b === el)); refresh(); return true; }
    if (a === 'pick-toggle') { const id = el.dataset.id; const k = picked.indexOf(id); if (k >= 0) picked.splice(k, 1); else picked.push(id); el.classList.toggle('picked', k < 0); haptic('light'); updBtn(); return true; }
    if (a === 'pick-one') { closeSheet(s); onDone([el.dataset.id]); return true; }
    if (a === 'pk-done') { if (!picked.length) return true; closeSheet(s); onDone(picked.slice()); return true; }
    if (a === 'pk-new') { newExerciseSheet(ex => { if (multi) { picked.push(ex.id); refresh(); updBtn(); } else { closeSheet(s); onDone([ex.id]); } }, filter); return true; }
  };
}

/* ---------------- Programmes ---------------- */
function editProgram(id, seed) {
  const orig = id ? S.programs.find(p => p.id === id) : null;
  const P = orig ? JSON.parse(JSON.stringify(orig)) : (seed || { id: 'p-' + uid(), name: '', color: COLORS[S.programs.length % COLORS.length], items: [] });
  const s = openSheet('<div id="pe"></div>', { title: orig ? 'Modifier le programme' : 'Nouveau programme', full: true, foot: `<button class="btn btn-primary btn-block" data-a="pe-save">Enregistrer</button>` });
  const draw = () => {
    $('#pe', s.el).innerHTML = `
      <div class="field"><label for="pe-name">Nom</label><input id="pe-name" maxlength="60" placeholder="Ex. Haut du corps" value="${esc(P.name)}"></div>
      <div class="field"><label>Couleur</label><div class="colors">${COLORS.map(c => `<button class="${c === P.color ? 'on' : ''}" style="background:${c}" data-a="pe-color" data-c="${c}" aria-label="Couleur ${c}"></button>`).join('')}</div></div>
      <div class="field"><label>Exercices</label>
      ${P.items.map((it, i) => { const ex = exById(it.exId); return `<div class="pe-row">
        <div class="mv"><button data-a="pe-up" data-i="${i}" aria-label="Monter">${ICON.up}</button><button data-a="pe-down" data-i="${i}" aria-label="Descendre">${ICON.down}</button></div>
        <div class="tx"><b>${esc(ex.name)}</b><span>${esc((MUSCLE[ex.muscle] || {}).name || '')}</span></div>
        <div class="stepper"><button data-a="pe-minus" data-i="${i}" aria-label="Une série de moins">−</button><b class="num">${it.sets}</b><button data-a="pe-plus" data-i="${i}" aria-label="Une série de plus">+</button></div>
        <button class="rm" data-a="pe-rm" data-i="${i}" aria-label="Retirer">${ICON.x}</button></div>`; }).join('')}
      <button class="btn btn-ghost btn-block" data-a="pe-add" style="margin-top:4px">${ICON.plus} Ajouter des exercices</button></div>
      ${orig ? `<button class="btn btn-danger btn-block" data-a="pe-del" style="margin-top:8px">Supprimer le programme</button>` : ''}`;
    $('#pe-name', s.el).addEventListener('input', e => { P.name = e.target.value; });
  };
  draw();
  s.onAction = (a, el) => {
    const i = +el.dataset.i;
    if (a === 'pe-color') { P.color = COLORS.includes(el.dataset.c) ? el.dataset.c : P.color; draw(); haptic('light'); return true; }
    if (a === 'pe-plus') { P.items[i].sets = Math.min(12, P.items[i].sets + 1); draw(); haptic('light'); return true; }
    if (a === 'pe-minus') { P.items[i].sets = Math.max(1, P.items[i].sets - 1); draw(); haptic('light'); return true; }
    if (a === 'pe-rm') { P.items.splice(i, 1); draw(); return true; }
    if (a === 'pe-up' && i > 0) { [P.items[i - 1], P.items[i]] = [P.items[i], P.items[i - 1]]; draw(); return true; }
    if (a === 'pe-down' && i < P.items.length - 1) { [P.items[i + 1], P.items[i]] = [P.items[i], P.items[i + 1]]; draw(); return true; }
    if (a === 'pe-up' || a === 'pe-down') return true;
    if (a === 'pe-add') { pickExercises(ids => { ids.forEach(x => P.items.push({ exId: x, sets: 3 })); draw(); }); return true; }
    if (a === 'pe-del') { closeSheet(s); deleteProgram(P.id); return true; }
    if (a === 'pe-save') {
      P.name = P.name.trim().slice(0, 60);
      if (!P.name) { $('#pe-name', s.el).focus(); toast('Donne un nom au programme'); return true; }
      if (!P.items.length) { toast('Ajoute au moins un exercice'); return true; }
      const k = S.programs.findIndex(p => p.id === P.id);
      if (k >= 0) S.programs[k] = P; else S.programs.push(P);
      save(); closeSheet(s); if (S.ui.tab !== 'seance') S.ui.tab = 'seance'; render(); toast('Programme enregistré'); haptic('success');
      return true;
    }
  };
}
function deleteProgram(id) {
  const k = S.programs.findIndex(p => p.id === id); if (k < 0) return;
  const p = S.programs[k];
  S.programs.splice(k, 1); save(); render();
  toast(`Programme « ${p.name} » supprimé`, { undo: () => { S.programs.splice(Math.min(k, S.programs.length), 0, p); save(); render(); } });
}
function programMenu(id) {
  const p = S.programs.find(x => x.id === id); if (!p) return;
  openSheet(`<div class="menu">
    <button data-a="start-prog" data-id="${esc(id)}">${ICON.play.replace('<svg', '<svg style="fill:currentColor;stroke:none"')} Lancer la séance</button>
    ${missingIn(p).length ? `<button data-a="adapt-prog" data-id="${esc(id)}">${ICON.swap} Adapter à ma salle (${missingIn(p).length} à remplacer)</button>` : ''}
    <button data-a="edit-prog" data-id="${esc(id)}">${ICON.edit} Modifier</button>
    <button data-a="dup-prog" data-id="${esc(id)}">${ICON.copy} Dupliquer</button>
    <button class="danger" data-a="del-prog" data-id="${esc(id)}">${ICON.trash} Supprimer</button></div>`, { title: esc(p.name) });
}
