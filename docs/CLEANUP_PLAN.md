# Raschpëtzer 3D — cleanup plan

Read-only review of `/home/user/raschpetzer-model-digital-3d` at `cd79f1a` plus the uncommitted working-tree `index.html` (12,243 lines, 871 KB) as it stood at review time.

**Line numbers** refer to that working-tree snapshot. Other agents are editing `index.html`, so lines will drift; function and constant names are the stable anchors.

**How findings were checked.** Everything below is from reading the code and from static greps/scripts over it. I ran `node scripts/validate.mjs` (passes, 1 warning) and compared the committed bundle with the data in memory (in sync). I did not run the app or the Playwright scripts, so behavioural bugs are marked "by code reading".

---

## Summary

- **The single file is past its limit, but a low-risk split exists.** `index.html` holds 1,200 lines of CSS, 590 lines of HTML and about 10,400 lines of JS in one classic `<script>` (388 top-level functions). `buildParametricModel()` is 1,410 lines and `setupUI()` is 919. Because it is one classic script, it can be cut into ordered classic script files with no semantic change, and converted to ES modules later.
- **Every UI option is described in up to eight hand-maintained places**, and they have already drifted. A declarative registry removes about 300 lines and one confirmed class of bug.
- **Text-label textures leak on every model rebuild**, and sliders rebuild the whole model on every `input` tick.
- **The render loop draws every frame unconditionally**, at uncapped device pixel ratio, with several DOM layout reads per frame.
- **There are no committed tests.** The scratch Playwright scripts reach into script globals, so they must land in the repo *before* any structural refactor, to act as the safety net.
- **The data pipeline is sound.** Its gaps are narrow: no check that the committed bundle is fresh, no schema for `tour.json`/`poi.json`, and two constants duplicated between validator and app.

Recommended order: tests first, then mechanical file split, then the param registry, then lifecycle/perf, then ES modules.

---

## Findings

### 1. Architecture and structure

| # | Finding | Where |
|---|---|---|
| A1 | One classic `<script>` of ~10,400 lines; CSS and HTML inline in the same file. 70 commits have touched `index.html`; parallel agents conflict on it by construction. | `index.html:23-1225` (CSS), `1242-1827` (HTML), `1828-12241` (JS) |
| A2 | `buildParametricModel()` builds terrain, contours, skirt, shafts and gallery, labels, apron, hi-res inset, villa, geology and scale bar in one 1,410-line function. Its own section comments mark the seams. | `3639-5049`; sections at `3676`, `3767`, `3895`, `3973`, `4762`, `4790`, `4816`, `4879`, `5012`, `5016` |
| A3 | `setupUI()` is 919 lines and contains the preset system, the hydrate function and ~35 near-identical one-line listeners. | `6723-7642` |
| A4 | Eight blocking classic scripts load in `<head>` before first paint, about 4.8 MB of JS, of which `buildings3d-context.js` is 3.0 MB. | `1226-1240` |
| A5 | Three tour systems coexist: a hidden shaft-by-shaft "Guided tour", the built-in title-screen tour, and saved user tours. The built-in tour has its own shot builder and is separately converted to the saved format. | `9163-9217`; `buildAttractShots` `10050`; `userTourShot` `10955`; `tourFromBuiltIn` `11052` |
| A6 | README project structure is stale: it lists `vendor/OrbitControls.js` (gone), omits `tour.json`, `osm-shafts.json`, `hillshade.json`, `ortho.json`, `data/lidar/`, `build.mjs`, and says `bun run build` deploys "by serving the repo root" while the deploy section says `dist/`. | `README.md:110-133`, `:205` |

**Natural module boundaries** (by current position and function names):

| Module | Lines | Contents |
|---|---|---|
| `params` | 1844-2045 | `params`, `DEFAULT_PARAMS`, `paramsDiff`, `setParamsURL`, `parseParamsFromURL`, `scheduleParamsURLWrite` |
| `ssot` | 2046-2160 | `SSOT`, `MODEL_CONFIG`, `COL`, `STRATA`, `mutedColor`, timeline maths (`sliderToYear`, `shaftTimeState`, `timelineEventAt`), `fitLine`, `qanatCenterlineAt` |
| `geo` | 2877-3333, 3459-3472 | `loadGeoData`, `sampleGeo`, `recomputeGeoView`, `getTerrainHeight`, `geoToScene`, `sceneXToLon`, `sceneZToLat`, `maslToY`, `metersPer*Unit`, `floorMaslAtLon`, `metersToYDepth` |
| `selection` | 2194-2407 | `selectAt`, `updateSelectionMarker`, selection/camera URL helpers |
| `fades` | 2484-2876 | `applyTerrainOpacity`, `applyXrayMode`, cutaway planes, `fade*`, `rebuildFaded`, `updateQanatFade`, `applyEffectiveSubsurfaceOpacity` |
| `theme` | 3334-3396 | `applyTheme`, `sceneBackgroundColor`, `sceneRadius` |
| `board` | 3397-3458, 2408-2434 | `boardBands`, `boardMat`, `strataColors`, `declutterBoardLabels` |
| `model/*` | 3639-5048 | split `buildParametricModel` into `buildTerrain`, `buildContours`, `buildSkirt`, `buildQanat`, `buildRegionLabels`, `buildApron`, `buildInset`, `buildVilla` |
| `context` | 5049-5551 | `addContextApron`, buildings (`act3d*`, `updateBuildings`, `updateBuildingFade`), `edgeFade*` |
| `geology` | 5636-5879 | `addGeology`, `flowArrow` |
| `poi` | 5880-6549 | `drawPoiIcon`, `addPois`, `updatePoiScales`, `updateFarView`, `updateMountainName`, walkway, `declutterPois` |
| `labels` | 6620-6722 | `titleCase`, `createTextSprite`, `createCrispTextSprite` |
| `ui` | 6723-7806 | `setupUI`, presets, timeline UI |
| `camera` | 7807-8196 | `flyTo`, `camSet`, `camBlend`, views, nav pad, zoom-to-cursor, readout |
| `inspector` | 8197-8596, 8923-9162 | picking, `render*Panel`, lightbox, modals |
| `shafts` | 8597-8765 | covers and markers |
| `villa` | 8766-8922 | `villaKit`, `buildVillaHouse`, `updateVillaLook` |
| `tools` | 9218-9967 | annotations, SVG export, measure, profile |
| `attract` | 10027-10636 | title-screen tour, `renderAttractFrame`, `updateTourCut` |
| `tours` | 10637-11138 | tour paths, scenes, library, photos, `userTourShot` |
| `tour-editor` | 11139-11993 | every `te*` function, `initTourEditor` |
| `main` | 3473-3638, 12158-12243 | `init`, `onResize`, `animate` |

### 2. Dead code and duplication

| # | Finding | Where |
|---|---|---|
| D1 | **Non-GeoData terrain path is dead.** The comment says "GeoData (LiDAR) is the only terrain source" and the baked grid always ships as a blocking script, yet 26 `terrainSource` checks, 28 `geodata.ready` branches, a live fetch to `api.opentopodata.org`, a `localStorage` cache (`geodata_v1`) and a procedural fallback remain. | `1851`; `fetchDemGrid` `3138`; `loadGeoData` steps 2-3 `3202-3232`; `buildFallbackGeo` `3111`; `QSCALE`/`modelPos` fallbacks (12 and 19 references) |
| D2 | **Hidden features still wired and initialised.** Annotations and the old Guided tour sit in a `display:none` row "hidden for now"; the flow animation checkbox is `display:none`, yet `updateFlow(now)` runs every frame. | row `1599-1603`; `initTour` `9201`; annotations `9218-9359`; `param-flowanim` `1483`; flow `9968-10026`; call `12190` |
| D3 | **Draped-text leftover.** `mountainName` is documented as "write the name into the hillside"; it now toggles a DOM pill (`#site-label`). `updateMountainName()` still declares an unused `const dist = 0`. | `1887`; `6242`; `6343-6377` (`dist` at `6352`) |
| D4 | Empty function kept "for future" and still called. | `updateControlVisibility` `7807-7811`; called at `7627` |
| D5 | Unreferenced functions (defined, never called): `recenterPivotOnQanat`, `geoDistM`, `compassWord`. | `8039`, `10163`, `10167` |
| D6 | Unreferenced constants: `BASE_DEPTH`, `QANAT_LAT_N`, `TL_KIND_LABEL`, `TL_ANCIENT`. | `2061`, `2116`, `7635`, `7638` |
| D7 | Params with no reader beyond their own definition: `qanatFront` is read once and has no control; `hqBuildings` duplicates the `hqAssets` expression verbatim and is only OR-ed with it; `buildingsGhostTown` is written in two places and never read (the code reads `otherBuildings`); `plateauHeight`, `baseY`, `terrainSource` are constants parked in `params`. | `1916`/`3043`; `1892-1893`/`5120`; `1891`/`7266`/`10854`; `1845-1851` |
| D8 | Stale CSS: `.btn-grid` (3 rules), `#attract .at-grain`, `#info-close`. The `s-documented` etc. classes are generated (`statusBadge`, `8385`) and are **not** dead. | `425-431`, `827`, `594` |
| D9 | Four near-identical horizontal-scale helpers: `metersPerXUnit` and `metersPerUnitH` differ only in the latitude used for the cosine. `111320` appears 13 times. | `5552`, `6193`, `9697`, `3265` |
| D10 | The exponential-ease block (`dt = min(0.1, …); k += (goal-k)*(1-exp(-dt*r)); snap`) is hand-copied in six systems. | `2820`, `5276`, `6218`, `8639`, `8727`, `8893` |
| D11 | The material-array idiom `Array.isArray(o.material) ? … : […]` appears 8 times; the dispose traversal is written out twice. | `disposeTree` `2785` vs `3645-3648` |
| D12 | Screen-projection code is duplicated: `projectToScreen` exists but 12 call sites inline `.project(camera)` plus the pixel conversion. | `9717`; e.g. `2417-2419`, `5284-5290`, `6353-6360` |
| D13 | `MODEL_CONFIG = SSOT.modelConfig \|\| SSOT['model-config']`: the bake only ever emits `model-config`. | `2040` |
| D14 | 22 HTML ids are referenced by neither JS nor CSS (`grp-xray`, `row-aux`, `row-steps`, `grp-camera`, …). Harmless, but several look like hooks for removed conditional visibility. | HTML `1242-1827` |

### 3. State and plumbing

A panel option is currently declared in these places:

1. `params` default (`1844`)
2. HTML control with a hard-coded default `checked`/`value`
3. its listener in `setupUI` (35 are trivial `params.x = …; rebuildFaded()`)
4. `PRESET_BASELINE` (`7405`, 41 ids)
5. `PRESET_SETTERS` (`7421`, 41 ids)
6. `PRESET_LABELS` (`7465`)
7. `PARAM_GETTERS` (`7483`, 70 ids)
8. `TOUR_SCENE_KEYS` (`10779`, 51 keys), `SCENE_LIVE_KEYS` (`10787`), `TOUR_KEY_CONTROLS` (`10790`)
9. `PARAMS_URL_EXCLUDE` (`1947`)

| # | Finding | Where |
|---|---|---|
| S1 | **Confirmed drift (by code reading): `param-contour-lines` has no entry in `PARAM_GETTERS`.** It is the only real option control without one. A `?ui={"showContourLines":false}` link, or a tour scene that turns contours off, builds the model correctly but leaves the checkbox ticked. `applyScene` hides the sub-group but never sets `.checked`. | `1422`; `6884`; `7483-7554`; `10857` |
| S2 | Presets claim to be "a FULL scene description … deterministic no matter what state", but `PRESET_BASELINE` omits 29 controls that `PARAM_GETTERS` knows, including `showBuildings`, `otherBuildings`, `showQanat`, `xrayOpacity`, `contourSpacing`, `poiScale`, the cutaways and `showContourLines`. A preset applied after those were changed is not deterministic. | comment `7397-7404`; `7405-7420` |
| S3 | Two apply paths with different rules. `applyPreset` sets DOM and params per id and always calls `rebuildFaded()`. `applyScene` sets params, re-hydrates all controls, then repeats conditional-visibility logic by hand that `syncConditionalOptions()` already owns. | `7597-7620`; `10847-10865` |
| S4 | The title-screen tour writes to `params` directly and relies on `viewSnapshot`/`viewRestore` to undo it. The debounced `?ui=` writer has no guard for this in the delegated listener, so correctness depends on call order. | `10300-10302`; `10816-10829`; `2005-2010` |
| S5 | Sliders rebuild the entire model on every `input` event: `bind()` and the `vExag`/`surround` listeners call `buildParametricModel()` per tick. 18 direct `buildParametricModel()` and 24 `rebuildFaded()` calls sit in `setupUI` with no documented rule for which to use. | `6724-6736`, `6744-6748`, `6798-6804` |
| S6 | Opacity ownership is spread over seven ad-hoc `material.userData` keys with implicit precedence: `baseOpacity`, `_baseOp`, `_fadeTr`, `_collarOp`, `_stubOp`, `_smOp`, `boardInk`. `updateShaftCovers` and `updateVillaLook` each have to check `_fadeTr == null` to avoid fighting the layer fade. | `2757-2783`, `2831-2852`, `8651-8656`, `8905-8915` |

**Proposed registry.** One table, everything else derived:

```js
const PARAM_DEFS = {
  showGeology:    { def: true,  control: 'param-geology',         apply: 'rebuild', preset: true, tour: true },
  terrainOpacity: { def: 1.0,   control: 'param-terrain-opacity', apply: applyTerrainOpacity,
                    label: ['lbl-terrain-opacity', v => v.toFixed(2)], preset: true, tour: true },
  showQanat:      { def: true,  control: 'param-show-qanat',      apply: 'live',    tour: true },
  devMode:        { def: false, url: false },
  // …
};
```

- `apply` is `'rebuild'` (coalesced into one `rebuildFaded()` per batch), `'live'` (read per frame), or a function.
- Derived automatically: `params`, `DEFAULT_PARAMS`, URL exclude set, preset baseline (every `preset: true` key at its default), hydrate, tour scene keys, live keys, key-to-control map, and the trivial listeners.
- One entry point, `setParams(patch, { source })`, used by listeners, presets, `applyScene` and URL restore. It sets params, syncs controls and labels, runs appliers, and schedules at most one rebuild.
- Param **key names stay exactly as they are** (see "Things NOT to change").

### 4. Render loop, fades, lifecycle

| # | Finding | Where |
|---|---|---|
| R1 | **Texture leak on every rebuild.** `createTextSprite` and `createCrispTextSprite` create a new `CanvasTexture` per label (25 call sites, several inside per-shaft loops). `buildParametricModel` and `disposeTree` dispose geometry and material only; `Material.dispose()` does not free `.map`. The crisp variant allocates at up to 4x resolution with mipmaps. Combined with S5, dragging a slider leaks dozens of textures per tick. POI textures avoid this with a cache (`poiTexture`, comment at `5876`); labels do not. | `6660`, `6709`; `3645-3648`; `2785-2790` |
| R2 | `animate()` renders every frame regardless of whether anything changed, and `setPixelRatio(window.devicePixelRatio)` is uncapped (3x phones render 9x the pixels). | `12174-12236`; `3498` |
| R3 | Per-frame DOM layout work. `updateMountainName` calls `getBoundingClientRect`, reads `offsetWidth/Height`, and during the tour runs three `querySelector` + `getBoundingClientRect` calls every frame. `villaLookWanted` does two `getElementById` and class checks per frame. `updateHitboxOverlay` does a `getElementById` and writes `innerHTML = ''` every frame while the overlay is off. | `6354-6371`; `8883-8886`; `9743-9746` |
| R4 | `applyEffectiveSubsurfaceOpacity` traverses the whole subsurface group and is called every frame while `qanatFade.k` is easing. It also forces `transparent = true` on every subsurface material permanently. | `2822-2826`; `2831-2852` |
| R5 | `rebuildFaded` keeps the old model alive, builds the new one, and matches leaves by a string signature (`fadeSig`: type, vertex count, position, colour, map size). Two distinct objects with the same signature swap silently, and a rebuild during a fade calls `fadeFinishAll()` first, so rapid toggles pop. It works, but it is the most fragile piece in the loop and peak GPU memory is doubled for 450 ms. | `2747-2818` |
| R6 | `declutterBoardLabels` builds a 16-number string key from the camera matrix every frame and allocates a `Vector3` per label on change. | `2408-2426` |
| R7 | No `try/catch` in `animate()`, no `webglcontextlost` handler, no WebGL-unavailable message, no `window.onerror` surface. `requestAnimationFrame` is re-armed first, so an exception in one updater repeats every frame, silently. | `12174-12176`; `3496` |
| R8 | Six animation systems each keep their own `last` timestamp and derive their own `dt` (D10). One frame `dt` passed down would remove the drift between them and make tests deterministic with a single clock hook. | see D10 |
| R9 | The split-screen reveal renders the scene twice per frame with scissor; `setAttractPass` toggles visibility lists between passes. Expected cost, noted only so it is not mistaken for a leak. | `10450-10492` |

### 5. Data pipeline

| # | Finding | Where |
|---|---|---|
| P1 | "Validate SSOT" runs `bake.mjs` but never checks the result against the committed files, so a stale `assets/data.bundle.js` or `docs/RASCHPETZER_DATA.md` passes CI. The live site is unaffected (deploy re-bakes), but the repo root and the docs can be stale. Currently in sync. | `.github/workflows/validate.yml:22-25` |
| P2 | The workflow only triggers on `data/**` and `scripts/**`. A change to `index.html` that breaks against the data runs no check at all. | `validate.yml:5-13` |
| P3 | `tour.json` and `poi.json` get only the generic walk (source ids, status enum, ranges). The app reads `SSOT.tour` 13 times and `SSOT.poi` 9 times; a misspelt key such as `floatingMarker`, an unknown `fromKey`/`toKey`, or a missing photo file is silently ignored at runtime. | `scripts/validate.mjs:23-52` |
| P4 | The validator re-declares app constants by hand ("Replicates floorMaslAtLon() in index.html"): the P-4 anchor and `GEO_BBOX.south`. | `validate.mjs:175-176` vs `index.html:3302` |
| P5 | `npm run build` validates three times: `prebuild`, `build.mjs`, and inside `bake.mjs`. | `package.json` `prebuild`; `scripts/build.mjs:18-19`; `scripts/bake.mjs:10` |
| P6 | A fact lives in the generator, not the SSOT: "(formerly ~250)" is hard-coded in the Markdown template. | `scripts/bake.mjs:96` |
| P7 | `_doc` convention: 12 of 13 data files have a top-level `_doc` string; `site.json` does not. Both `bake.mjs` and `validate.mjs` special-case `_doc` by name in several loops. | `data/site.json`; `bake.mjs:42`, `:100`; `validate.mjs:14-15` |
| P8 | The bundle ships every `data/*.json`. `hydrology`, `hillshade`, `ortho` and `osm-shafts` are not referenced by `index.html` (grep for `SSOT.<name>`). Small (bundle is 112 KB), so an allowlist is optional. | `bake.mjs:13-15` |
| P9 | `Object.freeze` on the bundle is shallow; nested data is mutable. | `bake.mjs:20` |
| P10 | Workflow hygiene: the two workflows pin different major versions of `checkout`/`setup-node` and different Node versions (22 vs 20); deploy uses `npm ci \|\| npm install`, which hides lockfile drift. | `deploy.yml:28-34`; `validate.yml:19-22` |
| P11 | `scripts/shot.mjs` and `shot-measure.mjs` import `playwright-core`, which is not in `package.json`, and hard-code `/opt/pw-browsers/chromium-1194/…`. They cannot run from a clean checkout. | `scripts/shot.mjs:1`, `:20` |
| P12 | `dist/` receives all of `docs/` (59 KB backlog, villa prototype) and all of `assets/` (48 MB). By filename grep, `assets/reference-fig2.jpg` (504 KB) and `assets/poi/gallery-base.webp` (124 KB) are referenced by neither `index.html` nor the data. | `scripts/build.mjs:45-46` |
| P13 | `validate.mjs` ends with `export { data }`, which nothing imports; `bake.mjs` shells out to it and re-reads the files. | `validate.mjs:204`; `bake.mjs:10-15` |

### 6. Testing

- No tests are committed. `package.json` has no `test` script and no Playwright dependency.
- The scratch scripts share a useful harness: `page.route('http://app.local/**')` serving the repo from disk (no server), console/page-error capture, and waits on `attract.on` and `#loading`.
- They drive the app through **script globals** (`params`, `attract`, `layerFades`, `qanatFade`, `villaLook`, `shaftCovers`, `renderer`, `attractGotoDot`, `tourFromBuiltIn`). This works only because the app is a classic script. An ES-module conversion breaks every one of them unless a `window.__app` test hook is added first.
- `qa3/inkfade.js` replaces `performance.now` and `requestAnimationFrame` with a fixed 60 fps clock. That is the right basis for deterministic fade tests and for stable screenshots.
- Most scripts print values for a human to read; few assert. They need assertions to be tests.

### 7. Docs, accessibility, mobile, error handling

| # | Finding | Where |
|---|---|---|
| X1 | Accessibility is better than typical for a WebGL app: `lang`, 90 `aria-*` attributes, `:focus-visible` styles, five `prefers-reduced-motion` rules and a JS `REDUCE_MOTION` path. Gaps: the canvas has no text alternative, there is no `<noscript>`, and the 3D content has no keyboard route other than the nav pad. | `7817`; canvas created at `3496` |
| X2 | 41 `innerHTML` assignments. Panel templates interpolate SSOT strings unescaped (`alt="${p.name}"`, `${x.label}`); the tour editor escapes with `teEsc`. SSOT is trusted, but **imported tour JSON is user-supplied**, so every path from a saved tour to `innerHTML` should be checked for `teEsc`. Not audited line by line. | e.g. `8540`, `8957`, `10242`; `teImport` `11670` |
| X3 | Mobile: one width breakpoint (`max-width: 760px`) and three `pointer: coarse` blocks. No cap on pixel ratio (R2) and the 3 MB buildings script loads on phones too (A4). | `545`, `134`, `574`, `616` |
| X4 | Storage keys are inconsistent (`geodata_v1`, `raschpetzer_annotations_v1`, `rasch-theme`, `rasch-tours-v1`, `rasch-tour-ed-*`). Cosmetic; do not rename live keys. | `3203`, `9221`, `3332`, `10778` |
| X5 | `docs/BACKLOG.md` is 59 KB with a 560-line kiosk section; "Done" starts at line 707. It mixes open work, decisions and history. | `docs/BACKLOG.md:147-707` |
| X6 | 87 inline `style="…"` attributes in the HTML, and 15 `!important` rules. | HTML body |

---

## Phased cleanup plan

Sizes: **S** under ~100 changed lines, **M** 100-400, **L** over 400 or a large mechanical move.

Each step is one PR. Steps inside a phase are ordered; phases 2-5 depend on phase 0.

### Phase 0 — Safety net (do first)

1. **Commit a Playwright smoke test and run it in CI.**
   - Goal: a failing check when the app throws or a control breaks.
   - Files: new `tests/harness.js` (the `app.local` route, error capture, wait-for-ready, the fixed-clock init script from `qa3/inkfade.js`); `tests/smoke.spec.js` from `smoke.js` (every checkbox toggled twice, every select value, each preset card, tour editor open/close, four reveal modes; assert zero page errors); `package.json` (`@playwright/test`, `"test"`); new `.github/workflows/test.yml` on every PR and push, `npx playwright install --with-deps chromium`, launch args `--use-gl=swiftshader --enable-webgl --ignore-gpu-blocklist`.
   - Risk: low. Headless software GL is slow; keep 120 s timeouts as the scripts do.
   - Verify: run locally; break a control id on purpose and confirm the job fails.
   - Size: M.

2. **Add a test hook and port the behavioural scripts with assertions.**
   - Goal: tests stop depending on script-scope globals, so later refactors do not break them.
   - Files: `index.html` (one line near `init()`: `window.__app = { params, attract, layerFades, qanatFade, villaLook, shaftCovers, … }` plus the handful of functions the scripts call); `tests/fades.spec.js` (`layerfade-test.js` + `qa3/inkfade.js`: fade factor is monotonic, `layerFades` empties, x-ray dip reaches 0 and returns); `tests/tour.spec.js` (`cap-test.js` + `tourcut.js`: caption keys per time, reveal value per dot); `tests/villa.spec.js` (`vlook-test.js`, `qa3/villa.js`: `villaLook.k` rises at the villa stop and falls after); `tests/covers.spec.js` (`qa3/cov.js`); `tests/labels.spec.js` (`qa2/toggles.js`, `qa2/board.js`: sprite counts change with each label toggle).
   - Risk: low. Coordinate the one-line `index.html` edit with whoever is editing it.
   - Verify: all specs green three runs in a row.
   - Size: M.

3. **Add a param round-trip test.**
   - Goal: catch S1/S2-class drift mechanically.
   - Files: `tests/params.spec.js`. For every key in `DEFAULT_PARAMS`: load with `?ui=` set to a non-default value, assert the matching control shows it; apply each preset from a scrambled state and assert params equal those from a clean state.
   - Risk: none. It will fail on `showContourLines` today; mark that case expected-fail until step 9.
   - Verify: the expected failure is the only one.
   - Size: S.

4. **Visual-regression baselines, small and stable.**
   - Goal: catch unintended rendering changes.
   - Files: `tests/visual.spec.js` with `toHaveScreenshot`, baselines under `tests/__screenshots__/`. About eight shots at 1200x760, DPR 1, fixed clock, `?ui={"attractMode":false}` plus fixed `cam=`: default explore view, each of the six presets, one tour cut (P5), villa stop. Hide the camera readout.
   - Risk: medium (flaky pixels). Baselines must be generated in the same CI container (a `workflow_dispatch` "update baselines" job), with `maxDiffPixelRatio` around 0.01. Start as non-blocking; make it required after a week without false alarms.
   - Verify: two CI runs on the same commit produce no diff.
   - Size: M.

### Phase 1 — Quick removals (no behaviour change)

5. **Delete dead code.** D4, D5, D6, D8, D13, the unused `dist` constant (D3), `export { data }` (P13).
   - Files: `index.html`, `scripts/validate.mjs`.
   - Risk: low. Verify: smoke + visual. Size: S.

6. **Remove the non-GeoData terrain path** (D1): `fetchDemGrid`, the cache and live-fetch branches of `loadGeoData`, `buildFallbackGeo`, the `terrainSource` param and its 26 checks, the `modelPos`/`QSCALE` fallbacks that only serve it. Fail loudly with a visible message if `window.BAKED_GEODATA` is missing.
   - Risk: medium; many small edits inside `buildParametricModel`. This also removes the app's only third-party network call.
   - Verify: smoke + visual; grep shows no `terrainSource`.
   - Size: M.

7. **Decide hidden features** (D2): either delete the old Guided tour, annotations and flow animation, or move them behind `devMode`. Needs an owner decision; the HTML comment says "hidden for now (need rework — see BACKLOG)".
   - Risk: low once decided. Size: M if deleted (~350 lines).

### Phase 2 — Mechanical file split (no semantic change)

8. **Extract CSS and split the script into ordered classic scripts.**
   - Goal: end single-file merge conflicts without changing one line of logic.
   - Files: `css/app.css` (lines 23-1225); `src/*.js` cut along the module table in finding A, loaded as plain `<script src>` in the current order (top-level `let`/`const` in classic scripts share one global scope, so nothing needs exporting); `scripts/build.mjs` (copy `src/` and `css/`; extend the cache-bust regex to `<link rel="stylesheet">`); README structure section.
   - Risk: medium, purely from ordering: a `const` read at load time before its file has run throws. Keep the cut points in the original order and do not reorder.
   - Verify: full test suite; `npm run build` and load `dist/`; byte-compare concatenated `src/*.js` against the original script body.
   - Size: L (mechanical). Must land in a quiet window with no parallel `index.html` edits.

### Phase 3 — Param registry

9. **Introduce `PARAM_DEFS` and derive the read side.** Generate `params`, `DEFAULT_PARAMS`, the URL exclude set, `PARAM_GETTERS`, `TOUR_SCENE_KEYS`, `SCENE_LIVE_KEYS`, `TOUR_KEY_CONTROLS`. Fixes S1.
   - Files: `src/params.js`, `src/ui.js`, `src/tours.js`.
   - Risk: medium. Verify: step 3's test, with the expected-fail removed; assert the derived lists equal the old literals before deleting them.
   - Size: M.

10. **Add `setParams()` and route presets, `applyScene` and URL restore through it.** Derive `PRESET_BASELINE`/`SETTERS`/`LABELS`; make the baseline cover every `preset: true` key (S2); delete the duplicated visibility code in `applyScene` (S3).
    - Risk: medium-high; presets and tour scenes change subtly where the old baseline was incomplete. Review visual diffs by hand.
    - Size: M.

11. **Replace the trivial listeners with registry-driven binding and coalesce rebuilds** (S5): one rebuild per animation frame at most, and slider drags use `input` for the label but rebuild on a short debounce.
    - Risk: medium. Verify: smoke; count `buildParametricModel` calls during a scripted slider drag.
    - Size: M.

### Phase 4 — Lifecycle and render loop

12. **Fix the label texture leak** (R1): dispose `material.map` for textures flagged as owned (`tex.userData.owned = true` in the two sprite builders) in one shared `disposeTree`, used by both `buildParametricModel` and `rebuildFaded` (D11). Optionally cache label textures by `text|colour|size|options`.
    - Risk: low, provided shared textures (`TEX.*`, drapes, POI cache, villa kit) are never flagged.
    - Verify: new test asserting `renderer.info.memory.textures` is flat across 20 rebuilds.
    - Size: S.

13. **One frame clock and one ease helper** (R8, D10): `animate()` computes `dt` once and passes it; `easeTo(state, goal, rate, dt)` replaces the six copies.
    - Risk: low-medium (timing changes by a frame). Verify: fade and villa specs. Size: S.

14. **Guard the loop** (R7): `try/catch` around the frame body that reports once and shows a visible error banner; `webglcontextlost`/`restored` handlers; a no-WebGL message; `<noscript>`.
    - Risk: low. Size: S.

15. **Cut per-frame DOM work and cap pixel ratio** (R2, R3, R6): cache element references; measure caption rects only when the caption changes or on resize; early-return `updateHitboxOverlay` without touching the DOM; `setPixelRatio(Math.min(devicePixelRatio, 2))`.
    - Risk: low; the DPR cap changes sharpness on 3x phones, so check on a device.
    - Size: S.

16. **Render on demand** (R2): a `needsRender` flag set by controls `change`, camera animation, active fades, attract mode, flow animation and param changes; skip `renderer.render` otherwise.
    - Risk: medium-high; a missed invalidation shows as a frozen frame. Do last in this phase, behind a URL flag for one release.
    - Verify: all specs; manual check of each animated system.
    - Size: M.

17. **Single opacity model** (S6, R4): each material stores one base opacity; each system contributes a named factor (`xray`, `qanatFade`, `layerFade`, `villa`, `cover`); the product is applied once per frame only to materials with a changed factor.
    - Risk: high; this touches every fade. Only worth doing if fade bugs keep recurring. Verify: fades/villa/covers specs + visual.
    - Size: L.

### Phase 5 — Structure

18. **Break up `buildParametricModel`** into the builders listed in the module table, each returning a group and its bookkeeping lists, called in the same order.
    - Risk: medium; the function shares many locals (`halfW`, `segX`, shaft positions). Pass a small `ctx` object.
    - Verify: visual baselines must be pixel-identical.
    - Size: L, splittable into three PRs (terrain+contours, qanat, the rest).

19. **Convert to ES modules.** `src/*.js` gain `import`/`export`; three.js loads as `vendor/three.module.min.js` through an import map (drop `scripts/three-entry.js` and the global build); baked data files stay classic scripts setting `window.BAKED_*`/`window.SSOT`. Unbundled modules work on any static host, so the "zero-build" dev story holds; `build.mjs` may additionally bundle with the esbuild already in `devDependencies` to cut requests.
    - Risk: medium-high; shared mutable `let` globals (`camera`, `scene`, `modelGroup`, `subsurfaceGroup`, …) must move onto an exported state object first. Tests already use `window.__app` (step 2).
    - Verify: full suite on both the unbundled repo root and `dist/`.
    - Size: L. Optional: the classic-script split of step 8 already delivers most of the day-to-day benefit.

20. **Unify the tours** (A5): express the built-in tour as data in the saved-tour format (`data/tour.json` `defaultTour` already supports this) and delete `buildAttractShots`' bespoke path and `tourFromBuiltIn`.
    - Risk: high; the built-in tour is the kiosk's main experience. Verify: tour specs + side-by-side screenshots at each dot.
    - Size: L.

### Phase 6 — Data pipeline and docs (independent; can run in parallel with phases 1-5)

21. **Tighten CI** (P1, P2, P10): after `bake`, run `git diff --exit-code assets/data.bundle.js docs/RASCHPETZER_DATA.md`; trigger on `index.html`, `src/**`, `assets/data.bundle.js`; align action and Node versions across workflows; use plain `npm ci`.
    - Risk: low. Size: S.

22. **Validate `poi.json` and `tour.json`** (P3), dependency-free in `validate.mjs`: allowed keys per record (unknown key is an error), unique ids, coordinates inside the context bbox, every `photo`/`img` path exists under `assets/`, every tour `fromKey`/`toKey`/`poiId` resolves, `defaultTour` passes the same checks `tourSanitize` applies.
    - Risk: low; may surface existing data errors. Size: M.

23. **Single-source the shared constants** (P4, P6): move the floor anchor and bbox into `model-config.json` or `gallery.json`, read by both `validate.mjs` and the app; move "formerly ~250" into `hydrology.json`. Add `_doc` to `site.json` and make the validator require a `_doc` string in every data file (P7).
    - Risk: low. Size: S.

24. **Simplify the build** (P5, P11, P12, P13): `bake.mjs` imports the validator instead of shelling out; drop the duplicate validate calls; `build.mjs` copies only the docs meant for publication; add `playwright` to `devDependencies` and remove the hard-coded browser path from `shot*.mjs` (or delete them in favour of the tests); delete unreferenced assets after confirming by hand.
    - Risk: low. Size: S.

25. **Docs** (A6, X5): correct the README structure and scripts tables; add a short `docs/ARCHITECTURE.md` (module map, param registry, fade model, how to add an option); split `BACKLOG.md` into open items and an archive.
    - Risk: none. Size: S.

26. **Startup weight** (A4): add `defer` to the data scripts or inject `buildings3d-context.js` after first render, as `ensureHqBuildings` already does for the HQ set (`5144`).
    - Risk: medium; `init()` currently assumes the globals exist. Size: S-M.

---

## Quick wins

Each is under an hour and independent:

- Add `'param-contour-lines': () => params.showContourLines` to `PARAM_GETTERS` (`7483`). Fixes S1.
- Dispose owned label textures in the two dispose traversals (step 12).
- `renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))` (`3498`).
- Early-return in `updateHitboxOverlay` before touching the DOM when off (`9743`).
- Delete `updateControlVisibility`, `recenterPivotOnQanat`, `geoDistM`, `compassWord`, `BASE_DEPTH`, `QANAT_LAT_N`, `TL_KIND_LABEL`, `TL_ANCIENT`, `const dist = 0`, `.btn-grid`, `.at-grain`, `#info-close`.
- Delete `hqBuildings` (keep `hqAssets`) and `buildingsGhostTown`.
- `git diff --exit-code` after bake in `validate.yml`.
- Fix the README structure block and the `bun run build` row.
- Wrap the `animate()` body in `try/catch` with a one-time console error.

---

## Things NOT to change

- **Param key names, `?ui=` format, `rasch-tours-v1` and the exported tour JSON shape.** Shared links and saved tours in visitors' browsers and kiosks depend on them. That includes misleading names such as `mountainName`: fix the comment, keep the key.
- **`data/*.json` as the single source of truth, and the committed generated bundle.** Serving the repo root without a build depends on `assets/data.bundle.js` being committed.
- **The provenance model**: `source`, `status`, `_prov`, `paradataRef`, and the credibility invariants in `validate.mjs` (`near-level-gallery`, `floor-band`, `lidar≈floor+depth`, `spacing`, `floor-coherence`). These are the project's core value; extend them, do not loosen them.
- **The r128 look on r187**: `THREE_LEGACY_LIGHT` (`1230`) and `outputColorSpace = LinearSRGBColorSpace` (`3499`). Removing them changes every colour in the scene.
- **Relative asset paths and the `?v=<sha>` cache-busting** in `build.mjs`. GitHub Pages serves from a subpath and sets its own cache headers.
- **Static, backend-free hosting**, and the ability to run from any static file server without a bundler.
- **`fadeApply`/`fadeRestore` bracketing the render call** (`12214-12216`). Multiplying opacity only for the draw is what lets the layer fade compose with the other systems; keep that shape unless step 17 replaces all of it.
- **The reduced-motion paths** (`REDUCE_MOTION` and the CSS rules) and the existing ARIA work.
- **The NaN camera guard and the `shiftClocks` stall handling** in `animate()` (`12177`, `12199-12201`). Both fix real bugs described in the adjacent comments.
- **The long explanatory comments** on rendering decisions (depth, render order, polygon offset, colour choices). They record why, and are the only design history for those choices.
