import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { serve, launch, open, history } from './helpers.mjs';

let srv, browser;
before(async () => { srv = await serve(); browser = await launch(); });
after(async () => { await browser.close(); srv.close(); });

test('tous les onglets s\'affichent sans erreur ni requête externe', async () => {
  const { page, ctx, errors } = await open(browser, srv.url, { state: history(12) });
  const ext = []; page.on('request', r => { if (/^http/.test(r.url()) && !r.url().startsWith(srv.url)) ext.push(r.url()); });
  for (const t of ['bilan', 'historique', 'progression', 'exercices', 'seance']) {
    await page.click(`.tab[data-tab="${t}"]`);
    await page.waitForFunction(t => __fonte.state.ui.tab === t && document.querySelector('#view').textContent.trim().length > 40, t);
  }
  assert.deepEqual(errors, []); assert.deepEqual(ext, []);
  await ctx.close();
});

test('une séance se saisit, survit à un rechargement et entre dans l\'historique', async () => {
  const { page, ctx, errors } = await open(browser, srv.url, { state: history() });
  await page.click('.prog [data-a="start-prog"] >> nth=0');
  await page.click('[data-a="sess-view"]');
  await page.fill('.set-row [data-f="w"] >> nth=0', '95,5');
  await page.fill('.set-row [data-f="r"] >> nth=0', '8');
  await page.click('.set-row .check >> nth=0');
  await page.waitForFunction(() => __fonte.state.active.exercises[0].sets[0].done);
  await page.waitForTimeout(500);
  await page.reload(); await page.waitForSelector('body.ready');
  assert.deepEqual(await page.evaluate(() => { const s = __fonte.state.active.exercises[0].sets[0]; return [s.w, s.r, s.done]; }), [95.5, 8, true]);
  await page.click('[data-a="finish"]');
  await page.waitForSelector('[data-a="cf-ok"]', { timeout: 2000 }).then(b => b.click(), () => { });
  await page.waitForFunction(() => !__fonte.state.active && __fonte.state.workouts.length === 7);
  assert.equal(await page.evaluate(() => __fonte.state.workouts.at(-1).exercises[0].sets[0].w), 95.5);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('des données piégées sont nettoyées et n\'exécutent rien', async () => {
  const x = '<img src=x onerror="window.__p=1">', start = Date.now() - 864e5;
  const { page, ctx } = await open(browser, srv.url, { state: {
    workouts: [{ id: 'a">' + x, name: x, start, end: start + 1e6, exercises: [{ exId: 'squat', sets: [{ w: 1, r: 1, done: true }] }] },
      { id: 'ok', name: x, start, end: start + 1e6, exercises: [{ exId: 'squat', sets: [{ w: 100, r: '5' + x, done: true }, { w: 90, r: 5, done: true }] }] }],
    programs: [{ id: 'x', name: x, color: 'red">' + x, items: [{ exId: 'squat', sets: 3 }] }] } });
  for (const t of ['bilan', 'historique', 'progression', 'seance']) { await page.click(`.tab[data-tab="${t}"]`); await page.waitForTimeout(250); }
  assert.equal(await page.evaluate(() => window.__p), undefined);
  assert.equal(await page.evaluate(() => /^#[0-9a-f]{6}$/i.test(__fonte.state.programs[0].color)), true);
  await ctx.close();
});

test('la sauvegarde chiffrée se restaure avec le bon mot de passe seulement', async () => {
  const { page, ctx, errors } = await open(browser, srv.url, { state: history() });
  await page.click('[data-a="settings"]'); await page.click('.sheet [data-a="export"]');
  await page.click('.sheet [data-a="ex-enc"]');
  const pw = page.locator('.sheet input[type="password"]');
  for (let i = 0; i < await pw.count(); i++) await pw.nth(i).fill('mot de passe long 42');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('.sheet').last().locator('.btn-primary').click()]);
  const file = readFileSync(await dl.path());
  assert.ok(!file.toString().includes('dc-barre'), 'le fichier doit être illisible');
  await page.evaluate(() => { __fonte.state.workouts.length = 0; });
  await page.reload(); await page.waitForSelector('body.ready');
  await page.click('[data-a="settings"]');
  await page.setInputFiles('#imp', { name: 's.json', mimeType: 'application/json', buffer: file });
  const unlock = async v => { await page.locator('.sheet').last().locator('input[type="password"]').first().fill(v); await page.locator('.sheet').last().locator('.btn-primary').click(); };
  await unlock('faux'); await page.waitForTimeout(1200);
  assert.equal(await page.locator('[data-a="cf-ok"]').count(), 0);
  await unlock('mot de passe long 42');
  await page.click('[data-a="cf-ok"]');
  await page.waitForFunction(() => __fonte.state.workouts.length === 6);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('le diagnostic affiche la version et garde les erreurs', async () => {
  const { page, ctx } = await open(browser, srv.url, { state: history() });
  await page.evaluate(() => { setTimeout(() => { throw new Error('panne simulée'); }, 0); });
  await page.waitForTimeout(200);
  await page.reload(); await page.waitForSelector('body.ready');
  await page.click('[data-a="settings"]'); await page.click('[data-a="diag"]');
  const txt = await page.textContent('#dg:has(.set-line)');
  const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url)));
  assert.ok(txt.includes(version)); assert.match(txt, /panne simulée/); assert.match(txt, /Séances enregistrées6/);
  await page.click('[data-a="dg-clear"]');
  await page.waitForFunction(() => document.querySelector('#dg').textContent.includes('Aucune erreur'));
  await ctx.close();
});
