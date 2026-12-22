/* Fonte — photo, Ma salle, adaptation.
   Les fichiers de app/ partagent la même portée et se chargent dans l'ordre d'index.html. */
'use strict';

/* ---------------- Saisie par photo ---------------- */
function photoFlow(targetUid) {
  const V = window.FonteVision;
  if (!S.active) newWorkout('Séance libre', []);
  const target = targetUid ? findEx(targetUid) : null;
  let exId = target ? target.exId : null;
  const s = openSheet('<div id="ph"></div>', { title: target ? 'Lire la charge' : 'Ajouter par photo', full: true });
  const box = () => $('#ph', s.el);
  const camBtn = (id, label, sub) => `<label class="ph-shot press"><input type="file" accept="image/*" capture="environment" id="${id}" hidden>
    <div class="ph-ic">${ICON.camera}</div><b>${label}</b><span>${sub}</span></label>`;
  const steps = n => `<div class="ph-steps"><i class="${n >= 1 ? 'on' : ''}"></i><i class="${n >= 2 ? 'on' : ''}"></i></div>`;
  const busy = (img, txt) => { box().innerHTML = `${img ? `<img class="ph-img" src="${img}" alt="">` : ''}<div class="ph-busy"><span class="spin"></span><span id="ph-txt" role="status">${esc(txt)}</span></div>
    <button class="btn btn-ghost btn-block" data-a="${exId ? 'ph-skip' : 'ph-manual'}" style="margin-top:12px">${exId ? 'Saisir la charge moi-même' : 'Choisir l\'exercice dans la liste'}</button>`; };
  let run = 0; // une analyse abandonnée (choix manuel, feuille fermée) ne doit plus toucher à l'écran
  const step = t => { const el = $('#ph-txt', s.el); if (el) el.textContent = t; };
  const onFile = (id, wait, analyse, show, retry) => {
    const inp = $('#' + id, s.el);
    inp.addEventListener('change', async () => {
      const f = inp.files[0]; if (!f) return;
      const me = ++run; const live = () => me === run && s.el.isConnected;
      busy('', 'J\'ouvre la photo…');
      try {
        const c = await V.fileToCanvas(f); if (!live()) return;
        busy(V.thumb(c), wait);
        const r = await analyse(c); if (live()) show(r);
      } catch (err) { console.error(err); Diag.add('photo', err); if (live()) fail(retry); }
    });
  };
  const fail = retry => {
    retry();
    box().insertAdjacentHTML('afterbegin', `<div class="ph-q" role="alert">L'analyse n'a pas abouti. ${navigator.onLine === false ? 'La première utilisation demande une connexion.' : 'Réessaie, ou continue sans la photo.'}</div>`);
    haptic('warn');
  };

  function machineStep() {
    s.vec = null;
    box().innerHTML = `${steps(1)}${camBtn('ph-m', 'Photo de la machine', 'Prends la machine ou le poste en entier, toujours sous le même angle')}
      <button class="btn btn-ghost btn-block" data-a="ph-manual" style="margin-top:12px">Choisir l'exercice dans la liste</button>
      <p class="ph-hint">${V.total() ? `J'ai déjà appris ${V.total()} photo${V.total() > 1 ? 's' : ''} de tes machines.` : 'La première fois, tu me dis de quel exercice il s\'agit. Ensuite je reconnais la machine tout seul.'}</p>`;
    onFile('ph-m', 'Je regarde la machine…', c => V.recognize(c, step), showMatches, machineStep);
  }
  function showMatches(r) {
    r.ranked = r.ranked.filter(x => !x.mId || machineById(x.mId));
    const nameOf = x => x.mId ? machineById(x.mId).name : exById(x.exId).name;
    const kinds = kindsOf(r.guess);
    const top = r.ranked[0];
    const sure = top && top.score >= 0.8 && (!r.ranked[1] || top.score - r.ranked[1].score > 0.04);
    const opts = r.ranked.filter(x => x.score >= 0.55);
    let html = `<img class="ph-img" src="${r.thumb}" alt="">`;
    if (sure) {
      html += `<div class="ph-q">C'est bien <b>${esc(nameOf(top))}</b> ?</div>
        <button class="btn btn-primary btn-block" data-a="ph-pick" data-m="${esc(top.mId || '')}" data-id="${esc(top.exId)}">Oui, c'est ça</button>
        ${opts.slice(1).map(o => `<button class="btn btn-ghost btn-block" data-a="ph-pick" data-m="${esc(o.mId || '')}" data-id="${esc(o.exId)}" style="margin-top:8px">${esc(nameOf(o))}</button>`).join('')}`;
    } else if (opts.length) {
      html += `<div class="ph-q">Je ne suis pas sûr. C'est l'un de ceux-là ?</div>
        ${opts.map((o, i) => `<button class="btn ${i ? 'btn-ghost' : 'btn-primary'} btn-block" data-a="ph-pick" data-m="${esc(o.mId || '')}" data-id="${esc(o.exId)}" style="margin-top:8px">${esc(nameOf(o))}</button>`).join('')}`;
    } else if (kinds.length) {
      html += `<div class="ph-q">Je ne connais pas encore cette machine. On dirait :</div>
        ${kinds.map(k => `<button class="btn btn-ghost btn-block" data-a="ph-kind" data-k="${esc(k.name)}" style="margin-top:8px">${esc(k.name)}</button>`).join('')}`;
    } else {
      html += `<div class="ph-q">${V.total() ? 'Je ne reconnais pas encore cette machine.' : 'Première photo de machine !'} Dis-moi quel exercice c'est, je m'en souviendrai.</div>`;
    }
    html += `<button class="btn btn-ghost btn-block" data-a="ph-other" style="margin-top:8px">${opts.length || (!sure && kinds.length) ? 'Autre chose' : 'Choisir l\'exercice'}</button>`;
    box().innerHTML = html;
    s.vec = r.vector; s.shot = r.shot; s.kinds = kinds;
  }
  // machine à plusieurs exercices : lequel aujourd'hui ?
  function chooseEx(ids, name, m, kind) {
    if (ids.length === 1) { exId = ids[0]; learn(m, kind); weightStep(); return; }
    box().innerHTML = `${steps(1)}<div class="ph-ex">${esc(name)}</div><div class="ph-q">Quel exercice y fais-tu maintenant ?</div>
      ${ids.map(x => `<button class="btn btn-ghost btn-block" data-a="ph-ex" data-id="${esc(x)}" style="margin-top:8px">${esc(exById(x).name)}</button>`).join('')}`;
    s.pend = { m, kind };
  }
  function weightStep() {
    const ex = exById(exId);
    box().innerHTML = `${steps(2)}<div class="ph-ex">${esc(ex.name)}</div>
      ${camBtn('ph-w', 'Photo de la charge', 'Cadre bien le chiffre au centre : la plaque, le cran de la pile ou l\'écran')}
      <button class="btn btn-ghost btn-block" data-a="ph-skip" style="margin-top:12px">Saisir la charge moi-même</button>`;
    onFile('ph-w', 'Je lis la charge…', c => V.readWeight(c, step), confirmWeight, weightStep);
  }
  function confirmWeight(cands) {
    const v = cands[0] ? cands[0].value : '';
    box().innerHTML = `${steps(2)}<div class="ph-ex">${esc(exById(exId).name)}</div>
      <div class="ph-q">${cands.length ? 'J\'ai lu cette charge :' : 'Je n\'ai pas réussi à lire le chiffre. Tu peux le taper :'}</div>
      <div class="ph-val"><input id="ph-kg" class="num" inputmode="decimal" value="${v === '' ? '' : esc(fmtN(v))}" placeholder="0" aria-label="Charge en ${uL()}"><span>${uL()}</span></div>
      ${cands.length > 1 ? `<div class="ph-alts">${cands.slice(1).map(c => `<button class="chip" data-a="ph-alt" data-v="${esc(c.value)}">${esc(fmtN(c.value))} ${uL()}</button>`).join('')}</div>` : ''}
      <button class="btn btn-primary btn-block" data-a="ph-ok" style="margin-top:16px">Valider</button>
      <label class="btn btn-ghost btn-block" style="margin-top:8px"><input type="file" accept="image/*" capture="environment" id="ph-w2" hidden>Reprendre la photo</label>`;
    if (cands.length) haptic('success');
    onFile('ph-w2', 'Je lis la charge…', c => V.readWeight(c, step), confirmWeight, weightStep);
  }
  let mId = null;
  // une photo confirmée entre aussi dans Ma salle, si c'est une machine
  function learn(m, kind) {
    if (!s.vec) return;
    m = m || machineFor(exId);
    if (!m && (kind || NEEDS.includes(exById(exId).equip))) { m = { id: 'm-' + uid(), name: (kind || exById(exId)).name, exIds: kind ? kind.exIds.slice() : [exId], t: Date.now() }; S.gym.push(m); save(); }
    if (m) { mId = m.id; if (!Gym.photo(m.id)) Gym.setPhoto(m.id, s.shot); }
    V.learn(exId, s.vec, mId).then(ok => { if (!ok) toast('Mémoire pleine : cette photo ne sera pas retenue'); });
  }
  function apply(kg) {
    let e = target || S.active.exercises.find(x => x.exId === exId && x.sets.some(st => !st.done));
    if (!e) { e = makeEx(exId); S.active.exercises.push(e); }
    if (mId) e.mId = mId;
    let i = e.sets.findIndex(st => !st.done);
    if (i < 0) { e.sets.push({ w: null, r: null, done: false }); i = e.sets.length - 1; }
    if (kg != null) e.sets.forEach((st, k) => { if (!st.done && k >= i) st.w = kg; });
    e.collapsed = false; S.active.focus = e.uid; fSet = { uid: e.uid, i };
    save(); closeSheet(s); S.ui.tab = 'seance'; render();
    const row = $(`.set-row[data-ex="${CSS.escape(e.uid)}"][data-i="${i}"]`);
    if (row) { row.scrollIntoView({ behavior: 'smooth', block: 'center' }); const r = row.querySelector('[data-f="r"]'); if (r) r.focus(); }
    toast(kg != null ? `${fwu(kg)} enregistré, il reste les répétitions` : 'Exercice ajouté');
  }

  s.onAction = (a, el) => {
    if (a === 'ph-manual' || a === 'ph-other') {
      if (a === 'ph-manual' && $('.spin', s.el)) { run++; machineStep(); }
      pickExercises(ids => { exId = ids[0]; learn(); weightStep(); }, { multi: false, any: true, title: 'Quel exercice ?' });
      return true;
    }
    if (a === 'ph-pick') { haptic('light'); const m = machineById(el.dataset.m); if (m) chooseEx(m.exIds, m.name, m); else chooseEx([el.dataset.id]); return true; }
    if (a === 'ph-kind') { haptic('light'); const k = s.kinds.find(x => x.name === el.dataset.k); chooseEx(k.exIds, k.name, null, k); return true; }
    if (a === 'ph-ex') { haptic('light'); exId = el.dataset.id; learn(s.pend.m, s.pend.kind); weightStep(); return true; }
    if (a === 'ph-skip') { apply(null); return true; }
    if (a === 'ph-alt') { $('#ph-kg', s.el).value = fmtN(+el.dataset.v); haptic('light'); return true; }
    if (a === 'ph-ok') { const kg = fromU(num($('#ph-kg', s.el).value)); if (kg == null || kg < 0 || kg > 2000) { $('#ph-kg', s.el).focus(); toast('Indique la charge'); return true; } apply(kg); return true; }
  };
  if (!V) { box().innerHTML = '<div class="empty"><h3>Indisponible</h3><p>La reconnaissance par photo n\'a pas pu se charger.</p></div>'; return; }
  if (target) weightStep(); else machineStep();
}

/* ---------------- Ma salle ---------------- */
const kindsOf = g => (g || []).filter(k => k.name && k.p > 0.06).slice(0, 3).map(k => ({ name: k.name, exIds: k.exIds.filter(x => exById(x)) }));
const exNames = ids => ids.map(x => exById(x).name).join(', ');
const plur = (n, w) => `${n} ${w}${n > 1 ? 's' : ''}`;
const machinePic = (m, cls = '') => Gym.photo(m.id) ? `<img class="${cls}" src="${Gym.photo(m.id)}" alt="">` : `<span class="gy-no ${cls}">${m.exIds.map(x => drawing(exById(x))).find(Boolean) || ICON.plates}</span>`;
function gymCard() {
  const n = S.gym.length;
  return `<button class="card gym-card press" data-a="gym"><div class="gc-pics">${n ? S.gym.slice(-3).map(m => machinePic(m)).join('') : `<span class="gy-no">${ICON.camera}</span>`}</div>
    <div class="gc-tx"><b>Ma salle</b><span>${n ? plur(n, 'machine') + (gymOn() ? ' · filtre actif' : '') : 'Filme le tour de ta salle, Fonte retient les machines'}</span></div>${ICON.chev}</button>`;
}
function gymSheet() {
  const s = openSheet('<div id="gy"></div>', { title: 'Ma salle', full: true, onClose: () => { if (!S.active || S.ui.tab !== 'seance') render(); } });
  s.redraw = () => {
    const n = S.gym.length;
    $('#gy', s.el).innerHTML = `
      <div class="gy-add"><label class="press"><input type="file" accept="video/*" capture="environment" data-gy="video" hidden>${ICON.camera}<b>Filmer le tour</b><span>2 secondes par machine</span></label>
        <label class="press"><input type="file" accept="image/*,video/*" multiple data-gy="files" hidden>${ICON.plus}<b>Photos ou vidéo</b><span>déjà dans le téléphone</span></label></div>
      ${n ? '' : `<ol class="gy-how"><li>Arrête-toi 2 à 3 secondes devant chaque machine, prise en entier.</li><li>Fonte repère les arrêts et te propose un nom pour chacune.</li><li>Tu confirmes. La vidéo n'est ni envoyée ni gardée.</li></ol>`}
      ${n ? `<div class="field gy-only"><label>Exercices proposés</label><div class="seg"><button class="${S.settings.gymOnly ? '' : 'on'}" data-a="gy-only" data-v="0">Tous</button><button class="${S.settings.gymOnly ? 'on' : ''}" data-a="gy-only" data-v="1">Ma salle seulement</button></div>
        <p class="faint fhelp">Barre, haltères et poids du corps restent toujours proposés.</p></div>
      <div class="gy-grid">${S.gym.slice().sort((a, b) => a.name.localeCompare(b.name, 'fr')).map(m => `<button class="press" data-a="gy-open" data-id="${esc(m.id)}">${machinePic(m)}<b>${esc(m.name)}</b><span>${m.exIds.length > 1 ? plur(m.exIds.length, 'exercice') : esc((MUSCLE[exById(m.exIds[0]).muscle] || {}).name || '')}</span></button>`).join('')}</div>` : ''}
      <button class="btn btn-ghost btn-block" data-a="gy-new" style="margin-top:14px">${ICON.plus} Ajouter sans photo</button>`;
    $$('[data-gy]', s.el).forEach(i => i.addEventListener('change', () => { const f = [...i.files]; i.value = ''; if (f.length) tourSheet(f, () => s.redraw()); }));
  };
  s.redraw();
  s.onAction = (a, el) => {
    if (a === 'gy-only') { S.settings.gymOnly = el.dataset.v === '1'; save(); haptic('light'); s.redraw(); return true; }
    if (a === 'gy-open') { machineSheet(el.dataset.id, () => s.redraw()); return true; }
    if (a === 'gy-new') { pickExercises(ids => { const m = addMachine({ name: nameFor(ids), exIds: ids }); s.redraw(); machineSheet(m.id, () => s.redraw()); }, { any: true, title: 'Quels exercices y fais-tu ?' }); return true; }
  };
}
const nameFor = ids => ids.slice(0, 2).map(x => exById(x).name).join(' + ').slice(0, 60);
function addMachine(o, shot, vectors) {
  const m = { id: 'm-' + uid(), name: o.name, exIds: o.exIds.slice(), t: Date.now() };
  S.gym.push(m); save();
  if (shot) Gym.setPhoto(m.id, shot).then(ok => { if (!ok) toast('Mémoire pleine : photo non gardée'); });
  (vectors || []).forEach(v => window.FonteVision.learn(m.exIds[0], v, m.id));
  return m;
}
/** Retire une machine, sa photo et ce qui a été appris ; renvoie de quoi l'annuler. */
function removeMachine(id) {
  const V = window.FonteVision, k = S.gym.findIndex(m => m.id === id), m = S.gym[k], pic = Gym.photo(id), learned = V.exportSamples();
  S.gym.splice(k, 1); if (!S.gym.length) S.settings.gymOnly = false; save(); Gym.setPhoto(id, ''); V.forgetMachine(id);
  return () => { S.gym.splice(k, 0, m); save(); Gym.setPhoto(id, pic); V.importSamples(learned); };
}
function machineSheet(id, onDone) {
  const m = machineById(id); if (!m) return;
  const pf = prefs(m.exIds[0]), d = { name: m.name, exIds: m.exIds.slice(), note: m.note || '', inc: m.inc || pf.inc, base: m.base || pf.base, one: m.one || pf.one, shot: null, vec: null };
  const s = openSheet('<div id="mc"></div>', { title: 'Machine', full: true, foot: `<button class="btn btn-primary btn-block" data-a="mc-save">Enregistrer</button>` });
  const draw = () => {
    $('#mc', s.el).innerHTML = `
      <label class="mc-pic press"><input type="file" accept="image/*" capture="environment" id="mc-ph" hidden>${d.shot ? `<img src="${d.shot}" alt="">` : machinePic(m)}<span>${ICON.camera} ${d.shot || Gym.photo(m.id) ? 'Changer la photo' : 'Ajouter une photo'}</span></label>
      <div class="field"><label for="mc-name">Nom</label><input id="mc-name" maxlength="60" value="${esc(d.name)}"></div>
      <div class="field"><label>Exercices possibles</label>${d.exIds.map(x => `<div class="mc-ex"><span>${esc(exById(x).name)}</span><button class="we-x" data-a="mc-rm" data-id="${esc(x)}" aria-label="Retirer ${esc(exById(x).name)}">${ICON.x}</button></div>`).join('')}
        <button class="add-set" data-a="mc-add">${ICON.plus} Ajouter un exercice</button></div>
      <div class="field"><label for="mc-note">Mes réglages</label><input id="mc-note" maxlength="200" placeholder="Ex. siège cran 4, dossier 2" value="${esc(d.note)}"><p class="faint fhelp">Affichés pendant la séance.</p></div>
      ${isLb() ? '' : `<div class="field"><label>Pas de la charge</label><div class="seg wrap">${[null, ...Store.STEPS].map(v => `<button class="${v === (d.inc || null) ? 'on' : ''}" data-a="mc-inc" data-v="${v == null ? '' : v}">${v == null ? 'Défaut' : Ruler.fmt(v) + ' kg'}</button>`).join('')}</div></div>`}
      <div class="field"><label for="mc-base">Poids à vide, machine à disques (${uL()})</label><input id="mc-base" class="num" inputmode="decimal" placeholder="0" value="${d.base ? esc(Ruler.fmt(toU(d.base))) : ''}"></div>
      <button class="btn btn-danger btn-block" data-a="mc-del">Supprimer cette machine</button>`;
    $('#mc-name', s.el).addEventListener('input', e => { d.name = e.target.value; });
    $('#mc-note', s.el).addEventListener('input', e => { d.note = e.target.value; });
    $('#mc-base', s.el).addEventListener('input', e => { d.base = Math.max(0, Math.min(300, fromU(num(e.target.value)) || 0)); });
    $('#mc-ph', s.el).addEventListener('change', async e => {
      const f = e.target.files[0], V = window.FonteVision; if (!f) return;
      try { const c = await V.fileToCanvas(f); d.shot = V.shot(c); if (s.el.isConnected) draw(); d.vec = await V.look(c); } catch (err) { Diag.add('photo machine', err); toast(d.shot ? 'Photo gardée, mais pas apprise pour la reconnaissance' : 'Photo illisible'); }
    });
  };
  draw();
  s.onAction = (a, el) => {
    if (a === 'mc-rm') { if (d.exIds.length === 1) { toast('Garde au moins un exercice'); haptic('warn'); return true; } d.exIds = d.exIds.filter(x => x !== el.dataset.id); draw(); haptic('light'); return true; }
    if (a === 'mc-add') { pickExercises(ids => { d.exIds = [...new Set(d.exIds.concat(ids))]; draw(); }, { any: true }); return true; }
    if (a === 'mc-inc') { d.inc = el.dataset.v ? +el.dataset.v : null; $$('[data-a="mc-inc"]', s.el).forEach(b => b.classList.toggle('on', b === el)); haptic('light'); return true; }
    if (a === 'mc-del') { closeSheet(s); const undo = removeMachine(id); if (onDone) onDone(); toast(`${m.name} supprimée`, { undo: () => { undo(); if (onDone) onDone(); } }); haptic('warn'); return true; }
    if (a === 'mc-save') {
      m.name = d.name.trim() || nameFor(d.exIds); m.exIds = d.exIds;
      const put = (k, v) => { if (v) m[k] = v; else delete m[k]; };
      put('note', d.note.trim()); put('inc', d.inc); put('base', Math.round(d.base * 100) / 100); put('one', d.one); m.exIds.forEach(x => dropGear(x));
      if (d.shot) Gym.setPhoto(m.id, d.shot); if (d.vec) window.FonteVision.learn(m.exIds[0], d.vec, m.id);
      save(); closeSheet(s); haptic('success'); toast('Machine enregistrée'); if (onDone) onDone(); return true;
    }
  };
}
/** Tour de la salle : analyse des fichiers, puis une carte à confirmer par machine. */
function tourSheet(files, onDone) {
  const V = window.FonteVision; let gone = false, list = null, i = 0, added = 0, undo = null;
  const s = openSheet(`<div id="tr"></div>`, { title: 'Tour de la salle', full: true, onClose: () => {
    gone = true; if (onDone) onDone();
    if (list && i < list.length) { const rest = list.slice(i); toast(`${plur(rest.length, 'machine')} à confirmer`, { undo: () => tourSheet(rest, onDone), label: 'Reprendre' }); }
  } });
  const box = () => $('#tr', s.el);
  async function scan() {
    box().innerHTML = `<div class="tr-scan"><span class="spin"></span><b id="tr-tx" role="status">Préparation…</b><div class="tr-bar"><i id="tr-b"></i></div><p class="ph-hint">Garde Fonte ouverte pendant l'analyse. Rien ne quitte le téléphone.</p></div>`;
    const on = (t, f) => { if (gone) return; $('#tr-tx', s.el).textContent = t; if (f) $('#tr-b', s.el).style.width = f * 100 + '%'; };
    try {
      const vids = files.filter(f => /^video\//.test(f.type) || /\.(mov|mp4|m4v|webm)$/i.test(f.name)), pics = files.filter(f => !vids.includes(f)); let out = [];
      for (const f of vids) out = out.concat(await Gym.scanVideo(f, on, () => gone) || []);
      if (pics.length && !gone) out = out.concat(await Gym.scanPhotos(pics, on, () => gone) || []);
      if (gone) return;
      list = out; haptic('success'); if (list.length) card(); else none();
    } catch (e) {
      console.error(e); Diag.add('tour de la salle', e); if (gone) return; haptic('warn');
      box().innerHTML = `<div class="empty"><h3>L'analyse n'a pas abouti</h3><p>${navigator.onLine === false ? 'La première utilisation demande une connexion.' : /illisible/.test(e.message) ? 'Cette vidéo ne peut pas être lue ici. Essaie avec des photos.' : 'Réessaie, ou ajoute les machines en photo.'}</p></div><button class="btn btn-primary btn-block" data-a="tr-retry">Réessayer</button>`;
    }
  }
  const none = () => { box().innerHTML = '<div class="empty"><h3>Aucune machine repérée</h3><p>Arrête-toi 2 à 3 secondes devant chaque machine, sans bouger. Tu peux aussi choisir plusieurs photos d\'un coup.</p></div><button class="btn btn-ghost btn-block" data-a="tr-close">Fermer</button>'; };
  function card() {
    if (i >= list.length) return end();
    const g = list[i], v = g.vectors[0], known = V.match(v).filter(x => x.mId && machineById(x.mId) && x.score >= 0.8).slice(0, 1), guess = V.guess(v), skip = guess[0] && guess[0].skip && guess[0].p > 0.5 && !known.length;
    g.kinds = kindsOf(guess);
    box().innerHTML = `<div class="tr-top"><span>${i + 1} sur ${list.length}</span><div class="tr-bar"><i style="width:${i / list.length * 100}%"></i></div>${undo ? '<button data-a="tr-back">Retour</button>' : ''}</div>
      <img class="tr-img" src="${g.shot}" alt="Machine ${i + 1}">
      <div class="ph-q">${skip ? (guess[0].skip === 'cardio' ? 'On dirait un appareil de cardio.' : 'On dirait des poids libres ou un banc.') : known.length ? 'Déjà dans ta salle ?' : 'Quelle est cette machine ?'}</div>
      ${skip ? '<button class="btn btn-primary btn-block" data-a="tr-skip">Passer</button>' : ''}
      ${known.map(x => `<button class="btn btn-primary btn-block" data-a="tr-known" data-id="${esc(x.mId)}">Oui : ${esc(machineById(x.mId).name)}</button>`).join('')}
      <div class="tr-opts">${g.kinds.map((k, n) => `<button class="press" data-a="tr-kind" data-n="${n}"><b>${esc(k.name)}</b><span>${esc(exNames(k.exIds))}</span></button>`).join('')}
      <button class="press" data-a="tr-other"><b>Autre machine…</b><span>Choisir un ou plusieurs exercices</span></button></div>
      ${skip ? '' : '<button class="btn btn-ghost btn-block" data-a="tr-skip">Passer</button>'}`;
    const top = s.el.querySelector('.sheet-body'); if (top) top.scrollTop = 0;
  }
  const next = back => { undo = back; i++; haptic('medium'); card(); };
  function end() {
    box().innerHTML = `<div class="empty"><div class="big">🏋️</div><h3>${added ? plur(added, 'machine') + ' ajoutée' + (added > 1 ? 's' : '') : 'Tour terminé'}</h3><p>Ta salle en compte ${S.gym.length}. Il en manque ? Filme-les ou prends-les en photo, elles s'ajouteront.${S.gym.length && !S.settings.gymOnly ? ' Si elle est complète, Fonte ne proposera plus que les exercices possibles ici.' : ''}</p></div>
      ${S.gym.length && !S.settings.gymOnly ? '<button class="btn btn-primary btn-block" data-a="tr-all">Ma salle est complète</button>' : ''}
      <button class="btn btn-ghost btn-block" data-a="tr-close" style="margin-top:8px">${S.settings.gymOnly ? 'Terminer' : 'Je compléterai plus tard'}</button>`;
  }
  const add = o => { const g = list[i], m = addMachine(o, g.shot, g.vectors); added++; next(() => { removeMachine(m.id); added--; }); };
  s.onAction = (a, el) => {
    if (a === 'tr-retry') { scan(); return true; }
    if (a === 'tr-close') { closeSheet(s); return true; }
    if (a === 'tr-all') { S.settings.gymOnly = true; save(); haptic('success'); closeSheet(s); toast('Fonte propose maintenant ce que ta salle permet'); return true; }
    if (a === 'tr-back') { const u = undo; undo = null; u(); i--; haptic('light'); card(); return true; }
    if (a === 'tr-skip') { next(() => { }); return true; }
    if (a === 'tr-known') { const m = machineById(el.dataset.id), old = V.exportSamples(); list[i].vectors.forEach(v => V.learn(m.exIds[0], v, m.id)); next(() => V.importSamples(old)); return true; }
    if (a === 'tr-kind') { add(list[i].kinds[+el.dataset.n]); return true; }
    if (a === 'tr-other') { pickExercises(ids => add({ name: nameFor(ids), exIds: ids }), { any: true, title: 'Quels exercices y fais-tu ?' }); return true; }
  };
  // fichiers à analyser, ou machines déjà repérées qu'il reste à confirmer
  if (files[0] && files[0].vectors) { list = files; card(); } else scan();
}

/* ---------------- S'adapter à la salle ---------------- */
const missingIn = p => gymOn() ? p.items.filter(it => !inGym(exById(it.exId))) : [];
/** Exercices du même muscle, faisables ici : d'abord ceux que l'utilisateur fait le plus. */
function alternatives(exId, taken) {
  const ex = exById(exId), fr = exFrequency();
  return listEx().filter(x => x.id !== exId && x.muscle === ex.muscle && !taken.includes(x.id) && (!gymOn() || inGym(x)))
    .sort((a, b) => (fr[b.id] || 0) - (fr[a.id] || 0) || (NEEDS.includes(b.equip) === NEEDS.includes(ex.equip)) - (NEEDS.includes(a.equip) === NEEDS.includes(ex.equip))).slice(0, 5);
}
function adaptSheet(id) {
  const p = S.programs.find(x => x.id === id), miss = p ? missingIn(p) : []; if (!miss.length) return;
  const taken = p.items.map(x => x.exId), choice = new Map();
  miss.forEach(it => { const a = alternatives(it.exId, taken.concat([...choice.values()]))[0]; choice.set(it, a ? a.id : ''); });
  const s = openSheet('<div id="ad"></div>', { title: `Adapter ${esc(p.name)}`, full: true, foot: `<button class="btn btn-primary btn-block" data-a="ad-ok">Adapter le programme</button>` });
  const draw = () => {
    $('#ad', s.el).innerHTML = `<p class="muted" style="margin:0 0 14px">Ces exercices n'ont pas de machine dans ta salle. Choisis par quoi les remplacer.</p>` + miss.map((it, n) => {
      const cur = choice.get(it), others = [...choice].filter(([k]) => k !== it).map(([, v]) => v);
      return `<div class="card ad-row"><b>${esc(exById(it.exId).name)}</b><div class="we-prog">${alternatives(it.exId, taken.concat(others)).map(x => `<button class="chip ${x.id === cur ? 'on' : ''}" data-a="ad-pick" data-n="${n}" data-id="${esc(x.id)}">${esc(x.name)}</button>`).join('')}<button class="chip ${cur ? '' : 'on'}" data-a="ad-pick" data-n="${n}" data-id="">Garder</button></div></div>`;
    }).join('');
  };
  draw();
  s.onAction = (a, el) => {
    if (a === 'ad-pick') { choice.set(miss[+el.dataset.n], el.dataset.id); draw(); haptic('light'); return true; }
    if (a === 'ad-ok') {
      const before = JSON.parse(JSON.stringify(p.items)); choice.forEach((v, it) => { if (v) it.exId = v; });
      save(); closeSheet(s); render(); haptic('success'); toast('Programme adapté', { undo: () => { p.items = before; save(); render(); } }); return true;
    }
  };
}
function swapSheet(e) {
  const alts = alternatives(e.exId, S.active.exercises.map(x => x.exId));
  const to = id => {
    const done = e.sets.filter(x => x.done), left = e.sets.length - done.length, l = S.active.exercises;
    const n = Object.assign(makeEx(id, left || 3), e.ss ? { ss: e.ss } : {});
    // les séries déjà validées restent sur l'exercice d'origine
    if (done.length) { e.sets = done; l.splice(l.indexOf(e) + 1, 0, n); } else l[l.indexOf(e)] = n;
    S.active.focus = n.uid; fSet = null; save(); render(); haptic('success'); toast(`Remplacé par ${exById(id).name}`);
  };
  const s = openSheet(`<div class="tr-opts">${alts.map(x => { const b = bestFor(x.id).top; return `<button class="press" data-a="sw" data-id="${esc(x.id)}"><b>${esc(x.name)}</b><span>${esc(x.equip)}${b ? ` · meilleur ${esc(fw(b.w))} × ${esc(b.r)}` : ''}</span></button>`; }).join('')}
    <button class="press" data-a="sw-all"><b>Toute la liste…</b><span>Choisir un autre exercice</span></button></div>`, { title: `Remplacer ${esc(exById(e.exId).name)}` });
  s.onAction = (a, el) => {
    if (a === 'sw') { closeSheet(s); to(el.dataset.id); return true; }
    if (a === 'sw-all') { closeSheet(s); pickExercises(ids => to(ids[0]), { multi: false, title: 'Remplacer par' }); return true; }
  };
}
