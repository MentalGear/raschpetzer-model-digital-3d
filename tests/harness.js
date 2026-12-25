// Shared test harness.
//
// - The app is served from disk through a routed fake origin (http://app.local/), so no web
//   server is needed. APP_ROOT points at another checkout to test that one instead (the visual
//   spec uses it to make its baselines from a reference commit).
// - A simulated clock: every animation frame advances performance.now() by exactly 1/60 s, so
//   the app's fades and camera moves run the same number of steps however slow software WebGL
//   renders. waitSim() waits in that clock; holdSim() stops it at an exact frame (the page keeps
//   drawing, so late textures still appear) for a screenshot that is the same on every run.
// - Page errors and console errors are collected; expectNoErrors() fails a test on any.
//
// The specs reach the app's state and functions (params, attract, layerFades, …) only through
// window.__app (src/app-hook.js), never as page globals. Until the app has set it up, and for a
// reference commit older than the hook (the visual baselines), __app falls back to looking each
// name up in the page's global scope, which a classic-script app of that age exposes.
import path from 'node:path';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect } from '@playwright/test';

export const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const APP_ROOT = process.env.APP_ROOT ? path.resolve(process.env.APP_ROOT) : REPO;
const ORIGIN = 'http://app.local';
const READY_MS = 240_000;

function appHook() {
  // window.__app as the app sets it; before that (or in a commit without the hook), a stand-in that
  // reads the page's globals by name and gives undefined for a name not (yet) declared
  let real = null;
  const fallback = new Proxy({}, { get: (_, k) => { if (typeof k !== 'string') return undefined; try { return (0, eval)(k); } catch { return undefined; } } });
  Object.defineProperty(window, '__app', { configurable: true, get: () => real || fallback, set: v => { real = v; } });
}

function simClock() {
  let T = 1000;
  window.__simT = T;
  window.__simHoldAt = null;   // set by holdSim(): the clock stops there, frames keep being drawn
  performance.now = () => T;
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = cb => raf(() => {
    if (window.__simHoldAt == null || T < window.__simHoldAt) T += 1000 / 60;
    window.__simT = T;
    cb(T);
  });
}

// /data/<file>.json is served from the database submodule when the app has no such file, as
// dist/ does (scripts/build.mjs copies it there): the diorama reads /data/shafts.json. A checkout
// without the submodule's files (a visual baseline unpacked with git archive) falls back to this
// repo's submodule.
const DB_SUB = 'vendor/raschpetzer-database';
function factFile(rel) {
  const m = /^\/data\/([a-z0-9-]+\.json)$/.exec(rel);
  if (!m || existsSync(path.join(APP_ROOT, rel))) return null;
  for (const root of [APP_ROOT, REPO]) {
    const f = path.join(root, DB_SUB, 'data', m[1]);
    if (existsSync(f)) return f;
  }
  return null;
}

/**
 * Serve APP_ROOT at http://app.local/ for this page, and block every other http(s) request.
 * openApp() calls it; a spec that opens another page of the site (the diorama) calls it itself.
 * @param {import('@playwright/test').Page} page
 */
export async function serveApp(page) {
  await page.route(ORIGIN + '/**', route => {
    const u = new URL(route.request().url());
    const rel = decodeURIComponent(u.pathname);
    const file = path.join(APP_ROOT, rel);
    if (!file.startsWith(APP_ROOT)) return route.fulfill({ status: 403 });
    return route.fulfill({ path: factFile(rel) || file }).catch(() => route.fulfill({ status: 404 }).catch(() => {}));
  });
  // nothing else may be fetched: the app must work offline, and tests must not depend on the network
  await page.route(u => !u.href.startsWith(ORIGIN) && /^https?:/.test(u.href), route => route.abort());
}
export const APP_ORIGIN = ORIGIN;

/**
 * Open the app and wait until it is ready.
 * @param {import('@playwright/test').Page} page
 * @param {{ tour?: boolean, ui?: object, cam?: number[], query?: string }} [opts]
 *   tour: true leaves the title-screen tour running (the app's default); otherwise the page opens
 *   in the explore view (?ui={"attractMode":false}). ui: more ?ui= overrides. cam: ?cam= pose.
 * @returns {Promise<{ errors: string[] }>}
 */
export async function openApp(page, opts = {}) {
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 300)); });
  // requests in flight, for waitNetworkQuiet (Playwright's own 'networkidle' never settles with routed requests)
  const net = page.__net = { inflight: 0, last: Date.now() };
  page.on('request', () => { net.inflight++; net.last = Date.now(); });
  const done = () => { net.inflight = Math.max(0, net.inflight - 1); net.last = Date.now(); };
  page.on('requestfinished', done); page.on('requestfailed', done);
  await serveApp(page);
  await page.addInitScript(appHook);
  await page.addInitScript(simClock);
  const ui = Object.assign({}, opts.tour ? {} : { attractMode: false }, opts.ui || {});
  const q = new URLSearchParams();
  if (Object.keys(ui).length) q.set('ui', JSON.stringify(ui));
  if (opts.cam) q.set('cam', opts.cam.join(','));
  const qs = q.toString() + (opts.query ? '&' + opts.query : '');
  await page.goto(ORIGIN + '/index.html' + (qs ? '?' + qs : ''));
  if (opts.tour) {
    await page.waitForFunction(() => __app.attract && __app.attract.on && __app.attract.shots.length
      && !document.getElementById('loading'), null, { timeout: READY_MS });
  } else {
    await page.waitForFunction(() => __app.geodata && __app.geodata.ready
      && __app.modelGroup && __app.modelGroup.children.length > 5 && !document.getElementById('loading'), null, { timeout: READY_MS });
  }
  return { errors };
}

/** Wait `ms` of the app's simulated clock (ms / 16.67 rendered frames). */
export async function waitSim(page, ms) {
  const t0 = await page.evaluate(() => window.__simT);
  await page.waitForFunction(t => window.__simT >= t, t0 + ms, { timeout: 600_000, polling: 100 });
}

/**
 * Run `action` (a function for page.evaluate, with `arg`) and stop the simulated clock exactly
 * `ms` after it, in the same frame as the action, so the frame reached does not depend on how fast
 * the machine renders. Frames keep being drawn at that instant. releaseSim() lets time run again.
 */
export async function holdSim(page, ms, action, arg) {
  const src = action ? action.toString() : '() => {}';
  const at = await page.evaluate(([src, arg, ms]) => {
    (0, eval)('(' + src + ')')(arg);
    return (window.__simHoldAt = window.__simT + ms);
  }, [src, arg, ms]);
  await page.waitForFunction(t => window.__simT >= t, at, { timeout: 600_000, polling: 100 });
}
export function releaseSim(page) {
  return page.evaluate(() => { window.__simHoldAt = null; });
}

/** Wait until the page has had no request in flight for `quietMs` (textures and lazy scripts are in). */
export async function waitNetworkQuiet(page, quietMs = 1200) {
  const net = page.__net;
  for (let t0 = Date.now(); Date.now() - t0 < 120_000;) {
    if (net.inflight === 0 && Date.now() - net.last >= quietMs) return;
    await page.waitForTimeout(100);
  }
  throw new Error('the page never stopped loading (' + net.inflight + ' requests in flight)');
}

/** Flip a panel checkbox the way a click does (fires its change listener). */
export function toggle(page, id) {
  return page.evaluate(id => {
    const e = document.getElementById(id);
    if (!e) throw new Error('no control #' + id);
    e.checked = !e.checked;
    e.dispatchEvent(new Event('change', { bubbles: true }));
  }, id);
}

/** Set a select / slider value the way the user does (fires input and change). */
export function setValue(page, id, value) {
  return page.evaluate(([id, value]) => {
    const e = document.getElementById(id);
    if (!e) throw new Error('no control #' + id);
    e.value = value;
    e.dispatchEvent(new Event('input', { bubbles: true }));
    e.dispatchEvent(new Event('change', { bubbles: true }));
  }, [id, value]);
}

/** Leave the title-screen tour for the explore view, and keep it from starting again. */
export async function leaveTour(page) {
  await page.evaluate(() => { if (__app.attract.on) __app.stopAttract(); __app.params.attractMode = false; });
  await waitSim(page, 2500);
}

/** Wait until every map-layer fade has finished and the qanat fade has settled. */
export async function waitFadesDone(page) {
  await page.waitForFunction(() => __app.layerFades.length === 0 && (__app.qanatFade.k === 0 || __app.qanatFade.k === 1), null, { timeout: 120_000, polling: 100 });
}

export function expectNoErrors(errors) {
  expect([...new Set(errors)], 'page errors').toEqual([]);
}
