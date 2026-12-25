import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serve, launch, open, history } from './helpers.mjs';

let srv, browser;
before(async () => { srv = await serve(); browser = await launch(); });
after(async () => { await browser.close(); srv.close(); });

test('chaque exercice de base a son dessin, sans valeur invalide, animé ou non', async () => {
  const { page, ctx, errors } = await open(browser, srv.url, { motion: 'no-preference' });
  const r = await page.evaluate(() => FONTE_DATA.EXERCISES.map(e => {
    const a = FonteIllus.svg(e.id, e.muscle, '#ff0000', true), b = FonteIllus.svg(e.id, e.muscle, '#ff0000');
    // Safari n'anime un tracé que si toutes ses étapes ont la même structure
    const same = [...a.matchAll(/values="([^"]+)"/g)].every(m => new Set(m[1].split(';').map(d => d.replace(/[-\d.]+/g, '#'))).size === 1);
    return { id: e.id, ok: !!b && a.includes('<animate') && !b.includes('<animate') && !/NaN|undefined|Infinity/.test(a + b) && same };
  }));
  assert.deepEqual(r.filter(x => !x.ok).map(x => x.id), []); assert.ok(r.length >= 82);
  assert.deepEqual(await page.evaluate(() => FonteIllus.ids.filter(i => !FONTE_DATA.EXERCISES.some(e => e.id === i))), []);
  // le navigateur fait vraiment bouger le tracé : la tête descend et remonte
  await page.click('.tab[data-tab="exercices"]'); await page.click('#ex-list [data-id="squat"]'); await page.waitForSelector('.ex-hero svg');
  await page.waitForFunction(() => { const y = document.querySelector('.ex-hero .il-h').getBBox().y; window.y0 = window.y0 ?? y; return Math.abs(y - window.y0) > 5; });
  assert.deepEqual(errors, []); await ctx.close();
});

test('animations réduites : dessin fixe', async () => {
  const { page, ctx } = await open(browser, srv.url);
  assert.equal(await page.evaluate(() => FonteIllus.svg('squat', 'jambes', '#ff0000', true).includes('<animate')), false);
  await ctx.close();
});

test('obliques et ballon : trouvés par leurs mots courants', async () => {
  const { page, ctx, errors } = await open(browser, srv.url, { state: history() }); await page.click('.tab[data-tab="exercices"]');
  const find = async q => { await page.fill('[data-f="ex-search"]', q); return page.$$eval('#ex-list [data-id]', l => l.map(e => e.dataset.id)); };
  const ob = await find('obliques'); assert.equal(ob.length, 8); assert.ok(ob.includes('russian-twist') && ob.includes('bucheron-poulie')); assert.match(await page.textContent('#ex-list [data-id="crunch-velo"]'), /obliques/);
  for (const q of ['ballon', 'swiss ball', 'boule de gym', 'abdos ballon']) assert.equal((await find(q)).length, 3, q);
  assert.deepEqual(await find('oblique ballon'), ['crunch-oblique-ballon']); assert.ok((await find('dos')).every(i => !/crunch|ballon/.test(i))); assert.ok((await find('developpe couche')).includes('dc-barre')); assert.equal((await find('xqzw')).length, 0);
  await find('ballon'); await page.click('#ex-list [data-id="crunch-ballon"]'); await page.waitForSelector('.ex-hero .il-ball');
  assert.deepEqual(errors, []); await ctx.close();
});

test('exercice perso : initiales à la place du dessin', async () => {
  const { page, ctx, errors } = await open(browser, srv.url, { state: { ...history(), custom: [{ id: 'c-1', name: 'Zercher squat', muscle: 'jambes', equip: 'Barre' }] } });
  await page.click('.tab[data-tab="exercices"]');
  assert.equal(await page.locator('#ex-list [data-id="c-1"] svg.il').count(), 0);
  assert.equal(await page.locator('#ex-list [data-id="squat"] svg.il').count(), 1);
  await page.click('#ex-list [data-id="squat"]'); await page.waitForSelector('.ex-hero svg');
  assert.deepEqual(errors, []); await ctx.close();
});

test('exercice perso : changer le muscle corrige aussi l\'historique, avec annulation', async () => {
  const h = history(); h.workouts.forEach(w => w.exercises.push({ exId: 'c-1', note: '', sets: [{ w: 50, r: 10, done: true }, { w: 50, r: 9, done: true }] }));
  const { page, ctx, errors } = await open(browser, srv.url, { state: { ...h, custom: [{ id: 'c-1', name: 'Tirage maison', muscle: 'pecs', equip: 'Machine' }], programs: [{ id: 'p', name: 'P', color: '#FF6A3D', items: [{ exId: 'c-1', sets: 2 }] }] } });
  const sets = () => page.evaluate(() => { const m = muscleSets(S.workouts); return [m.pecs, m.dos]; }), a = await sets(), best = await page.evaluate(() => bestFor('c-1').max);
  const edit = async () => { await page.click('.tab[data-tab="exercices"]'); await page.click('#ex-list [data-id="c-1"]'); assert.ok((await page.locator('.ex-meta [data-a="ex-edit"]').boundingBox()).height >= 43.5); await page.click('.ex-meta [data-a="ex-edit"]'); await page.waitForSelector('#nx-name'); await page.waitForTimeout(400); };
  await edit(); assert.equal(await page.inputValue('#nx-name'), 'Tirage maison'); assert.equal(await page.getAttribute('[data-a="nx-muscle"].on', 'data-m'), 'pecs'); assert.equal(await page.getAttribute('[data-a="nx-eq"].on', 'data-v'), 'Machine');
  await page.click('[data-a="nx-muscle"][data-m="dos"]'); await page.fill('#nx-name', 'Tirage dos'); await page.click('[data-a="nx-save"]');
  assert.deepEqual(await sets(), [a[0] - 12, a[1] + 12]); assert.equal(await page.evaluate(() => bestFor('c-1').max), best);
  await page.waitForFunction(() => /Dos · Machine/.test(document.querySelector('#sheets, body').textContent));
  await page.click('.toast button'); assert.deepEqual(await sets(), a); assert.equal(await page.evaluate(() => S.custom[0].name), 'Tirage maison'); await page.waitForTimeout(400);
  await edit(); await page.click('[data-a="nx-muscle"][data-m="dos"]'); await page.click('[data-a="nx-save"]'); await page.waitForTimeout(600);
  await page.reload(); await page.waitForSelector('body.ready'); assert.deepEqual(await sets(), [a[0] - 12, a[1] + 12]);
  assert.deepEqual(await page.evaluate(() => [S.custom.length, S.programs[0].items[0].exId, S.workouts.length]), [1, 'c-1', 6]);
  await page.click('.tab[data-tab="exercices"]'); await page.click('#ex-list [data-id="squat"]'); await page.waitForSelector('[data-a="ex-prefs"]'); assert.equal(await page.locator('[data-a="ex-edit"]').count(), 0);
  assert.deepEqual(errors, []); await ctx.close();
});

test('exercice perso : le muscle doit être choisi à la création', async () => {
  const { page, ctx, errors } = await open(browser, srv.url, { state: history() });
  await page.click('.tab[data-tab="exercices"]'); await page.click('[data-a="new-ex"]'); await page.fill('#nx-name', 'Rowing maison');
  assert.equal(await page.locator('[data-a="nx-muscle"].on').count(), 0);
  await page.click('[data-a="nx-save"]'); assert.equal(await page.evaluate(() => S.custom.length), 0);
  await page.click('[data-a="nx-muscle"][data-m="dos"]'); await page.click('[data-a="nx-save"]'); assert.equal(await page.evaluate(() => S.custom[0].muscle), 'dos');
  assert.deepEqual(errors, []); await ctx.close();
});

test('rangs : éteints par défaut, points sans le poids, montée annoncée en fin de séance', async () => {
  const day = 864e5, mon = new Date(); mon.setHours(12, 0, 0, 0); mon.setDate(mon.getDate() - (mon.getDay() + 6) % 7 - 21);
  // deux semaines complètes à 3 jours : 6 × 10 + 2 × 15 = 90 points
  const w = (wk, d, kg) => ({ id: `w${wk}${d}`, name: 'P', start: +mon + (wk * 7 + d) * day, end: +mon + (wk * 7 + d) * day + 36e5, prs: [], exercises: [{ exId: 'squat', sets: [{ w: kg, r: 5 }] }] });
  const make = kg => ({ meta: { methodSet: true }, settings: { weeklyGoal: 3 }, programs: [{ id: 'p', name: 'P', color: '#FF6A3D', items: [{ exId: 'dc-barre', sets: 1 }] }], workouts: [0, 1].flatMap(k => [0, 2, 4].map(d => w(k, d, kg))) });
  for (const kg of [20, 200]) {
    const { page, ctx, errors } = await open(browser, srv.url, { state: make(kg) });
    await page.click('.tab[data-tab="bilan"]'); assert.equal(await page.locator('.rank').count(), 0);
    await page.click('[data-a="settings"]'); await page.click('[data-a="st-bool"][data-k="ranks"][data-v="1"]'); await page.click('.sheet [data-a="close-sheet"]');
    assert.match(await page.textContent('.rank'), /Fer.*90 points · Bronze à 100/);
    await page.click('.tab[data-tab="seance"]'); await page.click('.prog [data-a="start-prog"]'); await page.click('[data-a="fo-ok"]'); await page.click('.fo [data-a="finish"]');
    assert.match(await page.textContent('.rk-up'), /Bronze/);
    assert.deepEqual(errors, []); await ctx.close();
  }
});
