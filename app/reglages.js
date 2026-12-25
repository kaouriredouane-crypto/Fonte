/* Fonte — réglages, diagnostic, sauvegardes.
   Les fichiers de app/ partagent la même portée et se chargent dans l'ordre d'index.html. */
'use strict';

/* ---------------- Réglages ---------------- */
const VENDOR = ['vendor/tf.min.js', 'vendor/mobilenet/model.json', 'vendor/tesseract/tesseract.min.js', 'vendor/tesseract/worker.min.js', 'vendor/tesseract/tesseract-core-simd-lstm.wasm.js', 'vendor/tesseract/tesseract-core-lstm.wasm.js', 'vendor/tesseract/lang/eng.traineddata.gz'];
async function visionCached() {
  if (!window.caches) return false;
  try { for (const u of VENDOR) if (!(await caches.match(u, { ignoreSearch: true }))) return false; return true; } catch (e) { return false; }
}
async function prepareVision(btn) {
  if (!navigator.serviceWorker || !navigator.serviceWorker.controller) { toast('Ouvre l\'app installée pour préparer le hors ligne'); return; }
  btn.disabled = true;
  try {
    const mj = await (await fetch('vendor/mobilenet/model.json')).json();
    const shards = [].concat(...(mj.weightsManifest || []).map(g => g.paths || [])).filter(p => /^[\w.-]+$/.test(p)).map(p => 'vendor/mobilenet/' + p);
    const all = VENDOR.concat(shards);
    let k = 0;
    for (const u of all) {
      const r = await fetch(u); if (!r.ok) throw new Error(u); await r.arrayBuffer();
      k++; btn.querySelector('span').textContent = `Téléchargement… ${Math.round(k / all.length * 100)} %`;
    }
    btn.querySelector('span').textContent = 'Photo prête hors ligne ✓'; haptic('success');
  } catch (e) { btn.disabled = false; btn.querySelector('span').textContent = 'Réessayer (connexion nécessaire)'; }
}
async function openDiag() {
  const V = window.FonteVision;
  const s = openSheet('<div id="dg"><p class="muted">Vérification…</p></div>', { title: 'Diagnostic', full: true });
  const test = r => r.ok ? `OK en ${fmtN(r.ms / 1000)} s (${r.detail})` : `Échec : ${r.detail}`;
  let photoTest = null;
  async function facts() {
    const st = navigator.storage || {};
    const [ok, kept, est] = await Promise.all([visionCached(), st.persisted ? st.persisted().catch(() => null) : null, st.estimate ? st.estimate().catch(() => null) : null]);
    const standalone = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
    return [
      ['Version', Diag.version + (Diag.updateReady() ? ' (nouvelle version prête)' : '')],
      ['Ouverture', standalone ? 'app installée' : 'navigateur'],
      ['Hauteur', Ecran.info()],
      ['Hors ligne', navigator.serviceWorker && navigator.serviceWorker.controller ? 'prêt' : 'pas encore prêt'],
      ['Stockage', `${kept ? 'protégé' : 'non protégé'}${est ? `, ${fmtN(est.usage / 1048576)} Mo utilisés` : ''}`],
      ['Séances enregistrées', String(S.workouts.length)],
      ['Photos apprises', V ? String(V.total()) : 'indisponible'],
      ['Fichiers photo', ok ? 'téléchargés' : 'pas encore téléchargés'],
      ['Reconnaissance de machine', photoTest ? test(photoTest.machine) : 'non testée'],
      ['Lecture de la charge', photoTest ? test(photoTest.weight) : 'non testée'],
    ];
  }
  const when = t => new Date(t).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  let F = [];
  async function draw() {
    F = await facts(); if (!s.el.isConnected) return;
    const L = Diag.list();
    $('#dg', s.el).innerHTML = `
      <div class="settings-group">${F.map(([k, v]) => `<div class="set-line"><div><b>${esc(k)}</b><span>${esc(v)}</span></div></div>`).join('')}</div>
      <div class="menu" style="margin-bottom:14px">
        ${V ? `<button data-a="dg-photo">${ICON.camera} <span>Tester la photo</span></button>` : ''}
        <button data-a="dg-update">${ICON.download} <span>${Diag.updateReady() ? 'Installer la nouvelle version' : 'Chercher une mise à jour'}</span></button>
        <button data-a="dg-share">${ICON.share} <span>Partager le diagnostic</span></button>
      </div>
      <div class="settings-group"><div class="set-line"><div><b>Dernières erreurs</b><span>${L.length ? 'Gardées sur ce téléphone, jamais envoyées' : 'Aucune erreur enregistrée'}</span></div></div>
        ${L.map(e => `<div class="set-line"><div><b style="font-size:14px;overflow-wrap:anywhere">${esc(e.m)}</b><span>${esc(when(e.t))} · ${esc(e.w)}${e.n > 1 ? ` · ${esc(e.n)} fois` : ''} · version ${esc(e.v)}</span></div></div>`).join('')}</div>
      ${L.length ? `<div class="menu"><button data-a="dg-clear">${ICON.trash} Vider le journal</button></div>` : ''}`;
  }
  s.onAction = (a, el) => {
    const label = t => { const x = el.querySelector('span'); if (x) x.textContent = t; };
    if (a === 'dg-photo') { el.disabled = true; label('Test en cours…'); V.selfTest(label).then(r => { photoTest = r; haptic(r.machine.ok && r.weight.ok ? 'success' : 'warn'); return draw(); }); return true; }
    if (a === 'dg-update') {
      if (Diag.updateReady()) { flush().then(Diag.applyUpdate); return true; }
      el.disabled = true; label('Recherche…');
      Diag.check().then(() => setTimeout(() => { draw(); toast(Diag.updateReady() ? 'Nouvelle version prête' : 'Aucune nouvelle version trouvée'); }, 2500)); return true;
    }
    if (a === 'dg-clear') { Diag.clear(); draw(); return true; }
    if (a === 'dg-share') {
      const text = ['Diagnostic Fonte', ...F.map(([k, v]) => `${k} : ${v}`), `Appareil : ${navigator.userAgent}`, '', 'Erreurs :', ...(Diag.list().map(e => `${when(e.t)} [${e.w}] ${e.m}${e.n > 1 ? ` (${e.n} fois)` : ''} · ${e.v}`)), ...(Diag.list().length ? [] : ['aucune'])].join('\n');
      const copy = () => navigator.clipboard.writeText(text).then(() => toast('Diagnostic copié'), () => toast('Copie impossible'));
      if (navigator.share) navigator.share({ text }).catch(e => { if (e.name !== 'AbortError') copy(); }); else if (navigator.clipboard) copy(); else toast('Partage impossible ici');
      return true;
    }
  };
  await draw();
}
function openSettings() {
  const r = S.settings.rest, st = S.settings;
  const yn = (key, v) => `<div class="seg yn"><button class="${v ? 'on' : ''}" data-a="st-bool" data-k="${key}" data-v="1">Oui</button><button class="${!v ? 'on' : ''}" data-a="st-bool" data-k="${key}" data-v="0">Non</button></div>`;
  const s = openSheet(`
    <div class="settings-group">
      <button class="set-line set-link" data-a="method"><div><b>Méthode d'entraînement</b><span>${esc(method().name)} · ${esc(method().sub)}</span></div>${ICON.down}</button>
      <div class="set-line" style="display:block"><b>Repos par défaut</b><span style="margin-bottom:10px">Lancé automatiquement quand tu valides une série</span>
        <div class="seg">${[60, 90, 120, 180].map(v => `<button class="${v === r ? 'on' : ''}" data-a="st-rest" data-v="${v}">${v < 120 ? v + ' s' : v / 60 + ' min'}</button>`).join('')}</div></div>
      <div class="set-line" style="display:block"><b>Jours d'entraînement</b><span style="margin-bottom:10px">Ton planning : affiché dans ta semaine et sur l'accueil</span>
        <div class="seg days">${['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((l, i) => `<button class="${st.plan.includes(i) ? 'on' : ''}" data-a="st-plan" data-v="${i}" aria-pressed="${st.plan.includes(i)}" aria-label="${WDN[i]}">${l}</button>`).join('')}</div></div>
      <div class="set-line" style="display:block"><b>Objectif de la semaine</b><span style="margin-bottom:10px">Nombre de séances visé, affiché dans le Bilan</span>
        <div class="seg">${[2, 3, 4, 5, 6].map(v => `<button class="${v === st.weeklyGoal ? 'on' : ''}" data-a="st-goal" data-v="${v}">${v}</button>`).join('')}</div></div>
      <div class="set-line"><div><b>Coach de progression</b><span>Propose la charge et les répétitions du jour</span></div>${yn('coach', st.coach)}</div>
      <div class="set-line"><div><b>Rangs</b><span>De Fer à Diamant selon ta régularité et tes records, affichés dans le Bilan</span></div>${yn('ranks', st.ranks)}</div>
      <div class="set-line"><div><b>Unité</b><span>Tes données restent les mêmes, seul l'affichage change</span></div><div class="seg yn"><button class="${st.unit === 'kg' ? 'on' : ''}" data-a="st-unit" data-v="kg">kg</button><button class="${st.unit === 'lb' ? 'on' : ''}" data-a="st-unit" data-v="lb">lb</button></div></div>
      <div class="set-line" style="display:block"><b>Barre olympique</b><span style="margin-bottom:10px">Pour le calcul des disques et de l'échauffement</span>
        <div class="seg" id="st-bars">${(st.unit === 'lb' ? [45, 35, 25] : [20, 15, 10]).map(v => `<button class="${v === st.bar ? 'on' : ''}" data-a="st-bar" data-v="${v}">${v} ${st.unit}</button>`).join('')}</div></div>
      <div class="set-line"><div><b>Chrono automatique</b><span>Démarre le repos à chaque série validée</span></div>${yn('autoRest', st.autoRest)}</div>
      <div class="set-line"><div><b>Son de fin de repos</b><span>Bip quand le repos est fini (coupé en mode silencieux)</span></div>${yn('sound', st.sound)}</div>
      <div class="set-line"><div><b>Vibrations</b><span>Retour haptique à chaque geste (iOS 18 et plus)</span></div>${yn('haptics', st.haptics)}</div>
      <div class="set-line"><div><b>Écran allumé</b><span>Pendant une séance, l'écran ne se verrouille pas${FX.wakeSupported ? '' : ' (non disponible ici)'}</span></div>${yn('wakeLock', st.wakeLock)}</div>
    </div>
    <div class="settings-group sec-box">
      <div class="set-line"><div><b>${ICON.shield} Tes données</b><span id="st-store">Uniquement sur ce téléphone · aucune connexion à un serveur</span></div></div>
      <div class="set-line"><div><b>Dernière sauvegarde</b><span>${S.meta.lastExport ? cap(DF.format(new Date(S.meta.lastExport))) + ' (' + ago(S.meta.lastExport) + ')' : 'Jamais : pense à exporter'}</span></div></div>
    </div>
    <div class="menu" style="margin-bottom:14px">
      <button data-a="export">${ICON.share} Exporter (sauvegarde, chiffrée, tableur)</button>
      <button data-a="import">${ICON.copy} Importer une sauvegarde</button>
      <button data-a="prep-vision" id="prep-vision">${ICON.download} <span>Préparer la photo hors ligne (18 Mo)</span></button>
    </div>
    <div class="menu" style="margin-bottom:14px"><button data-a="diag">${ICON.shield} Diagnostic</button></div>
    <div class="menu"><button class="danger" data-a="reset">${ICON.trash} Tout effacer</button></div>
    <input type="file" id="imp" accept="application/json,.json" hidden>
    <div class="about">Fonte ${esc(Diag.version)} · tes données restent sur cet iPhone.<br>Exporte-les de temps en temps pour garder une sauvegarde.</div>`, { title: 'Réglages', full: true });
  if (navigator.storage && navigator.storage.persisted) navigator.storage.persisted().then(p => { const el = $('#st-store', s.el); if (el) el.textContent = `Uniquement sur ce téléphone · stockage ${p ? 'protégé contre l\'effacement automatique' : 'non protégé : installe l\'app sur l\'écran d\'accueil'}`; }).catch(() => { });
  visionCached().then(ok => { const b = $('#prep-vision span', s.el); if (ok && b) b.textContent = 'Photo prête hors ligne ✓'; });
  $('#imp', s.el).addEventListener('change', e => {
    const f = e.target.files[0]; if (!f) return;
    if (f.size > 25 * 1024 * 1024) { toast('Fichier trop volumineux'); return; }
    const rd = new FileReader();
    rd.onload = () => {
      let d;
      try { d = JSON.parse(rd.result); } catch (err) { d = null; }
      if (d && d.fonte === 'chiffre') { askPassword(d, importParsed); return; }
      importParsed(d);
    };
    rd.readAsText(f);
    e.target.value = '';
  });
  const importParsed = d => {
      if (d && d.app === 'mida') { importMida(d); return; }
      if (!d || typeof d !== 'object' || !Array.isArray(d.workouts)) { toast('Fichier non reconnu'); return; }
      const clean = Store.sanitize(d, defaults);
      const dropped = d.workouts.length - clean.workouts.length;
      confirmSheet('Remplacer tes données ?', `Ce fichier contient ${clean.workouts.length} séance${clean.workouts.length > 1 ? 's' : ''}${dropped > 0 ? ` (${dropped} illisible${dropped > 1 ? 's' : ''} ignorée${dropped > 1 ? 's' : ''})` : ''}. Tes données actuelles seront remplacées. Tu pourras annuler juste après.`, 'Importer', () => {
        const V = window.FonteVision;
        const before = JSON.parse(JSON.stringify(S)), beforeVision = V ? V.exportSamples() : [], beforePhotos = Gym.all();
        if (V) V.importSamples(Store.sanitizeVision(d.vision));
        Gym.replace(d.gymPhotos);
        S = clean; S.ui.tab = 'seance'; invalidate(); applySettings();
        save(true); while (stack.length) closeSheet(); render(true);
        toast('Données importées', { undo: () => { S = before; invalidate(); if (V) V.importSamples(beforeVision); Gym.replace(beforePhotos); applySettings(); save(true); render(true); } });
      });
  };
  s.onAction = (a, el) => {
    const pick = sel => $$(sel, s.el).forEach(b => b.classList.toggle('on', b === el));
    if (a === 'st-rest') { S.settings.rest = +el.dataset.v; save(); pick('[data-a="st-rest"]'); haptic('light'); return true; }
    if (a === 'st-plan') {
      const v = +el.dataset.v; const P = new Set(S.settings.plan); P.has(v) ? P.delete(v) : P.add(v);
      S.settings.plan = [...P].sort(); if (P.size) S.settings.weeklyGoal = P.size;
      el.classList.toggle('on', P.has(v)); el.setAttribute('aria-pressed', P.has(v));
      $$('[data-a="st-goal"]', s.el).forEach(b => b.classList.toggle('on', +b.dataset.v === S.settings.weeklyGoal));
      save(); haptic('light'); render(); return true;
    }
    if (a === 'st-goal') { S.settings.weeklyGoal = +el.dataset.v; save(); pick('[data-a="st-goal"]'); haptic('light'); if (S.ui.tab === 'bilan') render(); return true; }
    if (a === 'st-bool') {
      const k = el.dataset.k; if (!['autoRest', 'sound', 'haptics', 'wakeLock', 'coach', 'ranks'].includes(k)) return true;
      S.settings[k] = el.dataset.v === '1'; save(); pick(`[data-a="st-bool"][data-k="${k}"]`); applySettings();
      if (k === 'sound' && S.settings.sound) { unlockAudio(); beep(); }
      if (k === 'coach' || k === 'ranks') render();
      haptic('light'); return true;
    }
    if (a === 'st-unit') {
      const u = el.dataset.v; if (u === S.settings.unit || !['kg', 'lb'].includes(u)) return true;
      S.settings.unit = u; S.settings.bar = u === 'lb' ? 45 : 20; save(); pick('[data-a="st-unit"]');
      $('#st-bars', s.el).innerHTML = (u === 'lb' ? [45, 35, 25] : [20, 15, 10]).map(v => `<button class="${v === S.settings.bar ? 'on' : ''}" data-a="st-bar" data-v="${v}">${v} ${u}</button>`).join('');
      haptic('light'); render(); return true;
    }
    if (a === 'st-bar') { S.settings.bar = +el.dataset.v; save(); pick('[data-a="st-bar"]'); haptic('light'); return true; }
    if (a === 'export') { exportSheet(); return true; }
    if (a === 'import') { $('#imp', s.el).click(); return true; }
    if (a === 'diag') { openDiag(); return true; }
    if (a === 'prep-vision') { prepareVision(el); return true; }
    if (a === 'reset') {
      confirmSheet('Tout effacer ?', 'Toutes tes séances, programmes et exercices perso seront supprimés de cet iPhone. Pense à exporter avant.', 'Tout effacer', async () => {
        await Store.clear(); try { localStorage.removeItem('fonte.vision'); } catch (e) { }
        if (window.FonteVision) window.FonteVision.importSamples([]);
        Gym.replace({});
        S = defaults(); invalidate(); applySettings(); save(true); while (stack.length) closeSheet(); render(true); toast('Données effacées');
      }, true);
      return true;
    }
  };
}
function applySettings() { FX.setHaptics(S.settings.haptics); awake(); }
/* ---------------- Exports : sauvegarde, sauvegarde chiffrée, tableur ---------------- */
const today10 = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
async function sendFile(file, title, msg) {
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title }); return true; }
  } catch (e) { if (e && e.name === 'AbortError') return false; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  toast(msg || 'Fichier téléchargé'); return true;
}
const backupPayload = () => { const p = Object.assign({}, S, { exportedAt: new Date().toISOString(), vision: window.FonteVision ? window.FonteVision.exportSamples() : [], gymPhotos: Gym.all() }); delete p.active; return p; };
// chiffrement : clé dérivée du mot de passe (PBKDF2-SHA256), puis AES-GCM 256 bits
const KDF_ITER = 310000;
const toB64 = buf => { const u = new Uint8Array(buf); let s2 = ''; for (let i = 0; i < u.length; i += 0x8000) s2 += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s2); };
const fromB64 = b => Uint8Array.from(atob(b), c => c.charCodeAt(0));
async function pwKey(pw, salt, iter) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function encryptBackup(pw) {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await pwKey(pw, salt, KDF_ITER);
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(backupPayload())));
  return { fonte: 'chiffre', v: 1, kdf: 'PBKDF2-SHA256', iter: KDF_ITER, cipher: 'AES-GCM-256', salt: toB64(salt), iv: toB64(iv), data: toB64(ct) };
}
/** Sauvegarde de Mida, l'app d'alimentation : on n'en prend que le poids et le tour de taille, les séances ne bougent pas. */
function importMida(d) {
  const kd = t => { const x = new Date(t); return new Date(x - x.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
  const src = d.weights && typeof d.weights === 'object' ? d.weights : {}, has = new Set(S.body.filter(b => b.kg != null).map(b => kd(b.t))), now = Date.now();
  const add = Object.keys(src).filter(k => /^20\d\d-\d\d-\d\d$/.test(k) && k <= today10() && !has.has(k) && src[k] && src[k].src !== 'f').slice(0, 5000).map(k => { const [y, m, j] = k.split('-').map(Number); return { id: `mida-${k}`, t: Math.min(now, new Date(y, m - 1, j, 8).getTime()), kg: src[k].kg, waist: src[k].waist }; });
  const body = Store.sanitize(Object.assign({}, S, { body: S.body.filter(b => !add.some(a => a.id === b.id)).concat(add) }), defaults).body, n = body.length - S.body.length;
  if (n <= 0) { toast('Aucune nouvelle pesée dans ce fichier Mida'); return; }
  confirmSheet('Ajouter les mesures de Mida ?', `${n} jour${n > 1 ? 's' : ''} de poids ou de tour de taille. Tes séances et tes mesures actuelles restent en place.`, 'Ajouter', () => {
    const before = S.body; S.body = body; save(true); while (stack.length) closeSheet(); render(true);
    toast('Mesures de Mida ajoutées', { undo: () => { S.body = before; save(true); render(true); } });
  });
}
async function decryptBackup(o, pw) {
  const iter = Math.round(Number(o.iter));
  if (!(iter >= 100000 && iter <= 5000000) || typeof o.salt !== 'string' || typeof o.iv !== 'string' || typeof o.data !== 'string') throw new Error('format');
  const key = await pwKey(pw, fromB64(o.salt), iter);
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(o.iv) }, key, fromB64(o.data));
  return JSON.parse(new TextDecoder().decode(pt));
}
// tableur : point-virgule et virgule décimale (Excel / Numbers en français), cellules protégées contre l'injection de formules
const csvCell = v => { let t = v == null ? '' : typeof v === 'number' ? String(Math.round(v * 100) / 100).replace('.', ',') : String(v); if (/^[=+\-@\t\r]/.test(t)) t = "'" + t; return /[";\n\r]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
const csvFile = (rows, name) => new File(['\ufeff' + rows.map(r => r.map(csvCell).join(';')).join('\r\n')], name, { type: 'text/csv;charset=utf-8' });
function workoutsCsv() {
  const u = uL(), TY = { w: 'Échauffement', d: 'Dégressive', f: 'Échec' };
  const rows = [['Date', 'Heure', 'Séance', 'Exercice', 'Muscle', 'Supersérie', 'Série', 'Type', `Charge (${u})`, 'Répétitions', `1RM estimé (${u})`, `Volume (${u})`, 'Note']];
  S.workouts.slice().sort((a, b) => a.start - b.start).forEach(w => {
    const d = new Date(w.start), date = new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10), h = d.toTimeString().slice(0, 5);
    w.exercises.forEach(e => { const ex = exById(e.exId), sg = ssInfo(e, w.exercises);
      e.sets.forEach((x, i) => rows.push([date, h, w.name, ex.name, (MUSCLE[ex.muscle] || {}).name || '', sg ? sg.letter : '', i + 1, TY[x.t] || 'Normale', toU(x.w), x.r, x.t === 'w' ? '' : toU(e1rm(x.w, x.r)), x.t === 'w' ? '' : toU(x.w * x.r), i === 0 ? e.note : '']));
    });
  });
  return csvFile(rows, `fonte-seances-${today10()}.csv`);
}
function bodyCsv() {
  const rows = [['Date', `Poids (${uL()})`, 'Tour de taille (cm)', 'Poitrine (cm)', 'Bras (cm)', 'Cuisse (cm)', 'Masse grasse (%)']];
  S.body.forEach(b => { const d = new Date(b.t); rows.push([new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10), b.kg != null ? toU(b.kg) : '', b.waist, b.chest, b.arm, b.thigh, b.fat]); });
  return csvFile(rows, `fonte-mesures-${today10()}.csv`);
}
const markExported = () => { S.meta.lastExport = Date.now(); S.meta.snoozeBackup = null; save(true); if (S.ui.tab === 'seance' && !S.active) render(); };
function exportSheet() {
  const s = openSheet(`<div class="menu exp-menu">
      <button data-a="ex-json">${ICON.share}<span><b>Sauvegarde complète</b><em>Fichier à garder dans Fichiers ou iCloud, réimportable</em></span></button>
      <button data-a="ex-enc">${ICON.lock}<span><b>Sauvegarde chiffrée</b><em>Protégée par un mot de passe (AES 256 bits)</em></span></button>
      <button data-a="ex-csv" ${S.workouts.length ? '' : 'disabled'}>${ICON.table2}<span><b>Séances pour tableur</b><em>CSV : une ligne par série, pour Excel ou Numbers</em></span></button>
      ${S.body.length ? `<button data-a="ex-body">${ICON.table2}<span><b>Mesures du corps</b><em>CSV : poids et mensurations</em></span></button>` : ''}
    </div><p class="faint fhelp">Rien n'est envoyé sur Internet : le fichier est créé sur ton téléphone et c'est toi qui choisis où l'enregistrer.</p>`, { title: 'Exporter' });
  s.onAction = a => {
    if (a === 'ex-json') { closeSheet(s); exportData(); return true; }
    if (a === 'ex-csv') { closeSheet(s); sendFile(workoutsCsv(), 'Séances Fonte', 'Tableur téléchargé'); return true; }
    if (a === 'ex-body') { closeSheet(s); sendFile(bodyCsv(), 'Mesures Fonte', 'Tableur téléchargé'); return true; }
    if (a === 'ex-enc') { closeSheet(s); encSheet(); return true; }
    return false;
  };
}
function encSheet() {
  if (!(window.crypto && crypto.subtle)) { toast('Chiffrement indisponible ici'); return; }
  const s = openSheet(`<p class="muted" style="margin:0 0 14px">Sans ce mot de passe, personne ne peut lire le fichier, pas même toi : il n'existe aucun moyen de le récupérer.</p>
    <div class="field"><label for="enc-1">Mot de passe (8 caractères minimum)</label><input id="enc-1" type="password" autocomplete="new-password" minlength="8"></div>
    <div class="field"><label for="enc-2">Confirme le mot de passe</label><input id="enc-2" type="password" autocomplete="new-password"></div>
    <p class="pw-meter" id="enc-m" aria-live="polite"></p>`,
    { title: 'Sauvegarde chiffrée', foot: `<button class="btn btn-primary btn-block" data-a="enc-go">${ICON.lock} Chiffrer et exporter</button>` });
  const i1 = $('#enc-1', s.el), i2 = $('#enc-2', s.el), m = $('#enc-m', s.el);
  i1.addEventListener('input', () => { const v = i1.value, sc = (v.length >= 8) + (v.length >= 12) + (/[A-Z]/.test(v) && /[a-z]/.test(v)) + /\d/.test(v) + /[^\w]/.test(v); m.textContent = v ? ['Trop court', 'Faible', 'Moyen', 'Bon', 'Solide', 'Excellent'][v.length < 8 ? 0 : sc] : ''; m.dataset.l = v.length < 8 ? 0 : sc; });
  setTimeout(() => i1.focus(), 350);
  s.onAction = a => { if (a !== 'enc-go') return false; run(); return true; };
  const run = async () => {
    if (i1.value.length < 8) { toast('8 caractères minimum'); haptic('warn'); return true; }
    if (i1.value !== i2.value) { toast('Les deux mots de passe diffèrent'); haptic('warn'); return true; }
    const btn = $('[data-a="enc-go"]', s.el); btn.disabled = true; btn.textContent = 'Chiffrement…';
    try {
      const o = await encryptBackup(i1.value);
      const file = new File([JSON.stringify(o)], `fonte-sauvegarde-chiffree-${today10()}.json`, { type: 'application/json' });
      closeSheet(s);
      if (await sendFile(file, 'Sauvegarde chiffrée Fonte', 'Sauvegarde chiffrée téléchargée')) markExported();
    } catch (e) { btn.disabled = false; btn.textContent = 'Réessayer'; toast('Le chiffrement a échoué'); }
    return true;
  };
}
function askPassword(o, done) {
  const s = openSheet(`<p class="muted" style="margin:0 0 14px">Cette sauvegarde est chiffrée. Entre le mot de passe choisi lors de l'export.</p>
    <div class="field"><label for="dec-1">Mot de passe</label><input id="dec-1" type="password" autocomplete="current-password"></div>`,
    { title: 'Sauvegarde chiffrée', foot: `<button class="btn btn-primary btn-block" data-a="dec-go">${ICON.lock} Déchiffrer</button>` });
  setTimeout(() => $('#dec-1', s.el).focus(), 350);
  let tries = 0;
  s.onAction = a => { if (a !== 'dec-go') return false; run(); return true; };
  const run = async () => {
    const btn = $('[data-a="dec-go"]', s.el); btn.disabled = true;
    try { const d = await decryptBackup(o, $('#dec-1', s.el).value); closeSheet(s); done(d); }
    catch (e) { tries++; btn.disabled = false; haptic('warn'); toast(e && e.message === 'format' ? 'Fichier chiffré illisible' : 'Mot de passe incorrect'); if (tries >= 5) btn.disabled = true; setTimeout(() => { btn.disabled = false; }, tries >= 5 ? 30000 : 600); }
    return true;
  };
}
async function exportData() {
  const data = JSON.stringify(backupPayload());
  const name = `fonte-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`;
  const file = new File([data], name, { type: 'application/json' });
  const done = () => { S.meta.lastExport = Date.now(); S.meta.snoozeBackup = null; save(true); if (S.ui.tab === 'seance' && !S.active) render(); };
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: 'Sauvegarde Fonte' }); done(); toast('Sauvegarde enregistrée'); return; }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  done(); toast('Sauvegarde téléchargée');
}
