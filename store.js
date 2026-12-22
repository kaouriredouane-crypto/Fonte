/* Fonte — stockage sur l'appareil et contrôle des données.
   - IndexedDB en principal (plus de place que localStorage), localStorage en copie de secours.
   - Toute donnée lue (stockage, sauvegarde importée) passe par sanitize() : types, bornes et
     formats vérifiés, rien d'inattendu n'atteint l'affichage. */
window.FonteStore = (function () {
  'use strict';
  const LS_KEY = 'fonte.v1';
  const DB = 'fonte', OS = 'kv', K = 'state';
  const { MUSCLES, EXERCISES, METHODS } = window.FONTE_DATA;
  const MUSCLE_IDS = new Set(MUSCLES.map(m => m.id));
  const BASE_IDS = new Set(EXERCISES.map(e => e.id));
  const EQUIP = ['Barre', 'Haltères', 'Machine', 'Poulie', 'Poids du corps', ''];
  const TABS = ['seance', 'bilan', 'historique', 'progression', 'exercices'];
  const METRICS = ['e1rm', 'max', 'volume'];
  const RANGES = ['4w', '3m', '1y', 'all'];
  const PRANGES = ['1m', '3m', '1y', 'all'];

  /* ---------- IndexedDB ---------- */
  let dbp = null;
  function db() {
    if (dbp) return dbp;
    dbp = new Promise((res, rej) => {
      if (!window.indexedDB) return rej(new Error('no idb'));
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(OS);
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
      r.onblocked = () => rej(new Error('blocked'));
    }).catch(e => { dbp = null; throw e; });
    return dbp;
  }
  async function idbGet(k = K) {
    const d = await db();
    return new Promise((res, rej) => { const t = d.transaction(OS, 'readonly').objectStore(OS).get(k); t.onsuccess = () => res(t.result || null); t.onerror = () => rej(t.error); });
  }
  async function idbPut(v, k = K) {
    const d = await db();
    return new Promise((res, rej) => { const tx = d.transaction(OS, 'readwrite'); tx.objectStore(OS).put(v, k); tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error); });
  }
  function lsGet() { try { const r = localStorage.getItem(LS_KEY); return r ? JSON.parse(r) : null; } catch (e) { return null; } }

  /** Lit l'état le plus récent entre IndexedDB et la copie localStorage. */
  async function load() {
    let a = null, b = lsGet();
    try { a = await idbGet(); } catch (e) { a = null; }
    if (a && b) return (b.savedAt || 0) > (a.savedAt || 0) ? b : a;
    return a || b;
  }
  /** Écrit l'état. Renvoie false si rien n'a pu être écrit. */
  async function save(state) {
    // copie synchrone d'abord : elle aboutit même si l'app est fermée juste après
    let lsOk = false;
    try { localStorage.setItem(LS_KEY, JSON.stringify(state)); lsOk = true; } catch (e) { /* plein */ }
    let idbOk = false;
    try { await idbPut(state); idbOk = true; } catch (e) { /* IndexedDB indisponible */ }
    // localStorage plein mais IndexedDB à jour : on retire la copie devenue périmée
    if (!lsOk && idbOk) try { localStorage.removeItem(LS_KEY); } catch (e) { }
    return lsOk || idbOk;
  }
  async function clear() {
    try { localStorage.removeItem(LS_KEY); } catch (e) { }
    try { const d = await db(); await new Promise(res => { const tx = d.transaction(OS, 'readwrite'); tx.objectStore(OS).delete(K); tx.oncomplete = res; tx.onerror = res; }); } catch (e) { }
  }

  /* ---------- Validation ---------- */
  const isObj = x => x && typeof x === 'object' && !Array.isArray(x);
  const arr = (x, max) => Array.isArray(x) ? x.slice(0, max) : [];
  const str = (x, max, def = '') => typeof x === 'string' ? x.replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, max) : def;
  const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
  const id = x => typeof x === 'string' && ID_RE.test(x) ? x : null;
  const color = (x, def) => typeof x === 'string' && /^#[0-9a-fA-F]{6}$/.test(x) ? x : def;
  const nb = (x, lo, hi) => { const n = typeof x === 'number' ? x : (typeof x === 'string' && x.trim() !== '' ? Number(x) : NaN); return isFinite(n) ? Math.min(hi, Math.max(lo, n)) : null; };
  const T_MIN = Date.UTC(2000, 0, 1), T_MAX = Date.UTC(2100, 0, 1);
  const ts = x => { const n = nb(x, T_MIN, T_MAX); return n == null ? null : Math.round(n); };
  const bool = (x, def) => typeof x === 'boolean' ? x : def;
  const oneOf = (x, list, def) => list.includes(x) ? x : def;
  const ss = x => typeof x === 'string' && /^[A-Za-z0-9]{1,12}$/.test(x) ? x : null; // groupe de supersérie
  const withSs = (o, x) => { const g = ss(x); if (g) o.ss = g; return o; };

  const STEPS = [1, 1.25, 2, 2.5, 5, 10];
  const SET_TYPES = ['w', 'd', 'f']; // échauffement, dégressive, jusqu'à l'échec (absent = série normale)
  function cleanSet(s, live) {
    if (!isObj(s)) return null;
    const w = nb(s.w, 0, 2000), r = nb(s.r, 0, 1000);
    const out = { w: w == null ? (live ? null : 0) : Math.round(w * 100) / 100, r: r == null ? null : Math.round(r), done: live ? s.done === true : true };
    if (!live && !out.r) return null;
    if (SET_TYPES.includes(s.t)) out.t = s.t;
    if (live && s.pr === true) out.pr = true;
    return out;
  }
  function cleanWorkout(w, knownEx) {
    if (!isObj(w)) return null;
    const wid = id(w.id), start = ts(w.start); if (!wid || !start) return null;
    let end = ts(w.end); if (!end || end < start || end - start > 864e5) end = start + 3600e3;
    const exercises = arr(w.exercises, 60).map(e => {
      if (!isObj(e) || !knownEx(e.exId)) return null;
      const sets = arr(e.sets, 60).map(s => cleanSet(s, false)).filter(Boolean);
      return sets.length ? withSs({ exId: e.exId, note: str(e.note, 500), sets }, e.ss) : null;
    }).filter(Boolean);
    if (!exercises.length) return null;
    const prs = arr(w.prs, 60).filter(isObj).filter(p => knownEx(p.exId)).map(p => ({ exId: p.exId, kind: str(p.kind, 40), val: str(p.val, 40), name: str(p.name, 80) }));
    return { id: wid, name: str(w.name, 80, 'Séance') || 'Séance', start, end, note: str(w.note, 2000), exercises, prs };
  }
  function cleanActive(a, knownEx) {
    if (!isObj(a)) return null;
    const aid = id(a.id), start = ts(a.start); if (!aid || !start) return null;
    const exercises = arr(a.exercises, 60).map(e => {
      if (!isObj(e) || !knownEx(e.exId)) return null;
      const sets = arr(e.sets, 60).map(s => cleanSet(s, true)).filter(Boolean);
      return withSs({ uid: id(e.uid) || Math.random().toString(36).slice(2, 10), exId: e.exId, mId: id(e.mId), note: str(e.note, 500), sets: sets.length ? sets : [{ w: null, r: null, done: false }], collapsed: e.collapsed === true }, e.ss);
    }).filter(Boolean);
    let rest = null;
    if (isObj(a.rest)) { const end = ts(a.rest.end), total = nb(a.rest.total, 5, 3600); if (end && total) rest = { end, total, fired: a.rest.fired === true }; }
    return { id: aid, name: str(a.name, 80, 'Séance'), start, note: str(a.note, 2000), color: color(a.color, null), exercises, rest, focus: id(a.focus) };
  }

  /**
   * Rend un état sûr à partir de données non fiables (stockage ou fichier importé).
   * Ce qui est invalide est écarté ou remplacé par une valeur par défaut.
   */
  function sanitize(d, defaults) {
    const base = defaults();
    if (!isObj(d)) return base;
    const custom = arr(d.custom, 500).filter(isObj).map(e => {
      const eid = id(e.id); if (!eid || BASE_IDS.has(eid)) return null;
      const name = str(e.name, 60).trim(); if (!name) return null;
      return { id: eid, name, muscle: oneOf(e.muscle, [...MUSCLE_IDS], 'abdos'), equip: oneOf(e.equip, EQUIP, ''), custom: true, archived: e.archived === true };
    }).filter(Boolean);
    const exSet = new Set([...BASE_IDS, ...custom.map(e => e.id)]);
    const knownEx = x => typeof x === 'string' && exSet.has(x);
    const programs = Array.isArray(d.programs) ? arr(d.programs, 100).filter(isObj).map(p => {
      const pid = id(p.id); if (!pid) return null;
      const items = arr(p.items, 40).filter(isObj).filter(i => knownEx(i.exId)).map(i => withSs({ exId: i.exId, sets: Math.round(nb(i.sets, 1, 12) || 3) }, i.ss));
      return { id: pid, name: str(p.name, 60, 'Programme') || 'Programme', color: color(p.color, '#FF6A3D'), items };
    }).filter(Boolean) : base.programs;
    const seen = new Set();
    const workouts = arr(d.workouts, 20000).map(w => cleanWorkout(w, knownEx)).filter(w => w && !seen.has(w.id) && seen.add(w.id));
    const s = isObj(d.settings) ? d.settings : {};
    // réglages propres à chaque exercice : fourchette de répétitions, repos, réglage de la machine
    const exPrefs = {};
    if (isObj(d.exPrefs)) Object.keys(d.exPrefs).slice(0, 800).forEach(k => {
      const p = d.exPrefs[k]; if (!knownEx(k) || !isObj(p)) return;
      let lo = Math.round(nb(p.lo, 1, 50) || 0), hi = Math.round(nb(p.hi, 1, 50) || 0);
      const out = {};
      if (lo && hi && lo <= hi) { out.lo = lo; out.hi = hi; }
      const rest = nb(p.rest, 15, 600); if (rest) out.rest = Math.round(rest);
      const note = str(p.note, 200).trim(); if (note) out.note = note;
      if (STEPS.includes(p.inc)) out.inc = p.inc; // pas de la charge, en kg
      const base = nb(p.base, 0, 300); if (base) out.base = Math.round(base * 100) / 100; // poids de la machine à vide, en kg
      if (p.one === true) out.one = true; // disques d'un seul côté
      if (Object.keys(out).length) exPrefs[k] = out;
    });
    // machines de la salle : une machine sert à un ou plusieurs exercices
    const gseen = new Set();
    const gym = arr(d.gym, 300).filter(isObj).map(m => {
      const mid = id(m.id), exIds = [...new Set(arr(m.exIds, 40).filter(knownEx))], name = str(m.name, 60).trim();
      if (!mid || gseen.has(mid) || !exIds.length || !name) return null;
      gseen.add(mid);
      const o = { id: mid, name, exIds, t: ts(m.t) || Date.now() };
      const note = str(m.note, 200).trim(); if (note) o.note = note;
      if (STEPS.includes(m.inc)) o.inc = m.inc;
      const base = nb(m.base, 0, 300); if (base) o.base = Math.round(base * 100) / 100;
      if (m.one === true) o.one = true;
      return o;
    }).filter(Boolean);
    // poids de corps et mensurations
    const MEAS = { kg: [20, 400], waist: [30, 250], chest: [30, 250], arm: [10, 100], thigh: [20, 150], fat: [2, 70] };
    const bseen = new Set();
    const body = arr(d.body, 5000).filter(isObj).map(b => {
      const bid = id(b.id), t = ts(b.t); if (!bid || !t || bseen.has(bid)) return null;
      const o = { id: bid, t }; let any = false;
      Object.entries(MEAS).forEach(([k, [lo, hi]]) => { const v = typeof b[k] === 'number' ? b[k] : NaN; if (isFinite(v) && v >= lo && v <= hi) { o[k] = Math.round(v * 10) / 10; any = true; } }); // hors limites : valeur écartée, jamais tronquée
      if (!any) return null; bseen.add(bid); return o;
    }).filter(Boolean).sort((a, b) => a.t - b.t);
    const u = isObj(d.ui) ? d.ui : {};
    const m = isObj(d.meta) ? d.meta : {};
    return {
      v: 2,
      savedAt: ts(d.savedAt) || 0,
      custom, programs, workouts, exPrefs, gym, body,
      active: cleanActive(d.active, knownEx),
      settings: {
        rest: Math.round(nb(s.rest, 15, 600) || base.settings.rest),
        sound: bool(s.sound, base.settings.sound),
        autoRest: bool(s.autoRest, base.settings.autoRest),
        wakeLock: bool(s.wakeLock, base.settings.wakeLock),
        haptics: bool(s.haptics, base.settings.haptics),
        weeklyGoal: Math.round(nb(s.weeklyGoal, 1, 7) || base.settings.weeklyGoal),
        unit: oneOf(s.unit, ['kg', 'lb'], 'kg'),
        coach: bool(s.coach, base.settings.coach),
        gymOnly: bool(s.gymOnly, false),
        ranks: bool(s.ranks, false),
        method: oneOf(s.method, METHODS.map(x => x.id), 'ppl'),
        plan: [...new Set(arr(s.plan, 7).filter(x => Number.isInteger(x) && x >= 0 && x <= 6))].sort(),
        bar: oneOf(s.bar, s.unit === 'lb' ? [45, 35, 25] : [20, 15, 10], s.unit === 'lb' ? 45 : 20),
      },
      ui: {
        tab: oneOf(u.tab, TABS, 'seance'),
        sessView: oneOf(u.sessView, ['focus', 'list'], 'focus'),
        progEx: knownEx(u.progEx) ? u.progEx : null,
        metric: oneOf(u.metric, METRICS, 'e1rm'),
        muscle: u.muscle === 'all' || MUSCLE_IDS.has(u.muscle) ? u.muscle : 'all',
        hideInstall: bool(u.hideInstall, false),
        range: oneOf(u.range, RANGES, '3m'),
        progRange: oneOf(u.progRange, PRANGES, 'all'),
        progView: oneOf(u.progView, ['ex', 'body'], 'ex'),
      },
      meta: { methodSet: bool(m.methodSet, false), lastExport: ts(m.lastExport), snoozeBackup: ts(m.snoozeBackup), createdAt: ts(m.createdAt) || Date.now() },
    };
  }

  /** Vérifie les empreintes photo importées : identifiant d'exercice et vecteur base64 de 512 octets. */
  function sanitizeVision(list) {
    return arr(list, 4000).filter(isObj).filter(x => id(x.exId) && typeof x.v === 'string' && x.v.length <= 700 && /^[A-Za-z0-9+/=]+$/.test(x.v)).filter(x => {
      try { return atob(x.v).length === 512; } catch (e) { return false; }
    }).map(x => Object.assign({ exId: x.exId, v: x.v, t: ts(x.t) || Date.now() }, id(x.mId) ? { mId: x.mId } : {}));
  }

  /** Photos des machines : { identifiant: JPEG en data URL }. */
  function sanitizePhotos(o) {
    const out = {};
    if (isObj(o)) Object.keys(o).slice(0, 300).forEach(k => { if (id(k) && typeof o[k] === 'string' && o[k].length <= 150000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(o[k])) out[k] = o[k]; });
    return out;
  }

  return { sanitizePhotos, STEPS, load, save, clear, sanitize, sanitizeVision, readKey: idbGet, writeKey: (k, v) => idbPut(v, k) };
})();
