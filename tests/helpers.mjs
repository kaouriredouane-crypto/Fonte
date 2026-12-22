import http from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { extname } from 'node:path';
import * as playwright from 'playwright';

export const BROWSER = process.env.BROWSER || 'chromium';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };

/** Sert le dépôt. `tweak(chemin, contenu)` peut modifier un fichier, ou renvoyer null pour le faire échouer. */
export async function serve(tweak = (p, b) => b) {
  const srv = http.createServer(async (q, r) => {
    const path = decodeURIComponent(q.url.split('?')[0]).replace(/^\/$/, '/index.html').slice(1);
    const url = new URL('../' + path, import.meta.url);
    const body = existsSync(url) && !path.includes('..') ? await tweak(path, readFileSync(url)) : null;
    if (body == null) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'content-type': TYPES[extname(path)] || 'application/octet-stream', 'cache-control': 'no-store' });
    r.end(body);
  });
  await new Promise(ok => srv.listen(0, ok));
  return { url: `http://localhost:${srv.address().port}/`, close: () => { srv.closeAllConnections(); srv.close(); } };
}

export const launch = () => playwright[BROWSER].launch();

/** Ouvre l'app dans un iPhone 13 simulé. `state` : données de départ. */
export async function open(browser, url, { state, init, sw = 'block', path = '', motion = 'reduce' } = {}) {
  const ctx = await browser.newContext({ ...playwright.devices['iPhone 13'], defaultBrowserType: undefined, deviceScaleFactor: 1, serviceWorkers: sw, reducedMotion: motion });
  const page = await ctx.newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  if (init) await page.addInitScript(init);
  if (state) await page.addInitScript(s => { if (!sessionStorage.seeded) { sessionStorage.seeded = 1; localStorage.setItem('fonte.v1', JSON.stringify(s)); } }, state);
  await page.goto(url + path);
  await page.waitForSelector('body.ready');
  return { page, ctx, errors };
}

const DAY = 864e5;
export function history(n = 6) {
  const ex = ['dc-barre', 'di-halteres', 'squat', 'tractions'];
  return {
    meta: { createdAt: Date.now() - 100 * DAY, methodSet: true },
    workouts: Array.from({ length: n }, (_, k) => {
      const start = Date.now() - (n - k) * 2 * DAY;
      return { id: 'w' + k, name: k % 2 ? 'Haut' : 'Bas', start, end: start + 36e5, note: '', prs: [], exercises: ex.map((exId, i) => ({ exId, note: '', sets: [0, 1, 2].map(j => ({ w: 40 + i * 5 + k, r: 10 - j, done: true })) })) };
    }),
  };
}
