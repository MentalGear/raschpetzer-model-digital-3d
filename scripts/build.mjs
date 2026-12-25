// Build a clean, self-contained static site into dist/ for deployment (e.g. GitHub Pages).
// Pipeline: validate (SSOT gate) → bake (regenerate assets/data.bundle.js + docs) → assemble dist/.
// Dependency-free (Node fs only). Usage: node scripts/build.mjs   (or: npm run build)
import { execSync } from 'node:child_process';
import {
  rmSync, mkdirSync, cpSync, copyFileSync, existsSync, statSync, readFileSync, writeFileSync, readdirSync,
} from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = new URL('../', import.meta.url);
const abs = rel => fileURLToPath(new URL(rel, ROOT));
const run = cmd => execSync(cmd, { stdio: 'inherit', cwd: abs('.') });

// 1. Validate the SSOT (fails the build on error), then bake the runtime bundle + docs.
//    bake.mjs runs validate.mjs first and stops there on invalid data, so nothing is
//    written or deployed from a dataset that fails its checks.
console.log('› validate + bake');
run('node ' + abs('scripts/bake.mjs'));

// 2. Fresh dist/ each run.
const DIST = abs('dist');
rmSync(DIST, { recursive: true, force: true });
mkdirSync(DIST, { recursive: true });
console.log('› cleared dist/');

// 3. Assemble. All refs in index.html are relative, so a flat copy works at any base path.
const copied = [];
const copyFile = (rel) => {
  const from = abs(rel);
  if (!existsSync(from)) throw new Error('missing required file: ' + rel);
  copyFileSync(from, abs('dist/' + rel));
  copied.push(rel);
};
const copyDir = (rel) => {
  const from = abs(rel);
  if (!existsSync(from)) throw new Error('missing required dir: ' + rel);
  cpSync(from, abs('dist/' + rel), { recursive: true });
  copied.push(rel + '/  (recursive)');
};

copyFile('index.html');
copyFile('manifest.json');
mkdirSync(abs('dist/vendor'), { recursive: true });
copyFile('vendor/three.min.js');   // three.js + OrbitControls (npm run vendor:three); not the database submodule
copyDir('css');      // the page's styles
copyDir('src');      // the app's ES modules (index.html loads src/main.js, which imports the rest)
copyDir('assets');   // data.bundle.js (generated), terrain + building data, images
copyDir('docs');     // the app's docs
copyDir('diorama');  // the miniature diorama page (/diorama/): its own ES-module three.js, kit glb, config
// From the database submodule (vendor/raschpetzer-database, the facts): the diorama reads the shaft
// facts at ../data/shafts.json (one source, no copy in diorama/), and the site keeps serving the
// generated knowledge base and the credibility record under docs/, where they were before the split.
const DB = 'vendor/raschpetzer-database/';
const copyFrom = (rel, to) => {
  const from = abs(DB + rel);
  if (!existsSync(from)) throw new Error('missing ' + DB + rel + ' (run: git submodule update --init)');
  mkdirSync(abs('dist/' + to).replace(/[^/]+$/, ''), { recursive: true });
  copyFileSync(from, abs('dist/' + to));
  copied.push(to + '  (from ' + DB + rel + ')');
};
copyFrom('data/shafts.json', 'data/shafts.json');
copyFrom('docs/RASCHPETZER_DATA.md', 'docs/RASCHPETZER_DATA.md');
copyFrom('docs/DATA_CREDIBILITY.md', 'docs/DATA_CREDIBILITY.md');

// 3b. Cache-busting: every <script src> and stylesheet in dist/index.html is a fixed filename that never
// changes between deploys (vendor/three.min.js, assets/data.bundle.js, ...), so a browser or
// the GitHub Pages CDN caching one under its old headers has no signal that a new deploy
// happened — it can keep serving stale JS/data indefinitely. GitHub Pages doesn't let us set
// our own Cache-Control headers, so the fix that actually works regardless of what headers it
// assigns is to make the URL itself change: append the commit SHA as a query string, which
// forces a cache miss (and a fresh fetch) on every deploy that ships a new commit.
const version = (() => {
  if (process.env.GITHUB_SHA) return process.env.GITHUB_SHA.slice(0, 12);
  try { return execSync('git rev-parse HEAD', { cwd: abs('.') }).toString().trim().slice(0, 12); }
  catch { return String(Date.now()); }   // last resort: outside git, still busts on every rebuild
})();
const indexPath = abs('dist/index.html');
const busted = readFileSync(indexPath, 'utf8').replace(
  /<script (type="module" )?src="([^"]+)"><\/script>/g,
  (whole, type, src) => /^https?:\/\//.test(src) ? whole : `<script ${type || ''}src="${src}?v=${version}"></script>`
).replace(
  /<link rel="stylesheet" href="([^"]+)">/g,
  (whole, href) => /^https?:\/\//.test(href) ? whole : `<link rel="stylesheet" href="${href}?v=${version}">`
);
writeFileSync(indexPath, busted);
// The modules import each other by relative URL ('./params.js'): version those too, or a cached
// module from the previous deploy could be paired with fresh ones. Every import of a file gets the
// same URL, so each module is still loaded (and evaluated) once.
const srcDir = abs('dist/src');
for (const f of readdirSync(srcDir).filter(f => f.endsWith('.js'))) {
  const file = srcDir + '/' + f;
  writeFileSync(file, readFileSync(file, 'utf8').replace(/(\bfrom\s*|\bimport\s*)'(\.\/[\w.-]+\.js)'/g,
    (whole, head, spec) => `${head}'${spec}?v=${version}'`));
}
console.log('› cache-busted <script src>, stylesheet and module import refs with ?v=' + version);

// 4. Report.
console.log('› copied into dist/:');
for (const c of copied) {
  const target = abs('dist/' + c.replace(/\/?\s.*$/, ''));
  let size = '';
  try { if (statSync(target).isFile()) size = ` (${statSync(target).size} bytes)`; } catch {}
  console.log('    ' + c + size);
}
console.log('✓ build complete → ' + DIST);
