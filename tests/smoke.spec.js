// Smoke test: the app loads, and every panel control, preset and the tour editor can be used
// without a page error.
import { test, expect } from '@playwright/test';
import { openApp, waitSim, toggle, setValue, leaveTour, expectNoErrors } from './harness.js';

test('loads into the title-screen tour and plays every reveal mode', async ({ page }) => {
  const { errors } = await openApp(page, { tour: true });
  expect(await page.evaluate(() => +THREE.REVISION)).toBe(187);
  const shots = await page.evaluate(() => attract.shots.length);
  expect(shots).toBeGreaterThan(0);
  const dot = await page.evaluate(() => attract.dotMap.findIndex(m => attract.shots[m.shot].reveal));
  expect(dot).toBeGreaterThanOrEqual(0);
  for (const mode of ['cut', 'slice', 'split', 'mixed']) {
    await page.evaluate(([mode, dot]) => { params.attractReveal = mode; attractGotoDot(dot); }, [mode, dot]);
    await waitSim(page, 2500);
    expect(await page.evaluate(() => attract.on)).toBe(true);
  }
  await leaveTour(page);
  expect(await page.evaluate(() => attract.on)).toBe(false);
  expectNoErrors(errors);
});

test('every checkbox and select in the panel can be changed and changed back', async ({ page }) => {
  const { errors } = await openApp(page);
  const boxes = await page.$$eval('#ui-panel input[type=checkbox]', els => els.map(e => e.id).filter(Boolean));
  expect(boxes.length).toBeGreaterThan(40);
  const before = await page.evaluate(() => JSON.stringify(params));
  for (const id of boxes) {
    if (id === 'param-attract') continue;   // would start the title screen after the idle time; covered above
    await toggle(page, id); await waitSim(page, 70);
    await toggle(page, id); await waitSim(page, 70);
  }
  const selects = await page.$$eval('#ui-panel select', els => els.map(e => [e.id, [...e.options].map(o => o.value), e.value]).filter(s => s[0]));
  expect(selects.length).toBeGreaterThan(2);
  for (const [id, values, initial] of selects) {
    for (const v of values) { await setValue(page, id, v); await waitSim(page, 120); }
    await setValue(page, id, initial); await waitSim(page, 120);
  }
  await waitSim(page, 1000);
  // every control went back to where it was, so the options must be what they were
  expect(JSON.parse(await page.evaluate(() => JSON.stringify(params)))).toEqual(JSON.parse(before));
  expect(await page.evaluate(() => modelGroup.children.length)).toBeGreaterThan(5);
  expectNoErrors(errors);
});

test('every slider in the panel can be moved to both ends', async ({ page }) => {
  const { errors } = await openApp(page);
  const sliders = await page.$$eval('#ui-panel input[type=range]', els => els.map(e => [e.id, e.min, e.max, e.value]).filter(s => s[0] && s[0] !== 'param-year'));
  expect(sliders.length).toBeGreaterThan(5);
  for (const [id, min, max, initial] of sliders) {
    for (const v of [min, max, initial]) { await setValue(page, id, v); await waitSim(page, 100); }
  }
  expect(await page.evaluate(() => modelGroup.children.length)).toBeGreaterThan(5);
  expectNoErrors(errors);
});

test('each quick-view preset applies', async ({ page }) => {
  const { errors } = await openApp(page);
  const presets = await page.$$eval('.preset-card', els => els.map(e => e.dataset.preset));
  expect(presets).toEqual(expect.arrayContaining(['overview', 'underground', 'water', 'geology', 'satellite', 'board']));
  for (const key of presets) {
    await page.evaluate(key => document.querySelector(`.preset-card[data-preset="${key}"]`).click(), key);
    await waitSim(page, 1500);
    expect(await page.evaluate(() => modelGroup.children.length), key).toBeGreaterThan(5);
  }
  expect(await page.evaluate(() => params.qanatDetailed)).toBe(false);   // the last card (overview) is the standard look
  expectNoErrors(errors);
});

test('the tour editor opens on the built-in tour and closes', async ({ page }) => {
  const { errors } = await openApp(page);
  await page.evaluate(() => tourEdOpen());
  await waitSim(page, 1500);
  expect(await page.evaluate(() => tourEd.open)).toBe(true);
  expect(await page.evaluate(() => tourEd.builtin.spots.length)).toBeGreaterThan(3);
  await page.evaluate(() => tourEdClose());
  await waitSim(page, 1000);
  expect(await page.evaluate(() => tourEd.open)).toBe(false);
  expectNoErrors(errors);
});
