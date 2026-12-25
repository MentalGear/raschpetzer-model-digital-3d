// The panel's options (`params`) and their controls stay in step: on load from a shared link
// (?ui=), when a tour scene is applied (hydrateControlsHook) and when a quick view is chosen.
import { test, expect } from '@playwright/test';
import { openApp, waitSim, toggle, setValue, waitFadesDone, expectNoErrors } from './harness.js';

// option → its control in the panel. An option added to the app without a row here fails
// 'every option has a control' below — add it here (or to NO_CONTROL).
const CONTROLS = {
  baseLayer: 'param-baselayer', clipCenterline: 'param-clip-centerline', showGeology: 'param-geology', showDip: 'param-dip',
  xrayUnderground: 'param-underground', diameterRealism: 'param-realistic-diameters', undergroundOpacity: 'param-underground-opacity',
  showVilla: 'param-villa', showXsec: 'param-xsec', showAux: 'param-aux', showSounding: 'param-sounding', showOverflow: 'param-overflow',
  showSteps: 'param-steps', showResearchStatus: 'param-research-status', showPerched: 'param-perched', showPaths: 'param-paths',
  showPois: 'param-pois', attractMode: 'param-attract', showBuildings: 'param-buildings', buildingsSeeThrough: 'param-buildings-see',
  otherBuildings: 'param-other-buildings', mountainName: 'param-mountain-name', showQanat: 'param-show-qanat',
  showWalkTown: 'param-walk-town', showWalkParking: 'param-walk-parking', xrayOpacity: 'param-xray-opacity', hqAssets: 'param-hq-assets',
  attractReveal: 'param-attract-reveal', attractBlur: 'param-attract-blur', contextEdgeFade: 'param-edge-fade', poiScale: 'param-poi-size',
  poiScreenSize: 'param-poi-screen', poiDeclutter: 'param-poi-declutter', showSides: 'param-sides', showGhostApron: 'param-ghost-apron',
  showHiresInset: 'param-hires-inset', hiresInsetTint: 'param-hires-inset-tint', terrainCullBack: 'param-terrain-cullback',
  terrainOpacity: 'param-terrain-opacity', surround: 'param-surround', frontMarginM: 'param-front-margin',
  frontMarginSymmetric: 'param-front-margin-symmetric', detailedGallery: 'param-detailed-gallery', showVillaWater: 'param-villa-water',
  geologyDetailed: 'param-geology-detailed', qanatDetailed: 'param-qanat-detailed', contourHeights: 'param-contour-heights',
  labelShafts: 'param-label-shafts', labelDepths: 'param-label-depths', showShaftMarkers: 'param-shaft-markers',
  labelPlaces: 'param-label-places', labelContours: 'param-label-contours', vExag: 'param-vexag', flipWE: 'param-flip',
  terrainDensity: 'param-density', pbr: 'param-pbr', strataDetailed: 'param-strata-detail', seeInside: 'param-see-inside',
  shaftCutaway: 'param-shaft-cutaway', xsecCutaway: 'param-xsec-cutaway', xsecCutawayFullRoute: 'param-xsec-fullroute',
  sideCullBack: 'param-side-cullback', hiresInsetNativeRes: 'param-hires-inset-native', presetsCompact: 'param-presets-compact',
  showHitboxes: 'param-show-hitboxes', contourSpacing: 'param-contours', showContourLines: 'param-contour-lines',
};
// options without a control of that kind: constants, derived values, the nav-mode buttons,
// the timeline (its slider is a position, not the year), the overlay group (four checkboxes), dev mode
const NO_CONTROL = ['plateauHeight', 'width', 'depth', 'baseY', 'navMode', 'year', 'overlay',
  'qanatFront', 'devMode'];
const OVERLAY_CONTROLS = { aquifer: 'ov-aquifer', contours: 'ov-contours', spot: 'ov-spot', break: 'ov-break' };

test('every option has a control (or is listed as having none)', async ({ page }) => {
  const { errors } = await openApp(page);
  const keys = await page.evaluate(() => Object.keys(__app.DEFAULT_PARAMS));
  expect(keys.filter(k => !(k in CONTROLS) && !NO_CONTROL.includes(k)), 'options missing from tests/params.spec.js').toEqual([]);
  expect(Object.keys(CONTROLS).filter(k => !keys.includes(k)), 'rows for options that no longer exist').toEqual([]);
  const missing = await page.evaluate(ids => ids.filter(id => !document.getElementById(id)), [...Object.values(CONTROLS), ...Object.values(OVERLAY_CONTROLS)]);
  expect(missing, 'controls missing from the page').toEqual([]);
  expectNoErrors(errors);
});

test('every control shows its option after the controls are re-synced from the options', async ({ page }) => {
  const { errors } = await openApp(page);
  // give every option another valid value (no rebuild: only the controls are re-synced), then read the controls
  const result = await page.evaluate(([CONTROLS, OVERLAY]) => {
    const read = el => el.type === 'checkbox' ? el.checked : el.type === 'range' ? parseFloat(el.value) : el.value;
    const saved = JSON.parse(JSON.stringify(__app.params)), out = {};
    for (const [key, id] of Object.entries(CONTROLS)) {
      const el = document.getElementById(id), cur = __app.params[key];
      let alt;
      if (el.type === 'checkbox') alt = !cur;
      else if (el.type === 'range') { const lo = parseFloat(el.min), hi = parseFloat(el.max), st = parseFloat(el.step) || 1; alt = Math.abs(cur - lo) < st / 2 ? Math.min(hi, lo + st) : lo; }
      else alt = [...el.options].map(o => o.value).find(v => v !== cur);
      __app.params[key] = alt;
      out[key] = { alt };
    }
    for (const k in OVERLAY) __app.params.overlay[k] = !__app.params.overlay[k];
    __app.hydrateControlsHook();
    for (const [key, id] of Object.entries(CONTROLS)) out[key].shown = read(document.getElementById(id));
    for (const k in OVERLAY) out['overlay.' + k] = { alt: __app.params.overlay[k], shown: document.getElementById(OVERLAY[k]).checked };
    // put everything back
    for (const k in saved) { if (saved[k] && typeof saved[k] === 'object') Object.assign(__app.params[k], saved[k]); else __app.params[k] = saved[k]; }
    __app.hydrateControlsHook();
    return out;
  }, [CONTROLS, OVERLAY_CONTROLS]);
  const wrong = Object.entries(result).filter(([, r]) => r.shown !== r.alt).map(([k]) => k);
  expect(wrong).toEqual([]);
  expectNoErrors(errors);
});

test('a shared link (?ui=) restores the options, the controls and the model', async ({ page }) => {
  const ui = { showGeology: false, baseLayer: 'satellite', vExag: 2, showPaths: true, labelDepths: true, xrayOpacity: 0.8, overlay: { aquifer: true } };
  const { errors } = await openApp(page, { ui });
  const got = await page.evaluate(() => ({
    params: { showGeology: __app.params.showGeology, baseLayer: __app.params.baseLayer, vExag: __app.params.vExag, showPaths: __app.params.showPaths,
      labelDepths: __app.params.labelDepths, xrayOpacity: __app.params.xrayOpacity, aquifer: __app.params.overlay.aquifer, attractMode: __app.params.attractMode },
    controls: { geology: document.getElementById('param-geology').checked, baselayer: document.getElementById('param-baselayer').value,
      vexag: parseFloat(document.getElementById('param-vexag').value), paths: document.getElementById('param-paths').checked,
      depths: document.getElementById('param-label-depths').checked, xray: parseFloat(document.getElementById('param-xray-opacity').value),
      aquifer: document.getElementById('ov-aquifer').checked, attract: document.getElementById('param-attract').checked },
    diff: __app.paramsDiff(),
  }));
  expect(got.params).toEqual({ showGeology: false, baseLayer: 'satellite', vExag: 2, showPaths: true, labelDepths: true, xrayOpacity: 0.8, aquifer: true, attractMode: false });
  expect(got.controls).toEqual({ geology: false, baselayer: 'satellite', vexag: 2, paths: true, depths: true, xray: 0.8, aquifer: true, attract: false });
  // what the link said is exactly what differs from the defaults: writing the link again gives the same link
  expect(got.diff).toEqual({ ...ui, attractMode: false });
  // a change in the panel reaches the address bar (debounced)
  await toggle(page, 'param-geology');
  await page.waitForFunction(() => !('showGeology' in JSON.parse(new URLSearchParams(location.search).get('ui') || '{}')), null, { timeout: 15_000 });
  expectNoErrors(errors);
});

// the controls the quick views manage (PRESET_BASELINE): a view gives the same result whatever these were before
const scramble = async page => {
  for (const id of ['param-geology', 'param-dip', 'param-aux', 'param-sounding', 'param-overflow', 'param-steps', 'param-paths', 'param-pois',
    'param-villa', 'param-xsec', 'param-sides', 'param-label-shafts', 'param-label-depths', 'param-geology-detailed', 'param-qanat-detailed',
    'ov-aquifer', 'param-ghost-apron']) await toggle(page, id);
  await setValue(page, 'param-baselayer', 'topo');
  await setValue(page, 'param-vexag', '2');
  await setValue(page, 'param-terrain-opacity', '0.7');
};
const snapshot = page => page.evaluate(() => { const o = JSON.parse(JSON.stringify(__app.params)); delete o.width; delete o.depth; return o; });
const applyPreset = async (page, key) => {
  await page.evaluate(key => document.querySelector(`.preset-card[data-preset="${key}"]`).click(), key);
  await waitSim(page, 1200); await waitFadesDone(page);
};

test('a quick view gives the same options whatever the panel showed before', async ({ page }) => {
  const { errors } = await openApp(page);
  for (const key of ['underground', 'satellite', 'board']) {
    await applyPreset(page, 'overview');
    await applyPreset(page, key);
    const clean = await snapshot(page);
    await scramble(page);
    await waitSim(page, 600); await waitFadesDone(page);
    expect(await snapshot(page), key + ': the scramble changed nothing?').not.toEqual(clean);
    await applyPreset(page, key);
    expect(await snapshot(page), key).toEqual(clean);
    // and the controls agree with the options
    expect(await page.evaluate(() => [document.getElementById('param-geology').checked === __app.params.showGeology,
      document.getElementById('param-baselayer').value === __app.params.baseLayer, parseFloat(document.getElementById('param-vexag').value) === __app.params.vExag]), key).toEqual([true, true, true]);
  }
  expectNoErrors(errors);
});

// A quick view is a whole scene: options it does not mention go back to their defaults too
// (buildings, "show the qanat", contour lines, x-ray opacity, …). Only the device preferences
// (PRESET_KEEP: title screen, high quality, …) are left alone.
test('a quick view also resets the options it does not list', async ({ page }) => {
  await openApp(page);
  await applyPreset(page, 'underground');
  const clean = await snapshot(page);
  for (const id of ['param-buildings', 'param-show-qanat', 'param-contour-lines']) await toggle(page, id);
  await waitSim(page, 600); await waitFadesDone(page);
  await page.evaluate(() => { const e = document.getElementById('param-attract-blur'); e.checked = !e.checked; e.dispatchEvent(new Event('change', { bubbles: true })); });
  const blur = await page.evaluate(() => __app.params.attractBlur);
  await applyPreset(page, 'underground');
  expect(await snapshot(page)).toEqual({ ...clean, attractBlur: blur });   // a preference stays as set
  expect(await page.evaluate(() => [document.getElementById('param-buildings').checked, document.getElementById('param-contour-lines').checked,
    document.getElementById('grp-contours').style.display !== 'none'])).toEqual([true, true, true]);
});

test('the unfinished features (annotations, the shaft-by-shaft tour, the flow animation) show in developer mode only', async ({ page }) => {
  const { errors } = await openApp(page);
  const shown = () => page.evaluate(() => ['row-dev-tools', 'row-flowanim'].map(id => getComputedStyle(document.getElementById(id)).display !== 'none'));
  expect(await shown()).toEqual([false, false]);
  await page.evaluate(() => document.getElementById('btn-dev-mode').click());
  await waitSim(page, 200);
  expect(await shown()).toEqual([true, true]);
  await toggle(page, 'param-flowanim');
  await page.evaluate(() => document.getElementById('btn-annotate').click());
  expect(await page.evaluate(() => [__app.flowAnim, __app.annotateMode])).toEqual([true, true]);
  await page.evaluate(() => document.getElementById('btn-dev-mode').click());
  await waitSim(page, 200);
  expect(await shown()).toEqual([false, false]);
  expect(await page.evaluate(() => [__app.flowAnim, __app.annotateMode])).toEqual([false, false]);
  expectNoErrors(errors);
});
