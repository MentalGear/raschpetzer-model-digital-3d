// Browser tests for the app (npm test). They drive the real page in headless Chromium with
// software WebGL, served straight from the repo by tests/harness.js (no web server).
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests',
  testMatch: /.*\.spec\.js$/,
  // software WebGL is slow (a page load alone takes many seconds), and a CI runner is several
  // times slower again than a workstation
  timeout: process.env.CI ? 1_500_000 : 300_000,
  fullyParallel: true,         // every test opens its own page; CI also splits them over shards
  workers: process.env.PW_WORKERS ? +process.env.PW_WORKERS : 2,
  retries: 0,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  // Visual baselines are not committed (fonts and GL differ between machines): they are made
  // from a reference checkout on the same machine, see tests/visual.spec.js.
  snapshotPathTemplate: 'tests/__screenshots__/{arg}{ext}',
  expect: { toHaveScreenshot: { threshold: 0.1, animations: 'disabled' } },
  use: {
    viewport: { width: 900, height: 560 },   // small: software WebGL is fill-rate bound (the visual spec sets its own size)
    deviceScaleFactor: 1,
    launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'] },
  },
});
