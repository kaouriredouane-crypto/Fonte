/* Fonte — illustrations originales des exercices.
   Une silhouette articulée, posée au début et à la fin du mouvement ; les coudes et genoux sont calculés.
   Aucune image : tout est dessiné en SVG, le muscle principal prend sa couleur. */
window.FonteIllus = (function () {
  'use strict';
  const UA = 13, FA = 12, TH = 18, SH = 18, rad = a => a * Math.PI / 180, r1 = x => Math.round(x * 10) / 10;
  /* Repère 100 × 100, sol à y = 90, vue de profil tournée vers la droite (v: 'f' = de face, x mesuré depuis le milieu).
     h hanche · t angle du buste (90 = debout) · tl longueur du buste · hd main · ha main en arc [cx, cy, rayon, angle]
     hr main par rapport à l'épaule · f pied · fa pied en arc · f2 autre pied · e / k sens du coude / du genou
     to: valeurs d'arrivée · p : matériel */
  const stand = { h: [50, 53.6], t: 90, f: [50, 89] }, lie = { h: [60, 61], t: 180, f: [77, 89] }, incl = { h: [58, 67], t: 138, f: [77, 89] };
  const sit = { h: [42, 69], t: 90, f: [60, 88] }, bent = { h: [38, 56], t: 25, f: [48, 89] }, fst = { v: 'f', h: [0, 53.6], f: [6, 89] }, fsit = { v: 'f', h: [0, 68], f: [11, 89], th: 9 };
  const BENCH = ['pad', 22, 67, 70, 67], BL = [['leg', 28, 69, 28, 90], ['leg', 64, 69, 64, 90]], INC = [['pad', 30, 49, 52, 73], ['pad', 53, 74, 70, 74], ['leg', 56, 76, 56, 90]];
  const SEAT = [['pad', 34, 75, 54, 75], ['leg', 44, 77, 44, 90]], BACK = [['pad', 35, 42, 35, 70]], DEC = [['pad', 22, 77, 68, 63], ['leg', 30, 77, 30, 90], ['leg', 62, 67, 62, 90]];
  const col = x => ['leg', x, -2, x, 90], x = (...o) => Object.assign({}, ...o);
  const E = {
    'dc-barre': x(lie, { hd: [37, 50], to: { hd: [35, 37] }, bar: 1, p: [BENCH, ...BL] }),
    'dc-halteres': x(lie, { hd: [39, 52], to: { hd: [35, 37] }, db: 1, p: [BENCH, ...BL] }),
    'di-barre': x(incl, { hd: [45, 41], to: { hd: [43, 26] }, bar: 1, p: INC }),
    'di-halteres': x(incl, { hd: [47, 43], to: { hd: [43, 26] }, db: 1, p: INC }),
    'dd-barre': x(lie, { h: [60, 58], t: 197, hd: [38, 55], to: { hd: [36, 42] }, bar: 1, p: DEC }),
    'ecarte-halteres': x(fst, { hd: [29, 32], to: { hd: [4, 22] }, db: 1, p: [['pad', 50, 34, 50, 58]] }),
    'ecarte-poulie': x(fst, { hd: [28, 24], to: { hd: [3, 48] }, cable: [42, 6], p: [['leg', 7, 0, 7, 90], ['leg', 93, 0, 93, 90]] }),
    'pec-deck': x(fsit, { hd: [25, 32], to: { hd: [4, 33] }, grip: 1, p: [['pad', 50, 36, 50, 74], ['pad', 38, 74, 62, 74], ['leg', 50, 76, 50, 90]] }),
    'dc-machine': x(sit, { hd: [52, 49], to: { hd: [66, 46] }, grip: 1, p: [...SEAT, ...BACK, col(84), ['link', 84, 46]] }),
    'dc-smith': x(lie, { hd: [37, 50], to: { hd: [37, 37] }, bar: 1, p: [['leg', 37, 0, 37, 90], BENCH, ...BL] }),
    'pompes': { h: [51, 81], t: 172, f: [86, 88], hd: [27, 88], e: -1, to: { h: [53, 74], t: 157 } },
    'dips': { h: [44, 65], t: 70, f: [30, 80], hd: [52, 52], to: { h: [50, 53], t: 86, f: [38, 81] }, p: [['bar', 40, 53, 66, 53], ['leg', 64, 53, 64, 90]] },
    'tractions': x(fst, { h: [0, 61], f: [5, 95], hd: [17, 13], to: { h: [0, 47], f: [5, 80] }, p: [['bar', 20, 12, 80, 12]] }),
    'tirage-vertical': x(fsit, { hd: [17, 21], to: { hd: [15, 40] }, fbar: 1, cable: [0, -4], p: [['pad', 38, 74, 62, 74], ['leg', 50, 76, 50, 90]] }),
    'tirage-horizontal': { h: [34, 70], t: 90, f: [66, 78], hd: [57, 50], to: { hd: [43, 56] }, grip: 1, cable: [92, 54], p: [['pad', 22, 76, 50, 76], ['leg', 36, 78, 36, 90], ['pad', 71, 66, 71, 84], col(92)] },
    'rowing-barre': x(bent, { hd: [61, 69], to: { hd: [51, 56] }, bar: 1 }),
    'rowing-haltere': x(bent, { t: 12, hd: [63, 74], to: { hd: [54, 58] }, h2: [70, 70], db: 1, p: [['pad', 60, 74, 92, 74], ['leg', 86, 76, 86, 90]] }),
    'rowing-t': x(bent, { t: 32, hd: [58, 66], to: { hd: [50, 55] }, bar: 1, p: [['link', 6, 88]] }),
    'rowing-machine': x(sit, { hd: [66, 46], to: { hd: [50, 52] }, grip: 1, p: [...SEAT, ['pad', 51, 44, 51, 62], col(86), ['link', 86, 48]] }),
    'sdt': { h: [36, 66], t: 42, f: [48, 89], hd: [55, 73], to: { h: [48, 53.6], t: 90, hd: [51, 54] }, bar: 1 },
    'pull-over': { h: [42, 56], t: 72, f: [44, 89], hd: [70, 18], to: { hd: [56, 55] }, grip: 1, cable: [90, 2], p: [col(90)] },
    'shrugs': x(stand, { hd: [51, 54], to: { tl: 30, hd: [51, 50] }, db: 1 }),
    'lombaires': { h: [48, 58], t: -48, f: [24, 84], hr: [6, 6], to: { t: 48 }, p: [['pad', 40, 70, 56, 58], ['leg', 50, 66, 62, 90], ['pad', 18, 80, 24, 88]] },
    'dev-militaire': x(stand, { hd: [57, 27], to: { hd: [51, 5] }, bar: 1 }),
    'dev-halteres': x(sit, { hd: [51, 40], to: { hd: [43, 19] }, db: 1, p: [...SEAT, ...BACK] }),
    'dev-machine': x(sit, { hd: [51, 40], to: { hd: [44, 19] }, grip: 1, p: [...SEAT, ...BACK, col(84), ['link', 84, 30]] }),
    'arnold': x(sit, { hd: [53, 46], to: { hd: [43, 19] }, db: 1, p: [...SEAT, ...BACK] }),
    'elev-lat': x(fst, { ha: [8, 30, 24.5, -82], to: { ha: [8, 30, 24.5, 4] }, db: 1 }),
    'elev-lat-poulie': x(fst, { ha: [8, 30, 24.5, -82], to: { ha: [8, 30, 24.5, 4] }, grip: 1, cable: [-2, 88] }),
    'elev-front': x(stand, { ha: [50, 30, 24.5, -84], to: { ha: [50, 30, 24.5, 3] }, db: 1 }),
    'oiseau': x(fst, { tl: 15, hb: 2, ha: [8, 39.6, 24, -84], to: { ha: [8, 39.6, 24, 8] }, db: 1 }),
    'face-pull': x(stand, { hd: [73, 22], to: { hd: [57, 21] }, grip: 1, cable: [92, 20], p: [col(92)] }),
    'rowing-menton': x(fst, { hd: [5, 54], to: { hd: [5, 34] }, fbar: 1, e: -1 }),
    'curl-barre': x(stand, { ha: [50, 42, 12, -80], to: { ha: [51, 42, 12, 62] }, bar: 1 }),
    'curl-ez': x(stand, { ha: [50, 42, 12, -80], to: { ha: [51, 42, 12, 62] }, bar: .75 }),
    'curl-halteres': x(stand, { ha: [50, 42, 12, -80], to: { ha: [51, 42, 12, 62] }, db: 1 }),
    'curl-marteau': x(stand, { ha: [50, 42, 12, -80], to: { ha: [51, 42, 12, 62] }, db: 2 }),
    'curl-incline': x(incl, { t: 122, ha: [45, 58, 12, -88], to: { ha: [46, 58, 12, 60] }, db: 1, p: [['pad', 37, 45, 50, 72], ['pad', 52, 74, 70, 74], ['leg', 56, 76, 56, 90]] }),
    'curl-pupitre': x(sit, { ha: [53, 50, 12, -18], to: { ha: [52, 50, 12, 95] }, bar: .75, p: [...SEAT, ['pad', 48, 50, 64, 62], ['leg', 62, 62, 62, 90]] }),
    'curl-poulie': x(stand, { h: [42, 53.6], f: [42, 89], ha: [42, 42, 12, -70], to: { ha: [43, 42, 12, 62] }, grip: 1, cable: [84, 86], p: [col(84)] }),
    'barre-front': x(lie, { ha: [33, 48, 12, 172], to: { ha: [34, 48, 12, 88] }, bar: .75, p: [BENCH, ...BL] }),
    'ext-poulie': x(stand, { h: [44, 53.6], f: [44, 89], t: 86, ha: [48, 42, 12, 42], to: { ha: [47, 42, 12, -82] }, rope: 1, cable: [66, -4], p: [['leg', 66, -4, 84, -4], col(84)] }),
    'ext-poulie-barre': x(stand, { h: [44, 53.6], f: [44, 89], t: 86, ha: [48, 42, 12, 42], to: { ha: [47, 42, 12, -82] }, grip: 1, cable: [66, -4], p: [['leg', 66, -4, 84, -4], col(84)] }),
    'ext-nuque': x(sit, { ha: [44, 30, 12, 208], e: 1, to: { ha: [43, 30, 12, 92] }, db: 1, p: SEAT }),
    'dc-serre': x(lie, { hd: [41, 52], to: { hd: [35, 37] }, bar: 1, p: [BENCH, ...BL] }),
    'dips-machine': x(sit, { hd: [51, 50], to: { hd: [48, 66] }, grip: 1, p: [...SEAT, ...BACK, col(84), ['link', 84, 58]] }),
    'kickback': x(bent, { t: 18, ha: [50, 45, 12, -88], to: { ha: [50, 45, 12, 186] }, db: 1 }),
    'dips-banc': { h: [46, 75], t: 86, f: [80, 88], hd: [38, 59], to: { h: [45, 60], t: 90 }, p: [['pad', 16, 63, 40, 63], ['leg', 22, 65, 22, 90], ['leg', 36, 65, 36, 90]] },
    'squat': x(stand, { h: [36, 71], t: 62, hr: [3, 3], to: { h: [50, 53.6], t: 88 }, shbar: [-3, -1] }),
    'squat-smith': x(stand, { h: [40, 72], t: 78, f: [56, 89], hr: [3, 3], to: { h: [47, 56], t: 90 }, shbar: [-1, -1], p: [['leg', 45, 0, 45, 90]] }),
    'front-squat': x(stand, { h: [37, 72], t: 72, hr: [7, 0], to: { h: [50, 53.6], t: 90 }, shbar: [7, -1] }),
    'hack-squat': { h: [34, 73], t: 112, f: [58, 84], hr: [5, 2], to: { h: [43, 53], t: 112 }, sled: 1, p: [['leg', 14, 34, 40, 90], ['pad', 50, 90, 70, 82]] },
    'presse': { h: [34, 74], t: 140, f: [50, 56], hd: [34, 72], to: { f: [61, 51] }, press: 1, p: [['pad', 12, 60, 32, 80], ['pad', 33, 80, 44, 78], ['leg', 30, 82, 30, 90], ['leg', 44, 80, 92, 36]] },
    'fentes': x(stand, { h: [48, 69], f: [64, 89], f2: [28, 86], hr: [1, 24], to: { h: [48, 58] }, db: 1 }),
    'fentes-bulgares': x(stand, { h: [48, 70], t: 80, f: [60, 89], f2: [22, 68], hr: [1, 24], to: { h: [48, 58], t: 86 }, db: 1, p: [['pad', 10, 72, 28, 72], ['leg', 18, 74, 18, 90]] }),
    'leg-ext': x(sit, { t: 100, fa: [60, 69, 18, -98], hd: [44, 71], to: { fa: [60, 69, 18, -4] }, roll: [2, -5], p: [...SEAT, ['pad', 30, 44, 34, 70]] }),
    'leg-curl': { h: [46, 60], t: 180, fa: [64, 61, 18, -4], hd: [24, 74], to: { fa: [64, 61, 18, 105] }, k: 1, roll: [-3, -5], p: [['pad', 14, 66, 62, 66], ['leg', 24, 68, 24, 90], ['leg', 56, 68, 56, 90]] },
    'leg-curl-assis': x(sit, { t: 100, fa: [60, 69, 18, -6], hd: [44, 71], to: { fa: [60, 69, 18, -108] }, roll: [-1, 5], p: [...SEAT, ['pad', 30, 44, 34, 70]] }),
    'sdt-roumain': { h: [36, 57], t: 14, f: [48, 89], hd: [59, 74], to: { h: [48, 53.6], t: 90, hd: [51, 54] }, bar: 1 },
    'goblet': x(stand, { h: [38, 73], t: 74, hr: [9, 7], to: { h: [50, 53.6], t: 90 }, db: 1 }),
    'adducteurs': x(fsit, { f: [26, 82], hd: [10, 62], th: 11, to: { f: [7, 89] }, knee: 1, p: [['pad', 50, 38, 50, 74], ['pad', 38, 74, 62, 74]] }),
    'hip-thrust': { h: [46, 77], t: 141, f: [72, 89], hr: [18, 12], to: { h: [52, 60], t: 178, hr: [23, -2] }, hipbar: 1, p: [['pad', 12, 66, 30, 66], ['leg', 16, 68, 16, 90], ['leg', 26, 68, 26, 90]] },
    'abducteurs': x(fsit, { f: [7, 89], hd: [10, 62], th: 11, to: { f: [26, 82] }, knee: 1, p: [['pad', 50, 38, 50, 74], ['pad', 38, 74, 62, 74]] }),
    'kickback-fessier': { h: [48, 55], t: 66, f: [48, 89], f2: [50, 86], hd: [78, 42], to: { f2: [18, 70] }, k2: -1, cable2: [84, 86], p: [col(84), ['bar', 78, 42, 84, 42]] },
    'mollets-debout': x(stand, { h: [50, 57], hr: [5, -2], f: [48, 89], toe: [56, 90], to: { h: [50, 50], f: [49, 82] }, shpad: 1, p: [col(80)] }),
    'mollets-assis': x(sit, { hd: [56, 64], f: [58, 89], toe: [66, 90], to: { f: [59, 83] }, kneepad: 1, p: SEAT }),
    'mollets-presse': { h: [34, 74], t: 140, f: [60, 50], hd: [34, 72], toe: [57, 43], to: { f: [63, 54], toe: [62, 45] }, press: 1, p: [['pad', 12, 60, 32, 80], ['pad', 33, 80, 44, 78], ['leg', 30, 82, 30, 90], ['leg', 44, 80, 92, 36]] },
    'crunch': { h: [54, 85], t: 180, f: [80, 88], hr: [-3, -7], to: { t: 146, hr: [2, -9] } },
    'crunch-poulie': { h: [38, 70], t: 78, f: [20, 87], hr: [7, -6], to: { t: 14, hr: [8, 6] }, rope: 1, cable: [76, -4], p: [['leg', 76, -4, 90, -4], col(90)] },
    'releve-jambes': { h: [50, 58], t: 90, f: [50, 94], hd: [51, 9], to: { f: [84, 56] }, p: [['bar', 38, 8, 64, 8]] },
    'crunch-machine': x(sit, { t: 98, hr: [8, -2], to: { t: 52 }, grip: 1, p: [...SEAT, ['pad', 32, 46, 34, 70]] }),
    'roue': { h: [36, 68], t: 30, f: [20, 87], hd: [66, 78], to: { h: [44, 76], t: 8, hd: [88, 84] }, wheel: 1 },
    'crunch-oblique': { h: [54, 85], t: 180, f: [80, 88], hr: [-3, -7], h2: [40, 74], to: { t: 146, hr: [2, -9], h2: [64, 66] } },
    'crunch-velo': { h: [50, 85], t: 172, f: [84, 74], f2: [66, 66], k2: -1, hr: [-3, -7], to: { t: 146, hr: [2, -9], f: [66, 66], f2: [84, 74] } },
    'genoux-obliques': { h: [50, 58], t: 90, f: [50, 94], hd: [51, 9], to: { t: 100, f: [66, 70] }, p: [['bar', 38, 8, 64, 8]] },
    'inclinaison-laterale': x(fst, { hd: [14, 50], lean: -4, to: { lean: 26 }, db: 1 }),
    'bucheron-poulie': x(stand, { hd: [68, 14], to: { t: 72, hd: [66, 62] }, rope: 1, cable: [84, -4], p: [col(88)] }),
    'rotation-machine': x(fsit, { hd: [13, 44], tw: 1, to: { tw: .3, hd: [5, 44] }, grip: 1, p: [['pad', 38, 74, 62, 74], ['leg', 50, 76, 50, 90]] }),
    'crunch-ballon': { h: [54, 63], t: 186, f: [76, 89], hr: [-3, -7], to: { t: 146, hr: [2, -9] }, p: [['ball', 44, 78, 11.5]] },
    'crunch-oblique-ballon': { h: [54, 63], t: 186, f: [76, 89], hr: [-3, -7], h2: [40, 50], to: { t: 146, hr: [2, -9], h2: [64, 46] }, p: [['ball', 44, 78, 11.5]] },
    'rentres-ballon': { h: [52, 65], t: 176, f: [86, 68], hd: [27, 88], e: -1, roller: 10, to: { h: [50, 57], t: 196, f: [64, 68] } },
    'russian-twist': { h: [44, 83], t: 122, f: [76, 80], hd: [50, 60], to: { hd: [44, 76] }, db: 1 },
  };

  const mix = (a, b, u) => Array.isArray(a) ? a.map((v, i) => v + (b[i] - v) * u) : typeof a === 'number' ? a + (b - a) * u : a;
  // articulation intermédiaire entre deux points, pour deux segments de longueur a et b
  function joint(p, q, a, b, s) {
    let dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy) || .01; const M = a + b - .05;
    if (L > M) { q = [p[0] + dx * M / L, p[1] + dy * M / L]; dx = q[0] - p[0]; dy = q[1] - p[1]; L = M; }
    const d = (a * a - b * b + L * L) / (2 * L), h = Math.sqrt(Math.max(0, a * a - d * d));
    return [[p[0] + dx * d / L - dy / L * h * s, p[1] + dy * d / L + dx / L * h * s], q];
  }
  const arc = a => [a[0] + a[2] * Math.cos(rad(a[3])), a[1] - a[2] * Math.sin(rad(a[3]))];
  /** Position de toutes les articulations à l'instant u (0 → 1). */
  function pose(d, u) {
    const o = Object.assign({}, d); Object.keys(d.to || {}).forEach(k => { o[k] = mix(d[k] == null ? 26 : d[k], d.to[k], u); });
    const front = d.v === 'f', tl = o.tl || 26, a = rad(o.t || 90), h = o.h;
    const s = [h[0] + (front ? 0 : tl * Math.cos(a)), h[1] - (front ? tl : tl * Math.sin(a))];
    const J = { h, s, a, front, head: [s[0] + (d.hb || 9.5) * (front ? 0 : Math.cos(a)), s[1] - (d.hb || 9.5) * (front ? 1 : Math.sin(a))] };
    const S = front ? [8 * (o.tw == null ? 1 : o.tw), s[1] + 1] : s, H = front ? [4.5, h[1]] : h;
    const hand = o.ha ? arc(o.ha) : o.hr ? [S[0] + o.hr[0], S[1] + o.hr[1]] : o.hd;
    [J.el, J.hd] = joint(S, hand, UA, FA, (front ? -1 : 1) * (d.e || 1));
    [J.kn, J.ft] = joint(H, o.fa ? arc(o.fa) : o.f, d.th || TH, SH, -(d.k || 1));
    if (o.f2) [J.kn2, J.ft2] = joint(H, o.f2, TH, SH, d.k2 || -1);
    if (o.h2) [J.el2, J.hd2] = joint(S, o.h2, UA, FA, 1);
    J.lean = rad(o.lean || 0); J.tw = o.tw == null ? 1 : o.tw; J.S = S; J.H = H; J.toe = o.toe || (o.fa ? null : [J.ft[0] + 6, J.ft[1] + .8]);
    if (o.fa) { const g = Math.atan2(J.ft[1] - J.kn[1], J.ft[0] - J.kn[0]) - Math.PI / 2; J.toe = [J.ft[0] + 6 * Math.cos(g), J.ft[1] + 6 * Math.sin(g)]; }
    if (d.press && !o.toe) J.toe = [J.ft[0] - 3.5, J.ft[1] - 5.5];
    return J;
  }

  const P = (...pts) => 'M' + pts.map(p => `${r1(p[0])} ${r1(p[1])}`).join('L');
  const dot = (p, r) => `M${r1(p[0] - r)} ${r1(p[1])}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
  const off = (p, q, k) => { const dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy) || 1; return [-dy / L * k, dx / L * k]; };
  const along = (p, q, a, b, o) => P([p[0] + (q[0] - p[0]) * a + o[0], p[1] + (q[1] - p[1]) * a + o[1]], [p[0] + (q[0] - p[0]) * b + o[0], p[1] + (q[1] - p[1]) * b + o[1]]);
  /** Calques mobiles : [classe, tracé(J)] ; en vue de face, les membres sont doublés par symétrie. */
  function layers(d, muscle) {
    const L = [], f = d.v === 'f', add = (c, fn) => L.push([c, fn]);
    const both = fn => f ? J => fn(J, p => [50 + p[0], p[1]]) + fn(J, p => [50 - p[0], p[1]]) : J => fn(J, p => p);
    const mid = p => f ? [50 + p[0], p[1]] : p;
    // haut du corps penché sur le côté, de face : rotation autour du bassin
    const tilt = (J, p) => { if (!d.lean) return p; const c = Math.cos(J.lean), s = Math.sin(J.lean), X = p[0] - 50, Y = p[1] - J.h[1]; return [50 + X * c - Y * s, J.h[1] + X * s + Y * c]; };
    const arms = fn => f ? J => fn(J, p => tilt(J, [50 + p[0], p[1]])) + fn(J, p => tilt(J, [50 - p[0], p[1]])) : J => fn(J, p => p);
    if (d.roller) add('il-ball', J => dot([J.ft[0], J.ft[1] + d.roller + 1], d.roller));
    if (d.cable) add('il-c', both((J, m) => P(m(f ? d.cable : d.cable), m(J.hd))));
    if (d.cable2) add('il-c', J => P(d.cable2, J.ft2));
    (d.p || []).filter(q => q[0] === 'link').forEach(q => add('il-k', J => P([q[1], q[2]], J.hd)));
    if (d.shbar) add('il-w', J => dot([J.s[0] + d.shbar[0], J.s[1] + d.shbar[1]], 9.5));
    if (d.h2) add('il-b', J => P(J.S, J.el2, J.hd2));
    if (d.f2) add(d.cable2 ? 'il-l' : 'il-b', J => P(J.H, J.kn2, J.ft2, [J.ft2[0] + 5, J.ft2[1] + (d.cable2 ? 3 : 2)]));
    if (d.sled) add('il-p', J => { const o = [-5 * Math.sin(J.a), -5 * Math.cos(J.a)]; return P([J.h[0] + o[0], J.h[1] + o[1]], [J.s[0] + o[0], J.s[1] + o[1]]); });
    add('il-l', both((J, m) => P(m(J.H), m(J.kn), m(J.ft), f ? [m(J.ft)[0] + (m([1, 0])[0] > 50 ? 4 : -4), J.ft[1] + 1] : J.toe)));
    add('il-t', f ? J => P(tilt(J, [50 - 7 * J.tw, J.s[1] + 2]), tilt(J, [50 + 7 * J.tw, J.s[1] + 2]), [54, J.h[1]], [46, J.h[1]]) + 'Z' : J => P(J.h, J.s));
    add('il-h', J => dot(tilt(J, mid(J.head)), 5.6));
    // muscle principal
    const seg = { biceps: ['S', 'el', -2], triceps: ['S', 'el', 2] }[muscle], leg = d.cable2 ? 'kn2' : 'kn';
    const hot = seg ? both((J, m) => along(m(J.S), m(J.el), .15, .85, off(m(J.S), m(J.el), f ? 0 : seg[2])))
      : muscle === 'jambes' ? both((J, m) => along(m(J.H), m(J.kn), .12, .88, [0, 0]))
      : muscle === 'mollets' ? both((J, m) => along(m(J.kn), m(J.ft), .12, .6, off(m(J.kn), m(J.ft), f ? 0 : 1.6)))
      : muscle === 'fessiers' ? both((J, m) => { const o = f ? [0, 0] : off(J.h, J[leg], 2.4), p = m(J.H); return dot([p[0] + o[0], p[1] + o[1]], 3.4); })
      : muscle === 'epaules' ? both((J, m) => dot(m(J.S), 3.6))
      : f ? J => { const top = J.s[1], H = J.h[1] - top; return muscle === 'pecs' ? P([46.5, top + 6], [49, top + 6.5]) + P([51, top + 6.5], [53.5, top + 6]) : muscle === 'dos' ? P([45.5, top + 6], [48, top + H * .6]) + P([54.5, top + 6], [52, top + H * .6]) : P(tilt(J, [50, top + H * .45]), tilt(J, [50, top + H * .9])); }
      : J => { const o = off(J.h, J.s, muscle === 'dos' ? -2.2 : 2.2), [a, b] = { pecs: [.62, .9], dos: [.3, .92], abdos: [.15, .55] }[muscle] || [.3, .7]; return along(J.h, J.s, a, b, o); };
    if (d.v !== 'f' || !seg) add('il-m', hot);
    add('il-a', arms((J, m) => P(m(J.S), m(J.el), m(J.hd))));
    if (seg || muscle === 'epaules') add('il-m', hot);
    // matériel tenu
    if (d.bar) { add('il-w', J => dot(J.hd, 9.5 * d.bar)); add('il-g', J => dot(J.hd, 1.8)); }
    if (d.shbar) add('il-g', J => dot([J.s[0] + d.shbar[0], J.s[1] + d.shbar[1]], 1.8));
    if (d.hipbar) { add('il-w', J => dot([J.h[0], J.h[1] - 5], 9.5)); add('il-g', J => dot([J.h[0], J.h[1] - 5], 1.8)); }
    if (d.db) add('il-d', arms((J, m) => { const p = m(J.hd); return d.db === 2 ? P([p[0], p[1] - 4], [p[0], p[1] + 4]) : P([p[0] - 4, p[1]], [p[0] + 4, p[1]]); }));
    if (d.fbar) add('il-g2', J => P([50 - J.hd[0] - 7, J.hd[1]], [50 + J.hd[0] + 7, J.hd[1]]));
    if (d.grip) add('il-g2', both((J, m) => { const p = m(J.hd); return P([p[0], p[1] - 3.5], [p[0], p[1] + 3.5]); }));
    if (d.rope) add('il-g2', J => P(J.hd, [J.hd[0] + 1, J.hd[1] + 4]));
    if (d.wheel) add('il-w', J => dot([J.hd[0], J.hd[1] + 1], 5));
    if (d.roll) add('il-r', J => dot([J.ft[0] + d.roll[0], J.ft[1] + d.roll[1]], 3.4));
    if (d.press) add('il-p', J => { const u = [J.toe[0] - J.ft[0], J.toe[1] - J.ft[1]], n = Math.hypot(...u), v = [u[0] / n, u[1] / n], o = [-v[1] * 3, v[0] * 3]; return P([J.ft[0] - v[0] * 6 + o[0], J.ft[1] - v[1] * 6 + o[1]], [J.ft[0] + v[0] * 14 + o[0], J.ft[1] + v[1] * 14 + o[1]]); });
    if (d.knee) add('il-r', both((J, m) => dot([m(J.kn)[0], J.kn[1]], 3)));
    if (d.kneepad) add('il-p', J => P([J.kn[0] - 8, J.kn[1] - 6], [J.kn[0] + 3, J.kn[1] - 6]));
    if (d.shpad) { add('il-p', J => P([J.s[0] - 5, J.s[1] - 5], [J.s[0] + 7, J.s[1] - 5])); add('il-k', J => P([J.s[0] + 7, J.s[1] - 5], [80, J.s[1] - 5])); }
    return L;
  }
  const has = id => Object.prototype.hasOwnProperty.call(E, id);
  const STEPS = 8;
  // relu à chaque dessin : Safari ne met pas toujours à jour un objet créé au chargement
  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cache = {};
  /** SVG d'un exercice. anim : mouvement en boucle ; sinon, pose la plus parlante. */
  function svg(id, muscle, color, anim) {
    if (!has(id)) return '';
    const go = anim && !still(), key = `${id}|${muscle}|${color}|${go}`; if (cache[key]) return cache[key];
    const d = E[id], one = pose(d, d.ha ? .6 : .12), fr = go ? [...Array(STEPS + 1)].map((_, i) => pose(d, (1 - Math.cos(Math.PI * i / STEPS)) / 2)) : null;
    const fixed = [['il-f', 'M4 91.5H96']].concat((d.p || []).filter(q => q[0] !== 'link').map(q => q[0] === 'ball' ? ['il-ball', dot([q[1], q[2]], q[3])] : [{ pad: 'il-p', leg: 'il-k', bar: 'il-g2' }[q[0]], `M${q[1]} ${q[2]}L${q[3]} ${q[4]}`]));
    const mv = layers(d, muscle).map(([c, fn]) => {
      const p = `<path class="${c}" d="${fn(one)}"`; if (!go) return p + '/>';
      const v = fr.map(fn), loop = v.concat([v[STEPS]], v.slice(0, STEPS).reverse(), [v[0]]);
      return `${p}><animate attributeName="d" dur="2.8s" repeatCount="indefinite" values="${loop.join(';')}"/></path>`;
    }).join('');
    return cache[key] = `<svg class="il" viewBox="0 -6 100 100" style="--m:${color}" aria-hidden="true">${fixed.map(([c, p]) => `<path class="${c}" d="${p}"/>`).join('')}${mv}</svg>`;
  }
  return { svg, has, ids: Object.keys(E) };
})();
