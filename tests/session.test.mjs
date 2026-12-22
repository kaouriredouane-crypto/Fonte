import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serve, launch, open, history } from './helpers.mjs';

let srv, browser;
before(async () => { srv = await serve(); browser = await launch(); });
after(async () => { await browser.close(); srv.close(); });

const program = items => ({ ...history(), programs: [{ id: 'p1', name: 'Test', color: '#FF6A3D', items }] });
const start = async (items, extra = {}) => {
  const o = await open(browser, srv.url, { state: { ...program(items), ...extra } });
  await o.page.click('.prog [data-a="start-prog"]'); await o.page.waitForSelector('.fo');
  return o;
};
const active = (page, fn) => page.evaluate(`(${fn})(__fonte.state.active)`);

test('un par un : la série proposée se valide en un geste, puis l\'exercice suivant arrive', async () => {
  const { page, ctx, errors } = await start([{ exId: 'dc-barre', sets: 2 }, { exId: 'squat', sets: 1 }]);
  // le résumé ne s'efface que lorsque la pastille de repos prend sa place
  const seen = () => page.evaluate(() => getComputedStyle(document.querySelector('#wo-sum')).opacity);
  assert.equal(await seen(), '1');
  // dernière séance : 45 kg × 10, 9, 8 ; objectif du coach : une répétition de plus
  await page.click('[data-a="fo-ok"]'); await page.click('[data-a="fo-ok"]');
  assert.deepEqual(await active(page, 'a => a.exercises[0].sets.map(s => [s.w, s.r, s.done])'), [[45, 11, true], [45, 10, true]]);
  await page.waitForFunction(() => /Squat/.test(document.querySelector('.fo h2').textContent));
  assert.equal(await seen(), '0');
  // la pastille de repos ne doit pas couvrir le bouton
  const hit = await page.evaluate(() => { const r = document.querySelector('[data-a="fo-ok"]').getBoundingClientRect(), b = document.querySelector('#restbar').getBoundingClientRect(); return !(b.bottom <= r.top || b.top >= r.bottom); });
  assert.equal(hit, false);
  await page.click('[data-a="fo-ok"]');
  await page.click('.fo [data-a="finish"]');
  await page.waitForFunction(() => !__fonte.state.active && __fonte.state.workouts.length === 7);
  assert.deepEqual(errors, []); await ctx.close();
});

test('règle : boutons, saisie, clavier et glissement suivent le pas de la charge', async () => {
  const { page, ctx, errors } = await start([{ exId: 'dc-barre', sets: 3 }]);
  const w = () => active(page, 'a => a.exercises[0].sets[0].w');
  await page.click('#fo-w [data-d="1"]'); assert.equal(await w(), 47.5);
  await page.fill('#fo-w input', '71,25'); assert.equal(await w(), 71.25);
  await page.click('#fo-w [data-d="1"]'); assert.equal(await w(), 72.5);
  await page.focus('#fo-w [role="slider"]'); await page.keyboard.press('ArrowLeft'); assert.equal(await w(), 70);
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    const t = document.querySelector('#fo-w .rg-track'); t.dispatchEvent(new Event('touchstart')); t.scrollLeft += 13 * 4 + 3; setTimeout(() => t.dispatchEvent(new Event('touchend')), 120);
  });
  await page.waitForTimeout(700);
  assert.equal(await w(), 80);
  assert.equal(await page.inputValue('#fo-w input'), '80');
  await page.click('[data-a="fo-ok"]');
  // la charge modifiée est reprise pour la série suivante
  assert.equal(await page.inputValue('#fo-w input'), '80');
  // une série validée se corrige
  await page.click('.fo-sets [data-i="0"]'); await page.click('[data-a="fo-undo"]');
  assert.equal(await active(page, 'a => a.exercises[0].sets[0].done'), false);
  // une valeur au-delà de la règle est acceptée
  await page.fill('#fo-w input', '412,5'); await page.click('[data-a="fo-ok"]'); assert.equal(await w(), 412.5);
  assert.deepEqual(errors, []); await ctx.close();
});

test('supersérie : on alterne les exercices et le repos vient après le dernier', async () => {
  const { page, ctx, errors } = await start([{ exId: 'dc-barre', sets: 2, ss: 'a1' }, { exId: 'tractions', sets: 2, ss: 'a1' }]);
  const name = () => page.textContent('.fo h2'); const a = await name();
  await page.click('[data-a="fo-ok"]'); assert.notEqual(await name(), a);
  assert.equal(await active(page, 'a => !!a.rest'), false);
  await page.click('[data-a="fo-ok"]'); assert.equal(await name(), a);
  assert.equal(await active(page, 'a => !!a.rest'), true);
  assert.deepEqual(errors, []); await ctx.close();
});

test('disques posés : l\'app additionne, et retient la machine à vide', async () => {
  const { page, ctx, errors } = await start([{ exId: 'leg-ext', sets: 3 }]);
  await page.click('[data-a="fo-plates"]');
  await page.click('[data-a="pl-add"][data-v="20"]'); await page.click('[data-a="pl-add"][data-v="15"]'); await page.click('[data-a="pl-add"][data-v="1.25"]');
  assert.equal(await page.inputValue('#pl-in'), '72,5');
  await page.click('[data-a="pl-sides"][data-v="1"]'); assert.equal(await page.inputValue('#pl-in'), '36,25');
  await page.fill('#pl-base', '10'); await page.locator('#pl-base').blur(); assert.equal(await page.inputValue('#pl-in'), '46,25');
  await page.click('[data-a="pl-apply"]');
  assert.deepEqual(await active(page, 'a => a.exercises[0].sets.map(s => s.w)'), [46.25, 46.25, 46.25]);
  await page.waitForTimeout(400); await page.reload(); await page.waitForSelector('.fo');
  assert.deepEqual(await page.evaluate(() => __fonte.state.exPrefs['leg-ext']), { base: 10, one: true });
  assert.deepEqual(errors, []); await ctx.close();
});

test('corriger une séance passée met à jour la charge et les records suivants', async () => {
  const D = 864e5, now = Date.now(), wo = (id, days, w, prs = []) => ({ id, name: id, start: now - days * D, end: now - days * D + 36e5, prs, exercises: [{ exId: 'squat', note: '', sets: [{ w, r: 5, done: true }] }] });
  // faute de frappe : 1000 kg au lieu de 100, qui masque le record de la séance suivante
  const { page, ctx, errors } = await open(browser, srv.url, { state: { meta: { methodSet: true }, workouts: [wo('un', 9, 90), wo('deux', 6, 1000, [{ exId: 'squat', kind: 'Charge max', val: '1000 kg', name: 'Squat' }]), wo('trois', 3, 110)] } });
  await page.click('.tab[data-tab="historique"]'); await page.click('.hist[data-id="deux"]'); await page.click('[data-a="fix-wo"]');
  await page.fill('[data-we="w"]', '100'); await page.click('[data-a="we-save"]');
  const prs = () => page.evaluate(() => Object.fromEntries(__fonte.state.workouts.map(w => [w.id, w.prs.map(p => p.val)])));
  assert.deepEqual(await prs(), { un: [], deux: ['100 kg'], trois: ['110 kg'] });
  await page.click('[data-a="toast-undo"]');
  assert.equal(await page.evaluate(() => __fonte.state.workouts.find(w => w.id === 'deux').exercises[0].sets[0].w), 1000);
  assert.deepEqual(errors, []); await ctx.close();
});

test('ajouter une séance oubliée ; une saisie fermée par erreur se reprend', async () => {
  const { page, ctx, errors } = await open(browser, srv.url, { state: program([{ exId: 'squat', sets: 2 }]) });
  await page.click('.tab[data-tab="historique"]'); await page.click('[data-a="past-wo"]'); await page.click('[data-a="we-prog"]');
  await page.fill('#we-date', '2026-11-03'); await page.fill('#we-time', '18:30'); await page.fill('#we-min', '75');
  await page.fill('[data-we="w"][data-s="0"]', '82,5');
  await page.click('[data-a="we-save"]'); // répétitions manquantes : refusé
  assert.equal(await page.evaluate(() => __fonte.state.workouts.length), 6);
  await page.keyboard.press('Escape'); await page.click('[data-a="toast-undo"]');
  assert.equal(await page.inputValue('[data-we="w"][data-s="0"]'), '82,5');
  await page.fill('[data-we="r"][data-s="0"]', '6'); await page.click('[data-a="we-save"]');
  const w = await page.evaluate(() => { const w = __fonte.state.workouts.at(-1); return [w.name, new Date(w.start).getHours(), (w.end - w.start) / 6e4, w.exercises[0].sets]; });
  assert.deepEqual(w, ['Test', 18, 75, [{ w: 82.5, r: 6, done: true }]]);
  assert.deepEqual(errors, []); await ctx.close();
});

test('en séance, tous les boutons font au moins 44 px', async () => {
  const { page, ctx } = await start([{ exId: 'dc-barre', sets: 4 }]);
  const small = () => page.evaluate(() => [...document.querySelectorAll('#view button, .tabbar button')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.width < 43.5 || r.height < 43.5); }).map(e => e.dataset.a || e.className));
  assert.deepEqual(await small(), []);
  await page.click('[data-a="sess-view"]'); assert.deepEqual(await small(), []);
  await ctx.close();
});
