// Nothing pops: map layers cross-fade on a rebuild (rebuildFaded / fadeApply), the qanat dips out
// and back on the x-ray switch (qanatFade), and the board look's section drawing (boardInk
// materials) fades with both. Sampled once per rendered frame on the simulated 60 fps clock.
import { test, expect } from '@playwright/test';
import { openApp, waitSim, toggle, waitFadesDone, expectNoErrors } from './harness.js';

// Record, once per frame, what `probe` (a function body run in the page with the scene `s`) returns.
async function hookRender(page) {
  await page.evaluate(() => {
    window.__rec = null; window.__recT = -1;
    const r0 = __app.renderer.render.bind(__app.renderer);
    __app.renderer.render = (s, c) => {
      if (window.__rec && window.__recT !== window.__simT) {   // once per frame (the split view renders twice)
        window.__recT = window.__simT;
        window.__rec.push(window.__probe(s));
      }
      return r0(s, c);
    };
  });
}
async function record(page, probe, action, ms) {
  await page.evaluate(src => { window.__probe = new Function('s', src); window.__rec = []; }, probe);
  await action();
  await waitSim(page, ms);
  return page.evaluate(() => { const a = window.__rec; window.__rec = null; return a; });
}
// the largest change between two frames, as a share of the trace's range
function maxStep(a) {
  const max = Math.max(...a, 1e-6);
  let step = 0;
  for (let i = 1; i < a.length; i++) step = Math.max(step, Math.abs(a[i] - a[i - 1]) / max);
  return step;
}

const LAYER_PROBE = `
  const f = __app.layerFades[0];
  return f ? { n: __app.layerFades.length, dir: f.dir, t: f.t } : { n: 0 };`;

test('a layer toggle cross-fades over ~450 ms and leaves no fade behind', async ({ page }) => {
  const { errors } = await openApp(page);
  await hookRender(page);
  expect(await page.evaluate(() => __app.LAYER_FADE_MS)).toBe(450);
  for (const id of ['param-contour-lines', 'param-pois', 'param-villa', 'param-geology']) {
    for (const pass of ['off', 'on']) {
      const tr = await record(page, LAYER_PROBE, () => toggle(page, id), 1200);
      const active = tr.filter(f => f.n > 0);
      const label = `${id} ${pass}`;
      // 450 ms at 60 fps = 27 frames; the first frame of a fade starts its clock
      expect(active.length, label).toBeGreaterThanOrEqual(24);
      expect(active.length, label).toBeLessThanOrEqual(32);
      for (let i = 1; i < active.length; i++) expect(active[i].t, label).toBeGreaterThanOrEqual(active[i - 1].t);
      expect(tr[tr.length - 1].n, label).toBe(0);
      // the fade gives every material its own transparency flag back
      expect(await page.evaluate(() => { let n = 0; __app.scene.traverse(o => { const m = o.material; (Array.isArray(m) ? m : m ? [m] : []).forEach(q => { if (q.userData._fadeTr != null) n++; }); }); return n; }), label).toBe(0);
    }
  }
  expectNoErrors(errors);
});

test('the x-ray switch dips the qanat out and back without a jump', async ({ page }) => {
  const { errors } = await openApp(page);
  await hookRender(page);
  expect(await page.evaluate(() => __app.qanatFade.k)).toBe(1);
  const tr = await record(page, 'return __app.qanatFade.k;', () => toggle(page, 'param-underground'), 3000);
  expect(Math.min(...tr)).toBeLessThanOrEqual(0.001);
  expect(tr[tr.length - 1]).toBe(1);
  expect(maxStep(tr)).toBeLessThan(0.2);
  expect(await page.evaluate(() => __app.params.xrayUnderground)).toBe(false);
  await toggle(page, 'param-underground');
  await waitSim(page, 3000);
  expect(await page.evaluate(() => [__app.qanatFade.k, __app.params.xrayUnderground])).toEqual([1, true]);
  expectNoErrors(errors);
});

// the summed opacity of every board-look ("ink") material that is actually drawn
const INK_PROBE = `
  let sum = 0;
  s.traverseVisible(o => { const m = o.material; if (m && !Array.isArray(m) && m.userData && m.userData.boardInk && m.visible !== false) sum += m.opacity; });
  return sum;`;

test('the board look fades in and out with the qanat and the presets', async ({ page }) => {
  const { errors } = await openApp(page);
  await hookRender(page);
  const cases = [
    ['qanatDetailed on', () => toggle(page, 'param-qanat-detailed'), 1500, 'in'],
    ['qanat off (board)', () => toggle(page, 'param-show-qanat'), 1500, 'out'],
    ['qanat on (board)', () => toggle(page, 'param-show-qanat'), 1500, 'in'],
    ['qanatDetailed off', () => toggle(page, 'param-qanat-detailed'), 1500, 'out'],
    ['board preset', () => page.evaluate(() => document.querySelector('.preset-card[data-preset="board"]').click()), 3000, 'in'],
    ['standard preset', () => page.evaluate(() => document.querySelector('.preset-card[data-preset="underground"]').click()), 3000, 'out'],
  ];
  for (const [name, action, ms, dir] of cases) {
    const tr = await record(page, INK_PROBE, action, ms);
    const max = Math.max(...tr);
    expect(max, name).toBeGreaterThan(1);                       // there is board ink on screen at some point
    expect(maxStep(tr), name).toBeLessThan(0.2);               // a pop = more than 20 % of the range in one frame
    if (dir === 'in') { expect(tr[0] / max, name).toBeLessThan(0.05); expect(tr[tr.length - 1] / max, name).toBeGreaterThan(0.95); }
    else { expect(tr[0] / max, name).toBeGreaterThan(0.95); expect(tr[tr.length - 1] / max, name).toBeLessThan(0.05); }
  }
  await waitFadesDone(page);
  expectNoErrors(errors);
});

test('the tour opens and closes its cut at the P5 stop without a pop', async ({ page }) => {
  const { errors } = await openApp(page, { tour: true });
  await hookRender(page);
  const j = await page.evaluate(() => __app.attract.dotMap.findIndex(m => /P5/.test(m.label)));
  expect(j).toBeGreaterThanOrEqual(0);
  await page.evaluate(j => __app.attractGotoDot(j), j);
  await waitSim(page, 200);
  const tr = await record(page, INK_PROBE, async () => {}, 9000);
  const max = Math.max(...tr);
  expect(max).toBeGreaterThan(1);
  expect(tr[0] / max).toBeLessThan(0.05);
  expect(maxStep(tr)).toBeLessThan(0.2);
  expectNoErrors(errors);
});
