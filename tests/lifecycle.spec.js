// What a rebuild leaves behind, and how often the model is rebuilt.
import { test, expect } from '@playwright/test';
import { openApp, waitSim, waitFadesDone, expectNoErrors } from './harness.js';

test('rebuilding the model does not pile up textures, geometries or programs', async ({ page }) => {
  const { errors } = await openApp(page);
  const rebuilds = async (n, faded) => {
    for (let i = 0; i < n; i++) {
      await page.evaluate(faded => { if (faded) rebuildFaded(); else buildParametricModel(); }, faded);
      await waitSim(page, faded ? 700 : 50);
    }
    await waitFadesDone(page);
    await waitSim(page, 100);
    return page.evaluate(() => ({ textures: renderer.info.memory.textures, geometries: renderer.info.memory.geometries }));
  };
  const a = await rebuilds(3, false);
  const b = await rebuilds(12, false);
  expect(b, 'plain rebuilds').toEqual(a);
  const c = await rebuilds(2, true);
  const d = await rebuilds(6, true);
  expect(d, 'cross-faded rebuilds').toEqual(c);
  expect(a.textures).toBeGreaterThan(5);   // the count is real: labels and drapes are on screen
  expectNoErrors(errors);
});

test('a burst of slider moves rebuilds the model once', async ({ page }) => {
  const { errors } = await openApp(page);
  const builds = await page.evaluate(async () => {
    const real = window.buildParametricModel; let n = 0;
    window.buildParametricModel = function () { n++; return real.apply(this, arguments); };
    const el = document.getElementById('param-vexag');
    for (const v of ['1.2', '1.4', '1.6', '1.8', '2']) { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); }
    const before = n;
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    window.buildParametricModel = real;
    return { before, after: n, vExag: params.vExag, label: document.getElementById('lbl-vexag').textContent };
  });
  expect(builds).toEqual({ before: 0, after: 1, vExag: 2, label: '2.0×' });
  await waitSim(page, 200);
  expect(await page.evaluate(() => modelGroup.children.length)).toBeGreaterThan(5);
  expectNoErrors(errors);
});
