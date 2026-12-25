# Architecture

How the Raschpëtzer 3D app is put together: the files, the data flow, the diorama page,
tests and CI, and how the facts come from the shared `raschpetzer-database` repo.

## Overview

A static page with no build step at runtime. `index.html` loads three.js (`vendor/three.min.js`,
the global `THREE`) and the baked data and terrain (`assets/*.js`, which set `window.SSOT`,
`window.BAKED_*`, `window.RASCH_*`) as classic scripts, then the app as **native ES modules**:
`<script type="module" src="src/main.js">`. Each file in `src/` imports what it uses from the
others and exports what they use; no bundler, so it runs as is on any static host (GitHub
Pages, `python3 -m http.server`). Styles are in `css/app.css`.

```
index.html ── vendor/three.min.js                                      (classic: THREE)
           ── assets/geodata-*.js, buildings*.js, vectors/paths-*.js   (classic: baked terrain, buildings, map vectors)
           ── assets/data.bundle.js                                    (classic: window.SSOT, generated)
           ── src/main.js  (module) ── imports params.js, data.js, … tour-editor.js, attract-ui.js, app-hook.js
```

**Module rules.** An imported binding is read-only, so a top-level variable is assigned only in the
file that declares it; another file changes it through a small function there (`setFrameNow`,
`setTlT`, `setHydrateControlsHook`, `stopCamAnim`, `markInteraction`, …). The modules import each
other in cycles, which ES modules allow as long as nothing reads another module's `let`/`const`
while the modules are still being evaluated. Only `params.js` and `data.js` are read that early
(the `params` defaults, `MODEL_CONFIG`, `SSOT`, `shaftById`, `REDUCE_MOTION`, `PARAM_CONTROLS`), and
they import nothing from later files, so they are always evaluated first. Keep it so: a
top-level statement that reads another module's value must read one of those two, or run inside
`init()`. `main.js` imports every module, in the order below, then calls `init()` and starts the
render loop.

## The modules in `src/` (in `main.js`'s import order)

| File | Role |
|---|---|
| `params.js` | The `params` state of every panel option, its defaults, `setParam`, the `?ui=` URL state, the frame clock `frameDt`, `REDUCE_MOTION`. |
| `data.js` | Reads `window.SSOT`: `MODEL_CONFIG`, colours (`COL`, `STRATA`), `SHAFTS` / `shaftById`, timeline maths, the qanat centre line. |
| `selection.js` | The selection ring, `selectAt`, toasts, the inspector's empty state. |
| `fades.js` | Layer fades between rebuilds, terrain opacity, x-ray, cutaway planes, board-label declutter. |
| `geodata.js` | The LiDAR terrain grid (`GEO_BBOX`), the view window (`geoView`) and the shaft positions in it (`pillarDefs`), sampling, scene ↔ lon/lat/masl conversions, `floorMaslAtLon` (the gallery floor). |
| `theme-board.js` | Light/dark theme, the standard strata columns and the info-board ("board look") geometry helpers. |
| `init.js` | `init()`: renderer, camera, controls, lights, first model build. |
| `model.js` | `buildParametricModel()`: clears the old model, then calls the builders in order (`buildTerrainSurface`, `buildContourLines`, `buildSkirtWalls`, `buildQanat` → `qanatMaterials` / `buildShafts` / `buildGallery` / `buildGalleryExtras` / `setInitialModelView`, `buildRegionLabels`, `buildContextApron`, `buildHiresInset`, `buildVilla`), then paths, POIs, geology, scale bar; `requestRebuild` coalesces rebuilds to one per frame. |
| `context.js` | The surrounding town apron, context buildings (and the HQ set), edge fades. |
| `geology.js` | The geological cross-section on the cut plane and the groundwater band. |
| `poi.js` | Points of interest: floating markers, icons, photos, walking routes, declutter. |
| `labels.js` | Text sprites (and their owned textures). |
| `ui.js` | `setupUI()`: the panel's controls and their listeners, presets. |
| `timeline.js` | The timeline slider, era bands and playback. |
| `camera.js` | `flyTo`, `camSet`, `camBlend`, preset views, the nav pad. |
| `inspector.js` | Picking, hover tooltips, the info panel for shafts, strata and hotspots (fact rows with citations). |
| `site-details.js` | The villa reconstruction, shaft covers and markers. |
| `panels.js` | Villa / POI / spot panels, modals, the lightbox. |
| `tools.js` | Measure, profile, annotations, SVG export. |
| `attract.js` | The title screen / kiosk attract mode: the player every tour plays on, and the built-in tour's shots (`buildAttractShots`: framing and texts from `data/render/tour.json` `shots`, targets from the scene); `playTourNow` plays any saved-format tour. |
| `tours.js` | Camera paths as geographic keys (`data/render/tour.json`), saved tours, tour scenes; tours made from other things: the built-in tour for the editor (`tourFromBuiltIn`), the developer-mode shaft-by-shaft tour (`tourFromShafts`). |
| `tour-editor.js` | The tour editor (developer mode). |
| `attract-ui.js` | Title-tour navigation: station dots, keyboard. |
| `app-hook.js` | `window.__app`: the getters through which the tests reach the app (never read by the app). |
| `main.js` | `onResize`, `animate()` (the render loop). |

## Data flow

```
vendor/raschpetzer-database/data/*.json  (facts, git submodule) ─┐
                                                                ├─ scripts/ssot.mjs (merge) ─ scripts/bake.mjs ─ assets/data.bundle.js → window.SSOT → src/
data/render/*.json  (render config) ────────────────────────────┘        ▲
                                                                         │
     scripts/validate.mjs = the database's scripts/validate.mjs + render checks  (bake stops on any error)
```

- **Facts** (`vendor/raschpetzer-database/data/*.json`, the database repo as a git submodule,
  see below): shafts, gallery, geology, hydrology, site, poi (the places), osm-shafts, sources,
  paradata. Every value carries a `source` (record default) and, per field,
  `_prov.<field>.{source, loc, status, note}`; modelled choices point to `pd-*` paradata entries.
  The knowledge base `docs/RASCHPETZER_DATA.md` is generated there (its `scripts/build-docs.mjs`).
- **Render config** (`data/render/*.json`): the app's presentation choices.
  `model-config` (camera, colours, scene scale, `geoBBox`), `tour` (title-tour camera path, the
  built-in tour's shots, walking routes), `hillshade` / `ortho` (provenance of the baked drapes), and three partial
  files merged into their fact file: `poi` (icon, colour, marker behaviour, photos; per POI by
  id), `gallery` (`boardShafts`, `boardSediment`) and `geology` (`boardProfile`), the
  illustrative traces of the site's information panel.
- **Merge rule** (`scripts/ssot.mjs`): a render file may only add keys to its fact file, never
  change one; arrays of records merge by `id`, and a render record without a fact record is an
  error. The bundle has one key per file name, in alphabetical order.
- **Validation**: `scripts/validate.mjs` first runs the database's own validator
  (`vendor/raschpetzer-database/scripts/validate.mjs`: JSON Schemas, citation rules,
  referential integrity, status enum, ranges, CRS, the credibility invariants of its
  `docs/DATA_CREDIBILITY.md`, POI facts) and stops if the facts fail. Then it checks the render
  files (same ids, POI presentation keys and photo files, the tour, the diorama's copied
  geology values). The database's validator needs `ajv`, a dev dependency here too: Node finds
  it in this repo's `node_modules`.
- **Single-sourced values** shared by the app and the validator: the grade-line anchor
  (`gallery.floorAnchorShaft` → that shaft's surveyed floor and position) and the terrain
  extent (`model-config.geoBBox`, also read by the `bake-*.mjs` map scripts).
- **Comparing bundles**: `node scripts/bundle-diff.mjs <git-ref>` says whether the working
  tree's bundle is byte-identical to the one at that ref and whether `window.SSOT` is deep-equal.

The terrain, buildings and map drapes in `assets/` come from separate one-off bakes
(`scripts/bake-*.mjs`, `sample-lidar.mjs`, `bake-buildings3d.py`; the raw LiDAR cache is
`data/lidar/`, which stays in the app). They need the network and are committed.

## The diorama page (`diorama/`)

A standalone page at `/diorama/`: a miniature of shaft P5 under construction, with its own
ES-module three.js r187 and a kit `.glb`. It reads its own config `diorama/data/diorama.json`
and the shaft facts at `../data/shafts.json` at runtime. That URL is served from the
submodule (`vendor/raschpetzer-database/data/shafts.json`) everywhere: `build.mjs` copies the
file into `dist/data/`, the Vite dev server maps `/data/<file>.json` to the submodule
(`vite.config.js`), and so does the test harness (`tests/harness.js`). `diorama.json` keeps
copies of a few geology values (see its `_alignedWith`); `validate.mjs` fails when they differ
from the database's `geology.json`. See `diorama/README.md`.

## Build and deploy

`npm run build` (`scripts/build.mjs`): bake (which validates), then a flat copy of `index.html`,
`vendor/three.min.js`, `css/`, `src/`, `assets/`, `docs/` and `diorama/` into `dist/`, plus,
from the submodule, `data/shafts.json` (for the diorama) and `docs/RASCHPETZER_DATA.md` and
`docs/DATA_CREDIBILITY.md` (so the site keeps serving them where it did). The commit SHA is
appended to every script and stylesheet URL, and to every module import in `dist/src/`
(`from './params.js?v=<sha>'`), for cache busting. The
**Deploy** workflow publishes `dist/` to GitHub Pages on every push to `main`.

## Tests and CI

- `npm test`: Playwright functional tests (`tests/*.spec.js`) in headless Chromium with software
  WebGL. `tests/harness.js` serves the repo from disk at a fake origin, blocks the network, runs
  a simulated clock (1/60 s per frame) and fails a test on any page error. The specs reach the
  app only through `window.__app` (`src/app-hook.js`), never through page globals; a name a test
  needs is added there first.
- `npm run test:visual:baseline [ref]` then `npm run test:visual`: screenshots of the working
  tree against screenshots made from another commit on the same machine (baselines are not
  committed). A refactor must be pixel-identical.
- **Validate SSOT** workflow (data, scripts, src, index.html, submodule changes): the submodule
  must be checked out, clean and at the pinned commit (`git submodule status` shows no `+`, `-`
  or `U`); then the database's validator alone, then `validate.mjs`, then a fresh bake that
  must leave the committed bundle unchanged.
- Every workflow checks out with `submodules: true`. `test:visual:baseline` unpacks the base
  commit with `git archive`, which leaves submodules empty, so it unpacks the database at the
  commit that the base pins (the harness falls back to the working tree's submodule).
- **Browser tests** workflow: the functional tests over four shards, and on pull requests the
  visual comparison with the base commit (not blocking).

## The database repo

The facts live in the public
[`raschpetzer-database`](https://github.com/MentalGear/raschpetzer-database) repo: the nine
fact files, their JSON Schemas, the validator, `DATA_CREDIBILITY.md`, the generator of
`RASCHPETZER_DATA.md` and the changelog. They were moved there with their history
(`git filter-repo`). This repo consumes it:

- **Until v1:** a git submodule at `vendor/raschpetzer-database` pinned to a commit on its
  `main`, which its own CI has validated. Contributors run `git submodule update --init`.
  Moving the pin is a deliberate PR here (move the submodule, bake, commit both). A fact is
  changed by a PR in the database repo, never in the submodule. `bake.mjs` reads the facts
  from the submodule and the render config from `data/render/`.
- **From v1.0.0:** tagged releases with sha256 checksums (`raschpetzer-data.json`, schemas,
  `manifest.json`), pinned and verified by a sync script; the path can stay, only how it is
  updated changes.
- The baked bundle must stay byte-identical across such a switch (`bundle-diff.mjs`); the
  move to the submodule left it byte-identical.
