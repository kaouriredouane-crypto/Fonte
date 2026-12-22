/* Fonte — données, outils, son, messages, index de l'historique.
   Les fichiers de app/ partagent la même portée et se chargent dans l'ordre d'index.html. */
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
