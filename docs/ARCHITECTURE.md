# Architecture

How the Raschpëtzer 3D app is put together: the files, the data flow, the diorama page,
tests and CI, and how the data will come from the shared `raschpetzer-database` repo.

## Overview

A static page with no build step at runtime. `index.html` loads three.js (`vendor/three.min.js`,
the global `THREE`), the baked data and terrain as plain scripts (`assets/*.js`), then the app
as **classic scripts** from `src/`, in the order `index.html` lists them. They share one global
scope: a later file uses what an earlier one declared. Styles are in `css/app.css`.

```
index.html ── vendor/three.min.js
           ── assets/geodata-*.js, buildings*.js, vectors/paths-*.js   (baked terrain, buildings, map vectors)
           ── assets/data.bundle.js                                    (window.SSOT, generated)
           ── src/params.js → data.js → … → main.js                    (the app)
```

## The scripts in `src/` (loading order)

| File | Role |
|---|---|
| `params.js` | The `params` state of every panel option, its defaults, `setParam`, the `?ui=` URL state, the frame clock `frameDt`. |
| `data.js` | Reads `window.SSOT`: `MODEL_CONFIG`, colours (`COL`, `STRATA`), `SHAFTS` / `shaftById`, timeline maths, the qanat centre line. |
| `selection.js` | The selection ring, `selectAt`, toasts, the inspector's empty state. |
| `fades.js` | Layer fades between rebuilds, terrain opacity, x-ray, cutaway planes, board-label declutter. |
| `geodata.js` | The LiDAR terrain grid (`GEO_BBOX`), sampling, scene ↔ lon/lat/masl conversions, `floorMaslAtLon` (the gallery floor). |
| `theme-board.js` | Light/dark theme, the standard strata columns and the info-board ("board look") geometry helpers. |
| `init.js` | `init()`: renderer, camera, controls, lights, first model build. |
| `model.js` | `buildParametricModel()`: terrain, contours, shafts, gallery, labels, villa, geology; `requestRebuild` coalesces rebuilds to one per frame. |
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
| `tools.js` | Measure, profile, annotations, SVG export, the old guided tour (dev mode). |
| `attract.js` | The title screen / kiosk attract mode and its built-in camera tour. |
| `tours.js` | Camera paths as geographic keys (`data/render/tour.json`), saved tours, tour scenes. |
| `tour-editor.js` | The tour editor (developer mode). |
| `attract-ui.js` | Title-tour navigation: station dots, keyboard. |
| `main.js` | `onResize`, `animate()` (the render loop). |

## Data flow

```
data/*.json  (facts)  ─┐
                       ├─ scripts/ssot.mjs (merge) ─ scripts/bake.mjs ─┬─ assets/data.bundle.js  → window.SSOT → src/
data/render/*.json  ───┘        ▲                                      └─ docs/RASCHPETZER_DATA.md  (from the facts only)
                                │
              scripts/validate.mjs = validate-facts.mjs + render checks  (bake stops on any error)
```

- **Facts** (`data/*.json`): shafts, gallery, geology, hydrology, site, poi (the places),
  osm-shafts, sources, paradata. Every value carries a `source` (record default) and, per field,
  `_prov.<field>.{source, loc, status, note}`; modelled choices point to `pd-*` paradata entries.
  These files will move to the `raschpetzer-database` repo.
- **Render config** (`data/render/*.json`): the app's presentation choices.
  `model-config` (camera, colours, scene scale, `geoBBox`), `tour` (title-tour camera path and
  walking routes), `hillshade` / `ortho` (provenance of the baked drapes), and three partial
  files merged into their fact file: `poi` (icon, colour, marker behaviour, photos; per POI by
  id), `gallery` (`boardShafts`, `boardSediment`) and `geology` (`boardProfile`), the
  illustrative traces of the site's information panel.
- **Merge rule** (`scripts/ssot.mjs`): a render file may only add keys to its fact file, never
  change one; arrays of records merge by `id`, and a render record without a fact record is an
  error. The bundle has one key per file name, in alphabetical order.
- **Validation**: `scripts/validate-facts.mjs` reads only `data/*.json` (referential integrity,
  status enum, ranges, CRS, the credibility invariants of `docs/DATA_CREDIBILITY.md`, POI
  facts, a top-level `_doc` per file). It is self-contained so it can move to the database repo
  as it is. `scripts/validate.mjs` runs it, then checks the render files (same ids, POI
  presentation keys and photo files, the tour, the diorama's copied geology values).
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
and the app's `data/shafts.json` at runtime (`build.mjs` copies that file into `dist/data/`).
`diorama.json` keeps copies of a few geology values (see its `_alignedWith`); `validate.mjs`
fails when they differ from `data/geology.json`. See `diorama/README.md`.

## Build and deploy

`npm run build` (`scripts/build.mjs`): bake (which validates), then a flat copy of `index.html`,
`vendor/`, `css/`, `src/`, `assets/`, `docs/`, `diorama/` and `data/shafts.json` into `dist/`,
with the commit SHA appended to every script and stylesheet URL for cache busting. The
**Deploy** workflow publishes `dist/` to GitHub Pages on every push to `main`.

## Tests and CI

- `npm test`: Playwright functional tests (`tests/*.spec.js`) in headless Chromium with software
  WebGL. `tests/harness.js` serves the repo from disk at a fake origin, blocks the network, runs
  a simulated clock (1/60 s per frame) and fails a test on any page error.
- `npm run test:visual:baseline [ref]` then `npm run test:visual`: screenshots of the working
  tree against screenshots made from another commit on the same machine (baselines are not
  committed). A refactor must be pixel-identical.
- **Validate SSOT** workflow (data, scripts, src, index.html changes): `validate-facts.mjs`
  alone, then `validate.mjs`, then a fresh bake that must leave the committed bundle and
  `docs/RASCHPETZER_DATA.md` unchanged.
- **Browser tests** workflow: the functional tests over four shards, and on pull requests the
  visual comparison with the base commit (not blocking).

## The database repo (planned)

The facts move to a public `raschpetzer-database` repo (see the SSOT plan): the nine fact files,
`validate-facts.mjs`, `DATA_CREDIBILITY.md` and the generated `RASCHPETZER_DATA.md`, with their
history (`git filter-repo`). This repo then consumes it:

- **Until v1:** a git submodule (e.g. `vendor/raschpetzer-database`) pinned to a commit on its
  `main`, which its own CI has validated. Moving the pin is a deliberate PR here. `bake.mjs`
  reads the facts from the submodule and the render config from `data/render/`; CI checks out
  with `submodules: true`, fails when the submodule is dirty, and runs the database's validator
  at the pinned commit before `validate.mjs`.
- **From v1.0.0:** tagged releases with sha256 checksums (`raschpetzer-data.json`, schemas,
  `manifest.json`), pinned and verified by a sync script; the path can stay, only how it is
  updated changes.
- The baked bundle must stay byte-identical across that switch (`bundle-diff.mjs`).
