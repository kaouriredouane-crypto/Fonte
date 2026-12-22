/* Fonte — suivi de musculation. Tout est stocké sur l'appareil (IndexedDB + copie locale). */
(function () {
  'use strict';

  const { MUSCLES, EXERCISES, PROGRAMS, METHODS } = window.FONTE_DATA;
  const Diag = window.FonteDiag;
  const Store = window.FonteStore, FX = window.FonteFX, CH = window.FonteCharts, BODY = window.FonteBody, Ruler = window.FonteRuler, Gym = window.FonteGym, Illus = window.FonteIllus;
  const MUSCLE = Object.fromEntries(MUSCLES.map(m => [m.id, m]));
  const COLORS = ['#FF6A3D', '#3DA9FF', '#3DDC97', '#8B7CFF', '#FF3D9A', '#FFB23D', '#2FD3C9'];
  const TABS = ['seance', 'bilan', 'historique', 'progression', 'exercices'];
  const DAY = 864e5;

  /* ---------------- State ---------------- */
  const defaults = () => ({
    v: 2, savedAt: 0,
    custom: [],
    programs: JSON.parse(JSON.stringify(PROGRAMS)),
    workouts: [],
    active: null,
    settings: { rest: 90, sound: true, autoRest: true, wakeLock: true, haptics: true, weeklyGoal: 3, unit: 'kg', coach: true, bar: 20, method: 'ppl', plan: [] },
    exPrefs: {},
    gym: [],
    ui: { tab: 'seance', sessView: 'focus', progEx: null, metric: 'e1rm', muscle: 'all', hideInstall: false, range: '3m', progRange: 'all', progView: 'ex' },
    body: [],
    meta: { methodSet: false, lastExport: null, snoozeBackup: null, createdAt: Date.now() },
  });

  let S = defaults();
  let dirty = false, saveT = null;
  const bc = 'BroadcastChannel' in window ? new BroadcastChannel('fonte') : null;
  function save(now) {
    dirty = true;
    clearTimeout(saveT);
    if (now) flush(); else saveT = setTimeout(flush, 250);
  }
  async function flush() {
    clearTimeout(saveT);
    if (!dirty) return;
    dirty = false;
    S.savedAt = Date.now();
    const ok = await Store.save(S);
    if (!ok) { Diag.add('enregistrement', 'écriture impossible'); toast('Mémoire pleine : exporte tes données'); }
    else if (bc) bc.postMessage({ t: 'saved', at: S.savedAt });
  }
  // seule une fenêtre qui a des changements écrit : une autre fenêtre ouverte n'écrase plus rien
  window.addEventListener('pagehide', () => flush());
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); else syncFromStore(); });
  if (bc) bc.onmessage = ev => { if (ev.data && ev.data.t === 'saved' && ev.data.at > S.savedAt) syncFromStore(); };
  async function syncFromStore() {
    if (dirty || stack.length || (document.activeElement && /INPUT|TEXTAREA/.test(document.activeElement.tagName))) return;
    const d = await Store.load();
    if (d && (d.savedAt || 0) > S.savedAt) { S = Store.sanitize(d, defaults); invalidate(); applySettings(); render(); }
  }
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { });

  /* ---------------- Helpers ---------------- */
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const safeColor = c => /^#[0-9a-fA-F]{6}$/.test(c || '') ? c : '#888888';
  const num = v => { if (v === '' || v == null) return null; const n = parseFloat(String(v).replace(',', '.')); return isFinite(n) ? n : null; };
  const fmtN = n => n == null || !isFinite(n) ? '' : (Math.round(n * 10) / 10).toLocaleString('fr-FR');
  /* Les charges sont toujours stockées en kg ; l'affichage suit l'unité choisie. */
  const LB = 2.20462262;
  const isLb = () => S.settings.unit === 'lb';
  const uL = () => isLb() ? 'lb' : 'kg';
  const toU = kg => kg == null ? null : (isLb() ? kg * LB : kg);
  const fromU = v => v == null ? null : (isLb() ? v / LB : v);
  // les quarts de kilo (disques de 1,25) s'affichent en entier : 71,25 et non 71,3
  const fw = kg => { const v = toU(kg); return v != null && !isLb() && Math.abs(v * 4 - Math.round(v * 4)) < 1e-6 ? v.toLocaleString('fr-FR', { maximumFractionDigits: 2 }) : fmtN(v); };
  const fwu = kg => fw(kg) + ' ' + uL();
  // volume : [nombre, unité], en tonnes au-delà du seuil (kg) ou en milliers de livres
  function volParts(kg, tAt = 10000) {
    const v = toU(kg);
    if (isLb()) return v >= tAt * 10 ? [fmtN(v / 1000), 'k lb'] : [Math.round(v).toLocaleString('fr-FR'), 'lb'];
    return v >= tAt ? [fmtN(v / 1000), 't'] : [Math.round(v).toLocaleString('fr-FR'), 'kg'];
  }
  const fmtK = kg => volParts(kg).join(' ');
  const axisVol = kg => { const v = toU(kg); return v >= 1000 ? fmtN(v / 1000) + (isLb() ? 'k' : ' t') : Math.round(v); };
  const e1rm = (w, r) => (!w || !r) ? 0 : (r === 1 ? w : w * (1 + Math.min(r, 15) / 30));
  const DF = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  const DM = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' });
  const DS = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' });
  const DMS = new Intl.DateTimeFormat('fr-FR', { month: 'short' });
  const WD = new Intl.DateTimeFormat('fr-FR', { weekday: 'short' });
  const WDL = new Intl.DateTimeFormat('fr-FR', { weekday: 'long' });
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const dayKey = t => { const d = new Date(t); return d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate(); };
  /** Vignette d'un exercice : son dessin, ou ses initiales pour un exercice perso. */
  const drawing = (ex, anim) => Illus.svg(ex.id, ex.muscle, mcolor(ex), anim);
  const avatar = ex => Illus.has(ex.id) ? `<div class="av pic">${drawing(ex)}</div>` : `<div class="av" style="background:${mcolor(ex)}22;color:${mcolor(ex)}">${esc(initials(ex.name))}</div>`;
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
  const ago = t => { const d = Math.floor((Date.now() - t) / DAY); return d <= 0 ? 'aujourd\'hui' : d === 1 ? 'hier' : `il y a ${d} jours`; };
  // l'échauffement n'entre ni dans le volume, ni dans les records, ni dans le compte des séries
  const isWork = s => s.done && s.t !== 'w';
  const doneSets = w => w.exercises.reduce((a, e) => a + e.sets.filter(isWork).length, 0);
  const volume = w => w.exercises.reduce((a, e) => a + e.sets.filter(isWork).reduce((b, s) => b + (s.w || 0) * (s.r || 0), 0), 0);
  const SET_TYPES = { w: { l: 'É', name: 'Échauffement' }, d: { l: 'D', name: 'Dégressive' }, f: { l: 'X', name: 'Jusqu\'à l\'échec' } };
  const greet = () => { const h = new Date().getHours(); return h < 5 ? 'Bonne nuit' : h < 12 ? 'Bonjour' : h < 18 ? 'Bon après-midi' : 'Bonsoir'; };
  const haptic = k => FX.haptic(k);
  const odoSpan = (text, cls = '') => `<span class="odo-pending ${cls}" data-odo="${esc(text)}">${esc(text)}</span>`;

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
    link: '<svg viewBox="0 0 24 24"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>',
    lock: '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
    table2: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M9 4v16"/></svg>',
    share: '<svg viewBox="0 0 24 24"><path d="M12 3v13M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg>',
    note: '<svg viewBox="0 0 24 24"><path d="M5 4h14v16H5zM9 9h6M9 13h6M9 17h3"/></svg>',
    flag: '<svg viewBox="0 0 24 24"><path d="M5 21V4M5 4h11l-2 4 2 4H5"/></svg>',
    camera: '<svg viewBox="0 0 24 24"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>',
    focus: '<svg viewBox="0 0 24 24"><rect x="6" y="3.5" width="12" height="17" rx="3"/><path d="M2.5 8v8M21.5 8v8"/></svg>',
    shield: '<svg viewBox="0 0 24 24"><path d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/></svg>',
    download: '<svg viewBox="0 0 24 24"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>',
    arrowUp: '<svg viewBox="0 0 24 24"><path d="M12 19V5M6 11l6-6 6 6"/></svg>',
    arrowDown: '<svg viewBox="0 0 24 24"><path d="M12 5v14M6 13l6 6 6-6"/></svg>',
    plates: '<svg viewBox="0 0 24 24"><path d="M2 12h20M6 7v10M9 5v14M15 5v14M18 7v10"/></svg>',
    fire: '<svg viewBox="0 0 24 24"><path d="M12 3c1 4 5 5.5 5 10a5 5 0 0 1-10 0c0-2.5 1.5-3.5 2-5 1 1 1.5 2 1.5 3 1-1.5 1.5-4 1.5-8z"/></svg>',
    table: '<svg viewBox="0 0 24 24"><rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M3.5 9.5h17M3.5 14.5h17M10 9.5v10"/></svg>',
  };

  /* ---------------- Son ---------------- */
  let actx = null;
  function unlockAudio() {
    try {
      if (!actx) {
        actx = new (window.AudioContext || window.webkitAudioContext)();
        const b = actx.createBuffer(1, 1, 22050); const s = actx.createBufferSource(); s.buffer = b; s.connect(actx.destination); s.start(0);
      } else if (actx.state !== 'running') actx.resume().catch(() => { });
    } catch (e) { actx = null; }
  }
  // iOS suspend le son en arrière-plan : on le réveille à chaque toucher
  document.addEventListener('touchstart', unlockAudio, { passive: true });
  document.addEventListener('click', unlockAudio);
  async function beep() {
    if (navigator.vibrate) navigator.vibrate([180, 80, 180]);
    if (!S.settings.sound || !actx) return;
    try {
      if (actx.state !== 'running') await actx.resume();
      const t0 = actx.currentTime + 0.02;
      [0, 0.22, 0.44].forEach((t, i) => {
        const o = actx.createOscillator(), g = actx.createGain();
        o.type = 'sine'; o.frequency.value = i === 2 ? 1320 : 880;
        g.gain.setValueAtTime(0.0001, t0 + t);
        g.gain.exponentialRampToValueAtTime(0.35, t0 + t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + t + 0.18);
        o.connect(g).connect(actx.destination); o.start(t0 + t); o.stop(t0 + t + 0.2);
      });
    } catch (e) { }
  }

  /* ---------------- Toast (avec « Annuler ») ---------------- */
  let toastT, undoFn = null;
  function toast(msg, opts = {}) {
    const t = $('#toast');
    undoFn = opts.undo || null;
    t.innerHTML = `<span>${esc(msg)}</span>${undoFn ? `<button class="t-undo" data-a="toast-undo">${esc(opts.label || 'Annuler')}</button>` : ''}`;
    t.classList.toggle('has-undo', !!undoFn);
    t.hidden = false; t.style.animation = 'none'; void t.offsetWidth; t.style.animation = '';
    clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; undoFn = null; }, undoFn ? 5500 : 2200);
  }
  function announce(msg) { const l = $('#live'); if (l) { l.textContent = ''; setTimeout(() => { l.textContent = msg; }, 50); } }

  /* ---------------- Index de l'historique (calculé une fois, pas à chaque ligne) ---------------- */
  let IX = null;
  const invalidate = () => { IX = null; };
  const allEx = () => EXERCISES.concat(S.custom);
  const listEx = () => allEx().filter(e => !e.archived);
  function ix() {
    if (IX) return IX;
    const sorted = S.workouts.slice().sort((a, b) => b.start - a.start);
    const last = {}, best = {}, freq = {};
    for (const w of sorted) for (const e of w.exercises) {
      freq[e.exId] = (freq[e.exId] || 0) + 1;
      const d = e.sets.filter(isWork);
      if (!d.length) continue;
      if (!last[e.exId]) last[e.exId] = d;
      const b = best[e.exId] || (best[e.exId] = { e1rm: 0, max: 0, vol: 0, reps: 0, top: null });
      let v = 0;
      for (const s of d) { if (!b.top || (s.w || 0) > (b.top.w || 0) || ((s.w || 0) === (b.top.w || 0) && s.r > b.top.r)) b.top = s; b.e1rm = Math.max(b.e1rm, e1rm(s.w, s.r)); b.max = Math.max(b.max, s.w || 0); b.reps = Math.max(b.reps, s.r || 0); v += (s.w || 0) * (s.r || 0); }
      b.vol = Math.max(b.vol, v);
    }
    IX = { sorted, last, best, freq, exMap: new Map(allEx().map(e => [e.id, e])) };
    return IX;
  }
  const sorted = () => ix().sorted;
  const lastSetsFor = exId => ix().last[exId] || [];
  const bestFor = exId => ix().best[exId] || { e1rm: 0, max: 0, vol: 0, reps: 0 };
  const hasHistory = exId => !!ix().last[exId];
  const exFrequency = () => ix().freq;
  const exById = id => ix().exMap.get(id) || { id, name: 'Exercice supprimé', muscle: 'abdos', equip: '' };
  const mcolor = ex => safeColor((MUSCLE[ex.muscle] || {}).color);
  /* Ma salle : une machine sert à un ou plusieurs exercices et porte leurs réglages de charge */
  const machineById = id => S.gym.find(m => m.id === id) || null;
  function machineFor(exId) {
    const a = S.active && S.active.exercises.find(e => e.exId === exId && e.mId), m = a && machineById(a.mId);
    return m && m.exIds.includes(exId) ? m : S.gym.find(x => x.exIds.includes(exId)) || null;
  }
  const NEEDS = ['Machine', 'Poulie'];
  const inGym = ex => !NEEDS.includes(ex.equip) || S.gym.some(m => m.exIds.includes(ex.id));
  const gymOn = () => S.settings.gymOnly && S.gym.length > 0;
  const prefs = exId => {
    const p = Object.assign({ lo: 8, hi: 12, rest: null, note: '', inc: null, base: 0, one: false, gear: '' }, S.exPrefs[exId]), m = machineFor(exId);
    if (m) { p.inc = m.inc || p.inc; p.base = m.base || p.base; p.one = m.one || p.one; p.gear = m.note || ''; }
    return p;
  };
  /** Enregistre pas, poids à vide et côtés : dans la fiche de la machine si elle existe, sinon dans l'exercice. */
  function setGear(exId, g) {
    const m = machineFor(exId), t = m || S.exPrefs[exId] || {};
    ['inc', 'base', 'one'].forEach(k => { if (!(k in g)) return; if (g[k]) t[k] = g[k]; else delete t[k]; });
    if (m) m.exIds.forEach(x => dropGear(x, Object.keys(g))); else S.exPrefs[exId] = t;
    if (S.exPrefs[exId] && !Object.keys(S.exPrefs[exId]).length) delete S.exPrefs[exId];
  }
  function dropGear(exId, keys = ['inc', 'base', 'one']) { const o = S.exPrefs[exId]; if (!o) return; keys.forEach(k => delete o[k]); if (!Object.keys(o).length) delete S.exPrefs[exId]; }
  // pas de progression, dans l'unité affichée
  const incFor = ex => isLb() ? 5 : prefs(ex.id).inc || (ex.equip === 'Haltères' ? 2 : 2.5);
  const roundW = (kg, ex) => { const inc = incFor(ex); return fromU(Math.max(0, Math.round(toU(kg) / inc) * inc)); };
  /** Coach hors ligne : double progression à partir de la dernière séance de l'exercice. */
  function coachFor(exId) {
    if (!S.settings.coach) return null;
    const last = lastSetsFor(exId); if (!last.length) return null;
    const ex = exById(exId), p = prefs(exId);
    const topW = Math.max(...last.map(s => s.w || 0));
    const top = last.filter(s => (s.w || 0) === topW);
    const avg = top.reduce((a, s) => a + s.r, 0) / top.length;
    if (topW === 0) {
      return { w: 0, reps: last.map(s => s.r + 1), kind: 'reps', label: '+1 rép.', msg: 'Au poids du corps : vise une répétition de plus que la dernière fois.' };
    }
    if (top.every(s => s.r >= p.hi)) {
      const w = roundW(topW + fromU(incFor(ex)), ex);
      return { w, reps: last.map(() => p.lo), kind: 'up', label: `+${Ruler.fmt(incFor(ex))} ${uL()}`, msg: `Tu as fait ${p.hi} répétitions ou plus à chaque série : on monte la charge et on repart à ${p.lo}.` };
    }
    if (avg < p.lo - 1) {
      const w = roundW(topW * 0.92, ex);
      if (w < topW) return { w, reps: last.map(() => p.lo), kind: 'down', label: '−8 %', msg: `La dernière fois, tu étais sous les ${p.lo} répétitions : on allège un peu pour rester dans ta fourchette.` };
    }
    return { w: topW, reps: last.map(s => Math.min(p.hi, s.r + 1)), kind: 'same', label: '+1 rép.', msg: `Même charge : vise une répétition de plus par série, jusqu'à ${p.hi}. Ensuite, on montera.` };
  }
  const initials = name => name.replace(/[()']/g, ' ').split(/\s+/).filter(w => w.length > 2 || /^[A-Z]/.test(w)).slice(0, 2).map(w => w[0].toUpperCase()).join('') || name[0].toUpperCase();

  /* ---------------- Routing ---------------- */
  function setTab(tab) {
    if (S.ui.tab === tab) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    const dir = TABS.indexOf(tab) > TABS.indexOf(S.ui.tab) ? 'fwd' : 'back';
    S.ui.tab = tab; save(); haptic('light');
    const go = () => { render(); window.scrollTo(0, 0); };
    if (document.startViewTransition && !FX.reduced()) {
      document.documentElement.dataset.dir = dir;
      document.startViewTransition(go);
    } else { render(true); window.scrollTo(0, 0); }
  }
  function render(animate) {
    const v = $('#view');
    const map = { seance: S.active ? viewActive : viewHome, bilan: viewDashboard, historique: viewHistory, progression: viewProgress, exercices: viewExercises };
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

  /* ---------------- Image à partager ---------------- */
  const hexA = (h, a) => { const n = parseInt(safeColor(h).slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
  async function svgImage(svg) {
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    try { const img = new Image(); img.src = url; await img.decode(); return img; } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
  }
  /** Dessine une carte 1080 × 1350 sur le téléphone et renvoie un fichier PNG. */
  async function makeShareImage(o) {
    const W = 1080, H = 1350, c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d'); const col = o.color || '#FF6A3D';
    const F = (w, px) => `${w} ${px}px -apple-system, "SF Pro Display", "Segoe UI", system-ui, sans-serif`;
    g.fillStyle = '#0E0E14'; g.fillRect(0, 0, W, H);
    const glow = (x, y, r, c0) => { const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, c0); gr.addColorStop(1, 'rgba(14,14,20,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, H); };
    glow(W * .9, 60, 820, hexA(col, .6)); glow(60, H - 60, 760, 'rgba(255,178,61,.26)');
    g.strokeStyle = 'rgba(255,255,255,.035)'; g.lineWidth = 3;
    for (let x = -H; x < W; x += 38) { g.beginPath(); g.moveTo(x, H); g.lineTo(x + H * .47, 0); g.stroke(); }
    g.fillStyle = '#fff'; g.font = F(850, 40); g.fillText('FONTE', 80, 128);
    g.fillStyle = col; g.beginPath(); g.arc(68 + g.measureText('FONTE').width + 24, 114, 8, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,.62)'; g.font = F(650, 34); g.fillText(o.eyebrow, 80, 248);
    let fs = 112; g.font = F(850, fs); while (g.measureText(o.title).width > W - 160 && fs > 56) { fs -= 4; g.font = F(850, fs); }
    g.fillStyle = '#fff'; g.fillText(o.title, 80, 248 + fs + 6);
    let y = 520;
    o.stats.slice(0, 4).forEach(([v, u, l]) => {
      g.font = F(850, 92); g.fillStyle = '#fff'; g.fillText(v, 80, y);
      const vw = g.measureText(v).width; g.font = F(700, 40); g.fillStyle = 'rgba(255,255,255,.7)'; if (u) g.fillText(u, 80 + vw + 12, y);
      g.font = F(600, 30); g.fillStyle = 'rgba(255,255,255,.5)'; g.fillText(l, 80, y + 44); y += 178;
    });
    if (o.body) {
      try {
        const [fr, bk] = await Promise.all([svgImage(BODY.standalone('front', o.body)), svgImage(BODY.standalone('back', o.body))]);
        g.drawImage(fr, 560, 440, 220, 467); g.drawImage(bk, 790, 440, 220, 467);
      } catch (e) { /* silhouette facultative */ }
    }
    if (o.lines && o.lines.length) {
      let ly = 1180 - (Math.min(3, o.lines.length) - 1) * 62;
      o.lines.slice(0, 3).forEach(t => {
        g.fillStyle = '#F5C542'; g.beginPath(); g.arc(96, ly - 12, 10, 0, 7); g.fill();
        g.fillStyle = '#fff'; g.font = F(650, 34); let tx = t; while (g.measureText(tx).width > W - 200 && tx.length > 8) tx = tx.slice(0, -2); g.fillText(tx === t ? t : tx + '…', 124, ly); ly += 62;
      });
    }
    g.fillStyle = 'rgba(255,255,255,.4)'; g.font = F(600, 28); g.fillText('Suivi avec Fonte · données gardées sur mon téléphone', 80, H - 64);
    const blob = await new Promise(r => c.toBlob(r, 'image/png'));
    return new File([blob], o.file || 'fonte.png', { type: 'image/png' });
  }
  async function shareFile(file, title) {
    if (!file) { toast('Image en préparation, réessaie dans un instant'); return; }
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title }); } catch (e) { /* partage annulé */ }
      return;
    }
    const url = URL.createObjectURL(file); const a = document.createElement('a');
    a.href = url; a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000); toast('Image enregistrée');
  }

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

  /* ---------------- Rangs (option) : régularité et records, jamais le poids soulevé ---------------- */
  const RANKS = [['Fer', 0, '#8A8FA3'], ['Bronze', 100, '#D08A52'], ['Argent', 300, '#C3CBDC'], ['Or', 700, '#FFC53D'], ['Platine', 1500, '#5FE0D0'], ['Diamant', 3000, '#8FA8FF']];
  const RULES = { session: 10, week: 15, pr: 5, prMax: 3 };
  function points(ws) {
    const weeks = {};
    let n = 0; ws.forEach(w => { const k = startOfWeek(w.start).getTime(); (weeks[k] = weeks[k] || new Set()).add(dayKey(w.start)); n += Math.min(RULES.prMax, (w.prs || []).length) * RULES.pr; });
    // une seule séance comptée par jour, dans la limite de 7 par semaine
    Object.values(weeks).forEach(d => { n += d.size * RULES.session + (d.size >= S.settings.weeklyGoal ? RULES.week : 0); });
    return n;
  }
  const rankAt = n => { let k = 0; RANKS.forEach((r, i) => { if (n >= r[1]) k = i; }); return k; };
  const rankSvg = (k, cls = '') => { const c = RANKS[k][2]; return `<svg class="${cls}" viewBox="0 0 64 72" aria-hidden="true"><path d="M32 2 60 14v24c0 17-12 27-28 32C16 65 4 55 4 38V14z" fill="${c}" fill-opacity=".22" stroke="${c}" stroke-width="3" stroke-linejoin="round"/><path d="M32 12 51 20v18c0 11-8 18-19 22-11-4-19-11-19-22V20z" fill="${c}"/>${[...Array(Math.max(1, k))].map((_, i, l) => { const y = 38 - (l.length - 1) * 3.5 + i * 7; return `<path d="M22 ${y + 4}l10-7 10 7" fill="none" stroke="#15151d" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>`; }).join('')}</svg>`; };
  function rankCard() {
    const n = points(S.workouts), k = rankAt(n), nx = RANKS[k + 1];
    return `<button class="card rank press reveal" data-a="ranks" style="--rk:${RANKS[k][2]}">${rankSvg(k, 'rk-b')}<div class="rk-tx"><b>${RANKS[k][0]}</b><div class="rk-bar"><i style="width:${nx ? (n - RANKS[k][1]) / (nx[1] - RANKS[k][1]) * 100 : 100}%"></i></div><span>${nx ? `${n} points · ${nx[0]} à ${nx[1]}` : `${n} points · rang le plus haut`}</span></div></button>`;
  }
  function ranksSheet() {
    const n = points(S.workouts), k = rankAt(n);
    openSheet(`<p class="muted" style="margin:0">Les points viennent de ta régularité et de tes records. Le poids soulevé ne compte pas, et une pause ne fait rien perdre.</p>
      <div class="rk-list">${RANKS.map((r, i) => `<div class="${i <= k ? 'on' : ''}">${rankSvg(i)}<b>${r[0]}</b><span class="num">${r[1]} pts</span></div>`).join('')}</div>
      <p class="faint fhelp">Jour d'entraînement : ${RULES.session} points. Objectif de la semaine atteint : ${RULES.week}. Record : ${RULES.pr}, au plus ${RULES.prMax} par séance.</p>`, { title: `${n} points` });
  }

  /* ---------------- Tableau de bord ---------------- */
  const RANGES = { '4w': { weeks: 4, label: '4 sem.', long: '4 dernières semaines' }, '3m': { weeks: 13, label: '3 mois', long: '3 derniers mois' }, '1y': { weeks: 52, label: '1 an', long: '12 derniers mois' }, all: { weeks: null, label: 'Tout', long: 'Depuis le début' } };
  function statsOf(ws) {
    const sets = ws.reduce((a, w) => a + doneSets(w), 0);
    const vol = ws.reduce((a, w) => a + volume(w), 0);
    const time = ws.reduce((a, w) => a + (w.end - w.start), 0);
    const prs = ws.reduce((a, w) => a + (w.prs ? w.prs.length : 0), 0);
    return { n: ws.length, sets, vol, time, prs, avgDur: ws.length ? time / ws.length : 0 };
  }
  function dashData() {
    const r = RANGES[S.ui.range] || RANGES['3m'];
    const now = Date.now();
    const ws = S.workouts;
    const first = ws.length ? Math.min(...ws.map(w => w.start)) : now;
    const spanWeeks = Math.max(1, Math.ceil((now - startOfWeek(first).getTime()) / (7 * DAY)));
    const weeks = r.weeks || spanWeeks;
    const from = r.weeks ? now - weeks * 7 * DAY : startOfWeek(first).getTime();
    const cur = ws.filter(w => w.start >= from);
    const prev = r.weeks ? ws.filter(w => w.start >= from - weeks * 7 * DAY && w.start < from) : null;
    // tranches du graphe : semaines jusqu'à 3 mois, mois au-delà
    const buckets = [];
    if (weeks <= 16) {
      const n = Math.min(weeks, 16);
      for (let i = n - 1; i >= 0; i--) {
        const s = startOfWeek(now); s.setDate(s.getDate() - i * 7);
        const e = new Date(s); e.setDate(e.getDate() + 7);
        buckets.push({ s: s.getTime(), e: e.getTime(), label: `${s.getDate()}/${s.getMonth() + 1}`, tip: 'semaine du ' + DS.format(s) });
      }
    } else {
      const d = new Date(now); const n = Math.min(36, Math.max(2, Math.ceil(weeks / 4.35)));
      for (let i = n - 1; i >= 0; i--) {
        const s = new Date(d.getFullYear(), d.getMonth() - i, 1); const e = new Date(d.getFullYear(), d.getMonth() - i + 1, 1);
        buckets.push({ s: s.getTime(), e: e.getTime(), label: DMS.format(s).replace('.', ''), tip: DM.format(s) });
      }
    }
    buckets.forEach(b => { b.ws = ws.filter(w => w.start >= b.s && w.start < b.e); b.st = statsOf(b.ws); });
    return { r, weeks, from, cur, prev, buckets, st: statsOf(cur), pst: prev ? statsOf(prev) : null };
  }
  function deltaChip(a, b, opts = {}) {
    if (b == null || !isFinite(b) || b === 0) return '';
    const p = (a - b) / b * 100;
    if (Math.abs(p) < 0.5) return `<span class="dchip flat">= stable</span>`;
    const up = p > 0;
    const cls = opts.neutral ? 'flat' : up ? 'up' : 'down';
    return `<span class="dchip ${cls}">${up ? ICON.arrowUp : ICON.arrowDown}${up ? '+' : ''}${fmtN(p)} %</span>`;
  }
  function viewDashboard() {
    const head = `<div class="header"><div><div class="eyebrow">Tes chiffres clés</div><h1>Bilan</h1></div>
      <button class="icon-btn" data-a="settings" aria-label="Réglages">${ICON.gear}</button></div>`;
    if (!S.workouts.length) return head + `<div class="card empty"><div class="big">📊</div><h3>Ton tableau de bord t'attend</h3><p>Termine ta première séance : volume, régularité, équilibre musculaire et records s'afficheront ici.</p></div>`;
    const D = dashData();
    const rg = S.ui.range;
    const st = D.st, ps = D.pst;
    const volT = volParts(st.vol, 1000);
    const cars = st.vol / 1200;
    const vs = D.prev ? 'vs période précédente' : '';
    const sp = key => CH.spark(D.buckets.map(b => key(b.st)));
    const kpi = (label, val, unit, chip, spark) => `<div class="kpi reveal"><div class="k-l">${label}</div><div class="k-v">${odoSpan(val)}${unit ? `<small>${unit}</small>` : ''}</div><div class="k-f">${chip || '<span class="dchip none">—</span>'}${spark}</div></div>`;
    const perWeek = st.n / D.weeks;

    // cette semaine (anneaux)
    const wk = startOfWeek(Date.now()).getTime();
    const tw = S.workouts.filter(w => w.start >= wk), twS = statsOf(tw);
    const p4 = S.workouts.filter(w => w.start >= wk - 28 * DAY && w.start < wk), p4S = statsOf(p4);
    const goal = S.settings.weeklyGoal;
    const avgV = p4S.vol / 4, avgSets = p4S.sets / 4;
    const ringsL = [
      { p: twS.n / goal, label: 'Séances', val: `${twS.n} / ${goal}` },
      { p: avgV ? twS.vol / avgV : (twS.vol ? 1 : 0), label: 'Volume', val: avgV ? `${Math.round(twS.vol / avgV * 100)} % de ta moyenne` : fmtK(twS.vol) },
      { p: avgSets ? twS.sets / avgSets : (twS.sets ? 1 : 0), label: 'Séries', val: avgSets ? `${twS.sets} sur ${Math.round(avgSets)} en moyenne` : `${twS.sets}` },
    ];

    // équilibre musculaire : séries par semaine, par muscle
    const mus = {}; MUSCLES.forEach(m => { mus[m.id] = 0; });
    D.cur.forEach(w => w.exercises.forEach(e => { const m = exById(e.exId).muscle; if (m in mus) mus[m] += e.sets.filter(isWork).length; }));
    const musRows = MUSCLES.map(m => ({ m, v: mus[m.id] / D.weeks })).sort((a, b) => b.v - a.v);
    const musMax = Math.max(22, ...musRows.map(x => x.v));

    // jours d'entraînement
    const wd = [0, 0, 0, 0, 0, 0, 0]; D.cur.forEach(w => { wd[(new Date(w.start).getDay() + 6) % 7]++; });
    const favI = wd.indexOf(Math.max(...wd));
    const favDay = new Date(2024, 0, 1 + favI); // 1er janvier 2024 = lundi

    // records récents
    const prsList = [];
    sorted().forEach(w => { if (w.start < D.from) return; (w.prs || []).forEach(p => prsList.push({ ...p, t: w.start })); });

    // exercices phares : 1RM estimé dans la période
    const fq = {}; D.cur.forEach(w => w.exercises.forEach(e => { fq[e.exId] = (fq[e.exId] || 0) + 1; }));
    const lifts = Object.keys(fq).sort((a, b) => fq[b] - fq[a]).slice(0, 3).map(id => {
      const ser = D.cur.slice().sort((a, b) => a.start - b.start).map(w => { const e = w.exercises.find(x => x.exId === id); const ws = e ? e.sets.filter(isWork) : []; return ws.length ? Math.max(...ws.map(s => e1rm(s.w, s.r))) : null; }).filter(x => x != null && x > 0);
      return { id, ser, last: ser[ser.length - 1] || 0, first: ser[0] || 0, best: Math.max(0, ...ser) };
    }).filter(l => l.ser.length);

    return head + `
      <div class="seg range" role="tablist" aria-label="Période">${Object.entries(RANGES).map(([k, v]) => `<button class="${k === rg ? 'on' : ''}" data-a="dash-range" data-r="${k}" role="tab" aria-selected="${k === rg}">${v.label}</button>`).join('')}</div>
      <div class="dash">
        ${recapYear() ? `<button class="card recap-cta reveal press" data-a="recap"><span class="rc-glow"></span><span class="rc-y num">${recapYear()}</span><span class="rc-t"><b>Ta rétrospective ${recapYear()}</b><span>Ton année en 8 écrans, à partager</span></span>${ICON.play.replace('<svg', '<svg style="fill:currentColor;stroke:none"')}</button>` : ''}
        <div class="card dhero reveal">
          <div class="dh-glow"></div>
          <div class="dh-l">Volume soulevé · ${esc(D.r.long.toLowerCase())}</div>
          <div class="dh-v">${odoSpan(volT[0])}<small>${volT[1]}</small></div>
          <div class="dh-f">${ps ? deltaChip(st.vol, ps.vol) : ''}<span class="faint">${ps ? vs : `depuis le ${DS.format(new Date(D.from))}`}</span></div>
          ${cars >= 1 ? `<div class="dh-fun">🚗 L'équivalent de <b>${fmtN(cars)}</b> voiture${cars >= 2 ? 's' : ''} citadine${cars >= 2 ? 's' : ''}</div>` : ''}
        </div>

        ${S.settings.ranks ? rankCard() : ''}
        <div class="card drings reveal" data-a="dash-goal">
          <div class="rings-wrap">${CH.rings(ringsL)}</div>
          <div class="rings-leg"><div class="rl-t">Cette semaine</div>
            ${ringsL.map((r, i) => `<div class="rl"><i style="background:${CH.RING[i]}"></i><div><b>${r.label}</b><span>${esc(r.val)}</span></div></div>`).join('')}
            <div class="rl-hint">Objectif : ${goal} séance${goal > 1 ? 's' : ''} par semaine · touche pour changer</div></div>
        </div>

        ${bodyCard()}
        ${balanceCard(D)}

        <div class="kpis">
          ${kpi('Séances', String(st.n), '', ps && deltaChip(st.n, ps.n), sp(s => s.n))}
          ${kpi('Séries', st.sets.toLocaleString('fr-FR'), '', ps && deltaChip(st.sets, ps.sets), sp(s => s.sets))}
          ${kpi('Temps total', fmtN(st.time / 36e5), 'h', ps && deltaChip(st.time, ps.time), sp(s => s.time))}
          ${kpi('Durée moyenne', String(Math.round(st.avgDur / 60000)), 'min', ps && deltaChip(st.avgDur, ps.avgDur, { neutral: true }), sp(s => s.avgDur))}
          ${kpi('Records', String(st.prs), '', ps && deltaChip(st.prs, ps.prs), sp(s => s.prs))}
          ${kpi('Par semaine', fmtN(perWeek), 'séances', ps && deltaChip(perWeek, ps.n / D.weeks), sp(s => s.n))}
        </div>

        <div class="card dchart reveal">
          <div class="dc-h"><div><h3>Volume ${D.buckets.length && D.buckets[0].e - D.buckets[0].s < 8 * DAY ? 'par semaine' : 'par mois'}</h3><p class="faint">Charge × répétitions, en ${uL()} · sans l'échauffement</p></div>
            <button class="mini" data-a="dash-table" aria-pressed="false">${ICON.table}<span>Tableau</span></button></div>
          <div class="chart" id="d-vol"></div>
          <div class="chart-tip" id="d-vol-tip"></div>
          <div class="dtable" id="d-vol-table" hidden><table><thead><tr><th>Période</th><th>Séances</th><th>Volume</th></tr></thead><tbody>
            ${D.buckets.slice().reverse().map(b => `<tr><td>${esc(cap(b.tip))}</td><td>${b.st.n}</td><td>${esc(fmtK(b.st.vol))}</td></tr>`).join('')}</tbody></table></div>
        </div>

        <div class="card dmus reveal">
          <div class="dc-h"><div><h3>Équilibre musculaire</h3><p class="faint">Séries par semaine · zone conseillée 10 à 20</p></div></div>
          <div class="mus">${musRows.map((x, i) => `<div class="mu ${x.v >= 10 && x.v <= 20 ? 'ok' : ''}" style="--w:${(x.v / musMax * 100).toFixed(1)}%;--d:${i * 60}ms">
            <span class="mu-n"><i style="background:${safeColor(x.m.color)}"></i>${esc(x.m.name)}</span>
            <span class="mu-b"><em class="mu-zone" style="left:${(10 / musMax * 100).toFixed(1)}%;width:${(10 / musMax * 100).toFixed(1)}%"></em><b></b></span>
            <span class="mu-v num">${fmtN(x.v)}</span></div>`).join('')}</div>
        </div>

        <div class="card dchart reveal">
          <div class="dc-h"><div><h3>Tes jours d'entraînement</h3><p class="faint">${Math.max(...wd) ? `Ton jour préféré : <b>${WDL.format(favDay)}</b>` : 'Aucune séance sur la période'}</p></div></div>
          <div class="chart" id="d-wd"></div>
          <div class="chart-tip" id="d-wd-tip"></div>
        </div>

        ${lifts.length ? `<div class="section-title"><h2>Exercices phares</h2></div>
        <div class="lifts">${lifts.map(l => { const ex = exById(l.id); return `<div class="card lift reveal press" data-a="see-progress" data-id="${esc(l.id)}">
          ${avatar(ex)}
          <div class="lf-t"><b>${esc(ex.name)}</b><span>1RM estimé · meilleur ${fwu(l.best)}</span></div>
          <div class="lf-r"><div class="lf-v">${odoSpan(fw(l.last))}<small>${uL()}</small></div>${l.ser.length > 1 ? deltaChip(l.last, l.first) : ''}</div>
          <div class="lf-sp">${CH.spark(l.ser, { w: 300, h: 34 })}</div></div>`; }).join('')}</div>` : ''}

        <div class="section-title"><h2>Records récents</h2></div>
        ${prsList.length ? `<div class="card prs-list reveal">${prsList.slice(0, 6).map((p, i) => `<div class="pr-row" style="--d:${i * 70}ms"><span class="medal">🏆</span><div><b>${esc(p.name)}</b><span>${esc(p.kind)} · ${DS.format(new Date(p.t))}</span></div><em>${esc(p.val)}</em></div>`).join('')}</div>`
        : `<div class="card empty reveal" style="padding:24px"><p>Pas encore de record sur la période. Le prochain est peut-être pour ta prochaine séance.</p></div>`}
      </div>`;
  }
  function mountDashboard() {
    const v = $('#view');
    $$('.reveal', v).forEach(el => FX.onVisible(el, x => x.classList.add('in')));
    const rings = $('.drings', v); if (rings) FX.onVisible(rings, x => setTimeout(() => CH.playRings(x), 60));
    $$('.mus', v).forEach(el => FX.onVisible(el, x => x.classList.add('in')));
    const D = dashData();
    const volHost = $('#d-vol');
    if (volHost) FX.onVisible(volHost, () => {
      volHost.classList.add('in');
      CH.columns(volHost, $('#d-vol-tip'), D.buckets.map(b => ({ label: b.label, tip: b.tip, v: b.st.vol })), {
        fmt: v2 => fmtK(v2), axis: axisVol, refLabel: 'Moy.', current: D.buckets.length - 1,
        aria: 'Volume soulevé par période', idle: '<span class="faint">Touche une barre pour voir le détail</span>',
      });
    });
    const wdHost = $('#d-wd');
    if (wdHost) FX.onVisible(wdHost, () => {
      wdHost.classList.add('in');
      const wd = [0, 0, 0, 0, 0, 0, 0]; D.cur.forEach(w => { wd[(new Date(w.start).getDay() + 6) % 7]++; });
      const names = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'], long = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
      CH.columns(wdHost, $('#d-wd-tip'), wd.map((n, i) => ({ label: names[i], tip: long[i], v: n })), {
        fmt: n => `${n} séance${n > 1 ? 's' : ''}`, axis: n => Math.round(n * 10) / 10, refLabel: 'Moy.', height: 150,
        aria: 'Séances par jour de la semaine', idle: '<span class="faint">Touche un jour pour voir le détail</span>',
      });
    });
    $$('.spark', v).forEach(el => FX.onVisible(el, x => x.classList.add('in')));
  }


  /* ---------------- Rétrospective de l'année ---------------- */
  const yearOf = t => new Date(t).getFullYear();
  function recapYear() {
    const y = new Date().getFullYear(); const n = yr => S.workouts.filter(w => yearOf(w.start) === yr).length;
    if (n(y) >= 3) return y;
    if (new Date().getMonth() === 0 && n(y - 1) >= 3) return y - 1;
    return null;
  }
  function recapData(y) {
    const ws = S.workouts.filter(w => yearOf(w.start) === y).sort((a, b) => a.start - b.start);
    const st = statsOf(ws);
    const wk = [...new Set(ws.map(w => startOfWeek(w.start).getTime()))].sort((a, b) => a - b);
    let streak = wk.length ? 1 : 0, run = 1;
    for (let i = 1; i < wk.length; i++) { run = Math.round((wk[i] - wk[i - 1]) / (7 * DAY)) === 1 ? run + 1 : 1; streak = Math.max(streak, run); }
    const wd = [0, 0, 0, 0, 0, 0, 0]; ws.forEach(w => { wd[(new Date(w.start).getDay() + 6) % 7]++; });
    const favI = wd.indexOf(Math.max(...wd));
    const slots = [0, 0, 0]; ws.forEach(w => { const h = new Date(w.start).getHours(); slots[h < 12 ? 0 : h < 18 ? 1 : 2]++; });
    const slot = ['le matin', 'l\'après-midi', 'le soir'][slots.indexOf(Math.max(...slots))];
    const fq = {}; ws.forEach(w => w.exercises.forEach(e => { if (e.sets.some(isWork)) fq[e.exId] = (fq[e.exId] || 0) + 1; }));
    const topId = Object.keys(fq).sort((a, b) => fq[b] - fq[a])[0];
    let first = 0, best = 0;
    if (topId) ws.forEach(w => { const e = w.exercises.find(x => x.exId === topId); if (!e) return; const v = Math.max(0, ...e.sets.filter(isWork).map(z => e1rm(z.w, z.r))); if (!first && v) first = v; best = Math.max(best, v); });
    let heavy = null;
    ws.forEach(w => w.exercises.forEach(e => e.sets.filter(isWork).forEach(z => { if (z.w && (!heavy || z.w > heavy.w)) heavy = { w: z.w, name: exById(e.exId).name }; })));
    const mus = muscleSets(ws);
    const topM = Object.keys(mus).sort((a, b) => mus[b] - mus[a])[0];
    const months = [...Array(12)].map((_, i) => ws.filter(w => new Date(w.start).getMonth() === i).reduce((a, w) => a + volume(w), 0));
    const elapsed = y === new Date().getFullYear() ? Math.max(1, Math.ceil((Date.now() - new Date(y, 0, 1)) / (7 * DAY))) : 52;
    return { y, ws, st, weeks: wk.length, elapsed, streak, wd, favDay: new Date(2024, 0, 1 + favI), slot, topId, topN: fq[topId] || 0, first, best, heavy, mus, topM, months };
  }
  function openRecap() {
    const y = recapYear(); if (!y) return;
    const R = recapData(y);
    const t = R.st.vol / 1000;
    const fun = t >= 6 ? `Autant que ${fmtN(t / 6)} éléphant${t / 6 >= 2 ? 's' : ''} d'Afrique` : t >= 1.2 ? `Autant que ${fmtN(t / 1.2)} voiture${t / 1.2 >= 2 ? 's' : ''} citadine${t / 1.2 >= 2 ? 's' : ''}` : 'Et ce n\'est que le début';
    const vt = volParts(R.st.vol, 1000);
    const mMax = Math.max(1, ...R.months);
    const MN = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
    const topEx = R.topId ? exById(R.topId) : null;
    const gain = R.first && R.best > R.first ? (R.best - R.first) / R.first * 100 : 0;
    const prsN = R.st.prs;
    const M = MUSCLE[R.topM];
    const slides = [
      { c: ['#FF6A3D', '#FF3D6E'], h: `<div class="st-k st-eye" style="--k:0">Rétrospective</div><div class="st-k st-year num" style="--k:1">${y}</div><h2 class="st-k" style="--k:2">Ton année sur Fonte</h2><p class="st-k" style="--k:3">${R.ws.length} séances. On rembobine ?</p>` },
      { c: ['#FFB23D', '#FF6A3D'], h: `<div class="st-k st-eye" style="--k:0">Tu as soulevé</div><div class="st-k st-big num" style="--k:1"><span data-odo="${esc(vt[0])}">0</span><small>${vt[1]}</small></div><p class="st-k" style="--k:2">${esc(fun)}</p>
        <div class="st-k st-months" style="--k:3">${R.months.map((v, i) => `<div><i style="--h:${(v / mMax * 100).toFixed(1)}%;--j:${i}"></i><span>${MN[i]}</span></div>`).join('')}</div>` },
      { c: ['#24B3A8', '#3DA9FF'], h: `<div class="st-k st-eye" style="--k:0">En salle</div><div class="st-k st-big num" style="--k:1"><span data-odo="${Math.round(R.st.time / 36e5)}">0</span><small>heures</small></div>
        <p class="st-k" style="--k:2">${R.weeks} semaine${R.weeks > 1 ? 's' : ''} active${R.weeks > 1 ? 's' : ''} sur ${R.elapsed}</p><div class="st-k st-pill" style="--k:3">🔥 Meilleure série : ${R.streak} semaine${R.streak > 1 ? 's' : ''} d'affilée</div>` },
      { c: ['#A07CFF', '#3DA9FF'], h: `<div class="st-k st-eye" style="--k:0">Ton rituel</div><h2 class="st-k st-h" style="--k:1">Le ${esc(WDL.format(R.favDay))},<br>plutôt ${esc(R.slot)}</h2>
        <div class="st-k st-days" style="--k:2">${R.wd.map((n, i) => `<div class="${i === R.wd.indexOf(Math.max(...R.wd)) ? 'on' : ''}"><i style="--h:${(n / Math.max(1, ...R.wd) * 100).toFixed(1)}%"></i><span>${['L', 'M', 'M', 'J', 'V', 'S', 'D'][i]}</span></div>`).join('')}</div>` },
      topEx ? { c: ['#FF3D9A', '#A07CFF'], h: `<div class="st-k st-eye" style="--k:0">Ton exercice n° 1</div><h2 class="st-k st-h" style="--k:1">${esc(topEx.name)}</h2><p class="st-k" style="--k:2">${R.topN} séances cette année</p>
        ${R.best ? `<div class="st-k st-prog" style="--k:3"><div><span>Début</span><b class="num">${esc(fwu(R.first))}</b></div><div class="arr">→</div><div><span>Meilleur</span><b class="num">${esc(fwu(R.best))}</b></div></div>${gain >= 0.5 ? `<div class="st-k st-pill" style="--k:4">1RM estimé : +${fmtN(gain)} %</div>` : ''}` : ''}` } : null,
      { c: ['#F5C542', '#FF6A3D'], h: `<div class="st-k st-medal" style="--k:0">🏆</div><div class="st-k st-big num" style="--k:1"><span data-odo="${prsN}">0</span><small>record${prsN > 1 ? 's' : ''}</small></div>
        ${R.heavy ? `<p class="st-k" style="--k:2">Ta plus grosse charge : <b>${esc(fwu(R.heavy.w))}</b> (${esc(R.heavy.name)})</p>` : ''}` },
      M ? { c: ['#3DDC97', '#24B3A8'], h: `<div class="st-k st-eye" style="--k:0">Ton muscle star</div><h2 class="st-k st-h" style="--k:1">${esc(M.name)}</h2><p class="st-k" style="--k:2">${R.mus[R.topM]} séries dans l'année</p>
        <div class="st-k st-body" style="--k:3">${BODY.figure(scaleSets(R.mus, 16 / Math.max(1, R.mus[R.topM])), { small: true })}</div>` } : null,
      { c: ['#FF6A3D', '#A07CFF'], end: true, h: `<div class="st-k st-eye" style="--k:0">${y} en bref</div><div class="st-k st-sum" style="--k:1">
        <div><b class="num">${R.ws.length}</b><span>séances</span></div><div><b class="num">${esc(vt[0])}<small>${vt[1]}</small></b><span>soulevés</span></div>
        <div><b class="num">${Math.round(R.st.time / 36e5)}<small>h</small></b><span>d'effort</span></div><div><b class="num">${prsN}</b><span>records</span></div></div>
        <p class="st-k" style="--k:2">Rendez-vous l'an prochain, plus fort.</p>
        <div class="st-k st-acts" style="--k:3"><button class="btn btn-primary" data-r="share">${ICON.share} Partager</button><button class="btn btn-glass" data-r="again">Revoir</button></div>` },
    ].filter(Boolean);

    const el = document.createElement('div');
    el.className = 'story'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', `Rétrospective ${y}`);
    el.innerHTML = `<div class="st-bg"><i></i><i></i></div><div class="st-bars">${slides.map(() => '<i><b></b></i>').join('')}</div>
      <button class="st-x" aria-label="Fermer">${ICON.x}</button>
      <div class="st-stage">${slides.map((sl, i) => `<section class="st-slide" aria-hidden="true" data-i="${i}">${sl.h}</section>`).join('')}</div>
      <button class="st-prev" aria-label="Écran précédent"></button><button class="st-next" aria-label="Écran suivant"></button>`;
    document.body.appendChild(el); document.body.classList.add('story-open');
    let i = -1, file = null;
    makeShareImage({ eyebrow: 'Ma rétrospective', title: `Mon année ${y}`, color: '#FF6A3D',
      stats: [[vt[0], vt[1], 'soulevés'], [String(R.ws.length), '', 'séances'], [String(Math.round(R.st.time / 36e5)), 'h', 'd\'effort'], [String(prsN), '', 'records']],
      lines: [topEx ? `Exercice n° 1 : ${topEx.name}` : '', M ? `Muscle star : ${M.name}` : '', `Meilleure série : ${R.streak} semaine${R.streak > 1 ? 's' : ''}`].filter(Boolean),
      body: scaleSets(R.mus, 16 / Math.max(1, R.mus[R.topM] || 1)), file: `fonte-retro-${y}.png` }).then(f => { file = f; }).catch(() => { });
    const bars = $$('.st-bars i', el), secs = $$('.st-slide', el);
    const go = k => {
      if (k < 0) k = 0; if (k >= slides.length) { close(); return; }
      i = k; const c = slides[k].c;
      el.style.setProperty('--g1', c[0]); el.style.setProperty('--g2', c[1]);
      secs.forEach((x, j) => { x.classList.toggle('on', j === k); x.setAttribute('aria-hidden', j === k ? 'false' : 'true'); });
      bars.forEach((b, j) => { b.className = j < k ? 'done' : j === k ? (slides[k].end ? 'done' : 'run') : ''; });
      const b = bars[k].firstChild; b.style.animation = 'none'; void b.offsetWidth; b.style.animation = '';
      $$('[data-odo]', secs[k]).forEach(o => setTimeout(() => FX.odo(o, o.dataset.odo), 350));
      haptic('light');
    };
    const close = () => { el.classList.add('out'); document.body.classList.remove('story-open'); document.removeEventListener('keydown', key, true); setTimeout(() => el.remove(), 320); };
    const key = ev => { if (ev.key === 'Escape') { ev.stopPropagation(); close(); } else if (ev.key === 'ArrowRight') go(i + 1); else if (ev.key === 'ArrowLeft') go(i - 1); };
    document.addEventListener('keydown', key, true);
    bars.forEach(b => b.firstChild.addEventListener('animationend', () => { if (b.classList.contains('run')) go(i + 1); }));
    let down = 0, sy = 0;
    el.addEventListener('pointerdown', ev => { down = Date.now(); sy = ev.clientY; el.classList.add('hold'); });
    el.addEventListener('pointerup', ev => { el.classList.remove('hold'); if (ev.clientY - sy > 90) close(); });
    el.addEventListener('pointercancel', () => el.classList.remove('hold'));
    el.addEventListener('click', ev => {
      ev.stopPropagation();
      const r = ev.target.closest('[data-r]');
      if (r) { if (r.dataset.r === 'share') shareFile(file, `Mon année ${y}`); else go(0); return; }
      if (ev.target.closest('.st-x')) { close(); return; }
      if (Date.now() - down > 400) return; // appui long : simple pause
      if (ev.target.closest('.st-prev')) go(i - 1); else if (ev.target.closest('.st-next')) go(i + 1);
    });
    requestAnimationFrame(() => { el.classList.add('in'); go(0); });
  }

  /* ---------------- Historique ---------------- */
  function viewHistory() {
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

    let month = '', list = '';
    ws.forEach(w => {
      const m = cap(DM.format(new Date(w.start)));
      if (m !== month) { list += `<div class="month">${m}</div>`; month = m; }
      const d = new Date(w.start);
      const names = w.exercises.map(e => exById(e.exId).name);
      list += `<div class="hist press" data-a="hist-open" data-id="${esc(w.id)}">
        <div class="date"><b class="num">${d.getDate()}</b><span>${WD.format(d).replace('.', '')}</span></div>
        <div class="card"><h4>${esc(w.name)}${w.prs && w.prs.length ? `<span class="pr-badge">${w.prs.length} PR</span>` : ''}</h4>
          <div class="pills num"><span>⏱ ${durLong(w.end - w.start)}</span><span>🏋️ ${fmtK(volume(w))}</span><span>${doneSets(w)} série${doneSets(w) > 1 ? 's' : ''}</span></div>
          <div class="exs">${esc(names.slice(0, 4).join(' · '))}${names.length > 4 ? ` · +${names.length - 4}` : ''}</div></div>
      </div>`;
    });
    return `<div class="header"><div><div class="eyebrow">Ton parcours</div><h1>Historique</h1></div>
        <button class="icon-btn" data-a="past-wo" aria-label="Ajouter une séance passée">${ICON.plus}</button></div>
      <div class="card heat"><div class="heat-grid">${cells.join('')}</div>
        <div class="heat-foot num"><span><b>${ws.length}</b> séances au total</span><span><b>${last30.length}</b> sur 30 jours</span><span><b>${Math.round(totalT / 36e5)}</b> h</span></div></div>
      <div class="stagger">${list}</div>`;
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

  /* ---------------- Exercices ---------------- */
  function exListHtml(filter, muscle, mode, picked, gymOnly) {
    const f = (filter || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const list = listEx().filter(e => (!gymOnly || inGym(e)) && (muscle === 'all' || e.muscle === muscle) && (!f || e.name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(f)));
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
          <div class="tx"><b>${esc(e.name)}</b><span>${esc(e.equip || '')}${freq[e.id] ? ` · ${freq[e.id]} séance${freq[e.id] > 1 ? 's' : ''}` : ''}${e.custom ? ' · perso' : ''}</span></div>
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
      <p class="muted" style="margin:0 0 14px">${esc((MUSCLE[ex.muscle] || {}).name || '')}${ex.equip ? ' · ' + esc(ex.equip) : ''}</p>
      ${prefsCard(id)}
      ${hist.length ? `<div class="prs" style="margin-bottom:18px"><div class="pr-card"><div class="l">Charge max</div><div class="v">${fw(best.max)}<small>${uL()}</small></div></div><div class="pr-card"><div class="l">1RM estimé</div><div class="v">${fw(best.e1rm)}<small>${uL()}</small></div></div></div>` : ''}
      ${body}
      <div class="menu" style="margin-top:8px">
        <button data-a="ex-prefs" data-id="${esc(id)}">${ICON.gear} Réglages de l'exercice</button>
        ${['Barre', 'Machine'].includes(ex.equip) ? `<button data-a="plates" data-id="${esc(id)}">${ICON.plates} Calculer les disques</button>` : ''}
        ${hist.length ? `<button data-a="see-progress" data-id="${esc(id)}">${ICON.flag} Voir la courbe de progression</button>` : ''}
        ${S.active ? `<button data-a="add-to-active" data-id="${esc(id)}">${ICON.plus} Ajouter à la séance en cours</button>` : ''}
        ${nPh ? `<button data-a="forget-photos" data-id="${esc(id)}">${ICON.camera} Oublier ${nPh} photo${nPh > 1 ? 's' : ''} de la machine</button>` : ''}
        ${ex.custom ? `<button class="danger" data-a="del-ex" data-id="${esc(id)}">${ICON.trash} Supprimer cet exercice</button>` : ''}
      </div>`, { title: esc(ex.name), full: true });
  }
  function newExerciseSheet(onDone, presetName) {
    let muscle = 'pecs';
    const s = openSheet(`
      <div class="field"><label for="nx-name">Nom</label><input id="nx-name" maxlength="60" placeholder="Ex. Développé Larsen" value="${esc(presetName || '')}"></div>
      <div class="field"><label>Muscle principal</label>${chipsHtml('pecs', 'nx-muscle', false)}</div>
      <div class="field"><label>Matériel</label><div class="seg" id="nx-eq">${['Barre', 'Haltères', 'Machine', 'Poulie', 'Poids du corps'].map((e, i) => `<button class="${i === 0 ? 'on' : ''}" data-a="nx-eq" data-v="${e}" style="font-size:12.5px">${e === 'Poids du corps' ? 'Corps' : e}</button>`).join('')}</div></div>`,
      { title: 'Nouvel exercice', foot: `<button class="btn btn-primary btn-block" data-a="nx-save">Créer l'exercice</button>` });
    s.onAction = (a, el) => {
      if (a === 'nx-muscle') { muscle = el.dataset.m; $$('[data-a="nx-muscle"]', s.el).forEach(b => b.classList.toggle('on', b === el)); haptic('light'); return true; }
      if (a === 'nx-eq') { $$('[data-a="nx-eq"]', s.el).forEach(b => b.classList.toggle('on', b === el)); haptic('light'); return true; }
      if (a === 'nx-save') {
        const name = $('#nx-name', s.el).value.trim().slice(0, 60);
        if (!name) { $('#nx-name', s.el).focus(); toast('Donne un nom à l\'exercice'); return true; }
        const eq = ($('[data-a="nx-eq"].on', s.el) || {}).dataset;
        const ex = { id: 'c-' + uid(), name, muscle, equip: eq ? eq.v : '', custom: true, archived: false };
        S.custom.push(ex); invalidate(); save(); closeSheet(s); toast('Exercice créé'); haptic('success');
        if (onDone) onDone(ex); else render();
        return true;
      }
    };
    setTimeout(() => { const i = $('#nx-name', s.el); if (i && !presetName) i.focus(); }, 350);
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

  /* ---------------- Feuilles (glisser pour fermer, avec ressort) ---------------- */
  const stack = [];
  function openSheet(html, o = {}) {
    const wrap = document.createElement('div');
    const hid = 'sh-' + uid();
    wrap.innerHTML = `<div class="scrim" data-a="close-sheet"></div>
      <div class="sheet ${o.full ? 'full' : ''}" role="dialog" aria-modal="true" ${o.title ? `aria-labelledby="${hid}"` : 'aria-label="Fenêtre"'} tabindex="-1"><div class="grab" aria-hidden="true"></div>
        ${o.title !== '' ? `<div class="sheet-head"><h3 id="${hid}">${o.title || ''}</h3>${o.right || '<button class="x" data-a="close-sheet">Fermer</button>'}</div>` : ''}
        <div class="sheet-body">${html}</div>${o.foot ? `<div class="sheet-foot">${o.foot}</div>` : ''}</div>`;
    if (!stack.length) {
      const v = $('#view');
      v.style.transformOrigin = `50% ${window.scrollY + innerHeight * 0.45}px`;
      document.body.classList.add('sheet-open');
    }
    $('#sheets').appendChild(wrap);
    const s = { el: wrap, onAction: null, onClose: o.onClose, opener: document.activeElement };
    stack.push(s);
    enableSwipe(s);
    document.body.style.overflow = 'hidden';
    const sh = $('.sheet', wrap); setTimeout(() => { if (!sh.contains(document.activeElement)) sh.focus({ preventScroll: true }); }, 60);
    return s;
  }
  function closeSheet(target) {
    const k = target ? stack.indexOf(target) : stack.length - 1;
    if (k < 0) return;
    const s = stack.splice(k, 1)[0];
    const sh = $('.sheet', s.el), sc = $('.scrim', s.el);
    sh.classList.add('out'); sc.classList.add('out');
    setTimeout(() => s.el.remove(), 320);
    if (!stack.length) { document.body.style.overflow = ''; document.body.classList.remove('sheet-open'); }
    if (s.opener && s.opener.focus && document.contains(s.opener) && !stack.length) try { s.opener.focus({ preventScroll: true }); } catch (e) { }
    if (s.onClose) s.onClose();
  }
  function enableSwipe(s) {
    const sh = $('.sheet', s.el), sc = $('.scrim', s.el), body = $('.sheet-body', sh);
    let g = null;
    sh.addEventListener('touchstart', e => {
      const t = e.touches[0];
      const onBody = body.contains(e.target);
      if (onBody && body.scrollTop > 0) { g = null; return; }
      if (e.target.closest('input, textarea, .chips, .seg')) { g = null; return; }
      g = { y0: t.clientY, x0: t.clientX, y: t.clientY, t: performance.now(), v: 0, dy: 0, onBody, mode: null };
    }, { passive: true });
    sh.addEventListener('touchmove', e => {
      if (!g) return;
      const t = e.touches[0]; const dy = t.clientY - g.y0, dx = t.clientX - g.x0;
      if (!g.mode) {
        if (Math.abs(dy) < 6 && Math.abs(dx) < 6) return;
        if (Math.abs(dx) > Math.abs(dy) || (g.onBody && dy < 0)) { g = null; return; }
        g.mode = 'y'; sh.style.transition = 'none'; sh.style.animation = 'none';
      }
      e.preventDefault();
      const now = performance.now();
      g.v = (t.clientY - g.y) / Math.max(1, now - g.t); g.y = t.clientY; g.t = now;
      g.dy = dy;
      const y = dy > 0 ? dy : -Math.pow(-dy, 0.7); // élastique vers le haut
      sh.style.transform = `translateY(${y}px)`;
      sc.style.opacity = String(Math.max(0, 1 - Math.max(0, dy) / (sh.offsetHeight || 600)));
    }, { passive: false });
    const end = () => {
      if (!g || !g.mode) { g = null; return; }
      const { dy, v } = g; g = null;
      if (dy > 120 || (v > 0.55 && dy > 30)) { closeSheet(s); haptic('light'); }
      else {
        sh.style.transition = 'transform .55s var(--spring)'; sh.style.transform = '';
        sc.style.transition = 'opacity .3s'; sc.style.opacity = '';
      }
    };
    sh.addEventListener('touchend', end); sh.addEventListener('touchcancel', end);
  }
  function confirmSheet(title, text, label, fn, danger) {
    const s = openSheet(`<p class="muted" style="margin:0 0 6px;line-height:1.45">${esc(text)}</p>`,
      { title: esc(title), foot: `<div style="display:grid;gap:8px"><button class="btn ${danger ? 'btn-danger' : 'btn-primary'} btn-block" data-a="cf-ok">${esc(label)}</button><button class="btn btn-ghost btn-block" data-a="close-sheet">Annuler</button></div>` });
    s.onAction = a => { if (a === 'cf-ok') { closeSheet(s); fn(); return true; } };
  }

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
})();
