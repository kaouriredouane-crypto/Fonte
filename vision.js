/* Fonte — reconnaissance par photo, 100 % sur l'iPhone.
   - Machine : MobileNet (TensorFlow.js) transforme la photo en empreinte, comparée aux photos
     que l'utilisateur a déjà associées à un exercice (apprentissage au fil de l'eau).
   - Charge : Tesseract.js lit le chiffre cadré au centre de la photo.
   Rien n'est envoyé sur Internet : les modèles sont servis avec l'app et gardés en cache. */
window.FonteVision = (function () {
  'use strict';
  const VKEY = 'fonte.vision';
  let samples = [];
  try { samples = JSON.parse(localStorage.getItem(VKEY) || '[]'); } catch (e) { samples = []; }
  if (window.FonteStore) samples = window.FonteStore.sanitizeVision(samples);
  const persist = () => { try { localStorage.setItem(VKEY, JSON.stringify(samples)); } catch (e) { samples.shift(); } };

  const loaded = {};
  function loadScript(src) {
    if (loaded[src]) return loaded[src];
    loaded[src] = new Promise((res, rej) => {
      const s = document.createElement('script'); s.src = src; s.async = true;
      s.onload = res; s.onerror = () => { delete loaded[src]; rej(new Error('load ' + src)); };
      document.head.appendChild(s);
    });
    return loaded[src];
  }

  /* ---------- Image helpers ---------- */
  function fileToCanvas(file, max = 1280) {
    return new Promise((res, rej) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement('canvas');
        c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url); res(c);
      };
      img.onerror = e => { URL.revokeObjectURL(url); rej(e); };
      img.src = url;
    });
  }
  function squareCrop(src, size) {
    const s = Math.min(src.width, src.height);
    const c = document.createElement('canvas'); c.width = c.height = size;
    c.getContext('2d').drawImage(src, (src.width - s) / 2, (src.height - s) / 2, s, s, 0, 0, size, size);
    return c;
  }
  function thumb(src) { return squareCrop(src, 96).toDataURL('image/jpeg', 0.6); }

  /* ---------- Machine recognition ---------- */
  let fe = null;
  async function ensureModel(onStep) {
    if (fe) return fe;
    onStep && onStep('Préparation de la reconnaissance…');
    await loadScript('vendor/tf.min.js');
    const tf = window.tf;
    try { await tf.setBackend('webgl'); } catch (e) { await tf.setBackend('cpu'); }
    await tf.ready();
    const m = await tf.loadLayersModel('vendor/mobilenet/model.json');
    fe = tf.model({ inputs: m.inputs, outputs: m.getLayer('global_average_pooling2d_1').output });
    tf.tidy(() => fe.predict(tf.zeros([1, 224, 224, 3]))); // échauffement
    return fe;
  }
  async function embed(canvas) {
    const tf = window.tf;
    const crop = squareCrop(canvas, 224);
    // empreinte moyenne de l'image et de son miroir : plus stable si l'angle change un peu
    const v = tf.tidy(() => {
      const x = tf.browser.fromPixels(crop).toFloat().div(127.5).sub(1).expandDims(0);
      const a = fe.predict(x), b = fe.predict(tf.reverse(x, 2));
      const s = a.add(b).flatten();
      return s.div(s.norm());
    });
    const arr = await v.data(); v.dispose();
    return Array.from(arr);
  }
  // quantification : 512 flottants -> base64 de 512 octets
  function pack(v) {
    let mx = 0; v.forEach(x => { mx = Math.max(mx, Math.abs(x)); });
    const q = new Int8Array(v.length); v.forEach((x, i) => { q[i] = Math.round(x / (mx || 1) * 127); });
    let s = ''; new Uint8Array(q.buffer).forEach(b => { s += String.fromCharCode(b); });
    return btoa(s);
  }
  function unpack(b64) {
    const bin = atob(b64); const u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    const q = new Int8Array(u.buffer); const v = Array.from(q, x => x / 127);
    const n = Math.hypot(...v) || 1; return v.map(x => x / n);
  }
  const cos = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };

  async function recognize(canvas, onStep) {
    await ensureModel(onStep);
    onStep && onStep('Je regarde la machine…');
    const v = await embed(canvas);
    const best = {};
    samples.forEach(s => {
      const sc = cos(v, s._v || (s._v = unpack(s.v)));
      if (!(s.exId in best) || sc > best[s.exId]) best[s.exId] = sc;
    });
    const ranked = Object.entries(best).map(([exId, score]) => ({ exId, score })).sort((a, b) => b.score - a.score).slice(0, 3);
    return { vector: v, ranked, thumb: thumb(canvas) };
  }
  function learn(exId, vector) {
    samples.push({ exId, v: pack(vector), t: Date.now() });
    // garde au plus 8 photos par exercice
    const mine = samples.filter(s => s.exId === exId);
    if (mine.length > 8) samples.splice(samples.indexOf(mine[0]), 1);
    samples.forEach(s => { delete s._v; });
    persist();
  }
  const countFor = exId => samples.filter(s => s.exId === exId).length;
  const total = () => samples.length;
  function forget(exId) { samples = samples.filter(s => exId ? s.exId !== exId : false); persist(); }
  function exportSamples() { return samples.map(s => ({ exId: s.exId, v: s.v, t: s.t })); }
  function importSamples(list) { if (Array.isArray(list)) { samples = window.FonteStore ? window.FonteStore.sanitizeVision(list) : []; persist(); } }

  /* ---------- Weight reading (OCR) ---------- */
  let worker = null;
  async function ensureOcr(onStep) {
    if (worker) return worker;
    onStep && onStep('Préparation de la lecture des chiffres…');
    await loadScript('vendor/tesseract/tesseract.min.js');
    const base = new URL('vendor/tesseract/', location.href).href;
    worker = await window.Tesseract.createWorker('eng', 1, {
      workerPath: base + 'worker.min.js',
      corePath: base,
      langPath: base + 'lang',
      gzip: true,
      workerBlobURL: false, // le worker est chargé depuis l'app elle-même (compatible CSP)
    });
    await worker.setParameters({ tessedit_char_whitelist: '0123456789.,kgKGlbsLBS', tessedit_pageseg_mode: '11' });
    return worker;
  }
  // zone centrale, en niveaux de gris, contraste renforcé, agrandie
  function prep(canvas, invert) {
    const cw = canvas.width * 0.8, ch = canvas.height * 0.6;
    const x0 = (canvas.width - cw) / 2, y0 = (canvas.height - ch) / 2;
    const k = 1200 / cw;
    const c = document.createElement('canvas'); c.width = 1200; c.height = Math.round(ch * k);
    const g = c.getContext('2d'); g.drawImage(canvas, x0, y0, cw, ch, 0, 0, c.width, c.height);
    const d = g.getImageData(0, 0, c.width, c.height); const p = d.data;
    let lo = 255, hi = 0; const L = new Uint8ClampedArray(p.length / 4);
    for (let i = 0, j = 0; i < p.length; i += 4, j++) { const l = 0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2]; L[j] = l; if (l < lo) lo = l; if (l > hi) hi = l; }
    const span = Math.max(1, hi - lo);
    for (let i = 0, j = 0; i < p.length; i += 4, j++) { let l = (L[j] - lo) / span * 255; if (invert) l = 255 - l; p[i] = p[i + 1] = p[i + 2] = l; }
    g.putImageData(d, 0, 0);
    return c;
  }
  function candidates(data) {
    const out = [];
    (data.words || []).forEach(w => {
      const t = w.text.replace(/,/g, '.').replace(/[^0-9.]/g, ' ').trim();
      t.split(/\s+/).forEach(tok => {
        if (!tok || !/\d/.test(tok)) return;
        let n = parseFloat(tok.replace(/^\.+|\.+$/g, ''));
        if (!isFinite(n)) return;
        if (n > 500 && /^\d{3,4}$/.test(tok) && tok.endsWith('5')) n = n / 10; // « 725 » lu pour « 72,5 »
        if (n < 0.5 || n > 500) return;
        const h = w.bbox ? (w.bbox.y1 - w.bbox.y0) : 1;
        out.push({ value: Math.round(n * 2) / 2, score: (Math.max(w.confidence, 5) / 100) * h, conf: w.confidence });
      });
    });
    return out;
  }
  async function readWeight(canvas, onStep) {
    const w = await ensureOcr(onStep);
    onStep && onStep('Je lis la charge…');
    const all = [];
    for (const inv of [false, true]) {
      const { data } = await w.recognize(prep(canvas, inv));
      all.push(...candidates(data));
    }
    const by = {};
    all.forEach(c => { by[c.value] = by[c.value] ? { ...by[c.value], score: by[c.value].score + c.score, conf: Math.max(by[c.value].conf, c.conf) } : c; });
    return Object.values(by).sort((a, b) => b.score - a.score).slice(0, 4);
  }

  return { fileToCanvas, recognize, learn, countFor, total, forget, readWeight, exportSamples, importSamples, thumb };
})();
