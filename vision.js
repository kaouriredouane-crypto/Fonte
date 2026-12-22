/* Fonte — reconnaissance par photo, 100 % sur l'iPhone.
   - Machine : MobileNet (TensorFlow.js) transforme la photo en empreinte, comparée aux photos
     que l'utilisateur a déjà associées à un exercice (apprentissage au fil de l'eau).
   - Charge : Tesseract.js lit le chiffre cadré au centre de la photo.
   Rien n'est envoyé sur Internet : les modèles sont servis avec l'app et gardés en cache. */
window.FonteVision = (function () {
  'use strict';
  const VKEY = 'fonte.vision';
  const Store = window.FonteStore;
  const note = (w, e) => { if (window.FonteDiag) window.FonteDiag.add(w, e); };
  let samples = [];
  let queue = Promise.resolve();
  // Empreintes dans IndexedDB. localStorage ne sert que de secours (et contenait celles des anciennes versions) :
  // s'il en contient encore, ce sont les plus récentes.
  const ready = (async () => {
    let ls = null, db = null;
    try { ls = JSON.parse(localStorage.getItem(VKEY)); } catch (e) { ls = null; }
    if (!Array.isArray(ls)) try { db = await Store.readKey('vision'); } catch (e) { note('photos apprises', e); }
    samples = Store.sanitizeVision(ls || db || []);
    if (Array.isArray(ls)) await persist();
  })();
  /** Enregistre les empreintes ; renvoie false si rien n'a pu être écrit. */
  function persist() {
    const snap = exportSamples();
    queue = queue.then(async () => {
      try { await Store.writeKey('vision', snap); try { localStorage.removeItem(VKEY); } catch (e) { } return true; } catch (e) { note('photos apprises', e); }
      try { localStorage.setItem(VKEY, JSON.stringify(snap)); return true; } catch (e) { note('photos apprises', e); return false; }
    });
    return queue;
  }

  // TensorFlow.js crée cette variable avec Function(...) si elle manque, ce que la CSP interdit :
  // déclarée ici, la bibliothèque se charge sans avoir à affaiblir la CSP.
  if (!('regeneratorRuntime' in window)) window.regeneratorRuntime = undefined;

  // Aucune étape ne peut attendre sans fin : échec après `ms` sans progrès (beat() relance le délai).
  function guard(ms, what, run) {
    return new Promise((res, rej) => {
      let t; const beat = () => { clearTimeout(t); t = setTimeout(() => rej(new Error('délai dépassé : ' + what)), ms); };
      beat();
      Promise.resolve().then(() => run(beat)).then(res, rej).finally(() => clearTimeout(t));
    });
  }
  const loaded = {};
  // `ready` vérifie que la bibliothèque a bien démarré : un script peut se charger puis planter
  function loadScript(src, ready) {
    if (loaded[src]) return loaded[src];
    let s;
    loaded[src] = guard(45000, src, () => new Promise((res, rej) => {
      s = document.createElement('script'); s.src = src; s.async = true;
      s.onload = () => (ready() ? res() : rej(new Error('démarrage ' + src)));
      s.onerror = () => rej(new Error('load ' + src));
      document.head.appendChild(s);
    })).catch(e => { delete loaded[src]; s.remove(); throw e; });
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

  /** Photo gardée dans la fiche d'une machine. */
  function shot(src) { return squareCrop(src, 320).toDataURL('image/jpeg', 0.7); }

  /* ---------- Machine recognition ---------- */
  let fe = null, fePending = null;
  async function loadModel(backend, onStep) {
    const tf = window.tf;
    if (!(await tf.setBackend(backend))) throw new Error('moteur ' + backend);
    await tf.ready();
    const m = await guard(25000, 'modèle', beat => tf.loadLayersModel('vendor/mobilenet/model.json', {
      onProgress: f => { beat(); onStep && onStep(`Préparation de la reconnaissance… ${Math.round(f * 100)} %`); },
    }));
    const net = tf.model({ inputs: m.inputs, outputs: m.getLayer('global_average_pooling2d_1').output });
    // échauffement, qui vérifie aussi que le moteur graphique calcule juste
    const out = tf.tidy(() => net.predict(tf.ones([1, 224, 224, 3])));
    const d = await guard(20000, 'échauffement', () => out.data()); out.dispose();
    if (!d.every(Number.isFinite) || !d.some(x => x > 0)) throw new Error('calcul ' + backend);
    return net;
  }
  function ensureModel(onStep) {
    if (fe) return Promise.resolve(fe);
    if (!fePending) {
      fePending = (async () => {
        onStep && onStep('Préparation de la reconnaissance…');
        await loadScript('vendor/tf.min.js', () => window.tf && window.tf.setBackend);
        try { fe = await loadModel('webgl', onStep); } catch (e) {
          if (/modèle|fetch|load/i.test(e.message)) throw e; // réseau : changer de moteur n'y ferait rien
          console.warn(e); fe = await loadModel('cpu', onStep);
        }
        return fe;
      })().finally(() => { fePending = null; });
    }
    return fePending;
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
    const arr = await guard(20000, 'analyse', () => v.data()); v.dispose();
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

  const keyOf = s => s.mId || s.exId; // une machine de « Ma salle », sinon un exercice
  /** Machines et exercices déjà appris, du plus ressemblant au moins ressemblant. */
  function match(v) {
    const best = {};
    samples.forEach(s => {
      const score = cos(v, s._v || (s._v = unpack(s.v))), k = keyOf(s);
      if (!best[k] || score > best[k].score) best[k] = { exId: s.exId, mId: s.mId || null, score };
    });
    return Object.values(best).sort((a, b) => b.score - a.score).slice(0, 3);
  }
  /** Types de machine probables, même sans rien avoir appris : [{ name, exIds, p }] ou { skip: 'cardio' | 'libre' }. */
  let W = null;
  function guess(v) {
    const M = window.FONTE_MACHINES; if (!M) return [];
    if (!W) W = Int8Array.from(atob(M.weights), c => c.charCodeAt(0));
    const z = M.kinds.map((_, k) => { let s = 0; for (let i = 0; i < 512; i++) s += W[k * 512 + i] * v[i]; return s * M.scale[k] + M.bias[k]; });
    const mx = Math.max(...z), e = z.map(x => Math.exp(x - mx)), sum = e.reduce((a, b) => a + b, 0);
    return M.kinds.map((k, i) => ({ ...k, p: e[i] / sum })).sort((a, b) => b.p - a.p).slice(0, 4);
  }
  async function look(canvas, onStep) { await ensureModel(onStep); return embed(canvas); }
  async function recognize(canvas, onStep) {
    await ensureModel(onStep);
    onStep && onStep('Je regarde la machine…');
    const v = await embed(canvas);
    return { vector: v, ranked: match(v), guess: guess(v), thumb: thumb(canvas), shot: shot(canvas) };
  }
  function learn(exId, vector, mId) {
    const s0 = { exId, v: pack(vector), t: Date.now() }; if (mId) s0.mId = mId;
    samples.push(s0);
    // garde au plus 8 photos par machine
    const mine = samples.filter(s => keyOf(s) === keyOf(s0));
    if (mine.length > 8) samples.splice(samples.indexOf(mine[0]), 1);
    return persist();
  }
  const countFor = exId => samples.filter(s => s.exId === exId).length;
  const total = () => samples.length;
  function forget(exId) { samples = samples.filter(s => exId ? s.exId !== exId : false); persist(); }
  function forgetMachine(mId) { samples = samples.filter(s => s.mId !== mId); return persist(); }
  function exportSamples() { return samples.map(s => Object.assign({ exId: s.exId, v: s.v, t: s.t }, s.mId ? { mId: s.mId } : {})); }
  function importSamples(list) { if (Array.isArray(list)) { samples = Store.sanitizeVision(list); return persist(); } }

  /* ---------- Weight reading (OCR) ---------- */
  let worker = null, ocrPending = null;
  function ensureOcr(onStep) {
    if (worker) return Promise.resolve(worker);
    if (!ocrPending) {
      ocrPending = (async () => {
        onStep && onStep('Préparation de la lecture des chiffres…');
        await loadScript('vendor/tesseract/tesseract.min.js', () => window.Tesseract);
        const base = new URL('vendor/tesseract/', location.href).href;
        const w = await guard(60000, 'lecture des chiffres', beat => window.Tesseract.createWorker('eng', 1, {
          workerPath: base + 'worker.min.js',
          corePath: base,
          langPath: base + 'lang',
          gzip: true,
          workerBlobURL: false, // le worker est chargé depuis l'app elle-même (compatible CSP)
          logger: beat,
        }));
        await w.setParameters({ tessedit_char_whitelist: '0123456789.,kgKGlbsLBS', tessedit_pageseg_mode: '11' });
        worker = w;
        return w;
      })().finally(() => { ocrPending = null; });
    }
    return ocrPending;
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
      const { data } = await guard(30000, 'lecture', () => w.recognize(prep(canvas, inv)))
        .catch(e => { worker = null; w.terminate(); throw e; });
      all.push(...candidates(data));
    }
    const by = {};
    all.forEach(c => { by[c.value] = by[c.value] ? { ...by[c.value], score: by[c.value].score + c.score, conf: Math.max(by[c.value].conf, c.conf) } : c; });
    return Object.values(by).sort((a, b) => b.score - a.score).slice(0, 4);
  }

  /* ---------- Autotest (page Diagnostic) ---------- */
  async function selfTest(onStep) {
    const c = document.createElement('canvas'); c.width = 900; c.height = 700;
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 900, 700);
    g.fillStyle = '#111'; g.font = 'bold 220px Arial'; g.textAlign = 'center'; g.fillText('72.5', 450, 430);
    const run = async fn => {
      const t = performance.now();
      try { const d = await fn(); return { ok: true, ms: Math.round(performance.now() - t), detail: d }; } catch (e) { note('autotest', e); return { ok: false, ms: Math.round(performance.now() - t), detail: e.message }; }
    };
    const machine = await run(async () => { await recognize(c, onStep); return window.tf.getBackend(); });
    const weight = await run(async () => { const r = await readWeight(c, onStep); if (!r[0] || r[0].value !== 72.5) throw new Error('chiffre mal lu : ' + (r[0] ? r[0].value : 'rien')); return '72,5 lu'; });
    return { machine, weight };
  }

  return { ready, selfTest, fileToCanvas, recognize, look, match, guess, guard, shot, cos, forgetMachine, learn, countFor, total, forget, readWeight, exportSamples, importSamples, thumb };
})();
