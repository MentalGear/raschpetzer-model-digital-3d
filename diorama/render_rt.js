// Headless capture of the three.js real-time version (Playwright Chromium, SwiftShader / CPU GL).
//   NODE_PATH=<repo>/node_modules node render_rt.js [stills] [turntable] [--glb path]
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const BASE = process.env.BASE || 'http://127.0.0.1:8765/index.html';
const OUT = __dirname;
const args = process.argv.slice(2);
const glb = args.includes('--glb') ? args[args.indexOf('--glb') + 1] : null;

(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const log = {};
  async function open(w, h, dpr, view) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr });
    const page = await ctx.newPage();
    page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log('[page]', m.text()); });
    page.on('pageerror', (e) => console.log('[pageerror]', e.message));
    const q = `?headless&view=${view}` + (glb ? `&glb=${glb}` : '');
    await page.goto(BASE + q);
    await page.waitForFunction(() => window.diorama && window.diorama.ready(), null, { timeout: 300000 });
    return { ctx, page };
  }
  if (args.includes('stills')) {
    const { ctx, page } = await open(1600, 1000, 2, 'hero');
    for (const v of ['hero', 'cut', 'close']) {
      await page.evaluate((v) => window.diorama.view(v), v);
      await page.evaluate(() => window.diorama.frame());           // warm-up (shader compile)
      const ms = [];
      for (let i = 0; i < 3; i++) ms.push(await page.evaluate(() => window.diorama.frame()));
      log[v] = { frameMs_1600x1000_dpr2: ms.map((x) => Math.round(x)) };
      await page.locator('canvas').screenshot({ path: path.join(OUT, `rt_${v}@2x.png`) });
      console.log(v, log[v]);
    }
    log.stats = await page.evaluate(() => window.diorama.stats());
    await ctx.close();
    // also the plain 1x frame time at 1600x1000
    const o = await open(1600, 1000, 1, 'hero');
    await o.page.evaluate(() => window.diorama.frame());
    const ms1 = [];
    for (let i = 0; i < 5; i++) ms1.push(await o.page.evaluate(() => window.diorama.frame()));
    log.hero_frameMs_1600x1000_dpr1 = ms1.map((x) => Math.round(x));
    console.log('1x', ms1);
    await o.ctx.close();
  }
  if (args.includes('turntable')) {
    const { ctx, page } = await open(960, 600, +(process.env.TT_DPR || 2), 'hero');
    fs.mkdirSync(path.join(OUT, 'rt_tt'), { recursive: true });
    const t0 = Date.now();
    for (let f = 0; f < 144; f++) {
      await page.evaluate((f) => { window.diorama.turntable(f, 144); window.diorama.frame(); }, f);
      await page.locator('canvas').screenshot({ path: path.join(OUT, 'rt_tt', `f${String(f).padStart(4, '0')}.png`) });
    }
    log.turntable_s = (Date.now() - t0) / 1000;
    await ctx.close();
  }
  fs.writeFileSync(path.join(OUT, 'rt_log.json'), JSON.stringify(log, null, 2));
  await browser.close();
})();
