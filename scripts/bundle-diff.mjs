// Compare two baked bundles (assets/data.bundle.js): are they byte-identical, and is the
// window.SSOT they define deep-equal (key order ignored)? Lists every difference, and every
// object whose keys come in a different order (which the app never depends on).
// Usage: node scripts/bundle-diff.mjs <git-ref | file> [<git-ref | file>]
//   The second side defaults to the working tree's assets/data.bundle.js.
//   e.g. node scripts/bundle-diff.mjs origin/main
// Exits 0 when the two SSOT objects are deep-equal, 1 otherwise.
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import vm from 'node:vm';

const ROOT = new URL('../', import.meta.url);
const read = spec => existsSync(spec) ? readFileSync(spec, 'utf8')
  : execFileSync('git', ['show', `${spec}:assets/data.bundle.js`], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28 });
const ssotOf = text => { const ctx = { window: {} }; vm.runInNewContext(text, ctx); return ctx.window.SSOT; };

const [a = 'HEAD', b = new URL('assets/data.bundle.js', ROOT).pathname] = process.argv.slice(2);
const ta = read(a), tb = read(b);
const A = ssotOf(ta), B = ssotOf(tb);

const diffs = [], orders = [];
const show = v => { const t = JSON.stringify(v); return t && t.length > 100 ? t.slice(0, 97) + '…' : t; };
const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
function cmp(x, y, path) {
  if (Array.isArray(x) && Array.isArray(y)) {
    if (x.length !== y.length) diffs.push(`${path}: array length ${x.length} vs ${y.length}`);
    for (let i = 0; i < Math.min(x.length, y.length); i++) cmp(x[i], y[i], `${path}[${i}]`);
    return;
  }
  if (isObj(x) && isObj(y)) {
    const kx = Object.keys(x), ky = Object.keys(y);
    for (const k of kx) if (!(k in y)) diffs.push(`${path}.${k}: only in ${a}`);
    for (const k of ky) if (!(k in x)) diffs.push(`${path}.${k}: only in ${b}`);
    const common = kx.filter(k => k in y);
    if (common.join('\u0000') !== ky.filter(k => k in x).join('\u0000')) orders.push(path);
    for (const k of common) cmp(x[k], y[k], `${path}.${k}`);
    return;
  }
  if (!Object.is(x, y)) diffs.push(`${path}: ${show(x)} vs ${show(y)}`);
}
cmp(A, B, 'SSOT');

console.log(`byte-identical: ${ta === tb ? 'yes' : 'no'}  (${ta.length} vs ${tb.length} bytes)`);
console.log(`deep-equal (key order ignored): ${diffs.length ? 'NO' : 'yes'}`);
if (orders.length) console.log(`objects with a different key order (${orders.length}):\n  ` + orders.slice(0, 40).join('\n  ') + (orders.length > 40 ? `\n  … ${orders.length - 40} more` : ''));
if (diffs.length) { console.log(`differences (${diffs.length}):\n  ` + diffs.join('\n  ')); process.exit(1); }
