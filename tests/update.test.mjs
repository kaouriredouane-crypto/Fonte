import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { serve, launch, open, history, BROWSER } from './helpers.mjs';

// Le contexte WebKit de Playwright ne permet pas de piloter les service workers de façon fiable.
const only = { skip: BROWSER !== 'chromium' };
const sha = b => createHash('sha256').update(b).digest('hex').slice(0, 16);
const MARK = Buffer.from('\nwindow.__v2 = true;');

test('mise à jour en bloc : incomplète elle est refusée, complète elle attend l\'accord', only, async () => {
  let mode = 1; // 1 : version actuelle, 2 : nouvelle version dont un fichier est encore ancien, 3 : nouvelle version complète
  const srv = await serve((p, b) => {
    if (mode === 1) return b;
    if (p === 'sw.js') return b.toString().replace(/'data\.js': '([^']+)'/, (_, h) => { sw.old = h; return `'data.js': '${sw.next}'`; }).replace(/const VERSION = '([^']+)'/, `const VERSION = '$1-${mode}'`);
    if (p === 'data.js' && mode === 3) return Buffer.concat([b, MARK]);
    return b;
  });
  const { readFileSync } = await import('node:fs');
  const sw = { next: sha(Buffer.concat([readFileSync(new URL('../data.js', import.meta.url)), MARK])) };
  const browser = await launch();
  const { page, ctx } = await open(browser, srv.url, { state: history(), sw: 'allow', path: '?sw=1' });
  await page.waitForFunction(() => navigator.serviceWorker.controller);

  mode = 2;
  await page.evaluate(() => FonteDiag.check()); await page.waitForTimeout(1500);
  assert.equal(await page.evaluate(() => FonteDiag.updateReady()), false, 'un mélange de versions doit être refusé');
  await page.reload(); await page.waitForSelector('body.ready');
  assert.equal(await page.evaluate(() => window.__v2), undefined);

  mode = 3;
  await page.evaluate(() => FonteDiag.check());
  await page.waitForSelector('[data-a="apply-update"]');
  assert.equal(await page.evaluate(() => window.__v2), undefined, 'rien ne change avant l\'accord');
  await Promise.all([page.waitForEvent('load'), page.click('[data-a="apply-update"]')]);
  await page.waitForSelector('body.ready');
  assert.equal(await page.evaluate(() => window.__v2), true);
  assert.equal(await page.evaluate(() => __fonte.state.workouts.length), 6);
  assert.equal(await page.evaluate(async () => (await caches.keys()).filter(k => k.startsWith('fonte-1')).length), 1, 'l\'ancien cache est supprimé');

  srv.close(); // plus de serveur : l'app doit s'ouvrir quand même
  await page.reload(); await page.waitForSelector('body.ready');
  assert.equal(await page.evaluate(() => __fonte.state.workouts.length), 6);
  await browser.close();
});
