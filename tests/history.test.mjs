import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serve, launch, open } from './helpers.mjs';

let srv, browser;
before(async () => { srv = await serve(); browser = await launch(); });
after(async () => { await browser.close(); srv.close(); });

test('historique long : la suite arrive au défilement, sans trou ni doublon', async () => {
  const N = 200, now = Date.now();
  const workouts = [...Array(N)].map((_, i) => ({ id: `w${i}`, name: 'P', start: now - (i + 1) * 2 * 864e5, end: now - (i + 1) * 2 * 864e5 + 36e5, prs: [], exercises: [{ exId: 'squat', sets: [{ w: 50, r: 5 }] }] }));
  const { page, ctx, errors } = await open(browser, srv.url, { state: { meta: { methodSet: true }, workouts } });
  await page.click('.tab[data-tab="historique"]');
  const count = () => page.locator('#hist-list .hist').count();
  assert.ok(await count() < N / 2, 'tout est chargé d\'un coup');
  assert.match(await page.textContent('.heat-foot'), /200/);
  for (let k = 0; k < 40 && await page.locator('#hist-more').count(); k++) { await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await page.waitForTimeout(60); }
  const ids = await page.locator('#hist-list .hist').evaluateAll(l => l.map(e => e.dataset.id));
  assert.deepEqual(ids, workouts.map(w => w.id));
  const months = await page.locator('#hist-list .month').allTextContents();
  assert.equal(new Set(months).size, months.length, 'un mois apparaît deux fois');
  // un écran redessiné garde ce qui était déjà affiché ; changer d'onglet repart du début
  await page.evaluate(() => render()); assert.equal(await count(), N);
  await page.click('#hist-list [data-id="w199"]'); await page.waitForSelector('.sheet'); await page.keyboard.press('Escape');
  await page.click('.tab[data-tab="bilan"]'); await page.click('.tab[data-tab="historique"]');
  assert.ok(await count() < N / 2);
  assert.deepEqual(errors, []); await ctx.close();
});
