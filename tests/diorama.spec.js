// The miniature diorama page (diorama/, its own ES-module three.js scene) and its link in the
// app's main panel. The diorama runs with ?quality=low here: software WebGL is slow, and the low
// tier drops the ambient-occlusion pass and MSAA (see diorama/README.md, "Quality tiers").
import { test, expect } from '@playwright/test';
import { openApp, serveApp, APP_ORIGIN, expectNoErrors } from './harness.js';

const DIORAMA = APP_ORIGIN + '/diorama/index.html';
const READY_MS = 240_000;

function collectErrors(page) {
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 300)); });
  return errors;
}

test('the main panel links to the miniature diorama', async ({ page }) => {
  const { errors } = await openApp(page);
  const btn = page.locator('#btn-diorama');
  await expect(btn).toBeVisible();
  await expect(btn).toContainText('Miniature Diorama: Shaft P5 (AD 131–140)');
  await expect(btn.locator('.pc-tag')).toHaveText('Preview');
  expect(await btn.getAttribute('href')).toBe('diorama/index.html?platforms=auto');
  expect(await btn.getAttribute('target')).toBeNull();   // same tab
  expect(await btn.evaluate(el => !!el.closest('.pane-views'))).toBe(true);   // in the Views pane, the panel's front door
  expect(await page.locator('.preset-card#btn-diorama').count()).toBe(0);   // not a quick-view preset
  expectNoErrors(errors);
  await btn.click();
  await page.waitForURL(DIORAMA + '?platforms=auto', { timeout: 60_000 });
  await expect(page.locator('#back')).toHaveText('← Back to the 3D Model');
});

test('the diorama page builds its scene without errors', async ({ page }) => {
  const errors = collectErrors(page);
  await serveApp(page);
  await page.goto(DIORAMA + '?platforms=auto&quality=low');
  await expect(page.locator('#loading')).toBeAttached();   // the loading message is up while the 5.4 MB kit loads
  await page.waitForFunction(() => window.diorama && window.diorama.ready(), null, { timeout: READY_MS, polling: 500 });
  await expect(page.locator('canvas')).toHaveCount(1);
  await expect(page.locator('#loading')).toHaveCount(0);
  await expect(page.locator('#error')).toBeHidden();
  const s = await page.evaluate(() => { const s = window.diorama.stats(); return { quality: s.quality, pixelRatio: s.pixelRatio, shaft: s.shaft, platforms: s.platforms,
    meshes: s.meshes, figuresOK: Object.values(s.figcheck || {}).every(f => f.ok) }; });
  expect(s).toMatchObject({ quality: 'low', shaft: 'P5', platforms: 'auto', figuresOK: true });
  expect(s.pixelRatio).toBeLessThanOrEqual(1.5);
  expect(s.meshes).toBeGreaterThan(0);
  // the back link and the one-line intro
  const back = page.locator('#back');
  await expect(back).toHaveText('← Back to the 3D Model');
  expect(await back.evaluate(a => a.href)).toBe(APP_ORIGIN + '/');
  await expect(page.locator('#intro')).toHaveText('Art-style preview: shaft P5 as it may have looked while being dug, around AD 131–140.');
  // the developer-only ?shaft= preview stays out of the UI
  expect(await page.locator('#top').evaluate(el => /\bshaft=|select[^>]*shaft/i.test(el.innerHTML))).toBe(false);
  expectNoErrors(errors);
});

test('the laid-channel setting: a control in the bar, faint by default, ?channel= switches it', async ({ page }) => {
  const errors = collectErrors(page);
  await serveApp(page);
  const ready = () => page.waitForFunction(() => window.diorama && window.diorama.ready(), null, { timeout: READY_MS, polling: 500 });
  await page.goto(DIORAMA + '?quality=low');
  await ready();
  const sel = page.locator('#channel');
  await expect(sel).toBeVisible();
  expect(await sel.evaluate(el => el.closest('#ui') !== null && el.closest('label').textContent.includes('Laid channel'))).toBe(true);
  expect(await sel.locator('option').evaluateAll(o => o.map(x => x.value))).toEqual(['faint', 'on', 'off']);
  await expect(sel).toHaveValue('faint');
  let s = await page.evaluate(() => { const s = window.diorama.stats(); return { channel: s.channel, shown: s.channelShown, overlapsOK: s.overlaps.ok, landing: s.landingCheck }; });
  expect(s).toMatchObject({ channel: 'faint', shown: true, overlapsOK: true });
  expect(s.landing.ok).toBe(true);   // the landing and its card sit below the compressed band
  // no figure is hidden behind a card in any view
  for (const v of ['hero', 'cut', 'close', 'floor']) expect(await page.evaluate(v => { window.diorama.view(v); return window.diorama.screenCheck().figure_card; }, v)).toEqual([]);
  for (const mode of ['on', 'off']) {
    await page.goto(DIORAMA + '?quality=low&channel=' + mode);
    await ready();
    await expect(page.locator('#channel')).toHaveValue(mode);
    s = await page.evaluate(() => { const s = window.diorama.stats(); return { channel: s.channel, shown: s.channelShown, figuresOK: Object.values(s.figcheck).every(f => f.ok) }; });
    expect(s).toEqual({ channel: mode, shown: mode === 'on', figuresOK: true });
  }
  expectNoErrors(errors);
});

test('quality tiers: auto picks Low on software WebGL, the menu switches and saves, ?quality= overrides', async ({ page }) => {
  const errors = collectErrors(page);
  await serveApp(page);
  const ready = () => page.waitForFunction(() => window.diorama && window.diorama.ready(), null, { timeout: READY_MS, polling: 500 });
  const q = () => page.evaluate(() => { const s = window.diorama.stats(); return { quality: s.quality, choice: s.qualityChoice, source: s.qualitySource, pixelRatio: s.pixelRatio, gpu: s.gpu }; });
  // auto: the software renderer is a known weak GPU, so the prior is Low (no timed frames)
  await page.goto(DIORAMA);
  await ready();
  const sel = page.locator('#quality');
  await expect(sel).toBeVisible();
  expect(await sel.evaluate(el => el.closest('#ui') !== null && el.closest('label').textContent.includes('Quality'))).toBe(true);
  expect(await sel.locator('option').evaluateAll(o => o.map(x => x.value))).toEqual(['auto', 'ultra', 'high', 'medium', 'low']);
  await expect(sel).toHaveValue('auto');
  await expect(sel.locator('option[value="auto"]')).toHaveText('Auto (Low)');
  let s = await q();
  expect(s).toMatchObject({ quality: 'low', choice: 'auto', source: 'auto', pixelRatio: 1 });
  expect(s.gpu.toLowerCase()).toContain('swiftshader');
  expect((await page.evaluate(() => window.diorama.stats().qualityReason)).toLowerCase()).toContain('swiftshader');   // Auto says why
  expect(await page.evaluate(() => window.diorama.frame())).toBeGreaterThan(0);   // Low's chain (FXAA, label marks) draws
  // the menu switches at run time (no reload) and saves the choice
  await sel.selectOption('medium');
  s = await q();
  expect(s).toMatchObject({ quality: 'medium', choice: 'medium', source: 'saved' });
  expect(await page.evaluate(() => localStorage.getItem('diorama.quality'))).toBe('medium');
  expect(await page.evaluate(() => window.diorama.stats().tier.msaa)).toBe(2);
  // a reload keeps the saved choice; the URL overrides it; the old values keep working
  await page.goto(DIORAMA);
  await ready();
  expect(await q()).toMatchObject({ quality: 'medium', source: 'saved' });
  await expect(page.locator('#quality')).toHaveValue('medium');
  await page.goto(DIORAMA + '?quality=low');
  await ready();
  expect(await q()).toMatchObject({ quality: 'low', source: 'url' });
  await page.goto(DIORAMA + '?tier=high');
  await ready();
  expect(await q()).toMatchObject({ quality: 'high', source: 'url' });
  expect(await page.evaluate(() => window.diorama.stats().tier.dofTaps)).toBe(48);
  // ?quality=high is still the full chain (Ultra); a settled and a draft frame both draw
  await page.goto(DIORAMA + '?quality=high&headless');
  await ready();
  expect(await q()).toMatchObject({ quality: 'ultra', source: 'url' });
  expect(await page.evaluate(() => window.diorama.stats().shadowCasters)).toEqual(expect.arrayContaining(['tuft', 'crumb', 'gravel', 'rubble']));
  expect(await page.evaluate(() => window.diorama.frame('draft'))).toBeGreaterThan(0);
  expectNoErrors(errors);
});

test('without WebGL2 the diorama page says so', async ({ page }) => {
  const errors = collectErrors(page);
  await serveApp(page);
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...rest) { return type === 'webgl2' ? null : get.call(this, type, ...rest); };
  });
  await page.goto(DIORAMA + '?platforms=auto&quality=low');
  await expect(page.locator('#error')).toBeVisible();
  await expect(page.locator('#error')).toContainText('WebGL2');
  await expect(page.locator('#error a')).toHaveAttribute('href', '../');
  await expect(page.locator('#loading')).toBeHidden();
  expectNoErrors(errors);
});
