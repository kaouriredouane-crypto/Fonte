/* Fonte — image à partager.
   Les fichiers de app/ partagent la même portée et se chargent dans l'ordre d'index.html. */
'use strict';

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
