import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serve, launch, open, history } from './helpers.mjs';

const VIDEO = new URL('./fixtures/tour.webm', import.meta.url).pathname; // trois décors dessinés, 2,5 s chacun
const IMG = new URL('../icons/icon-512.png', import.meta.url).pathname;
let srv, browser;
before(async () => { srv = await serve(); browser = await launch(); });
after(async () => { await browser.close(); srv.close(); });

const gym = page => page.evaluate(() => __fonte.state.gym);
const openGym = async page => { await page.click('.tab[data-tab="exercices"]'); await page.click('[data-a="gym"]'); await page.waitForSelector('#gy'); };
const MACHINES = [
  { id: 'm-1', name: 'Banc jambes', exIds: ['leg-ext', 'leg-curl'], note: 'siège 4', inc: 5, base: 10 },
  { id: 'm-2', name: 'Poulie', exIds: ['tirage-vertical', 'ext-poulie'] },
];

test('tour en vidéo : trois arrêts, trois machines à confirmer, puis retrouvées', async () => {
  const { page, ctx, errors } = await open(browser, srv.url, { state: history() });
  await openGym(page);
  await page.setInputFiles('[data-gy="video"]', VIDEO);
  await page.waitForSelector('.tr-top', { timeout: 90000 });
  assert.match(await page.textContent('.tr-top'), /1 sur 3/);
  const other = async id => { await page.click('[data-a="tr-other"]'); const s = page.locator('.sheet').last(); await s.locator(`[data-id="${id}"]`).first().click(); await s.locator('[data-a="pk-done"]').click(); };
  await other('leg-ext'); await page.waitForFunction(() => /2 sur 3/.test(document.querySelector('.tr-top').textContent));
  // retour en arrière : la machine est retirée puis remise
  await page.click('[data-a="tr-back"]'); assert.equal((await gym(page)).length, 0);
  await other('leg-ext'); await other('presse');
  await page.click('[data-a="tr-skip"]');
  await page.click('[data-a="tr-all"]');
  const g = await gym(page); assert.deepEqual(g.map(m => m.exIds), [['leg-ext'], ['presse']]);
  assert.equal(await page.evaluate(() => __fonte.state.settings.gymOnly), true);
  await page.waitForTimeout(500); await page.reload(); await page.waitForSelector('body.ready');
  const r = await page.evaluate(async id => {
    const c = await FonteVision.fileToCanvas(await (await fetch(FonteGym.photo(id))).blob()); return (await FonteVision.recognize(c)).ranked[0];
  }, g[1].id);
  assert.equal(r.mId, g[1].id); assert.ok(r.score > 0.8, String(r.score));
  assert.deepEqual(errors.filter(e => !/webgl|backend/i.test(e)), []); await ctx.close();
});

test('machine à plusieurs exercices : réglages partagés, photo, suppression annulable', async () => {
  const { page, ctx, errors } = await open(browser, srv.url, { state: { ...history(), gym: MACHINES, exPrefs: { 'leg-ext': { lo: 10, hi: 15, inc: 1 } }, programs: [{ id: 'p', name: 'P', color: '#FF6A3D', items: [{ exId: 'leg-curl', sets: 2 }] }] } });
  await page.click('.prog [data-a="start-prog"]');
  assert.match(await page.textContent('.ex-pin'), /siège 4/);
  await page.fill('#fo-w input', '40'); await page.click('#fo-w [data-d="1"]');
  assert.equal(await page.inputValue('#fo-w input'), '45'); // pas de 5 kg, celui de la machine
  await page.click('[data-a="fo-plates"]'); await page.click('[data-a="pl-clear"]');
  assert.equal(await page.inputValue('#pl-in'), '10'); // poids à vide de la machine
  await page.fill('#pl-base', '12'); await page.locator('#pl-base').blur(); await page.click('.sheet [data-a="close-sheet"]');
  assert.equal((await gym(page))[0].base, 12);
  await openGym(page); await page.click('[data-a="gy-open"][data-id="m-1"]');
  await page.fill('#mc-note', 'siège 5'); await page.setInputFiles('#mc-ph', IMG); await page.waitForSelector('.mc-pic img');
  await page.click('[data-a="mc-save"]');
  assert.equal((await gym(page))[0].note, 'siège 5');
  assert.deepEqual(await page.evaluate(() => __fonte.state.exPrefs['leg-ext']), { lo: 10, hi: 15 });
  assert.equal(await page.locator('.gy-grid img').count(), 1);
  await page.click('[data-a="gy-open"][data-id="m-1"]'); await page.click('[data-a="mc-del"]');
  assert.equal((await gym(page)).length, 1);
  await page.click('[data-a="toast-undo"]'); assert.equal((await gym(page))[0].id, 'm-1');
  assert.match(await page.evaluate(() => FonteGym.photo('m-1')), /^data:image\/jpeg/);
  assert.deepEqual(errors.filter(e => !/webgl|backend/i.test(e)), []); await ctx.close();
});

test('programme et liste adaptés à la salle, avec annulation', async () => {
  const items = [{ exId: 'hack-squat', sets: 3 }, { exId: 'squat', sets: 3 }];
  const { page, ctx, errors } = await open(browser, srv.url, { state: { ...history(), gym: MACHINES, settings: { gymOnly: true }, programs: [{ id: 'p', name: 'Bas', color: '#FF6A3D', items }] } });
  assert.match(await page.textContent('.prog .miss'), /1 absent/);
  await page.click('.prog .meta'); await page.click('[data-a="adapt-prog"]');
  const opts = await page.locator('[data-a="ad-pick"]').evaluateAll(l => l.map(e => e.dataset.id));
  assert.ok(opts.length > 1 && !opts.includes('presse') && !opts.includes('squat'), opts.join());
  await page.click('[data-a="ad-ok"]');
  const ids = () => page.evaluate(() => __fonte.state.programs[0].items.map(i => i.exId));
  assert.notEqual((await ids())[0], 'hack-squat'); assert.equal((await ids())[1], 'squat');
  await page.click('[data-a="toast-undo"]'); assert.equal((await ids())[0], 'hack-squat');
  // sélecteur filtré, filtre retirable
  await page.click('[data-a="start-empty"]'); await page.click('.wo-actions [data-a="add-ex"]');
  assert.equal(await page.locator('#pk-list [data-id="presse"]').count(), 0);
  await page.click('[data-a="pk-gym"]'); assert.equal(await page.locator('#pk-list [data-id="presse"]').count(), 1);
  assert.deepEqual(errors, []); await ctx.close();
});

test('machine prise : remplacer garde les séries déjà faites', async () => {
  const { page, ctx, errors } = await open(browser, srv.url, { state: { ...history(), programs: [{ id: 'p', name: 'P', color: '#FF6A3D', items: [{ exId: 'dc-barre', sets: 3 }] }] } });
  await page.click('.prog [data-a="start-prog"]'); await page.click('[data-a="fo-ok"]');
  await page.click('.fo-tools [data-a="ex-menu"]'); await page.click('[data-a="em-swap"]');
  await page.click('[data-a="sw"] >> nth=0');
  assert.deepEqual(await page.evaluate(() => __fonte.state.active.exercises.map(e => [e.exId, e.sets.length, e.sets.filter(s => s.done).length])), [['dc-barre', 1, 1], ['di-halteres', 2, 0]]);
  assert.deepEqual(errors, []); await ctx.close();
});

test('fiches et photos piégées : nettoyées à l\'import', async () => {
  const { page, ctx, errors } = await open(browser, srv.url, { state: { gym: [{ id: 'a"b', name: 'x', exIds: ['presse'] }, { id: 'ok', name: '<img src=x onerror=alert(1)>', exIds: ['presse', 'inconnu'], inc: 999, base: 'x' }, { id: 'vide', name: 'v', exIds: [] }] } });
  const g = await gym(page); assert.equal(g.length, 1); assert.deepEqual(Object.keys(g[0]).sort(), ['exIds', 'id', 'name', 't']); assert.deepEqual(g[0].exIds, ['presse']);
  assert.deepEqual(await page.evaluate(() => FonteStore.sanitizePhotos({ ok: 'data:image/jpeg;base64,AAAA', a: 'https://x.y/z.jpg', b: 'data:image/jpeg;base64,AA" onerror="x', c: 'data:image/svg+xml;base64,AAAA' })), { ok: 'data:image/jpeg;base64,AAAA' });
  await openGym(page); assert.equal(await page.locator('.gy-grid img').count(), 0);
  assert.deepEqual(errors, []); await ctx.close();
});

test('sauvegarde : fiches, photos et reconnaissance reviennent ; tout effacer vide tout', async () => {
  const { page, ctx, errors } = await open(browser, srv.url, { state: { ...history(), meta: { methodSet: true, lastExport: Date.now() }, gym: MACHINES } });
  await page.evaluate(async () => { const c = document.createElement('canvas'); c.width = c.height = 64; c.getContext('2d').fillRect(0, 0, 40, 40); await FonteGym.setPhoto('m-1', FonteVision.shot(c)); await FonteVision.learn('leg-ext', Array.from({ length: 512 }, (_, i) => i % 7), 'm-1'); });
  const count = () => page.evaluate(() => [__fonte.state.gym.length, Object.keys(FonteGym.all()).length, FonteVision.total()]);
  await page.evaluate(() => { navigator.canShare = undefined; });
  await page.click('[data-a="settings"]'); await page.click('.sheet [data-a="export"]');
  const dl = page.waitForEvent('download'); await page.locator('.sheet').last().locator('.menu button').first().click();
  const d = await dl; const body = await (await import('node:fs/promises')).readFile(await d.path());
  while (await page.locator('.sheet').count()) { await page.keyboard.press('Escape'); await page.waitForTimeout(500); }
  await page.click('[data-a="settings"]'); await page.click('[data-a="reset"]'); await page.locator('.sheet').last().locator('.btn-danger').click();
  await page.waitForFunction(() => !__fonte.state.gym.length); assert.deepEqual(await count(), [0, 0, 0]);
  await page.locator('.header [data-a="settings"]').click(); await page.setInputFiles('#imp', { name: 's.json', mimeType: 'application/json', buffer: body });
  await page.locator('.sheet').last().getByText('Importer', { exact: true }).click();
  await page.waitForFunction(() => __fonte.state.gym.length === 2); assert.deepEqual(await count(), [2, 1, 1]);
  assert.equal(await page.evaluate(() => FonteVision.exportSamples()[0].mId), 'm-1');
  assert.deepEqual(errors, []); await ctx.close();
});
