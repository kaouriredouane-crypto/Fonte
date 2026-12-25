/* Fonte — navigation, accueil, méthode, programme du jour.
   Les fichiers de app/ partagent la même portée et se chargent dans l'ordre d'index.html. */
'use strict';

/* ---------------- Routing ---------------- */
function setTab(tab) {
  if (S.ui.tab === tab) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
  const dir = TABS.indexOf(tab) > TABS.indexOf(S.ui.tab) ? 'fwd' : 'back';
  S.ui.tab = tab; histShown = HIST_PAGE; save(); haptic('light');
  const go = () => { render(); window.scrollTo(0, 0); };
  if (document.startViewTransition && !FX.reduced()) {
    document.documentElement.dataset.dir = dir;
    document.startViewTransition(go);
  } else { render(true); window.scrollTo(0, 0); }
}
function render(animate) {
  const v = $('#view');
  const map = { seance: S.active ? viewActive : viewHome, bilan: viewDashboard, historique: viewHistory, progression: viewProgress, exercices: viewExercises };
  if (animate) Ecran.release(v);
  v.innerHTML = (map[S.ui.tab] || viewHome)();
  v.classList.toggle('with-rest', !!(S.active && S.active.rest));
  document.body.classList.toggle('focus-view', !!(S.active && S.active.exercises.length && S.ui.tab === 'seance' && S.ui.sessView === 'focus'));
  if (animate) { v.classList.remove('view-enter'); void v.offsetWidth; v.classList.add('view-enter'); }
  const k = TABS.indexOf(S.ui.tab);
  $('#tabbar').style.setProperty('--i', k);
  $$('.tab').forEach(t => {
    const on = t.dataset.tab === S.ui.tab;
    t.classList.toggle('on', on);
    if (on) t.setAttribute('aria-current', 'page'); else t.removeAttribute('aria-current');
    const live = t.querySelector('.live');
    if (t.dataset.tab === 'seance' && S.active && S.ui.tab !== 'seance') { if (!live) t.insertAdjacentHTML('beforeend', '<i class="live"></i>'); }
    else if (live) live.remove();
  });
  document.documentElement.style.setProperty('--amb', S.active && S.active.color ? safeColor(S.active.color) : '#FF6A3D');
  $$('[data-odo]', v).forEach(el => FX.onVisible(el, () => { el.classList.remove('odo-pending'); FX.odo(el, el.dataset.odo); }));
  if (S.ui.tab === 'progression') { if (S.ui.progView === 'body') mountBody(); else mountChart(); }
  if (S.ui.tab === 'historique') mountHistory();
  if (S.ui.tab === 'bilan') mountDashboard();
  if (S.ui.tab === 'seance' && S.active) mountFocus();
  renderRest();
}

/* ---------------- Home ---------------- */
function needsBackup() {
  const m = S.meta, now = Date.now();
  if (S.workouts.length < 3) return false;
  if (m.snoozeBackup && now < m.snoozeBackup) return false;
  return !m.lastExport || now - m.lastExport > 14 * DAY;
}
function viewHome() {
  const ws = S.workouts;
  const wk = startOfWeek(Date.now());
  const thisWeek = ws.filter(w => w.start >= wk.getTime());
  const days = new Set(thisWeek.map(w => dayKey(w.start)));
  const todayK = dayKey(Date.now());
  const week = [...Array(7)].map((_, i) => {
    const d = new Date(wk); d.setDate(d.getDate() + i);
    const k = dayKey(d);
    const planned = S.settings.plan.includes(i);
    return `<div class="d ${days.has(k) ? 'done' : ''} ${k === todayK ? 'today' : ''} ${planned && !days.has(k) ? (k < todayK && d < new Date(new Date().setHours(0, 0, 0, 0)) ? 'plan miss' : 'plan') : ''}" style="--k:${i}"><div class="dot">${days.has(k) ? ICON.check : ''}</div>${cap(WD.format(d)).replace('.', '')}</div>`;
  }).join('');
  const volW = thisWeek.reduce((a, w) => a + volume(w), 0);
  const streak = weekStreak();
  const standalone = window.navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const install = (!standalone && ios && !S.ui.hideInstall) ? `
    <div class="card install"><div class="ic">${ICON.share}</div>
      <p><b>Installe Fonte sur ton iPhone :</b> touche Partager dans Safari, puis « Sur l'écran d'accueil ». Installée, l'app garde tes données durablement.</p>
      <button class="close" data-a="hide-install" aria-label="Fermer">${ICON.x}</button></div>` : '';
  const update = Diag.updateReady() ? `
    <div class="card backup"><div class="ic">${ICON.download}</div>
      <div class="bx"><b>Nouvelle version prête</b><p>Déjà téléchargée. Tes données ne changent pas.</p>
      <div class="two"><button class="btn btn-sm btn-primary" data-a="apply-update">Mettre à jour</button></div></div></div>` : '';
  const backup = needsBackup() ? `
    <div class="card backup"><div class="ic">${ICON.shield}</div>
      <div class="bx"><b>Mets tes séances à l'abri</b><p>Dernière sauvegarde : ${S.meta.lastExport ? ago(S.meta.lastExport) : 'jamais'}. Tes données ne sont que sur ce téléphone.</p>
      <div class="two"><button class="btn btn-sm btn-primary" data-a="export">Sauvegarder</button><button class="btn btn-sm btn-ghost" data-a="snooze-backup">Plus tard</button></div></div></div>` : '';

  const progs = S.programs.map(p => {
    const names = p.items.map(i => exById(i.exId).name).join(' · ');
    const sets = p.items.reduce((a, i) => a + i.sets, 0);
    return `<div class="card prog press" data-a="prog-menu" data-id="${esc(p.id)}" style="--pc:${safeColor(p.color)}">
      <div class="badge">${esc((p.name[0] || '?').toUpperCase())}</div>
      <div class="meta"><b>${esc(p.name)}</b><span>${p.items.length} exercices · ${sets} séries</span>${missingIn(p).length ? `<span class="miss">${missingIn(p).length} absent${missingIn(p).length > 1 ? 's' : ''} de ta salle</span>` : `<span>${esc(names)}</span>`}</div>
      <button class="go" data-a="start-prog" data-id="${esc(p.id)}" aria-label="Lancer ${esc(p.name)}">${ICON.play}</button>
    </div>`;
  }).join('');
  const volTxt = volParts(volW);
  const tp = todayProgram();
  const tpMus = tp ? [...new Set(tp.p.items.map(i => (MUSCLE[exById(i.exId).muscle] || {}).name).filter(Boolean))].slice(0, 3).join(', ') : '';

  return `
    <div class="header"><div><div class="eyebrow">${cap(DF.format(new Date()))}</div><h1>${greet()}</h1></div>
      <button class="icon-btn" data-a="settings" aria-label="Réglages">${ICON.gear}</button></div>
    <div class="stagger">
      ${tp ? `<div class="hero today" style="--pc:${safeColor(tp.p.color)}"><div class="hero-glow"></div>
        <div class="h-eye">${planHint() || `Aujourd'hui${S.settings.method !== 'custom' ? ' · ' + esc(method().name) : ''}`}</div><h3>${esc(tp.p.name)}</h3>
        <p>${tp.p.items.length} exercice${tp.p.items.length > 1 ? 's' : ''} · ${esc(tpMus)}${tp.prev ? ` · dernière fois ${ago(tp.prev.start)}` : ''}</p>
        <button class="btn btn-block h-go" data-a="start-prog" data-id="${esc(tp.p.id)}">${ICON.play.replace('<svg', '<svg style="fill:currentColor;stroke:none"')} Lancer ${esc(tp.p.name)}</button>
        <div class="hero-btns"><button class="btn btn-glass" data-a="start-empty">${ICON.plus} Séance libre</button>
        <button class="btn btn-glass" data-a="start-photo">${ICON.camera} Par photo</button></div></div>`
      : `<div class="hero"><div class="hero-glow"></div><h3>Prêt à soulever ?</h3><p>Lance une séance libre ou choisis un de tes programmes.</p>
        <div class="hero-btns"><button class="btn" data-a="start-empty">${ICON.plus} Séance libre</button>
        <button class="btn btn-glass" data-a="start-photo">${ICON.camera} Par photo</button></div></div>`}
      ${!S.meta.methodSet ? `<div class="card backup mt-cta"><div class="ic">${ICON.plates}</div><div class="bx"><b>Ta méthode d'entraînement</b><p>Half body, Push / Pull / Jambes, Full body, Split… Fonte adapte tes programmes, la rotation et le Bilan.</p>
        <div class="two"><button class="btn btn-sm btn-primary" data-a="method">Choisir</button><button class="btn btn-sm btn-ghost" data-a="method-later">Plus tard</button></div></div></div>` : ''}
      ${update}${backup}${install}
      <div class="stats">
        <div class="stat"><div class="v">${odoSpan(String(thisWeek.length))}</div><div class="l">Séances cette semaine</div></div>
        <div class="stat"><div class="v">${odoSpan(volTxt[0])}<small>${volTxt[1]}</small></div><div class="l">Volume semaine</div></div>
        <div class="stat"><div class="v">${odoSpan(String(streak))}<small>sem.</small></div><div class="l">Série en cours</div></div>
      </div>
      <div class="card week">${week}</div>
    </div>
    <div class="section-title"><h2>Mes programmes</h2><button data-a="new-prog">Créer</button></div>
    <div class="prog-list stagger">${progs || `<div class="card empty"><h3>Aucun programme</h3><p>Crée ta première séance type pour la relancer en un geste.</p></div>`}</div>`;
}
function weekStreak() {
  if (!S.workouts.length) return 0;
  const weeks = new Set(S.workouts.map(w => startOfWeek(w.start).getTime()));
  let cur = startOfWeek(Date.now()), n = 0;
  if (!weeks.has(cur.getTime())) cur.setDate(cur.getDate() - 7);
  while (weeks.has(cur.getTime())) { n++; cur.setDate(cur.getDate() - 7); }
  return n;
}

/* ---------------- Méthode d'entraînement ---------------- */
const method = () => METHODS.find(m => m.id === S.settings.method) || METHODS[1];
function methodSheet() {
  const cur = S.settings.method;
  const s = openSheet(`<p class="muted fhelp" style="margin:0 0 14px">Fonte adapte tes programmes types, l'ordre du programme du jour, ton objectif de séances et l'équilibre affiché dans le Bilan.</p>
    <div class="methods">${METHODS.map((m, i) => `<button class="method ${m.id === cur ? 'on' : ''}" data-a="mt-pick" data-id="${m.id}" style="--d:${i * 50}ms">
      <span class="mt-dots">${(m.programs.length ? m.programs : [{ color: '#828296' }]).map(p => `<i style="background:${safeColor(p.color)}"></i>`).join('')}</span>
      <span class="mt-t"><b>${esc(m.name)}</b><span>${esc(m.sub)}</span>${m.programs.length ? `<em>${esc(m.programs.map(p => p.name).join(' · '))} · ${m.perWeek} séances / sem.</em>` : ''}</span>
      <span class="mt-ck">${ICON.check}</span></button>`).join('')}</div>`, { title: 'Méthode d\'entraînement' });
  s.onAction = (a, el) => {
    if (a !== 'mt-pick') return false;
    const m = METHODS.find(x => x.id === el.dataset.id); if (!m) return true;
    haptic('light');
    if (!m.programs.length) { applyMethod(m, 'keep'); closeSheet(s); return true; }
    const s2 = openSheet(`<p class="muted" style="margin:0 0 12px">${esc(m.sub)}. ${m.programs.length} programmes prêts à l'emploi, modifiables ensuite :</p>
      <div class="mt-progs">${m.programs.map(p => `<div class="mt-p" style="--pc:${safeColor(p.color)}"><b>${esc(p.name)}</b><span>${esc(p.items.map(i => exById(i.exId).name).join(' · '))}</span></div>`).join('')}</div>
      <p class="faint fhelp">Objectif conseillé : ${m.perWeek} séances par semaine. Ton historique n'est jamais touché.</p>`,
      { title: esc(m.name), foot: `<div style="display:grid;gap:8px"><button class="btn btn-primary btn-block" data-a="mt-apply" data-m="replace">Remplacer mes programmes</button>
        <div class="cs-foot" style="grid-template-columns:1fr 1fr"><button class="btn btn-ghost" data-a="mt-apply" data-m="add">Les ajouter</button><button class="btn btn-ghost" data-a="mt-apply" data-m="keep">Garder les miens</button></div></div>` });
    s2.onAction = (a2, b) => { if (a2 !== 'mt-apply') return false; closeAll(); applyMethod(m, b.dataset.m); return true; };
    return true;
  };
}
function applyMethod(m, mode) {
  const before = { programs: JSON.parse(JSON.stringify(S.programs)), method: S.settings.method, goal: S.settings.weeklyGoal, set: S.meta.methodSet };
  const fresh = () => m.programs.map(p => ({ id: uid(), name: p.name, color: p.color, items: p.items.map(i => ({ exId: i.exId, sets: i.sets })) }));
  if (mode === 'replace') S.programs = fresh();
  else if (mode === 'add') fresh().forEach(p => { if (!S.programs.some(x => x.name === p.name)) S.programs.push(p); });
  S.settings.method = m.id; if (m.perWeek) S.settings.weeklyGoal = m.perWeek; S.meta.methodSet = true;
  save(); S.ui.tab = 'seance'; render(true); haptic('success');
  toast(`Méthode ${m.name} activée`, { undo: () => { S.programs = before.programs; S.settings.method = before.method; S.settings.weeklyGoal = before.goal; S.meta.methodSet = before.set; save(); render(); } });
}
function balanceCard(D) {
  const m = method(); const G = m.groups;
  const sets = G.map(([, mus]) => D.cur.reduce((a, w) => a + w.exercises.reduce((b, e) => b + (mus.includes(exById(e.exId).muscle) ? e.sets.filter(isWork).length : 0), 0), 0));
  const tot = sets.reduce((a, b) => a + b, 0); if (!tot) return '';
  const sh = sets.map(v => v / tot);
  const weak = G.findIndex((g, i) => sh[i] < (1 / G.length) * 0.6);
  const msg = weak >= 0 ? `<b>${esc(G[weak][0])}</b> est en retrait : ${Math.round(sh[weak] * 100)} % de tes séries` : `Bien réparti entre ${G.length === 2 ? 'les deux moitiés' : 'tes groupes'}`;
  return `<div class="card dbal reveal">
    <div class="dc-h"><div><h3>Répartition ${esc(m.name)}</h3><p class="faint">Séries par groupe · ${esc(D.r.long.toLowerCase())}</p></div></div>
    <div class="bal-bar" role="img" aria-label="${G.map((g, i) => `${g[0]} ${Math.round(sh[i] * 100)} %`).join(', ')}">${G.map((g, i) => `<i style="--w:${(sh[i] * 100).toFixed(1)}%;background:${safeColor(g[2])};--d:${i * 90}ms"></i>`).join('')}</div>
    <div class="bal-leg">${G.map((g, i) => `<div><i style="background:${safeColor(g[2])}"></i><b>${esc(g[0])}</b><span class="num">${Math.round(sh[i] * 100)} % · ${fmtN(sets[i] / D.weeks)} séries/sem.</span></div>`).join('')}</div>
    <p class="bal-msg ${weak >= 0 ? 'warn' : 'ok'}">${msg}</p></div>`;
}

/* ---------------- Muscles et programme du jour ---------------- */
function muscleSets(ws) {
  const m = {};
  ws.forEach(w => w.exercises.forEach(e => { const id = exById(e.exId).muscle; m[id] = (m[id] || 0) + e.sets.filter(isWork).length; }));
  return m;
}
function lastTrained() {
  const m = {};
  sorted().forEach(w => w.exercises.forEach(e => { const id = exById(e.exId).muscle; if (!(id in m) && e.sets.some(isWork)) m[id] = w.start; }));
  return m;
}
const scaleSets = (d, k) => Object.fromEntries(Object.entries(d).map(([a, v]) => [a, v * k]));
/** Programme suggéré : celui qui suit le dernier programme fait, dans l'ordre de la liste. */
function todayProgram() {
  const P = S.programs; if (!P.length) return null;
  const last = sorted().find(w => P.some(p => p.name === w.name));
  const i = last ? P.findIndex(p => p.name === last.name) : -1;
  const p = P[(i + 1) % P.length];
  return { p, prev: sorted().find(w => w.name === p.name) };
}
const WDN = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
/** Texte d'en-tête du programme du jour quand un planning est défini. */
function planHint() {
  const P = S.settings.plan; if (!P.length) return '';
  const di = (new Date().getDay() + 6) % 7;
  const doneToday = S.workouts.some(w => dayKey(w.start) === dayKey(Date.now()));
  if (P.includes(di) && !doneToday) return 'Aujourd\'hui · séance prévue';
  const nx = [1, 2, 3, 4, 5, 6, 7].map(k => (di + k) % 7).find(k => P.includes(k));
  if (doneToday) return `Fait aujourd'hui · prochaine séance ${nx === (di + 1) % 7 ? 'demain' : WDN[nx]}`;
  return `Repos prévu · prochaine séance ${nx === (di + 1) % 7 ? 'demain' : WDN[nx]}`;
}
function bodyCard() {
  const ws = S.workouts.filter(w => w.start >= Date.now() - 7 * DAY);
  const data = muscleSets(ws);
  const todo = MUSCLES.filter(m => !data[m.id]);
  return `<div class="card dbody reveal">
    <div class="dc-h"><div><h3>Muscles sur 7 jours</h3><p class="faint">Séries par muscle · zone conseillée 10 à 20 par semaine</p></div></div>
    ${BODY.figure(data)}
    <div class="b-leg" aria-hidden="true"><span>0</span><i style="background:linear-gradient(90deg,${BODY.STEPS.join(',')})"></i><span>16+ séries</span></div>
    <div class="b-tip" id="b-tip" aria-live="polite"><span class="faint">Touche un muscle pour voir le détail</span></div>
    ${todo.length ? `<div class="b-todo"><span class="faint">Pas encore cette semaine</span>${todo.map(m => `<button class="chip" data-a="b-mus" data-m="${m.id}">${esc(m.name)}</button>`).join('')}</div>` : ''}
  </div>`;
}
function showMuscle(id) {
  const m = MUSCLE[id]; if (!m) return;
  const n = muscleSets(S.workouts.filter(w => w.start >= Date.now() - 7 * DAY))[id] || 0;
  const last = lastTrained()[id];
  $$('.body-fig [data-m]').forEach(el => el.classList.toggle('sel', el.dataset.m === id));
  const tip = $('#b-tip');
  if (tip) tip.innerHTML = `<b>${esc(m.name)}</b> · ${n} série${n > 1 ? 's' : ''} sur 7 jours · ${last ? 'dernière fois ' + ago(last) : 'jamais travaillé'}${n >= 10 && n <= 20 ? ' · <span class="ok">dans la zone</span>' : ''}`;
  haptic('light');
}
