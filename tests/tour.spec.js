// The title-screen tour: captions, the dots, the reveal (the cut opened at a stop), and the
// built-in tour as the tour editor sees it.
import { test, expect } from '@playwright/test';
import { openApp, waitSim, expectNoErrors } from './harness.js';

test('captions follow the built-in tour and match what the editor shows', async ({ page }) => {
  const { errors } = await openApp(page, { tour: true });
  // every caption key over the first shot, in order, with its title
  const caps = await page.evaluate(() => {
    const sh = __app.attract.shots[0], out = [];
    for (let t = 0; t <= sh.dur; t += 1) { const c = __app.attractCaptionAt(sh, t); if (!out.length || out[out.length - 1].key !== c.key) out.push({ key: c.key, title: c.cap.title || '' }); }
    return out;
  });
  expect(caps.length).toBeGreaterThan(2);
  expect(new Set(caps.map(c => c.key)).size).toBe(caps.length);       // a caption never comes back
  for (const c of caps) expect(c.title, c.key).not.toBe('');
  // the editor's copy of the built-in tour has the same stops, in the same order
  const stops = await page.evaluate(() => __app.tourFromBuiltIn().spots.filter(s => s.type === 'stop').map(s => s.title));
  expect(stops.length).toBeGreaterThan(5);
  expect(stops.slice(0, caps.length)).toEqual(caps.map(c => c.title));
  // the caption on screen is the caption of that moment
  const at = await page.evaluate(() => { const sh = __app.attract.shots[0]; const t = Math.min(sh.dur - 1, 45); __app.attractGoto(0, t); return __app.attractCaptionAt(sh, t + 1).cap.title; });
  await waitSim(page, 1500);
  const dom = await page.evaluate(() => document.querySelector('#attract .at-caption').innerText);
  expect(dom.toLowerCase()).toContain(at.toLowerCase());
  expectNoErrors(errors);
});

test('every dot can be visited, and the stops that reveal the qanat open their cut', async ({ page }) => {
  const { errors } = await openApp(page, { tour: true });
  const dots = await page.evaluate(() => __app.attract.dotMap.map((m, i) => ({ i, label: m.label, reveal: !!__app.attract.shots[m.shot].reveal })));
  expect(dots.length).toBeGreaterThan(5);
  expect(await page.locator('#attract .at-dot').count()).toBeGreaterThanOrEqual(dots.length);
  const reveal = dots.filter(d => d.reveal);
  expect(reveal.length).toBeGreaterThanOrEqual(2);
  expect(reveal.some(d => /P5/.test(d.label))).toBe(true);
  for (const d of reveal) {
    await page.evaluate(j => __app.attractGotoDot(j), d.i);
    let peak = 0;
    for (let i = 0; i < 12; i++) { await waitSim(page, 500); peak = Math.max(peak, await page.evaluate(() => __app.attractRevealAt(performance.now()))); }
    expect(peak, d.label).toBeGreaterThan(0.9);
    expect(await page.evaluate(() => __app.qanatFade.k), d.label).toBeGreaterThan(0);
  }
  // a stop that reveals nothing keeps the ground closed
  const plain = dots.find(d => !d.reveal);
  await page.evaluate(j => __app.attractGotoDot(j), plain.i);
  await waitSim(page, 1500);
  expect(await page.evaluate(() => __app.attractRevealAt(performance.now()))).toBeLessThan(0.05);
  expectNoErrors(errors);
});
