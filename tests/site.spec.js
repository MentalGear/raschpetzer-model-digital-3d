// What is drawn at the site and at the villa: the villa's detailed look near it, the shaft covers
// up close, and the label / height options of the panel.
import { test, expect } from '@playwright/test';
import { openApp, waitSim, toggle, leaveTour, waitFadesDone, expectNoErrors } from './harness.js';

test('the villa takes its detailed look at the tour stop and near it in the explore view', async ({ page }) => {
  const { errors } = await openApp(page, { tour: true });
  expect(await page.evaluate(() => [__app.villaLook.ghost.length > 0, __app.villaLook.detail.length > 0])).toEqual([true, true]);
  expect(await page.evaluate(() => __app.villaLook.k)).toBe(0);
  const j = await page.evaluate(() => __app.attract.dotMap.findIndex(m => __app.attract.shots[m.shot].villa));
  expect(j).toBeGreaterThanOrEqual(0);
  await page.evaluate(j => __app.attractGotoDot(j), j);
  let k = 0;
  for (let i = 0; i < 16 && k < 1; i++) { await waitSim(page, 500); k = await page.evaluate(() => __app.villaLook.k); }
  expect(k).toBe(1);
  await page.evaluate(j => __app.attractGotoDot(j + 1), j);
  for (let i = 0; i < 16 && k > 0; i++) { await waitSim(page, 500); k = await page.evaluate(() => __app.villaLook.k); }
  expect(k).toBe(0);
  await leaveTour(page);
  await page.evaluate(() => { const v = __app.villaAnchor.pos; __app.camSet(new THREE.Vector3(v.x - 40, v.y + 22, v.z + 30), v); });
  await waitSim(page, 3000);
  expect(await page.evaluate(() => __app.villaLook.k)).toBe(1);
  expectNoErrors(errors);
});

test('shaft covers appear up close and give way from afar', async ({ page }) => {
  const { errors } = await openApp(page);
  const state = () => page.evaluate(() => ({ k: __app.shaftCovers.k, n: __app.shaftCovers.list.length, vis: __app.shaftCovers.list.filter(g => g.visible).length,
    mpp: Math.min(...__app.shaftCovers.list.map(g => __app.worldPerPxAt(g.userData.at) * __app.metersPerUnitH())) }));
  const far = await state();
  expect(far.n).toBeGreaterThan(0);
  // from afar (more than 0.5 m per pixel at the nearest head) there is no cover
  await page.evaluate(() => { const d = __app.camera.position.clone().sub(__app.controls.target).multiplyScalar(3); __app.camSet(__app.controls.target.clone().add(d), __app.controls.target.clone()); });
  await waitSim(page, 2000);
  const out = await state();
  expect(out.mpp).toBeGreaterThan(0.5);
  expect([out.k, out.vis]).toEqual([0, 0]);
  // close to P5 (less than 0.3 m per pixel) every cover is in
  await page.evaluate(() => { const pd = __app.pillarDefs.find(d => d.id === 'P5'), y = __app.getTerrainHeight(pd.x, pd.z), t = new THREE.Vector3(pd.x, y, pd.z);
    __app.camSet(t.clone().add(new THREE.Vector3(-3.5, 4, 4.5)), t); });
  await waitSim(page, 2500);
  const near = await state();
  expect(near.mpp).toBeLessThan(0.3);
  expect(near.k).toBe(1);
  expect(near.vis).toBe(near.n);
  expectNoErrors(errors);
});

// what the label options control: visible text sprites, and the villa's assumed water line
const count = page => page.evaluate(() => {
  let water = 0, sprites = 0;
  __app.scene.traverse(o => {
    for (let q = o; q; q = q.parent) if (!q.visible) return;
    if (o.userData.villaWater) water++;
    if (o.isSprite && o.__textLabel && o.material.opacity > 0.05) sprites++;
  });
  return { water, sprites };
});

test('the label options add and remove their labels, in the standard and the board look', async ({ page }) => {
  const { errors } = await openApp(page);
  const flip = async id => { await toggle(page, id); await waitSim(page, 900); await waitFadesDone(page); };
  for (const look of ['standard', 'board']) {
    if (look === 'board') {
      await page.evaluate(() => document.querySelector('.preset-card[data-preset="board"]').click());
      await waitSim(page, 2500); await waitFadesDone(page);
      expect(await page.evaluate(() => [__app.params.qanatDetailed, __app.params.geologyDetailed, __app.params.labelDepths])).toEqual([true, true, true]);
    }
    const base = await count(page);
    expect(base.sprites, look).toBeGreaterThan(5);
    for (const id of ['param-label-shafts', 'param-label-places']) {
      expect(await page.evaluate(id => document.getElementById(id).checked, id), `${look} ${id}`).toBe(true);
      await flip(id);
      // fewer labels in the standard look; in the board look the labels share one row and
      // declutter, so removing some lets others through: there the count only has to change
      const off = (await count(page)).sprites;
      if (look === 'standard') expect(off, `${look} ${id} off`).toBeLessThan(base.sprites);
      else expect(off, `${look} ${id} off`).not.toBe(base.sprites);
      await flip(id);
      expect(await count(page), `${look} ${id} back on`).toEqual(base);
    }
    // contour heights are an extra (off in the standard look, on in the board look)
    const withHeights = await page.evaluate(() => __app.params.contourHeights);
    await flip('param-contour-heights');
    const other = await count(page);
    if (!withHeights) expect(other.sprites, `${look} heights on`).toBeGreaterThanOrEqual(base.sprites);
    expect(await page.evaluate(() => __app.params.contourHeights), `${look} heights flipped`).toBe(!withHeights);
    await flip('param-contour-heights');
    expect(await count(page), `${look} heights restored`).toEqual(base);
  }
  expectNoErrors(errors);
});
