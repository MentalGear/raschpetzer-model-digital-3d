// Assemble the app's SSOT from its two halves:
//   vendor/raschpetzer-database/data/*.json  facts, sources, paradata, provenance: the database repo,
//                                            a git submodule pinned to a commit (git submodule update --init)
//   data/render/*.json                       presentation choices the app makes (camera, colours, board look, tour paths, ...)
// A render file with the same name as a fact file is merged into it; a render file without one
// (model-config, tour, hillshade, ortho) becomes its own SSOT key. Used by bake.mjs and validate.mjs.
import { readFileSync, readdirSync, existsSync } from 'node:fs';

export const ROOT = new URL('../', import.meta.url);
export const DB_DIR = new URL('vendor/raschpetzer-database/', ROOT);
export const FACTS_DIR = new URL('data/', DB_DIR);
export const RENDER_DIR = new URL('data/render/', ROOT);

// Stop with a clear message when the submodule has not been checked out.
export function requireDatabase() {
  if (!existsSync(new URL('scripts/validate.mjs', DB_DIR)) || !existsSync(FACTS_DIR)) {
    console.error('The facts are in the git submodule vendor/raschpetzer-database, which is not checked out.\n'
      + 'Run: git submodule update --init');
    process.exit(1);
  }
}

// Every *.json directly in a directory (not its sub-directories), by name without ".json".
export function loadJsonDir(dir) {
  const out = {};
  for (const f of readdirSync(dir).filter(f => f.endsWith('.json')).sort())
    out[f.slice(0, -5)] = JSON.parse(readFileSync(new URL(f, dir), 'utf8'));
  return out;
}

const isObj = v => v && typeof v === 'object' && !Array.isArray(v);

// Merge a render node into a fact node. Render may ADD keys, never change a fact: a key present
// in both must be an object (merged recursively) or an array of records with "id" (merged
// record by record). Anything else is a conflict and throws. Fact key order comes first, then
// the keys the render file adds. Inputs are not modified.
export function mergeRender(fact, render, path) {
  if (isObj(fact) && isObj(render)) {
    const out = { ...fact };
    for (const [k, v] of Object.entries(render))
      out[k] = k in fact ? mergeRender(fact[k], v, `${path}.${k}`) : v;
    return out;
  }
  if (Array.isArray(fact) && Array.isArray(render) && render.every(r => isObj(r) && typeof r.id === 'string')) {
    const byId = new Map(render.map(r => [r.id, r]));
    const factIds = new Set(fact.map(r => r && r.id));
    for (const id of byId.keys())
      if (!factIds.has(id)) throw new Error(`${path}: render record "${id}" has no fact record with that id`);
    return fact.map(r => {
      if (!r || !byId.has(r.id)) return r;
      const { id, ...add } = byId.get(r.id);   // the id only says which record; it is not a key to add
      return mergeRender(r, add, `${path}[${id}]`);
    });
  }
  throw new Error(`${path}: set in both the fact file and the render file (render may only add keys)`);
}

// The full SSOT, one key per file name, in alphabetical order (the order bake.mjs always used).
export function assemble(facts, render) {
  const ssot = {};
  for (const name of [...new Set([...Object.keys(facts), ...Object.keys(render)])].sort()) {
    if (!(name in render)) ssot[name] = facts[name];
    else if (!(name in facts)) ssot[name] = render[name];
    else {
      const { _doc, ...r } = render[name];   // the render file's own _doc describes the split, not the data
      ssot[name] = mergeRender(facts[name], r, name);
    }
  }
  return ssot;
}

export function loadSSOT() {
  requireDatabase();
  const facts = loadJsonDir(FACTS_DIR), render = loadJsonDir(RENDER_DIR);
  return { facts, render, ssot: assemble(facts, render) };
}
