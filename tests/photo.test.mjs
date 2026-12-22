import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serve, launch, open } from './helpers.mjs';

const IMG = new URL('../icons/icon-512.png', import.meta.url).pathname;
let srv, browser, blocked = false;
before(async () => { srv = await serve((p, b) => blocked && p.startsWith('vendor/') ? null : b); browser = await launch(); });
after(async () => { await browser.close(); srv.close(); });

const start = async page => { await page.click('[data-a="start-photo"]'); await page.setInputFiles('#ph-m', IMG); };

// La panne du 19 décembre 2026 : la toute première action photo, avant toute lecture de chiffre.
test('première photo de machine : reconnue, apprise, retrouvée après rechargement', async () => {
  const { page, ctx, errors } = await open(browser, srv.url);
  await start(page);
  await page.waitForSelector('[data-a="ph-other"]', { timeout: 60000 });
  assert.deepEqual(errors.filter(e => !/webgl|backend|WebGL/.test(e)), []);
  await page.click('[data-a="ph-other"]');
  await page.locator('.sheet').last().locator('[data-id="leg-ext"]').first().click();
  await page.waitForSelector('[data-a="ph-skip"]');
  assert.equal(await page.evaluate(() => FonteVision.countFor('leg-ext')), 1);
  await page.waitForTimeout(500); await page.reload(); await page.waitForSelector('body.ready');
  assert.equal(await page.evaluate(() => FonteVision.countFor('leg-ext')), 1);
  const best = await page.evaluate(async () => { const c = await FonteVision.fileToCanvas(await (await fetch('icons/icon-512.png')).blob()); return (await FonteVision.recognize(c)).ranked[0]; });
  assert.equal(best.exId, 'leg-ext'); assert.ok(best.score > 0.95, String(best.score));
  await ctx.close();
});

test('autotest : machine et lecture de 72,5', async () => {
  const { page, ctx } = await open(browser, srv.url);
  const r = await page.evaluate(() => FonteVision.selfTest());
  assert.ok(r.machine.ok, r.machine.detail); assert.ok(r.weight.ok, r.weight.detail);
  await ctx.close();
});

test('sans réseau : message clair, puis nouvel essai réussi', async () => {
  const { page, ctx } = await open(browser, srv.url);
  blocked = true;
  await start(page);
  await page.waitForSelector('.ph-q[role="alert"]');
  assert.equal(await page.locator('.spin').count(), 0);
  assert.ok(await page.locator('[data-a="ph-manual"]').isVisible());
  blocked = false;
  await page.setInputFiles('#ph-m', IMG);
  await page.waitForSelector('[data-a="ph-other"]', { timeout: 60000 });
  await ctx.close();
});

test('sans moteur graphique : bascule sur le processeur', async () => {
  const { page, ctx } = await open(browser, srv.url, { init: () => {
    const g = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (t, ...a) { return /webgl/.test(t) ? null : g.call(this, t, ...a); };
    if (window.OffscreenCanvas) OffscreenCanvas.prototype.getContext = () => null;
  } });
  await start(page);
  await page.waitForSelector('[data-a="ph-other"]', { timeout: 60000 });
  assert.equal(await page.evaluate(() => tf.getBackend()), 'cpu');
  await ctx.close();
});

test('les photos apprises par une ancienne version sont reprises', async () => {
  const v = Buffer.alloc(512, 7).toString('base64');
  const { page, ctx } = await open(browser, srv.url, { init: `if(!sessionStorage.v){sessionStorage.v=1;localStorage.setItem('fonte.vision',JSON.stringify([{exId:'squat',v:'${v}',t:1766000000000}]))}` });
  assert.equal(await page.evaluate(() => FonteVision.countFor('squat')), 1);
  assert.equal(await page.evaluate(() => localStorage.getItem('fonte.vision')), null);
  await page.reload(); await page.waitForSelector('body.ready');
  assert.equal(await page.evaluate(() => FonteVision.countFor('squat')), 1);
  await ctx.close();
});
