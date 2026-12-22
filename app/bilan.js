/* Fonte — rangs, tableau de bord, rétrospective.
   Les fichiers de app/ partagent la même portée et se chargent dans l'ordre d'index.html. */
'use strict';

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
