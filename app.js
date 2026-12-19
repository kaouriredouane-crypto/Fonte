/* Fonte — suivi de musculation. Tout est stocké sur l'appareil (localStorage). */
(function () {
  'use strict';

  const { MUSCLES, EXERCISES, PROGRAMS } = window.FONTE_DATA;
  const KEY = 'fonte.v1';
  const MUSCLE = Object.fromEntries(MUSCLES.map(m => [m.id, m]));
  const COLORS = ['#FF6A3D', '#3DA9FF', '#3DDC97', '#8B7CFF', '#FF3D9A', '#FFB23D', '#2FD3C9'];

  /* ---------------- State ---------------- */
  const defaults = () => ({
    v: 1,
    custom: [],
    programs: JSON.parse(JSON.stringify(PROGRAMS)),
    workouts: [],
    active: null,
    settings: { rest: 90, sound: true, autoRest: true },
    ui: { tab: 'seance', progEx: null, metric: 'e1rm', muscle: 'all', hideInstall: false },
  });

  let S = load();
  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return defaults();
      const d = Object.assign(defaults(), JSON.parse(raw));
      d.settings = Object.assign(defaults().settings, d.settings);
      d.ui = Object.assign(defaults().ui, d.ui);
      return d;
    } catch (e) { return defaults(); }
  }
  let saveT = null;
  function save(now) {
    clearTimeout(saveT);
    const w = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { toast('Mémoire pleine : exporte tes données'); } };
    if (now) w(); else saveT = setTimeout(w, 250);
  }
  window.addEventListener('pagehide', () => save(true));
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(true); });
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

  /* ---------------- Helpers ---------------- */
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = v => { if (v === '' || v == null) return null; const n = parseFloat(String(v).replace(',', '.')); return isFinite(n) ? n : null; };
  const fmtN = n => n == null ? '' : (Math.round(n * 10) / 10).toLocaleString('fr-FR');
  const fmtK = n => n >= 10000 ? (Math.round(n / 100) / 10).toLocaleString('fr-FR') + ' t' : Math.round(n).toLocaleString('fr-FR') + ' kg';
  const e1rm = (w, r) => (!w || !r) ? 0 : (r === 1 ? w : w * (1 + r / 30));
  const allEx = () => EXERCISES.concat(S.custom);
  const exById = id => allEx().find(e => e.id === id) || { id, name: 'Exercice supprimé', muscle: 'abdos', equip: '' };
  const mcolor = ex => (MUSCLE[ex.muscle] || {}).color || '#888';
  const initials = name => name.replace(/[()']/g, ' ').split(/\s+/).filter(w => w.length > 2 || /^[A-Z]/.test(w)).slice(0, 2).map(w => w[0].toUpperCase()).join('') || name[0].toUpperCase();
  const DF = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  const DM = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' });
  const DS = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' });
  const WD = new Intl.DateTimeFormat('fr-FR', { weekday: 'short' });
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const dayKey = t => { const d = new Date(t); return d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate(); };
  const startOfWeek = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); const k = (d.getDay() + 6) % 7; d.setDate(d.getDate() - k); return d; };
  function dur(ms) {
    const s = Math.max(0, Math.floor(ms / 1000));
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
    return h ? `${h}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}` : `${m}:${String(x).padStart(2, '0')}`;
  }
  function durLong(ms) {
    const m = Math.round(ms / 60000);
    return m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}` : `${m} min`;
  }
  const doneSets = w => w.exercises.reduce((a, e) => a + e.sets.filter(s => s.done).length, 0);
  const volume = w => w.exercises.reduce((a, e) => a + e.sets.filter(s => s.done).reduce((b, s) => b + (s.w || 0) * (s.r || 0), 0), 0);
  const greet = () => { const h = new Date().getHours(); return h < 5 ? 'Bonne nuit' : h < 12 ? 'Bonjour' : h < 18 ? 'Bon après-midi' : 'Bonsoir'; };

  const ICON = {
    plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
    check: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    dots: '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>',
    play: '<svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z"/></svg>',
    gear: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
    search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>',
    chev: '<svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>',
    down: '<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>',
    up: '<svg viewBox="0 0 24 24"><path d="M6 15l6-6 6 6"/></svg>',
    x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    trash: '<svg viewBox="0 0 24 24"><path d="M4 7h16M10 11v6M14 11v6M5 7l1 13h12l1-13M9 7V4h6v3"/></svg>',
    edit: '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16v4z"/></svg>',
    copy: '<svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/></svg>',
    swap: '<svg viewBox="0 0 24 24"><path d="M7 4L3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7"/></svg>',
    trophy: '<svg viewBox="0 0 24 24"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4zM7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3"/></svg>',
    share: '<svg viewBox="0 0 24 24"><path d="M12 3v13M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg>',
    note: '<svg viewBox="0 0 24 24"><path d="M5 4h14v16H5zM9 9h6M9 13h6M9 17h3"/></svg>',
    flag: '<svg viewBox="0 0 24 24"><path d="M5 21V4M5 4h11l-2 4 2 4H5"/></svg>',
    camera: '<svg viewBox="0 0 24 24"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>',
  };

  /* ---------------- Haptics & sound ---------------- */
  let actx = null;
  function unlockAudio() {
    if (actx) return;
    try { actx = new (window.AudioContext || window.webkitAudioContext)(); const b = actx.createBuffer(1, 1, 22050); const s = actx.createBufferSource(); s.buffer = b; s.connect(actx.destination); s.start(0); } catch (e) { actx = null; }
  }
  document.addEventListener('touchstart', unlockAudio, { once: true, passive: true });
  document.addEventListener('click', unlockAudio, { once: true });
  function beep() {
    if (navigator.vibrate) navigator.vibrate([180, 80, 180]);
    if (!S.settings.sound || !actx) return;
    try {
      if (actx.state === 'suspended') actx.resume();
      [0, 0.22, 0.44].forEach((t, i) => {
        const o = actx.createOscillator(), g = actx.createGain();
        o.type = 'sine'; o.frequency.value = i === 2 ? 1320 : 880;
        g.gain.setValueAtTime(0.0001, actx.currentTime + t);
        g.gain.exponentialRampToValueAtTime(0.35, actx.currentTime + t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + t + 0.18);
        o.connect(g).connect(actx.destination); o.start(actx.currentTime + t); o.stop(actx.currentTime + t + 0.2);
      });
    } catch (e) { }
  }
  const tick = () => { if (navigator.vibrate) navigator.vibrate(12); };

  /* ---------------- Toast ---------------- */
  let toastT;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg; t.hidden = false; t.style.animation = 'none'; void t.offsetWidth; t.style.animation = '';
    clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 2200);
  }

  /* ---------------- History lookups ---------------- */
  const sorted = () => S.workouts.slice().sort((a, b) => b.start - a.start);
  function lastSetsFor(exId) {
    for (const w of sorted()) {
      const e = w.exercises.find(x => x.exId === exId);
      if (e) { const d = e.sets.filter(s => s.done); if (d.length) return d; }
    }
    return [];
  }
  function bestFor(exId, excludeId) {
    let best = { e1rm: 0, max: 0, vol: 0, reps: 0 };
    for (const w of S.workouts) {
      if (w.id === excludeId) continue;
      const e = w.exercises.find(x => x.exId === exId); if (!e) continue;
      let v = 0;
      for (const s of e.sets) {
        if (!s.done) continue;
        best.e1rm = Math.max(best.e1rm, e1rm(s.w, s.r));
        best.max = Math.max(best.max, s.w || 0);
        best.reps = Math.max(best.reps, s.r || 0);
        v += (s.w || 0) * (s.r || 0);
      }
      best.vol = Math.max(best.vol, v);
    }
    return best;
  }
  const hasHistory = exId => S.workouts.some(w => w.exercises.some(e => e.exId === exId && e.sets.some(s => s.done)));

  /* ---------------- Routing ---------------- */
  function setTab(tab) {
    if (S.ui.tab === tab) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    S.ui.tab = tab; save(); tick(); render(true); window.scrollTo(0, 0);
  }
  function render(animate) {
    const v = $('#view');
    const map = { seance: S.active ? viewActive : viewHome, historique: viewHistory, progression: viewProgress, exercices: viewExercises };
    v.innerHTML = (map[S.ui.tab] || viewHome)();
    v.classList.toggle('with-rest', !!(S.active && S.active.rest));
    if (animate) { v.classList.remove('view-enter'); void v.offsetWidth; v.classList.add('view-enter'); }
    $$('.tab').forEach(t => {
      t.classList.toggle('on', t.dataset.tab === S.ui.tab);
      const live = t.querySelector('.live');
      if (t.dataset.tab === 'seance' && S.active && S.ui.tab !== 'seance') { if (!live) t.insertAdjacentHTML('beforeend', '<i class="live"></i>'); }
      else if (live) live.remove();
    });
    if (S.ui.tab === 'progression') mountChart();
    renderRest();
  }

  /* ---------------- Home ---------------- */
  function viewHome() {
    const ws = S.workouts;
    const wk = startOfWeek(Date.now());
    const thisWeek = ws.filter(w => w.start >= wk.getTime());
    const days = new Set(thisWeek.map(w => dayKey(w.start)));
    const todayK = dayKey(Date.now());
    const week = [...Array(7)].map((_, i) => {
      const d = new Date(wk); d.setDate(d.getDate() + i);
      const k = dayKey(d);
      return `<div class="d ${days.has(k) ? 'done' : ''} ${k === todayK ? 'today' : ''}"><div class="dot">${days.has(k) ? ICON.check : ''}</div>${cap(WD.format(d)).replace('.', '')}</div>`;
    }).join('');
    const volW = thisWeek.reduce((a, w) => a + volume(w), 0);
    const streak = weekStreak();
    const standalone = window.navigator.standalone || matchMedia('(display-mode: standalone)').matches;
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    const install = (!standalone && ios && !S.ui.hideInstall) ? `
      <div class="card install"><div class="ic">${ICON.share}</div>
        <p><b>Installe Fonte sur ton iPhone :</b> touche Partager dans Safari, puis « Sur l'écran d'accueil ».</p>
        <button class="close" data-a="hide-install" aria-label="Fermer">${ICON.x}</button></div>` : '';

    const progs = S.programs.map(p => {
      const names = p.items.map(i => exById(i.exId).name).join(' · ');
      const sets = p.items.reduce((a, i) => a + i.sets, 0);
      return `<div class="card prog press" data-a="prog-menu" data-id="${p.id}">
        <div class="badge" style="background:${p.color}">${esc(p.name[0] || '?').toUpperCase()}</div>
        <div class="meta"><b>${esc(p.name)}</b><span>${p.items.length} exercices · ${sets} séries</span><span>${esc(names)}</span></div>
        <button class="go" data-a="start-prog" data-id="${p.id}" aria-label="Lancer">${ICON.play}</button>
      </div>`;
    }).join('');

    return `
      <div class="header"><div><div class="eyebrow">${cap(DF.format(new Date()))}</div><h1>${greet()}</h1></div>
        <button class="icon-btn" data-a="settings" aria-label="Réglages">${ICON.gear}</button></div>
      <div class="stagger">
        <div class="hero"><h3>Prêt à soulever ?</h3><p>Lance une séance libre ou choisis un de tes programmes.</p>
          <div class="hero-btns"><button class="btn" data-a="start-empty">${ICON.plus.replace('<svg', '<svg style="stroke:#17090C"')} Séance libre</button>
          <button class="btn btn-glass" data-a="start-photo">${ICON.camera} Par photo</button></div></div>
        ${install}
        <div class="stats">
          <div class="stat"><div class="v num">${thisWeek.length}</div><div class="l">Séances cette semaine</div></div>
          <div class="stat"><div class="v num">${volW >= 10000 ? fmtN(volW / 1000) + '<small>t</small>' : Math.round(volW).toLocaleString('fr-FR') + '<small>kg</small>'}</div><div class="l">Volume semaine</div></div>
          <div class="stat"><div class="v num">${streak}<small>sem.</small></div><div class="l">Série en cours</div></div>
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

  /* ---------------- Active workout ---------------- */
  function newWorkout(name, items) {
    S.active = {
      id: uid(), name, start: Date.now(), note: '',
      exercises: items.map(it => makeEx(it.exId, it.sets)),
      rest: null,
    };
    S.ui.tab = 'seance'; save(true); render(true); window.scrollTo(0, 0); startClock();
  }
  function makeEx(exId, n) {
    const prev = lastSetsFor(exId);
    const count = n || Math.max(prev.length, 3);
    return { uid: uid(), exId, sets: [...Array(count)].map(() => ({ w: null, r: null, done: false })) };
  }
  function placeholderFor(ex, i) {
    const prev = lastSetsFor(ex.exId);
    const p = prev[i] || prev[prev.length - 1];
    if (p) return { w: p.w, r: p.r };
    for (let k = i - 1; k >= 0; k--) { const s = ex.sets[k]; if (s.w != null || s.r != null) return { w: s.w, r: s.r }; }
    return { w: null, r: null };
  }
  function viewActive() {
    const a = S.active;
    const exs = a.exercises.map(e => exCard(e)).join('');
    return `
      <div class="wo-head">
        <div class="t"><input class="name" data-f="wo-name" value="${esc(a.name)}" aria-label="Nom de la séance">
          <div class="clock num"><i></i><span id="clock">${dur(Date.now() - a.start)}</span></div></div>
        <button class="icon-btn cam" data-a="photo" aria-label="Ajouter par photo">${ICON.camera}</button>
        <button class="icon-btn" data-a="wo-menu" aria-label="Options">${ICON.dots.replace('<svg', '<svg style="fill:#F4F4F7;stroke:none"')}</button>
        <button class="finish" data-a="finish">Terminer</button>
      </div>
      <div class="wo-summary num" id="wo-sum">${summaryHtml()}</div>
      <div id="ex-wrap">${exs || `<div class="card empty"><div class="big">🏋️</div><h3>Séance vide</h3><p>Ajoute ton premier exercice pour commencer.</p></div>`}</div>
      <div class="wo-actions">
        <div class="two"><button class="btn btn-ghost" data-a="add-ex">${ICON.plus} Exercice</button><button class="btn btn-ghost" data-a="photo">${ICON.camera} Par photo</button></div>
        <button class="btn btn-danger btn-block" data-a="cancel-wo">Abandonner la séance</button>
      </div>`;
  }
  function summaryHtml() {
    const a = S.active; if (!a) return '';
    return `<span><b>${doneSets(a)}</b>séries</span><span><b>${Math.round(volume(a)).toLocaleString('fr-FR')}</b>kg</span><span><b>${a.exercises.length}</b>exercices</span>`;
  }
  function exCard(e, enter) {
    const ex = exById(e.exId);
    const prev = lastSetsFor(e.exId);
    const rows = e.sets.map((s, i) => setRow(e, s, i, prev)).join('');
    return `<div class="card ex-card ${enter ? 'enter' : ''}" data-ex="${e.uid}">
      <div class="ex-top"><div class="nm"><b>${esc(ex.name)}</b><span>${esc((MUSCLE[ex.muscle] || {}).name || '')}${ex.equip ? ' · ' + esc(ex.equip) : ''}</span></div>
        <button class="more" data-a="ex-menu" data-ex="${e.uid}" aria-label="Options">${ICON.dots}</button></div>
      ${e.note ? `<div class="ex-note">📝 ${esc(e.note)}</div>` : ''}
      <div class="set-grid set-head"><div>Série</div><div>Précédent</div><div>kg</div><div>Reps</div><div></div></div>
      <div class="sets">${rows}</div>
      <button class="add-set" data-a="add-set" data-ex="${e.uid}">${ICON.plus} Ajouter une série</button>
    </div>`;
  }
  function setRow(e, s, i, prev, isNew) {
    const p = prev[i];
    const ph = placeholderFor(e, i);
    return `<div class="set-grid set-row ${s.done ? 'done' : ''} ${isNew ? 'new' : ''}" data-ex="${e.uid}" data-i="${i}">
      <div class="idx" data-a="set-menu" data-ex="${e.uid}" data-i="${i}">${i + 1}</div>
      <div class="prev num">${p ? `${fmtN(p.w || 0)} × ${p.r}` : '—'}</div>
      <input class="set-in" data-f="w" inputmode="decimal" enterkeyhint="next" placeholder="${ph.w != null ? fmtN(ph.w) : '0'}" value="${s.w != null ? fmtN(s.w) : ''}">
      <input class="set-in" data-f="r" inputmode="numeric" enterkeyhint="done" placeholder="${ph.r != null ? ph.r : '—'}" value="${s.r != null ? s.r : ''}">
      <button class="check" data-a="check" aria-label="Valider la série">${ICON.check}</button>
      ${s.pr ? '<span class="pr-flag">PR</span>' : ''}
    </div>`;
  }
  const findEx = u => S.active && S.active.exercises.find(e => e.uid === u);
  function rerenderEx(u, enter) {
    const e = findEx(u); const el = $(`.ex-card[data-ex="${u}"]`);
    if (!e || !el) return render();
    el.outerHTML = exCard(e, enter);
  }
  function updSummary() { const el = $('#wo-sum'); if (el) el.innerHTML = summaryHtml(); }

  function checkSet(row) {
    const e = findEx(row.dataset.ex); const i = +row.dataset.i; const s = e.sets[i];
    if (s.done) { s.done = false; s.pr = false; save(); row.outerHTML = setRow(e, s, i, lastSetsFor(e.exId)); updSummary(); tick(); return; }
    const wi = row.querySelector('[data-f="w"]'), ri = row.querySelector('[data-f="r"]');
    const ph = placeholderFor(e, i);
    let w = num(wi.value), r = num(ri.value);
    if (w == null) w = ph.w != null ? ph.w : 0;
    if (r == null) r = ph.r;
    if (!r) { ri.focus(); toast('Indique le nombre de répétitions'); return; }
    s.w = w; s.r = Math.round(r); s.done = true;
    const best = bestFor(e.exId, S.active.id);
    const sessionBest = Math.max(0, ...e.sets.filter((x, k) => k !== i && x.done).map(x => e1rm(x.w, x.r)));
    s.pr = best.e1rm > 0 && e1rm(s.w, s.r) > best.e1rm && e1rm(s.w, s.r) > sessionBest;
    if (s.pr) e.sets.forEach((x, k) => { if (k !== i) x.pr = false; });
    save();
    const prev = lastSetsFor(e.exId);
    const card = row.closest('.ex-card');
    row.outerHTML = setRow(e, s, i, prev);
    if (s.pr) $$('.set-row', card).forEach((r2, k) => { if (k !== i) { const f = r2.querySelector('.pr-flag'); if (f) f.remove(); } });
    // met à jour les placeholders des séries suivantes
    $$('.set-row', card).forEach((r2, k) => {
      if (k <= i) return; const x = e.sets[k]; if (x.done) return;
      const p2 = placeholderFor(e, k);
      r2.querySelector('[data-f="w"]').placeholder = p2.w != null ? fmtN(p2.w) : '0';
      r2.querySelector('[data-f="r"]').placeholder = p2.r != null ? p2.r : '—';
    });
    updSummary();
    if (navigator.vibrate) navigator.vibrate(s.pr ? [20, 40, 20] : 18);
    if (s.pr) toast('🏆 Nouveau record sur ' + exById(e.exId).name);
    if (S.settings.autoRest) startRest(S.settings.rest);
  }

  /* ---------------- Rest timer ---------------- */
  let restLoop = null;
  function startRest(sec) {
    if (!S.active) return;
    S.active.rest = { end: Date.now() + sec * 1000, total: sec, fired: false };
    save(); renderRest(true);
  }
  function stopRest() {
    if (!S.active || !S.active.rest) return;
    const bar = $('#restbar');
    S.active.rest = null; save();
    bar.classList.add('out');
    setTimeout(() => { bar.hidden = true; bar.classList.remove('out'); $('#view').classList.remove('with-rest'); }, 280);
  }
  function renderRest(fresh) {
    const bar = $('#restbar');
    const r = S.active && S.active.rest;
    clearInterval(restLoop);
    if (!r) { bar.hidden = true; return; }
    if (fresh || bar.hidden) {
      bar.hidden = false;
      bar.innerHTML = `
        <div class="ring"><svg viewBox="0 0 50 50"><defs><linearGradient id="restgrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFB23D"/><stop offset="1" stop-color="#FF3D6E"/></linearGradient></defs>
          <circle class="bg" cx="25" cy="25" r="21"/><circle class="fg" cx="25" cy="25" r="21" stroke-dasharray="131.95" stroke-dashoffset="0"/></svg><span>REPOS</span></div>
        <div class="rt"><b class="num" id="rest-t">0:00</b><span id="rest-l">Repos</span></div>
        <button class="rb" data-a="rest-minus">−15</button>
        <button class="rb" data-a="rest-plus">+15</button>
        <button class="rb skip" data-a="rest-skip">Passer</button>`;
      bar.style.animation = 'none'; void bar.offsetWidth; bar.style.animation = '';
      $('#view').classList.add('with-rest');
    }
    const upd = () => {
      const rr = S.active && S.active.rest; if (!rr) { clearInterval(restLoop); return; }
      const left = rr.end - Date.now();
      const fg = bar.querySelector('.fg'), t = $('#rest-t'), l = $('#rest-l');
      if (left <= 0) {
        bar.classList.add('finished'); t.textContent = '+' + dur(-left); l.textContent = 'C\'est reparti !';
        if (fg) fg.setAttribute('stroke-dashoffset', '131.95');
        if (!rr.fired) { rr.fired = true; save(); beep(); }
        if (-left > 30000) stopRest();
      } else {
        bar.classList.remove('finished'); t.textContent = dur(left + 999); l.textContent = 'Repos · ' + dur(rr.total * 1000);
        if (fg) fg.setAttribute('stroke-dashoffset', String(131.95 * (1 - left / (rr.total * 1000))));
      }
    };
    upd(); restLoop = setInterval(upd, 250);
  }

  /* ---------------- Workout clock ---------------- */
  let clockLoop = null;
  function startClock() {
    clearInterval(clockLoop);
    clockLoop = setInterval(() => { const c = $('#clock'); if (c && S.active) c.textContent = dur(Date.now() - S.active.start); }, 1000);
  }

  /* ---------------- Finish ---------------- */
  function finishWorkout() {
    const a = S.active;
    a.exercises.forEach(e => { e.sets = e.sets.filter(s => s.done).map(s => ({ w: s.w || 0, r: s.r, done: true })); });
    a.exercises = a.exercises.filter(e => e.sets.length);
    if (!a.exercises.length) {
      confirmSheet('Aucune série validée', 'Coche au moins une série pour enregistrer la séance. Veux-tu l\'abandonner ?', 'Abandonner', () => { S.active = null; save(true); render(true); }, true);
      return;
    }
    a.end = Date.now();
    const prs = [];
    a.exercises.forEach(e => {
      const best = bestFor(e.exId, a.id);
      if (!hasHistory(e.exId)) return;
      const bE = Math.max(...e.sets.map(s => e1rm(s.w, s.r)));
      const bM = Math.max(...e.sets.map(s => s.w));
      const v = e.sets.reduce((x, s) => x + s.w * s.r, 0);
      const name = exById(e.exId).name;
      if (bM > best.max) prs.push({ exId: e.exId, kind: 'Charge max', val: fmtN(bM) + ' kg', name });
      else if (bE > best.e1rm) prs.push({ exId: e.exId, kind: '1RM estimé', val: fmtN(bE) + ' kg', name });
      else if (v > best.vol && best.vol > 0) prs.push({ exId: e.exId, kind: 'Volume', val: fmtK(v), name });
    });
    const w = { id: a.id, name: a.name, start: a.start, end: a.end, note: a.note || '', exercises: a.exercises.map(e => ({ exId: e.exId, note: e.note || '', sets: e.sets })), prs };
    S.workouts.push(w); S.active = null; clearInterval(clockLoop); save(true);
    render(true);
    const vol = volume(w);
    openSheet(`
      <div class="celebrate">
        <div class="trophy">${ICON.trophy}</div>
        <h3>Séance terminée !</h3>
        <p>${esc(w.name)} · ${durLong(w.end - w.start)}</p>
        <div class="fin-stats num"><div><b>${doneSets(w)}</b><span>séries</span></div><div><b>${fmtK(vol)}</b><span>volume</span></div><div><b>${w.exercises.length}</b><span>exercices</span></div></div>
        ${prs.length ? `<div class="pr-list">${prs.map((p, i) => `<div class="pr-line" style="animation-delay:${.3 + i * .08}s"><span class="ic">🏆</span><b>${esc(p.name)}</b><span>${esc(p.kind)} · ${esc(p.val)}</span></div>`).join('')}</div>` : `<p class="faint" style="margin:0 0 8px">Chaque séance compte. À la prochaine !</p>`}
      </div>`, { title: '', foot: `<button class="btn btn-primary btn-block" data-a="close-sheet">Super</button>` });
    confetti(prs.length ? 160 : 70);
  }

  /* ---------------- Confetti ---------------- */
  function confetti(n) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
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

  /* ---------------- History ---------------- */
  function viewHistory() {
    const ws = sorted();
    if (!ws.length) return `<div class="header"><div><div class="eyebrow">Ton parcours</div><h1>Historique</h1></div></div>
      <div class="card empty"><div class="big">📅</div><h3>Pas encore de séance</h3><p>Tes séances terminées apparaîtront ici, avec le détail de chaque série.</p></div>`;
    // Heatmap 18 semaines
    const weeks = 18;
    const end = startOfWeek(Date.now()); end.setDate(end.getDate() + 7);
    const start = new Date(end); start.setDate(start.getDate() - weeks * 7);
    const perDay = {};
    ws.forEach(w => { const k = dayKey(w.start); perDay[k] = (perDay[k] || 0) + volume(w); });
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
      cells.push(`<i class="${cl}" style="animation-delay:${Math.floor(i / 7) * 18}ms"></i>`);
    }
    const last30 = ws.filter(w => w.start > now - 30 * 864e5);
    const totalT = ws.reduce((a, w) => a + (w.end - w.start), 0);

    let month = '', list = '';
    ws.forEach(w => {
      const m = cap(DM.format(new Date(w.start)));
      if (m !== month) { list += `<div class="month">${m}</div>`; month = m; }
      const d = new Date(w.start);
      const names = w.exercises.map(e => exById(e.exId).name);
      list += `<div class="hist press" data-a="hist-open" data-id="${w.id}">
        <div class="date"><b class="num">${d.getDate()}</b><span>${WD.format(d).replace('.', '')}</span></div>
        <div class="card"><h4>${esc(w.name)}${w.prs && w.prs.length ? `<span class="pr-badge">${w.prs.length} PR</span>` : ''}</h4>
          <div class="pills num"><span>⏱ ${durLong(w.end - w.start)}</span><span>🏋️ ${fmtK(volume(w))}</span><span>${doneSets(w)} séries</span></div>
          <div class="exs">${esc(names.slice(0, 4).join(' · '))}${names.length > 4 ? ` · +${names.length - 4}` : ''}</div></div>
      </div>`;
    });
    return `<div class="header"><div><div class="eyebrow">Ton parcours</div><h1>Historique</h1></div></div>
      <div class="card heat"><div class="heat-grid">${cells.join('')}</div>
        <div class="heat-foot num"><span><b>${ws.length}</b> séances au total</span><span><b>${last30.length}</b> sur 30 jours</span><span><b>${Math.round(totalT / 36e5)}</b> h</span></div></div>
      <div class="stagger">${list}</div>`;
  }
  function openHistory(id) {
    const w = S.workouts.find(x => x.id === id); if (!w) return;
    const body = w.exercises.map(e => {
      const ex = exById(e.exId);
      return `<div class="detail-ex"><h5>${esc(ex.name)}</h5>${e.note ? `<div class="ex-note">📝 ${esc(e.note)}</div>` : ''}
        ${e.sets.map((s, i) => `<div class="detail-set num"><span class="k">${i + 1}</span><span class="v">${fmtN(s.w)} kg × ${s.r}</span><span class="e">1RM ≈ ${fmtN(e1rm(s.w, s.r))}</span></div>`).join('')}</div>`;
    }).join('');
    openSheet(`
      <p class="muted" style="margin:0 0 14px">${cap(DF.format(new Date(w.start)))} · ${durLong(w.end - w.start)} · ${fmtK(volume(w))}</p>
      ${w.prs && w.prs.length ? `<div class="pr-list" style="margin-bottom:16px">${w.prs.map(p => `<div class="pr-line"><span class="ic">🏆</span><b>${esc(p.name)}</b><span>${esc(p.kind)} · ${esc(p.val)}</span></div>`).join('')}</div>` : ''}
      ${w.note ? `<div class="card" style="margin-bottom:16px">📝 ${esc(w.note)}</div>` : ''}
      ${body}
      <div class="menu" style="margin-top:8px">
        <button data-a="redo" data-id="${w.id}">${ICON.play.replace('<svg', '<svg style="fill:currentColor;stroke:none"')} Refaire cette séance</button>
        <button data-a="save-as-prog" data-id="${w.id}">${ICON.copy} Enregistrer comme programme</button>
        <button class="danger" data-a="del-wo" data-id="${w.id}">${ICON.trash} Supprimer la séance</button>
      </div>`, { title: esc(w.name), full: true });
  }

  /* ---------------- Progress ---------------- */
  function exFrequency() {
    const c = {};
    S.workouts.forEach(w => w.exercises.forEach(e => { c[e.exId] = (c[e.exId] || 0) + 1; }));
    return c;
  }
  function seriesFor(exId, metric) {
    return S.workouts.slice().sort((a, b) => a.start - b.start).map(w => {
      const e = w.exercises.find(x => x.exId === exId); if (!e) return null;
      const d = e.sets.filter(s => s.done); if (!d.length) return null;
      const v = metric === 'max' ? Math.max(...d.map(s => s.w)) : metric === 'volume' ? d.reduce((a, s) => a + s.w * s.r, 0) : Math.max(...d.map(s => e1rm(s.w, s.r)));
      return { t: w.start, v };
    }).filter(Boolean);
  }
  function viewProgress() {
    const freq = exFrequency();
    const ids = Object.keys(freq);
    if (!ids.length) return `<div class="header"><div><div class="eyebrow">Tes chiffres</div><h1>Progrès</h1></div></div>
      <div class="card empty"><div class="big">📈</div><h3>Tes courbes arrivent</h3><p>Termine une ou deux séances et tu verras ici ta progression exercice par exercice.</p></div>`;
    if (!S.ui.progEx || !freq[S.ui.progEx]) S.ui.progEx = ids.sort((a, b) => freq[b] - freq[a])[0];
    const ex = exById(S.ui.progEx);
    const best = bestFor(ex.id);
    const bestSet = (() => { let b = null; S.workouts.forEach(w => w.exercises.forEach(e => { if (e.exId !== ex.id) return; e.sets.forEach(s => { if (!b || e1rm(s.w, s.r) > e1rm(b.w, b.r)) b = { ...s, t: w.start }; }); })); return b; })();
    const top = ids.sort((a, b) => freq[b] - freq[a]).slice(0, 6);
    const maxF = freq[top[0]];
    const m = S.ui.metric;
    return `<div class="header"><div><div class="eyebrow">Tes chiffres</div><h1>Progrès</h1></div></div>
      <div class="card picker press" data-a="pick-prog-ex"><div class="tx"><span>Exercice</span><b>${esc(ex.name)}</b></div>${ICON.down}</div>
      <div class="seg-wrap"><div class="seg">
        <button class="${m === 'e1rm' ? 'on' : ''}" data-a="metric" data-m="e1rm">1RM estimé</button>
        <button class="${m === 'max' ? 'on' : ''}" data-a="metric" data-m="max">Charge max</button>
        <button class="${m === 'volume' ? 'on' : ''}" data-a="metric" data-m="volume">Volume</button></div></div>
      <div class="card chart-card"><div id="chart-top"></div><div class="chart" id="chart"></div><div class="chart-tip" id="chart-tip"></div></div>
      <div class="section-title"><h2>Records</h2></div>
      <div class="prs stagger">
        <div class="pr-card"><div class="l">Charge max</div><div class="v num">${fmtN(best.max)}<small>kg</small></div></div>
        <div class="pr-card"><div class="l">1RM estimé</div><div class="v num">${fmtN(best.e1rm)}<small>kg</small></div></div>
        <div class="pr-card"><div class="l">Meilleure série</div><div class="v num">${bestSet ? `${fmtN(bestSet.w)}<small>kg</small> × ${bestSet.r}` : '—'}</div>${bestSet ? `<div class="d">${DS.format(new Date(bestSet.t))}</div>` : ''}</div>
        <div class="pr-card"><div class="l">Volume max</div><div class="v num">${fmtK(best.vol).replace(/ (kg|t)$/, '<small>$1</small>')}</div><div class="d">en une séance</div></div>
      </div>
      <div class="section-title"><h2>Tes exercices phares</h2></div>
      <div class="card top-ex">${top.map((id, i) => `<div class="bar-row press" data-a="set-prog-ex" data-id="${id}"><span class="n">${esc(exById(id).name)}</span><span class="b"><i style="width:${freq[id] / maxF * 100}%;animation-delay:${i * 70}ms"></i></span><span class="c num">${freq[id]}</span></div>`).join('')}</div>`;
  }
  function mountChart() {
    const host = $('#chart'); if (!host) return;
    const m = S.ui.metric; const pts = seriesFor(S.ui.progEx, m);
    const unit = m === 'volume' ? '' : ' kg';
    const fmtV = v => m === 'volume' ? fmtK(v) : fmtN(v) + ' kg';
    const lastV = pts.length ? pts[pts.length - 1].v : 0;
    const firstV = pts.length ? pts[0].v : 0;
    const delta = firstV ? (lastV - firstV) / firstV * 100 : 0;
    const dcls = Math.abs(delta) < 0.5 ? 'flat' : delta > 0 ? 'up' : 'down';
    $('#chart-top').innerHTML = `<div class="chart-top"><div class="big num">${m === 'volume' ? fmtK(lastV).replace(/ (kg|t)$/, '<small>$1</small>') : fmtN(lastV) + '<small>kg</small>'}</div>
      ${pts.length > 1 ? `<div class="delta ${dcls} num">${delta > 0 ? '+' : ''}${fmtN(delta)} %</div>` : ''}</div>
      <div class="chart-sub">${pts.length > 1 ? `Depuis le ${DS.format(new Date(pts[0].t))} · ${pts.length} séances` : 'Une séance pour l\'instant'}</div>`;
    const W = Math.max(260, host.clientWidth), H = 200, pl = 34, pr = 12, pt = 16, pb = 24;
    if (!pts.length) { host.innerHTML = ''; return; }
    let lo = Math.min(...pts.map(p => p.v)), hi = Math.max(...pts.map(p => p.v));
    if (hi === lo) { hi += hi * .1 || 1; lo -= lo * .1 || 1; }
    const pad = (hi - lo) * .15; lo = Math.max(0, lo - pad); hi += pad;
    const t0 = pts[0].t, t1 = pts[pts.length - 1].t;
    const X = i => pts.length === 1 ? (pl + W - pr) / 2 : pl + (W - pl - pr) * (t1 === t0 ? i / (pts.length - 1) : (pts[i].t - t0) / (t1 - t0));
    const Y = v => pt + (H - pt - pb) * (1 - (v - lo) / (hi - lo));
    const P = pts.map((p, i) => [X(i), Y(p.v)]);
    // courbe lissée (Catmull-Rom -> Bézier)
    let d = `M${P[0][0]},${P[0][1]}`;
    for (let i = 0; i < P.length - 1; i++) {
      const p0 = P[i - 1] || P[i], p1 = P[i], p2 = P[i + 1], p3 = P[i + 2] || p2;
      const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6], c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
      d += ` C${c1[0]},${c1[1]} ${c2[0]},${c2[1]} ${p2[0]},${p2[1]}`;
    }
    const area = `${d} L${P[P.length - 1][0]},${H - pb} L${P[0][0]},${H - pb} Z`;
    const ticks = [0, .5, 1].map(f => lo + (hi - lo) * f);
    const yl = v => m === 'volume' ? (v >= 1000 ? fmtN(v / 1000) + 't' : Math.round(v)) : Math.round(v);
    host.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
      <defs>
        <linearGradient id="linegrad" x1="0" x2="1"><stop offset="0" stop-color="#FFB23D"/><stop offset="1" stop-color="#FF3D6E"/></linearGradient>
        <linearGradient id="areagrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FF6A3D" stop-opacity=".35"/><stop offset="1" stop-color="#FF6A3D" stop-opacity="0"/></linearGradient>
      </defs>
      <g class="grid">${ticks.map(v => `<line x1="${pl}" x2="${W - pr}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${pl - 6}" y="${Y(v) + 3}" text-anchor="end">${yl(v)}</text>`).join('')}
        <text x="${pl}" y="${H - 6}">${DS.format(new Date(t0))}</text>${pts.length > 1 ? `<text x="${W - pr}" y="${H - 6}" text-anchor="end">${DS.format(new Date(t1))}</text>` : ''}</g>
      ${pts.length > 1 ? `<path class="area" d="${area}"/><path class="ln anim" d="${d}"/>` : ''}
      ${P.map((p, i) => `<circle class="pt ${i === P.length - 1 ? 'last' : ''}" cx="${p[0]}" cy="${p[1]}" r="${i === P.length - 1 ? 5 : 3.5}" style="animation-delay:${.3 + i / P.length * .8}s"/>`).join('')}
      <line class="cursor" id="cursor" x1="0" x2="0" y1="${pt}" y2="${H - pb}" style="display:none"/>
    </svg>`;
    const ln = host.querySelector('.ln');
    if (ln) { const L = ln.getTotalLength(); ln.style.strokeDasharray = L; ln.style.setProperty('--len', L); }
    const tip = $('#chart-tip'), cur = $('#cursor');
    tip.innerHTML = '<span class="faint">Glisse sur la courbe pour voir le détail</span>';
    const svg = host.querySelector('svg');
    const scrub = ev => {
      const t = ev.touches ? ev.touches[0] : ev;
      const r = svg.getBoundingClientRect();
      const x = (t.clientX - r.left) * (W / r.width);
      let k = 0, bd = Infinity; P.forEach((p, i) => { const dd = Math.abs(p[0] - x); if (dd < bd) { bd = dd; k = i; } });
      cur.style.display = ''; cur.setAttribute('x1', P[k][0]); cur.setAttribute('x2', P[k][0]);
      tip.innerHTML = `<b class="num">${fmtV(pts[k].v)}</b> · ${cap(DF.format(new Date(pts[k].t)))}`;
    };
    svg.addEventListener('touchstart', scrub, { passive: true });
    svg.addEventListener('touchmove', scrub, { passive: true });
    svg.addEventListener('mousemove', scrub);
    void unit;
  }

  /* ---------------- Exercises tab ---------------- */
  function exListHtml(filter, muscle, mode, picked) {
    const f = (filter || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const list = allEx().filter(e => (muscle === 'all' || e.muscle === muscle) && (!f || e.name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(f)));
    const freq = exFrequency();
    let html = '';
    MUSCLES.forEach(m => {
      const items = list.filter(e => e.muscle === m.id).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
      if (!items.length) return;
      html += `<div class="ex-group">${m.name}</div>`;
      items.forEach(e => {
        const on = picked && picked.includes(e.id);
        html += `<div class="ex-item ${on ? 'picked' : ''}" data-a="${mode === 'pick' ? 'pick-toggle' : mode === 'one' ? 'pick-one' : 'ex-open'}" data-id="${e.id}">
          <div class="av" style="background:${m.color}22;color:${m.color}">${esc(initials(e.name))}</div>
          <div class="tx"><b>${esc(e.name)}</b><span>${esc(e.equip || '')}${freq[e.id] ? ` · ${freq[e.id]} séance${freq[e.id] > 1 ? 's' : ''}` : ''}${e.custom ? ' · perso' : ''}</span></div>
          ${mode === 'pick' ? `<div class="sel">${ICON.check}</div>` : `<div class="chev">${ICON.chev}</div>`}</div>`;
      });
    });
    return html || `<div class="empty"><h3>Aucun résultat</h3><p>Crée cet exercice avec le bouton +.</p></div>`;
  }
  function chipsHtml(sel) {
    return `<div class="chips"><button class="chip ${sel === 'all' ? 'on' : ''}" data-a="muscle" data-m="all">Tous</button>${MUSCLES.map(m => `<button class="chip ${sel === m.id ? 'on' : ''}" data-a="muscle" data-m="${m.id}">${m.name}</button>`).join('')}</div>`;
  }
  let exFilter = '';
  function viewExercises() {
    return `<div class="header"><div><div class="eyebrow">${allEx().length} exercices</div><h1>Exercices</h1></div>
        <button class="icon-btn" data-a="new-ex" aria-label="Créer un exercice">${ICON.plus}</button></div>
      <div class="search">${ICON.search}<input data-f="ex-search" placeholder="Rechercher un exercice" value="${esc(exFilter)}" autocomplete="off"></div>
      ${chipsHtml(S.ui.muscle)}
      <div class="ex-list" id="ex-list">${exListHtml(exFilter, S.ui.muscle, 'open')}</div>`;
  }
  function openExercise(id) {
    const ex = exById(id); const best = bestFor(id);
    const hist = sorted().filter(w => w.exercises.some(e => e.exId === id)).slice(0, 8);
    const body = hist.length ? hist.map(w => {
      const e = w.exercises.find(x => x.exId === id);
      return `<div class="detail-ex"><h5 style="color:var(--text-2);font-size:14px">${cap(DF.format(new Date(w.start)))}</h5>${e.sets.map((s, i) => `<div class="detail-set num"><span class="k">${i + 1}</span><span class="v">${fmtN(s.w)} kg × ${s.r}</span><span class="e">1RM ≈ ${fmtN(e1rm(s.w, s.r))}</span></div>`).join('')}</div>`;
    }).join('') : `<div class="empty"><h3>Jamais fait pour l'instant</h3><p>Ajoute-le à une séance pour suivre tes charges.</p></div>`;
    openSheet(`
      <p class="muted" style="margin:0 0 14px">${esc((MUSCLE[ex.muscle] || {}).name || '')}${ex.equip ? ' · ' + esc(ex.equip) : ''}</p>
      ${hist.length ? `<div class="prs" style="margin-bottom:18px"><div class="pr-card"><div class="l">Charge max</div><div class="v num">${fmtN(best.max)}<small>kg</small></div></div><div class="pr-card"><div class="l">1RM estimé</div><div class="v num">${fmtN(best.e1rm)}<small>kg</small></div></div></div>` : ''}
      ${body}
      <div class="menu" style="margin-top:8px">
        ${hist.length ? `<button data-a="see-progress" data-id="${id}">${ICON.flag} Voir la courbe de progression</button>` : ''}
        ${S.active ? `<button data-a="add-to-active" data-id="${id}">${ICON.plus} Ajouter à la séance en cours</button>` : ''}
        ${window.FonteVision && window.FonteVision.countFor(id) ? `<button data-a="forget-photos" data-id="${id}">${ICON.camera} Oublier ${window.FonteVision.countFor(id)} photo${window.FonteVision.countFor(id) > 1 ? 's' : ''} de la machine</button>` : ''}
        ${ex.custom ? `<button class="danger" data-a="del-ex" data-id="${id}">${ICON.trash} Supprimer cet exercice</button>` : ''}
      </div>`, { title: esc(ex.name), full: true });
  }
  function newExerciseSheet(onDone, presetName) {
    let muscle = 'pecs';
    const s = openSheet(`
      <div class="field"><label>Nom</label><input id="nx-name" placeholder="Ex. Développé Larsen" value="${esc(presetName || '')}"></div>
      <div class="field"><label>Muscle principal</label>${chipsHtml('pecs').replace('<button class="chip on" data-a="muscle" data-m="all">Tous</button>', '').replace(/data-a="muscle"/g, 'data-a="nx-muscle"').replace('class="chip " data-a="nx-muscle" data-m="pecs"', 'class="chip on" data-a="nx-muscle" data-m="pecs"')}</div>
      <div class="field"><label>Matériel</label><div class="seg" id="nx-eq">${['Barre', 'Haltères', 'Machine', 'Poulie', 'Poids du corps'].map((e, i) => `<button class="${i === 0 ? 'on' : ''}" data-a="nx-eq" data-v="${e}" style="font-size:12.5px">${e === 'Poids du corps' ? 'Corps' : e}</button>`).join('')}</div></div>`,
      { title: 'Nouvel exercice', foot: `<button class="btn btn-primary btn-block" data-a="nx-save">Créer l'exercice</button>` });
    s.onAction = (a, el) => {
      if (a === 'nx-muscle') { muscle = el.dataset.m; $$('[data-a="nx-muscle"]', s.el).forEach(b => b.classList.toggle('on', b === el)); return true; }
      if (a === 'nx-eq') { $$('[data-a="nx-eq"]', s.el).forEach(b => b.classList.toggle('on', b === el)); return true; }
      if (a === 'nx-save') {
        const name = $('#nx-name', s.el).value.trim();
        if (!name) { $('#nx-name', s.el).focus(); toast('Donne un nom à l\'exercice'); return true; }
        const eq = ($('[data-a="nx-eq"].on', s.el) || {}).dataset;
        const ex = { id: 'c-' + uid(), name, muscle, equip: eq ? eq.v : '', custom: true };
        S.custom.push(ex); save(); closeSheet(); toast('Exercice créé');
        if (onDone) onDone(ex); else render();
        return true;
      }
    };
    setTimeout(() => { const i = $('#nx-name', s.el); if (i && !presetName) i.focus(); }, 350);
  }

  /* ---------------- Exercise picker ---------------- */
  function pickExercises(onDone, opts = {}) {
    const picked = []; let filter = '', muscle = 'all';
    const multi = opts.multi !== false;
    const s = openSheet(`
      <div class="search">${ICON.search}<input id="pk-search" placeholder="Rechercher" autocomplete="off"></div>
      ${chipsHtml('all').replace(/data-a="muscle"/g, 'data-a="pk-muscle"')}
      <div class="ex-list" id="pk-list">${exListHtml('', 'all', multi ? 'pick' : 'one', picked)}</div>`,
      { title: opts.title || 'Ajouter des exercices', full: true, right: `<button class="x" data-a="pk-new">Créer</button>`, foot: multi ? `<button class="btn btn-primary btn-block" data-a="pk-done" id="pk-done" disabled style="opacity:.45">Ajouter</button>` : '' });
    const refresh = () => { $('#pk-list', s.el).innerHTML = exListHtml(filter, muscle, multi ? 'pick' : 'one', picked); };
    const updBtn = () => { const b = $('#pk-done', s.el); if (!b) return; b.disabled = !picked.length; b.style.opacity = picked.length ? 1 : .45; b.textContent = picked.length ? `Ajouter ${picked.length} exercice${picked.length > 1 ? 's' : ''}` : 'Ajouter'; };
    $('#pk-search', s.el).addEventListener('input', e => { filter = e.target.value; refresh(); });
    s.onAction = (a, el) => {
      if (a === 'pk-muscle') { muscle = el.dataset.m; $$('[data-a="pk-muscle"]', s.el).forEach(b => b.classList.toggle('on', b === el)); refresh(); return true; }
      if (a === 'pick-toggle') { const id = el.dataset.id; const k = picked.indexOf(id); if (k >= 0) picked.splice(k, 1); else picked.push(id); el.classList.toggle('picked', k < 0); tick(); updBtn(); return true; }
      if (a === 'pick-one') { closeSheet(); onDone([el.dataset.id]); return true; }
      if (a === 'pk-done') { if (!picked.length) return true; closeSheet(); onDone(picked.slice()); return true; }
      if (a === 'pk-new') { newExerciseSheet(ex => { if (multi) { picked.push(ex.id); refresh(); updBtn(); } else { closeSheet(); onDone([ex.id]); } }, filter); return true; }
    };
  }

  /* ---------------- Programs ---------------- */
  function editProgram(id, seed) {
    const orig = id ? S.programs.find(p => p.id === id) : null;
    const P = orig ? JSON.parse(JSON.stringify(orig)) : (seed || { id: 'p-' + uid(), name: '', color: COLORS[S.programs.length % COLORS.length], items: [] });
    const s = openSheet('<div id="pe"></div>', { title: orig ? 'Modifier le programme' : 'Nouveau programme', full: true, foot: `<button class="btn btn-primary btn-block" data-a="pe-save">Enregistrer</button>` });
    const draw = () => {
      $('#pe', s.el).innerHTML = `
        <div class="field"><label>Nom</label><input id="pe-name" placeholder="Ex. Haut du corps" value="${esc(P.name)}"></div>
        <div class="field"><label>Couleur</label><div class="colors">${COLORS.map(c => `<button class="${c === P.color ? 'on' : ''}" style="background:${c}" data-a="pe-color" data-c="${c}"></button>`).join('')}</div></div>
        <div class="field"><label>Exercices</label>
        ${P.items.map((it, i) => { const ex = exById(it.exId); return `<div class="pe-row">
          <div class="mv"><button data-a="pe-up" data-i="${i}">${ICON.up}</button><button data-a="pe-down" data-i="${i}">${ICON.down}</button></div>
          <div class="tx"><b>${esc(ex.name)}</b><span>${esc((MUSCLE[ex.muscle] || {}).name || '')}</span></div>
          <div class="stepper"><button data-a="pe-minus" data-i="${i}">−</button><b class="num">${it.sets}</b><button data-a="pe-plus" data-i="${i}">+</button></div>
          <button class="rm" data-a="pe-rm" data-i="${i}">${ICON.x}</button></div>`; }).join('')}
        <button class="btn btn-ghost btn-block" data-a="pe-add" style="margin-top:4px">${ICON.plus} Ajouter des exercices</button></div>
        ${orig ? `<button class="btn btn-danger btn-block" data-a="pe-del" style="margin-top:8px">Supprimer le programme</button>` : ''}`;
      $('#pe-name', s.el).addEventListener('input', e => { P.name = e.target.value; });
    };
    draw();
    s.onAction = (a, el) => {
      const i = +el.dataset.i;
      if (a === 'pe-color') { P.color = el.dataset.c; draw(); return true; }
      if (a === 'pe-plus') { P.items[i].sets = Math.min(12, P.items[i].sets + 1); draw(); return true; }
      if (a === 'pe-minus') { P.items[i].sets = Math.max(1, P.items[i].sets - 1); draw(); return true; }
      if (a === 'pe-rm') { P.items.splice(i, 1); draw(); return true; }
      if (a === 'pe-up' && i > 0) { [P.items[i - 1], P.items[i]] = [P.items[i], P.items[i - 1]]; draw(); return true; }
      if (a === 'pe-down' && i < P.items.length - 1) { [P.items[i + 1], P.items[i]] = [P.items[i], P.items[i + 1]]; draw(); return true; }
      if (a === 'pe-up' || a === 'pe-down') return true;
      if (a === 'pe-add') { pickExercises(ids => { ids.forEach(x => P.items.push({ exId: x, sets: 3 })); draw(); }); return true; }
      if (a === 'pe-del') { confirmSheet('Supprimer ce programme ?', 'Tes séances passées restent dans l\'historique.', 'Supprimer', () => { S.programs = S.programs.filter(p => p.id !== P.id); save(); closeSheet(); render(); toast('Programme supprimé'); }, true); return true; }
      if (a === 'pe-save') {
        P.name = P.name.trim();
        if (!P.name) { $('#pe-name', s.el).focus(); toast('Donne un nom au programme'); return true; }
        if (!P.items.length) { toast('Ajoute au moins un exercice'); return true; }
        const k = S.programs.findIndex(p => p.id === P.id);
        if (k >= 0) S.programs[k] = P; else S.programs.push(P);
        save(); closeSheet(); if (S.ui.tab !== 'seance') S.ui.tab = 'seance'; render(); toast('Programme enregistré');
        return true;
      }
    };
  }
  function programMenu(id) {
    const p = S.programs.find(x => x.id === id); if (!p) return;
    openSheet(`<div class="menu">
      <button data-a="start-prog" data-id="${id}">${ICON.play.replace('<svg', '<svg style="fill:currentColor;stroke:none"')} Lancer la séance</button>
      <button data-a="edit-prog" data-id="${id}">${ICON.edit} Modifier</button>
      <button data-a="dup-prog" data-id="${id}">${ICON.copy} Dupliquer</button>
      <button class="danger" data-a="del-prog" data-id="${id}">${ICON.trash} Supprimer</button></div>`, { title: esc(p.name) });
  }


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
    const busy = (img, txt) => { box().innerHTML = `${img ? `<img class="ph-img" src="${img}" alt="">` : ''}<div class="ph-busy"><span class="spin"></span><span id="ph-txt">${txt}</span></div>`; };
    const step = t => { const el = $('#ph-txt', s.el); if (el) el.textContent = t; };
    const onFile = (id, fn) => { const inp = $('#' + id, s.el); inp.addEventListener('change', async () => { const f = inp.files[0]; if (!f) return; try { const c = await V.fileToCanvas(f); await fn(c); } catch (err) { console.error(err); fail(); } }); };
    const fail = () => { toast('La photo n\'a pas pu être analysée'); };

    function machineStep() {
      box().innerHTML = `${steps(1)}${camBtn('ph-m', 'Photo de la machine', 'Prends la machine ou le poste en entier, toujours sous le même angle')}
        <button class="btn btn-ghost btn-block" data-a="ph-manual" style="margin-top:12px">Choisir l'exercice dans la liste</button>
        <p class="ph-hint">${V.total() ? `J'ai déjà appris ${V.total()} photo${V.total() > 1 ? 's' : ''} de tes machines.` : 'La première fois, tu me dis de quel exercice il s\'agit. Ensuite je reconnais la machine tout seul.'}</p>`;
      onFile('ph-m', async c => {
        const th = V.thumb(c); busy(th, 'Je regarde la machine…');
        const r = await V.recognize(c, step);
        showMatches(r);
      });
    }
    function showMatches(r) {
      const top = r.ranked[0];
      const sure = top && top.score >= 0.8 && (!r.ranked[1] || top.score - r.ranked[1].score > 0.04);
      const opts = r.ranked.filter(x => x.score >= 0.55);
      let html = `<img class="ph-img" src="${r.thumb}" alt="">`;
      if (sure) {
        html += `<div class="ph-q">C'est bien <b>${esc(exById(top.exId).name)}</b> ?</div>
          <button class="btn btn-primary btn-block" data-a="ph-pick" data-id="${top.exId}">Oui, c'est ça</button>
          ${opts.slice(1).map(o => `<button class="btn btn-ghost btn-block" data-a="ph-pick" data-id="${o.exId}" style="margin-top:8px">${esc(exById(o.exId).name)}</button>`).join('')}`;
      } else if (opts.length) {
        html += `<div class="ph-q">Je ne suis pas sûr. C'est l'un de ceux-là ?</div>
          ${opts.map((o, i) => `<button class="btn ${i ? 'btn-ghost' : 'btn-primary'} btn-block" data-a="ph-pick" data-id="${o.exId}" style="margin-top:8px">${esc(exById(o.exId).name)}</button>`).join('')}`;
      } else {
        html += `<div class="ph-q">${V.total() ? 'Je ne reconnais pas encore cette machine.' : 'Première photo de machine !'} Dis-moi quel exercice c'est, je m'en souviendrai.</div>`;
      }
      html += `<button class="btn btn-ghost btn-block" data-a="ph-other" style="margin-top:8px">${opts.length ? 'Un autre exercice' : 'Choisir l\'exercice'}</button>`;
      box().innerHTML = html;
      s.vec = r.vector;
    }
    function weightStep() {
      const ex = exById(exId);
      box().innerHTML = `${steps(2)}<div class="ph-ex">${esc(ex.name)}</div>
        ${camBtn('ph-w', 'Photo de la charge', 'Cadre bien le chiffre au centre : la plaque, le cran de la pile ou l\'écran')}
        <button class="btn btn-ghost btn-block" data-a="ph-skip" style="margin-top:12px">Saisir la charge moi-même</button>`;
      onFile('ph-w', async c => {
        const th = V.thumb(c); busy(th, 'Je lis la charge…');
        const cands = await V.readWeight(c, step);
        confirmWeight(cands, c);
      });
    }
    function confirmWeight(cands) {
      const v = cands[0] ? cands[0].value : '';
      box().innerHTML = `${steps(2)}<div class="ph-ex">${esc(exById(exId).name)}</div>
        <div class="ph-q">${cands.length ? 'J\'ai lu cette charge :' : 'Je n\'ai pas réussi à lire le chiffre. Tu peux le taper :'}</div>
        <div class="ph-val"><input id="ph-kg" class="num" inputmode="decimal" value="${v === '' ? '' : fmtN(v)}" placeholder="0"><span>kg</span></div>
        ${cands.length > 1 ? `<div class="ph-alts">${cands.slice(1).map(c => `<button class="chip" data-a="ph-alt" data-v="${c.value}">${fmtN(c.value)} kg</button>`).join('')}</div>` : ''}
        <button class="btn btn-primary btn-block" data-a="ph-ok" style="margin-top:16px">Valider</button>
        <label class="btn btn-ghost btn-block" style="margin-top:8px"><input type="file" accept="image/*" capture="environment" id="ph-w2" hidden>Reprendre la photo</label>`;
      onFile('ph-w2', async c => { busy(V.thumb(c), 'Je lis la charge…'); confirmWeight(await V.readWeight(c, step)); });
    }
    function apply(kg) {
      let e = target || S.active.exercises.find(x => x.exId === exId && x.sets.some(st => !st.done));
      if (!e) { e = makeEx(exId); S.active.exercises.push(e); }
      let i = e.sets.findIndex(st => !st.done);
      if (i < 0) { e.sets.push({ w: null, r: null, done: false }); i = e.sets.length - 1; }
      if (kg != null) e.sets.forEach((st, k) => { if (!st.done && k >= i) st.w = kg; });
      save(); closeSheet(); S.ui.tab = 'seance'; render();
      const row = $(`.set-row[data-ex="${e.uid}"][data-i="${i}"]`);
      if (row) { row.scrollIntoView({ behavior: 'smooth', block: 'center' }); const r = row.querySelector('[data-f="r"]'); if (r) r.focus(); }
      toast(kg != null ? `${fmtN(kg)} kg enregistré, il reste les répétitions` : 'Exercice ajouté');
    }

    s.onAction = (a, el) => {
      if (a === 'ph-manual' || a === 'ph-other') {
        pickExercises(ids => { exId = ids[0]; if (s.vec) V.learn(exId, s.vec); weightStep(); }, { multi: false, title: 'Quel exercice ?' });
        return true;
      }
      if (a === 'ph-pick') { exId = el.dataset.id; if (s.vec) V.learn(exId, s.vec); tick(); weightStep(); return true; }
      if (a === 'ph-skip') { apply(null); return true; }
      if (a === 'ph-alt') { $('#ph-kg', s.el).value = fmtN(+el.dataset.v); tick(); return true; }
      if (a === 'ph-ok') { const kg = num($('#ph-kg', s.el).value); if (kg == null) { $('#ph-kg', s.el).focus(); toast('Indique la charge'); return true; } apply(kg); return true; }
    };
    if (!V) { box().innerHTML = '<div class="empty"><h3>Indisponible</h3><p>La reconnaissance par photo n\'a pas pu se charger.</p></div>'; return; }
    if (target) weightStep(); else machineStep();
  }

  /* ---------------- Sheets ---------------- */
  const stack = [];
  function openSheet(html, o = {}) {
    const wrap = document.createElement('div');
    wrap.innerHTML = `<div class="scrim" data-a="close-sheet"></div>
      <div class="sheet ${o.full ? 'full' : ''}" role="dialog"><div class="grab"></div>
        ${o.title !== '' ? `<div class="sheet-head"><h3>${o.title || ''}</h3>${o.right || '<button class="x" data-a="close-sheet">Fermer</button>'}</div>` : ''}
        <div class="sheet-body">${html}</div>${o.foot ? `<div class="sheet-foot">${o.foot}</div>` : ''}</div>`;
    $('#sheets').appendChild(wrap);
    const s = { el: wrap, onAction: null, onClose: o.onClose };
    stack.push(s);
    enableSwipe(s);
    document.body.style.overflow = 'hidden';
    return s;
  }
  function closeSheet() {
    const s = stack.pop(); if (!s) return;
    const sh = $('.sheet', s.el), sc = $('.scrim', s.el);
    sh.style.transition = ''; sh.classList.add('out'); sc.classList.add('out');
    setTimeout(() => s.el.remove(), 290);
    if (!stack.length) document.body.style.overflow = '';
    if (s.onClose) s.onClose();
  }
  function enableSwipe(s) {
    const sh = $('.sheet', s.el); let y0 = null, dy = 0;
    const head = $('.grab', sh);
    const targets = [head, $('.sheet-head', sh)].filter(Boolean);
    targets.forEach(t => {
      t.addEventListener('touchstart', e => { y0 = e.touches[0].clientY; dy = 0; sh.style.transition = 'none'; sh.style.animation = 'none'; }, { passive: true });
      t.addEventListener('touchmove', e => { if (y0 == null) return; dy = Math.max(0, e.touches[0].clientY - y0); sh.style.transform = `translateY(${dy}px)`; }, { passive: true });
      t.addEventListener('touchend', () => {
        if (y0 == null) return; y0 = null; sh.style.transition = 'transform .3s var(--ease)';
        if (dy > 110) { sh.style.transform = 'translateY(100%)'; const sc = $('.scrim', s.el); sc.classList.add('out'); const k = stack.indexOf(s); if (k >= 0) stack.splice(k, 1); setTimeout(() => s.el.remove(), 300); if (!stack.length) document.body.style.overflow = ''; }
        else sh.style.transform = '';
      });
    });
  }
  function confirmSheet(title, text, label, fn, danger) {
    const s = openSheet(`<p class="muted" style="margin:0 0 6px;line-height:1.45">${text}</p>`,
      { title, foot: `<div style="display:grid;gap:8px"><button class="btn ${danger ? 'btn-danger' : 'btn-primary'} btn-block" data-a="cf-ok">${label}</button><button class="btn btn-ghost btn-block" data-a="close-sheet">Annuler</button></div>` });
    s.onAction = a => { if (a === 'cf-ok') { closeSheet(); fn(); return true; } };
  }

  /* ---------------- Settings ---------------- */
  function openSettings() {
    const r = S.settings.rest;
    const s = openSheet(`
      <div class="settings-group">
        <div class="set-line" style="display:block"><b>Repos par défaut</b><span style="margin-bottom:10px">Lancé automatiquement quand tu valides une série</span>
          <div class="seg">${[60, 90, 120, 180].map(v => `<button class="${v === r ? 'on' : ''}" data-a="st-rest" data-v="${v}">${v < 120 ? v + ' s' : v / 60 + ' min'}</button>`).join('')}</div></div>
        <div class="set-line"><div><b>Chrono automatique</b><span>Démarre le repos à chaque série validée</span></div><div class="seg" style="width:120px"><button class="${S.settings.autoRest ? 'on' : ''}" data-a="st-auto" data-v="1">Oui</button><button class="${!S.settings.autoRest ? 'on' : ''}" data-a="st-auto" data-v="0">Non</button></div></div>
        <div class="set-line"><div><b>Son de fin de repos</b><span>Petit bip quand le repos est fini</span></div><div class="seg" style="width:120px"><button class="${S.settings.sound ? 'on' : ''}" data-a="st-sound" data-v="1">Oui</button><button class="${!S.settings.sound ? 'on' : ''}" data-a="st-sound" data-v="0">Non</button></div></div>
      </div>
      <div class="menu" style="margin-bottom:14px">
        <button data-a="export">${ICON.share} Exporter mes données</button>
        <button data-a="import">${ICON.copy} Importer une sauvegarde</button>
      </div>
      <div class="menu"><button class="danger" data-a="reset">${ICON.trash} Tout effacer</button></div>
      <input type="file" id="imp" accept="application/json,.json" hidden>
      <div class="about">Fonte · tes données restent sur cet iPhone.<br>Exporte-les de temps en temps pour garder une sauvegarde.</div>`, { title: 'Réglages', full: true });
    $('#imp', s.el).addEventListener('change', e => {
      const f = e.target.files[0]; if (!f) return;
      const rd = new FileReader();
      rd.onload = () => {
        try {
          const d = JSON.parse(rd.result);
          if (!d || !Array.isArray(d.workouts)) throw 0;
          confirmSheet('Remplacer tes données ?', `Ce fichier contient ${d.workouts.length} séance(s). Tes données actuelles seront remplacées.`, 'Importer', () => {
            if (d.vision && window.FonteVision) window.FonteVision.importSamples(d.vision);
            delete d.vision; delete d.exportedAt;
            S = Object.assign(defaults(), d); S.ui = Object.assign(defaults().ui, d.ui || {}); S.settings = Object.assign(defaults().settings, d.settings || {});
            save(true); while (stack.length) closeSheet(); render(true); toast('Données importées');
          });
        } catch (err) { toast('Fichier non reconnu'); }
      };
      rd.readAsText(f);
    });
    s.onAction = (a, el) => {
      if (a === 'st-rest') { S.settings.rest = +el.dataset.v; save(); $$('[data-a="st-rest"]', s.el).forEach(b => b.classList.toggle('on', b === el)); return true; }
      if (a === 'st-auto') { S.settings.autoRest = el.dataset.v === '1'; save(); $$('[data-a="st-auto"]', s.el).forEach(b => b.classList.toggle('on', b === el)); return true; }
      if (a === 'st-sound') { S.settings.sound = el.dataset.v === '1'; save(); $$('[data-a="st-sound"]', s.el).forEach(b => b.classList.toggle('on', b === el)); if (S.settings.sound) { unlockAudio(); beep(); } return true; }
      if (a === 'export') { exportData(); return true; }
      if (a === 'import') { $('#imp', s.el).click(); return true; }
      if (a === 'reset') { confirmSheet('Tout effacer ?', 'Toutes tes séances, programmes et exercices perso seront supprimés de cet iPhone. Pense à exporter avant.', 'Tout effacer', () => { localStorage.removeItem(KEY); localStorage.removeItem('fonte.vision'); if (window.FonteVision) window.FonteVision.importSamples([]); S = defaults(); save(true); while (stack.length) closeSheet(); render(true); toast('Données effacées'); }, true); return true; }
    };
  }
  async function exportData() {
    const data = JSON.stringify(Object.assign({}, S, { exportedAt: new Date().toISOString(), vision: window.FonteVision ? window.FonteVision.exportSamples() : [] }), null, 1);
    const name = `fonte-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`;
    const file = new File([data], name, { type: 'application/json' });
    try {
      if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: 'Sauvegarde Fonte' }); return; }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    toast('Sauvegarde téléchargée');
  }

  /* ---------------- Actions ---------------- */
  const actions = {
    'start-photo': () => { if (S.active) return resumeOrWarn(); newWorkout('Séance libre', []); photoFlow(); },
    'photo': () => photoFlow(),
    'forget-photos': el => { const V = window.FonteVision; if (V) V.forget(el.dataset.id); closeAll(); toast('Photos oubliées'); },
    'start-empty': () => { if (S.active) return resumeOrWarn(); newWorkout('Séance libre', []); },
    'start-prog': el => { closeAll(); if (S.active) return resumeOrWarn(); const p = S.programs.find(x => x.id === el.dataset.id); if (p) newWorkout(p.name, p.items); },
    'prog-menu': el => programMenu(el.dataset.id),
    'new-prog': () => editProgram(null),
    'edit-prog': el => { closeSheet(); editProgram(el.dataset.id); },
    'dup-prog': el => { closeSheet(); const p = S.programs.find(x => x.id === el.dataset.id); if (!p) return; const c = JSON.parse(JSON.stringify(p)); c.id = 'p-' + uid(); c.name = p.name + ' (copie)'; S.programs.push(c); save(); render(); toast('Programme dupliqué'); },
    'del-prog': el => { closeSheet(); confirmSheet('Supprimer ce programme ?', 'Tes séances passées restent dans l\'historique.', 'Supprimer', () => { S.programs = S.programs.filter(p => p.id !== el.dataset.id); save(); render(); toast('Programme supprimé'); }, true); },
    'settings': () => openSettings(),
    'hide-install': () => { S.ui.hideInstall = true; save(); render(); },
    'add-ex': () => pickExercises(ids => { ids.forEach(id => S.active.exercises.push(makeEx(id))); save(); const wrap = $('#ex-wrap'); if (wrap.querySelector('.empty')) wrap.innerHTML = ''; ids.forEach((id, k) => wrap.insertAdjacentHTML('beforeend', exCard(S.active.exercises[S.active.exercises.length - ids.length + k], true))); updSummary(); setTimeout(() => { const last = $$('.ex-card').slice(-ids.length)[0]; if (last) last.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 60); }),
    'add-set': el => { const e = findEx(el.dataset.ex); const last = e.sets[e.sets.length - 1]; e.sets.push({ w: last ? last.w : null, r: last ? last.r : null, done: false }); save(); const card = el.closest('.ex-card'); $('.sets', card).insertAdjacentHTML('beforeend', setRow(e, e.sets[e.sets.length - 1], e.sets.length - 1, lastSetsFor(e.exId), true)); tick(); },
    'check': el => checkSet(el.closest('.set-row')),
    'set-menu': el => {
      const e = findEx(el.dataset.ex); const i = +el.dataset.i;
      const s = openSheet(`<div class="menu"><button data-a="sm-dup">${ICON.copy} Dupliquer la série</button><button class="danger" data-a="sm-del">${ICON.trash} Supprimer la série</button></div>`, { title: `Série ${i + 1}` });
      s.onAction = a => {
        if (a === 'sm-dup') { const x = e.sets[i]; e.sets.splice(i + 1, 0, { w: x.w, r: x.r, done: false }); }
        else if (a === 'sm-del') { e.sets.splice(i, 1); if (!e.sets.length) e.sets.push({ w: null, r: null, done: false }); }
        else return false;
        save(); closeSheet(); rerenderEx(e.uid); updSummary(); return true;
      };
    },
    'ex-menu': el => {
      const e = findEx(el.dataset.ex); const ex = exById(e.exId);
      const idx = S.active.exercises.indexOf(e);
      const s = openSheet(`<div class="menu">
        <button data-a="em-photo">${ICON.camera} Lire la charge en photo</button>
        <button data-a="em-note">${ICON.note} ${e.note ? 'Modifier la note' : 'Ajouter une note'}</button>
        <button data-a="em-swap">${ICON.swap} Remplacer l'exercice</button>
        ${idx > 0 ? `<button data-a="em-up">${ICON.up} Monter</button>` : ''}
        ${idx < S.active.exercises.length - 1 ? `<button data-a="em-down">${ICON.down} Descendre</button>` : ''}
        <button class="danger" data-a="em-del">${ICON.trash} Retirer de la séance</button></div>`, { title: esc(ex.name) });
      s.onAction = a => {
        const list = S.active.exercises;
        if (a === 'em-up') { [list[idx - 1], list[idx]] = [list[idx], list[idx - 1]]; }
        else if (a === 'em-down') { [list[idx + 1], list[idx]] = [list[idx], list[idx + 1]]; }
        else if (a === 'em-del') { list.splice(idx, 1); }
        else if (a === 'em-photo') { closeSheet(); photoFlow(e.uid); return true; }
        else if (a === 'em-swap') { closeSheet(); pickExercises(ids => { e.exId = ids[0]; save(); rerenderEx(e.uid); }, { multi: false, title: 'Remplacer par' }); return true; }
        else if (a === 'em-note') {
          closeSheet();
          const n = openSheet(`<div class="field"><textarea id="em-n" placeholder="Réglage de la machine, sensation, consigne…">${esc(e.note || '')}</textarea></div>`, { title: 'Note', foot: `<button class="btn btn-primary btn-block" data-a="em-ns">Enregistrer</button>` });
          setTimeout(() => $('#em-n', n.el).focus(), 350);
          n.onAction = b => { if (b === 'em-ns') { e.note = $('#em-n', n.el).value.trim(); save(); closeSheet(); rerenderEx(e.uid); return true; } };
          return true;
        } else return false;
        save(); closeSheet(); render(); return true;
      };
    },
    'wo-menu': () => {
      const s = openSheet(`<div class="menu">
        <button data-a="wm-rest">⏱ Lancer un repos (${S.settings.rest} s)</button>
        <button data-a="wm-note">${ICON.note} Note de séance</button>
        <button data-a="wm-saveprog">${ICON.copy} Enregistrer comme programme</button></div>`, { title: 'Séance en cours' });
      s.onAction = a => {
        if (a === 'wm-rest') { closeSheet(); startRest(S.settings.rest); return true; }
        if (a === 'wm-saveprog') { closeSheet(); editProgram(null, { id: 'p-' + uid(), name: S.active.name, color: COLORS[S.programs.length % COLORS.length], items: S.active.exercises.map(e => ({ exId: e.exId, sets: e.sets.length })) }); return true; }
        if (a === 'wm-note') {
          closeSheet();
          const n = openSheet(`<div class="field"><textarea id="wm-n" placeholder="Forme du jour, sommeil, objectifs…">${esc(S.active.note || '')}</textarea></div>`, { title: 'Note de séance', foot: `<button class="btn btn-primary btn-block" data-a="wm-ns">Enregistrer</button>` });
          n.onAction = b => { if (b === 'wm-ns') { S.active.note = $('#wm-n', n.el).value.trim(); save(); closeSheet(); toast('Note enregistrée'); return true; } };
          return true;
        }
      };
    },
    'finish': () => {
      const a = S.active; const left = a.exercises.reduce((x, e) => x + e.sets.filter(s => !s.done).length, 0);
      if (left && doneSets(a)) confirmSheet('Terminer la séance ?', `${left} série${left > 1 ? 's' : ''} non validée${left > 1 ? 's' : ''} ne seront pas enregistrées.`, 'Terminer', finishWorkout);
      else finishWorkout();
    },
    'cancel-wo': () => confirmSheet('Abandonner la séance ?', 'Rien ne sera enregistré.', 'Abandonner', () => { S.active = null; clearInterval(clockLoop); save(true); render(true); }, true),
    'rest-plus': () => { const r = S.active.rest; if (Date.now() > r.end) r.end = Date.now(); r.end += 15000; r.total += 15; r.fired = false; save(); renderRest(); },
    'rest-minus': () => { const r = S.active.rest; r.end -= 15000; r.total = Math.max(15, r.total - 15); save(); renderRest(); },
    'rest-skip': () => stopRest(),
    'hist-open': el => openHistory(el.dataset.id),
    'redo': el => { const w = S.workouts.find(x => x.id === el.dataset.id); closeAll(); if (S.active) return resumeOrWarn(); newWorkout(w.name, w.exercises.map(e => ({ exId: e.exId, sets: e.sets.length }))); },
    'save-as-prog': el => { const w = S.workouts.find(x => x.id === el.dataset.id); closeAll(); editProgram(null, { id: 'p-' + uid(), name: w.name, color: COLORS[S.programs.length % COLORS.length], items: w.exercises.map(e => ({ exId: e.exId, sets: e.sets.length })) }); },
    'del-wo': el => confirmSheet('Supprimer cette séance ?', 'Elle disparaîtra de l\'historique et des courbes.', 'Supprimer', () => { S.workouts = S.workouts.filter(w => w.id !== el.dataset.id); save(true); closeAll(); render(); toast('Séance supprimée'); }, true),
    'metric': el => { S.ui.metric = el.dataset.m; save(); $$('[data-a="metric"]').forEach(b => b.classList.toggle('on', b === el)); mountChart(); tick(); },
    'pick-prog-ex': () => {
      const freq = exFrequency(); const ids = Object.keys(freq).sort((a, b) => freq[b] - freq[a]);
      const s = openSheet(`<div class="ex-list">${ids.map(id => { const e = exById(id); const m = MUSCLE[e.muscle] || {}; return `<div class="ex-item" data-a="pp" data-id="${id}"><div class="av" style="background:${m.color}22;color:${m.color}">${esc(initials(e.name))}</div><div class="tx"><b>${esc(e.name)}</b><span>${freq[id]} séance${freq[id] > 1 ? 's' : ''}</span></div><div class="chev">${ICON.chev}</div></div>`; }).join('')}</div>`, { title: 'Choisir un exercice', full: ids.length > 6 });
      s.onAction = (a, el) => { if (a === 'pp') { S.ui.progEx = el.dataset.id; save(); closeSheet(); render(true); return true; } };
    },
    'set-prog-ex': el => { S.ui.progEx = el.dataset.id; save(); render(); window.scrollTo({ top: 0, behavior: 'smooth' }); },
    'see-progress': el => { S.ui.progEx = el.dataset.id; S.ui.tab = 'progression'; closeAll(); save(); render(true); window.scrollTo(0, 0); },
    'add-to-active': el => { S.active.exercises.push(makeEx(el.dataset.id)); save(); closeAll(); S.ui.tab = 'seance'; render(true); toast('Ajouté à ta séance'); },
    'muscle': el => { S.ui.muscle = el.dataset.m; save(); $$('[data-a="muscle"]').forEach(b => b.classList.toggle('on', b === el)); $('#ex-list').innerHTML = exListHtml(exFilter, S.ui.muscle, 'open'); el.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' }); },
    'ex-open': el => openExercise(el.dataset.id),
    'new-ex': () => newExerciseSheet(null),
    'del-ex': el => confirmSheet('Supprimer cet exercice ?', 'Il sera retiré de la bibliothèque et de tes programmes. Les séances passées gardent leurs chiffres.', 'Supprimer', () => { S.custom = S.custom.filter(e => e.id !== el.dataset.id); S.programs.forEach(p => { p.items = p.items.filter(i => i.exId !== el.dataset.id); }); save(); closeAll(); render(); toast('Exercice supprimé'); }, true),
    'close-sheet': () => closeSheet(),
  };
  function closeAll() { while (stack.length) closeSheet(); }
  function resumeOrWarn() { S.ui.tab = 'seance'; render(true); toast('Une séance est déjà en cours'); }

  document.addEventListener('click', ev => {
    const tab = ev.target.closest('.tab');
    if (tab) { setTab(tab.dataset.tab); return; }
    const el = ev.target.closest('[data-a]'); if (!el) return;
    if (el.disabled) return;
    const a = el.dataset.a;
    // action d'une feuille ouverte (la plus haute) ?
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

  document.addEventListener('input', ev => {
    const f = ev.target.dataset.f; if (!f) return;
    if (f === 'wo-name') { S.active.name = ev.target.value; save(); return; }
    if (f === 'ex-search') { exFilter = ev.target.value; $('#ex-list').innerHTML = exListHtml(exFilter, S.ui.muscle, 'open'); return; }
    if (f === 'w' || f === 'r') {
      const row = ev.target.closest('.set-row'); const e = findEx(row.dataset.ex); const s = e.sets[+row.dataset.i];
      const v = num(ev.target.value);
      if (f === 'w') s.w = v; else s.r = v == null ? null : Math.round(v);
      save();
    }
  });
  document.addEventListener('keydown', ev => {
    if (ev.key !== 'Enter') return;
    const t = ev.target; if (!t.classList || !t.classList.contains('set-in')) return;
    ev.preventDefault();
    if (t.dataset.f === 'w') { const r = t.closest('.set-row').querySelector('[data-f="r"]'); r.focus(); }
    else { t.blur(); checkSet(t.closest('.set-row')); }
  });
  document.addEventListener('focusin', ev => {
    if (ev.target.classList && ev.target.classList.contains('set-in')) setTimeout(() => ev.target.select && ev.target.select(), 0);
  });

  /* ---------------- Boot ---------------- */
  render(true);
  if (S.active) startClock();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  window.__fonte = { get state() { return S; } };
})();
