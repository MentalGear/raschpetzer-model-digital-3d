// Visual regression (@visual, run with `npm run test:visual`).
//
// The baselines are NOT committed: label fonts and the software GL differ between machines, so
// a picture made here never matches one made on a CI runner. Instead they are made on the same
// machine from a reference checkout — `npm run test:visual:baseline [git-ref]` (default
// origin/main) serves that commit's app to these same tests with --update-snapshots — and the
// working tree is then compared with them. A refactor must come out pixel-identical.
//
// Every picture is taken with the simulated clock stopped at an exact frame (holdSim), after the
// network has gone quiet, so two runs of one commit give the same pixels.
import { test, expect } from '@playwright/test';
import { openApp, holdSim, releaseSim, waitNetworkQuiet, expectNoErrors } from './harness.js';

const TAG = { tag: '@visual' };
test.use({ viewport: { width: 1200, height: 760 } });
test.setTimeout(process.env.CI ? 2_400_000 : 900_000);   // several held frames per test, at full size, in software WebGL

// `slack`: pixels allowed to differ. 0 in the explore view (it settles completely). The tour
// shots start from a moving camera, so easing values a frame apart leave a few dozen of the
// 912,000 pixels different between two runs of the same commit; they get a small allowance.
async function shot(page, name, slack = 0) {
  await waitNetworkQuiet(page);
  await page.waitForTimeout(400);   // a few more frames at the held instant (late texture uploads)
  // soft: a difference in one picture does not hide the others. Masked: the title's rotating fact
  // line, the one thing on screen that changes on a real-time timer. The long timeout is for slow
  // machines: the picture is taken until two in a row agree.
  await expect.soft(page).toHaveScreenshot(name + '.png', { mask: [page.locator('#at-subsub')], maxDiffPixels: slack, timeout: 120_000 });
}

test('explore view and every quick-view preset', TAG, async ({ page }) => {
  const { errors } = await openApp(page);
  await holdSim(page, 1500);
  await shot(page, 'explore-default');
  const presets = await page.$$eval('.preset-card', els => els.map(e => e.dataset.preset));
  for (const key of presets) {
    await releaseSim(page);
    await holdSim(page, 2500, key => document.querySelector(`.preset-card[data-preset="${key}"]`).click(), key);
    await shot(page, 'preset-' + key);
  }
  expectNoErrors(errors);
});

test('explore view with the map layers on', TAG, async ({ page }) => {
  const { errors } = await openApp(page, { ui: { baseLayer: 'satellite', showPaths: true, showOverflow: true, showAux: true, showSounding: true,
    showSteps: true, showResearchStatus: true, showPerched: true, showDip: true, labelDepths: true, contourHeights: true, overlay: { aquifer: true } } });
  await holdSim(page, 1500);
  await shot(page, 'explore-layers');
  expectNoErrors(errors);
});

test('explore view close to the site, x-ray off', TAG, async ({ page }) => {
  const { errors } = await openApp(page, { ui: { xrayUnderground: false, terrainOpacity: 0.5 } });
  await holdSim(page, 3000, () => {
    const pd = __app.pillarDefs.find(d => d.id === 'P5'), y = __app.getTerrainHeight(pd.x, pd.z), t = new THREE.Vector3(pd.x, y, pd.z);
    __app.camSet(t.clone().add(new THREE.Vector3(-9, 7, 12)), t);
  });
  await shot(page, 'explore-p5-close');
  expectNoErrors(errors);
});

test('title-screen tour: start, the cut at P5, the villa stop, the final overview', TAG, async ({ page }) => {
  const { errors } = await openApp(page, { tour: true });
  const dots = await page.evaluate(() => __app.attract.dotMap.map((m, i) => ({ i, label: m.label, villa: !!__app.attract.shots[m.shot].villa })));
  const stops = [
    ['tour-start', 0, 3000],
    ['tour-p5-cut', dots.findIndex(d => /P5/.test(d.label)), 4500],
    ['tour-villa', dots.findIndex(d => d.villa), 6000],
    ['tour-overview', dots.length - 1, 6000],
  ];
  for (const [name, j, ms] of stops) {
    expect(j, name).toBeGreaterThanOrEqual(0);
    await releaseSim(page);
    await holdSim(page, ms, j => __app.attractGotoDot(j), j);
    await shot(page, name, 300);
  }
  expectNoErrors(errors);
});
