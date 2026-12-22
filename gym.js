/* Fonte — Ma salle : photos des machines et découpage d'une vidéo du tour de la salle.
   Tout se passe sur le téléphone. La vidéo est lue image par image puis oubliée. */
window.FonteGym = (function () {
  'use strict';
  const Store = window.FonteStore, V = window.FonteVision;
  const note = (w, e) => { if (window.FonteDiag) window.FonteDiag.add(w, e); };

  /* ---------- Photos (IndexedDB, à part de l'état : trop lourdes pour localStorage) ---------- */
  let photos = {}, queue = Promise.resolve();
  const ready = Store.readKey('gym').then(o => { photos = Store.sanitizePhotos(o); }).catch(e => note('photos de la salle', e));
  function persist() {
    const snap = { ...photos };
    queue = queue.then(() => Store.writeKey('gym', snap)).then(() => true, e => { note('photos de la salle', e); return false; });
    return queue;
  }
  const photo = id => photos[id] || '';
  const setPhoto = (id, url) => { if (url) photos[id] = url; else delete photos[id]; return persist(); };
  const all = () => ({ ...photos });
  const replace = o => { photos = Store.sanitizePhotos(o); return persist(); };

  /* ---------- Découpage : un arrêt devant une machine = des images qui se ressemblent ---------- */
  // Deux images successives : 0,95 ou plus à l'arrêt, 0,90 au plus en marchant (vidéos d'essai).
  const AGAIN = 0.93, MIN_FRAMES = 3;
  const norm = v => { const n = Math.hypot(...v) || 1; return v.map(x => x / n); };
  /** Netteté : écart moyen entre pixels voisins sur une petite image en gris. */
  function sharpness(c) {
    const n = 96, s = document.createElement('canvas'); s.width = s.height = n;
    const g = s.getContext('2d', { willReadFrequently: true }); g.drawImage(c, 0, 0, n, n);
    const p = g.getImageData(0, 0, n, n).data; let sum = 0;
    for (let y = 1; y < n; y++) for (let x = 1; x < n; x++) { const i = (y * n + x) * 4; sum += Math.abs(p[i + 1] - p[i - 3]) + Math.abs(p[i + 1] - p[i + 1 - n * 4]); }
    return sum / (n * n);
  }
  /** Seuil qui sépare le mieux « à l'arrêt » et « en marche » dans cette vidéo (méthode d'Otsu), dans des bornes sûres. */
  function threshold(sims) {
    let best = 0.93, top = -1;
    for (let t = 0.85; t <= 0.951; t += 0.005) {
      const lo = sims.filter(x => x < t), hi = sims.filter(x => x >= t); if (!lo.length || !hi.length) continue;
      const m = l => l.reduce((a, x) => a + x, 0) / l.length, q = lo.length * hi.length * (m(hi) - m(lo)) ** 2;
      if (q > top) { top = q; best = t; }
    }
    return best;
  }
  /** frames : [{ v, q, shot }] → une entrée par arrêt, dans l'ordre de la visite. */
  function split(frames) {
    const sims = frames.slice(1).map((f, i) => V.cos(f.v, frames[i].v)), T = threshold(sims);
    const runs = []; let run = frames.slice(0, 1);
    frames.slice(1).forEach((f, i) => { if (sims[i] >= T) run.push(f); else { runs.push(run); run = [f]; } });
    runs.push(run);
    const out = [];
    runs.filter(r => r.length >= MIN_FRAMES).forEach(r => {
      const c = norm(r.reduce((a, f) => a.map((x, i) => x + f.v[i]), new Array(r[0].v.length).fill(0)));
      const twin = out.find(o => V.cos(o.c, c) > AGAIN), all = twin ? twin.f.concat(r) : r;
      const f = all.slice().sort((a, b) => b.q - a.q).slice(0, 3); // les 3 images les plus nettes
      if (twin) twin.f = f; else out.push({ c, f });
    });
    return out.map(o => ({ shot: o.f[0].shot, vectors: o.f.map(x => x.v) }));
  }

  async function awake() { try { return await navigator.wakeLock.request('screen'); } catch (e) { return null; } }

  /** Vidéo → une entrée par machine repérée. on(texte, 0..1) ; stop() vrai = abandon. */
  async function scanVideo(file, on, stop) {
    const url = URL.createObjectURL(file), v = document.createElement('video'), lock = await awake();
    v.muted = true; v.playsInline = true; v.preload = 'auto'; v.className = 'gym-vid'; v.setAttribute('aria-hidden', 'true');
    document.body.appendChild(v); // Safari ne décode pas une vidéo absente de la page
    const wait = (ev, go) => V.guard(15000, 'vidéo ' + ev, () => new Promise((ok, ko) => {
      v.addEventListener(ev, () => ok(), { once: true }); v.addEventListener('error', () => ko(new Error('vidéo illisible')), { once: true }); go();
    }));
    try {
      on('J\'ouvre la vidéo…', 0);
      await wait('loadeddata', () => { v.src = url; v.load(); });
      if (!isFinite(v.duration) || !v.videoWidth) throw new Error('vidéo illisible');
      // sur iPhone, une première lecture est parfois nécessaire avant de se déplacer dans la vidéo
      try { await Promise.race([v.play(), new Promise(r => setTimeout(r, 1500))]); } catch (e) { } v.pause();
      const step = Math.max(0.5, v.duration / 700), total = Math.max(1, Math.floor(v.duration / step)), frames = [];
      const c = document.createElement('canvas'), k = Math.min(1, 640 / Math.max(v.videoWidth, v.videoHeight));
      c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k);
      const g = c.getContext('2d');
      for (let i = 0; i < total; i++) {
        if (stop()) return null;
        await wait('seeked', () => { v.currentTime = (i + 0.5) * step; });
        g.drawImage(v, 0, 0, c.width, c.height);
        const vec = await V.look(c, t => on(t, 0));
        frames.push({ v: vec, q: sharpness(c), shot: V.shot(c) });
        on(`Je regarde la vidéo… ${Math.round((i + 1) / total * 100)} %`, (i + 1) / total);
      }
      return split(frames);
    } finally { v.removeAttribute('src'); v.load(); v.remove(); URL.revokeObjectURL(url); if (lock) lock.release().catch(() => { }); }
  }
  /** Plusieurs photos → une entrée par photo, les vues d'une même machine regroupées. */
  async function scanPhotos(files, on, stop) {
    const out = [], lock = await awake();
    try {
      for (let i = 0; i < files.length; i++) {
        if (stop()) return null;
        on(`Photo ${i + 1} sur ${files.length}`, i / files.length);
        let c; try { c = await V.fileToCanvas(files[i], 640); } catch (e) { note('photo de la salle', e); continue; }
        const v = await V.look(c, t => on(t, 0)), twin = out.find(o => o.vectors.some(x => V.cos(x, v) > AGAIN));
        if (twin) { if (twin.vectors.length < 3) twin.vectors.push(v); } else out.push({ shot: V.shot(c), vectors: [v] });
      }
      return out;
    } finally { if (lock) lock.release().catch(() => { }); }
  }

  return { ready, photo, setPhoto, all, replace, split, scanVideo, scanPhotos };
})();
