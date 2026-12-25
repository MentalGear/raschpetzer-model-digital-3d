// Make the visual baselines from a reference commit, on this machine.
// Usage: npm run test:visual:baseline [git-ref]      (default: origin/main)
// The commit's files are unpacked into a temporary folder (git archive — the working tree is not
// touched) and served to tests/visual.spec.js with --update-snapshots. Then `npm run test:visual`
// compares the working tree with those pictures.
import { execSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('../', import.meta.url));
const ref = process.argv[2] || 'origin/main';
const sha = execSync(`git rev-parse --verify ${JSON.stringify(ref + '^{commit}')}`, { cwd: REPO }).toString().trim();
const dir = mkdtempSync(join(tmpdir(), 'rasch-baseline-'));
try {
  console.log(`› baseline from ${ref} (${sha.slice(0, 9)})`);
  execSync(`git archive ${sha} | tar -x -C ${JSON.stringify(dir)}`, { cwd: REPO, stdio: 'inherit' });
  // git archive leaves a submodule empty: unpack the database (vendor/raschpetzer-database) at the
  // commit this ref pins, when the local submodule has it (otherwise tests/harness.js falls back to
  // the working tree's submodule for the few files it serves from there).
  const [, type, pin] = execSync(`git ls-tree ${sha} vendor/raschpetzer-database`, { cwd: REPO }).toString().trim().split(/\s+/);
  if (type === 'commit') {
    try {
      execSync(`set -o pipefail; git -C vendor/raschpetzer-database archive ${pin} | tar -x -C ${JSON.stringify(join(dir, 'vendor/raschpetzer-database'))}`,
        { cwd: REPO, stdio: ['ignore', 'inherit', 'pipe'], shell: '/bin/bash' });
    } catch { console.warn(`› the database submodule has no commit ${pin.slice(0, 9)}; serving the working tree's facts instead`); }
  }
  rmSync(join(REPO, 'tests/__screenshots__'), { recursive: true, force: true });
  const r = spawnSync('npx', ['playwright', 'test', '--grep', '@visual', '--workers=1', '--update-snapshots'],
    { cwd: REPO, stdio: 'inherit', env: { ...process.env, APP_ROOT: dir } });
  process.exitCode = r.status ?? 1;
} finally {
  rmSync(dir, { recursive: true, force: true });
}
