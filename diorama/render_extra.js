// one extra still: NODE_PATH=... node render_extra.js <view> "<extra query>" <out.png>
const { chromium } = require('playwright');
(async () => {
  const [view, extra, out] = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const c = await b.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 2 });
  const p = await c.newPage(); p.on('pageerror', (e) => console.log('[pageerror]', e.message));
  await p.goto(`http://127.0.0.1:8765/index.html?headless&view=${view}${extra}`);
  await p.waitForFunction(() => window.diorama && window.diorama.ready(), null, { timeout: 300000 });
  await p.evaluate(() => window.diorama.frame()); await p.evaluate(() => window.diorama.frame());
  await p.locator('canvas').screenshot({ path: out });
  console.log(JSON.stringify(await p.evaluate(() => { const s = window.diorama.stats(); return { shaft: s.shaft, depth: s.depth, platforms: s.platforms, shown: s.platformsShown, notes: s.platformNotes, rings: s.rings }; })));
  await b.close();
})();
