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
  assert.deepEqual(r.filter(x => !x.ok).map(x => x.id), []); assert.ok(r.length >= 73);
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

test('exercice perso : initiales à la place du dessin', async () => {
  const { page, ctx, errors } = await open(browser, srv.url, { state: { ...history(), custom: [{ id: 'c-1', name: 'Zercher squat', muscle: 'jambes', equip: 'Barre' }] } });
  await page.click('.tab[data-tab="exercices"]');
  assert.equal(await page.locator('#ex-list [data-id="c-1"] svg.il').count(), 0);
  assert.equal(await page.locator('#ex-list [data-id="squat"] svg.il').count(), 1);
  await page.click('#ex-list [data-id="squat"]'); await page.waitForSelector('.ex-hero svg');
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
