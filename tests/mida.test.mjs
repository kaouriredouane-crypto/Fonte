import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serve, launch, open } from './helpers.mjs';

let srv, browser;
before(async () => { srv = await serve(); browser = await launch(); });
after(async () => { await browser.close(); srv.close(); });
const key = n => { const d = new Date(); d.setDate(d.getDate() + n); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };

test('fichier Mida : pesées ajoutées, séances gardées, saisies piégées écartées, annulation', async () => {
  const now = Date.now(), workouts = [{ id: 'w1', name: 'P', start: now - 2 * 864e5, end: now - 2 * 864e5 + 36e5, prs: [], exercises: [{ exId: 'squat', sets: [{ w: 50, r: 5 }] }] }];
  const d = new Date(); d.setDate(d.getDate() - 1); d.setHours(12, 0, 0, 0);
  const { page, ctx, errors } = await open(browser, srv.url, { state: { meta: { methodSet: true }, workouts, body: [{ id: 'b1', t: d.getTime(), kg: 81 }] } });
  const mida = { app: 'mida', days: {}, weights: { [key(-1)]: { kg: 70 }, [key(-3)]: { kg: 81.6, waist: 90 }, [key(-4)]: { kg: 82, src: 'f' }, [key(-5)]: { kg: '<img src=x>' }, [key(4)]: { kg: 60 }, '<b>': { kg: 80 } } };
  const load = async () => { await page.locator('.header [data-a="settings"]').click(); await page.setInputFiles('#imp', { name: 'm.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(mida)) }); };
  await load(); await page.click('[data-a="cf-ok"]');
  const got = () => page.evaluate(() => [S.body.map(b => [b.kg, b.waist ?? null]), S.workouts.length]);
  assert.deepEqual(await got(), [[[81.6, 90], [81, null]], 1]);
  await page.click('[data-a="toast-undo"]'); assert.deepEqual(await got(), [[[81, null]], 1]);
  await load(); await page.click('[data-a="cf-ok"]'); await page.waitForTimeout(500); await load(); await page.waitForFunction(() => /Aucune nouvelle/.test(document.body.textContent));
  assert.deepEqual(errors, []); await ctx.close();
});
