# Raschpëtzer Qanat — Interactive 3D Visualization

An interactive 3D visualization of the **Raschpëtzer**, a Roman underground water
supply system (qanat) near Walferdange/Helmsange, Luxembourg. It renders the
topography, the shafts P‑7A→P9, the water gallery, the hydrogeology (strata +
groundwater/qanat flows), and lets you explore it with real elevation data.

Every fact shown (shaft depths, gallery gradient, geology, hydrology) is driven
by a **cited Single Source of Truth**, the
[raschpetzer-database](https://github.com/MentalGear/raschpetzer-database) repo (a git
submodule at `vendor/raschpetzer-database`), and traceable to a primary
source; documented facts are visually distinguished from inferred/schematic ones.

## Features

- **Real terrain (GeoData)**: **ACT LiDAR 2019 (0.5 m)** elevation, with shafts
  placed by their **georeferenced** OSM coordinates (elevation cross-checked
  against LiDAR to 0.5–2.5 m; plan/label confidence varies per shaft) and the
  gallery held **near-level** per the brochure. A **Surrounding area** control
  reveals more of the DEM around the qanat. See the database's `docs/DATA_CREDIBILITY.md`.
- **Honesty encoding**: georeferenced positions are `reconstructed` (per-shaft
  confidence), documented-depth shafts are drawn solid and inferred ones faded,
  and the source is flagged on-canvas.
- **Contour-map rendering** with bold index contours + elevation labels.
- **Faithful qanat**: documented shaft depths (P5 ≈ 36 m), near‑level gallery at
  the real ~0.1 % gradient with the P6/P4 steps, separate auxiliary channel.
- **Geology cross-section**: weathered rock / Luxembourg sandstone / marl /
  keuper, with groundwater flowing **East** and the qanat gallery **West**.
- **Click a shaft → info panel** with values, units, provenance (citation chips)
  and knowledge‑status badges; in developer mode, **Guided tour** flies P‑7A→P9 on the title-screen player.
- **Points of interest**: floating photo/icon circles with a connector arrow down to
  the ground — car parks and bus stop on the CR 125, the visitor's gallery, the lit
  shafts P5 and P-4, the diverted-water outflow and the Dauvebur spring — clickable for details;
  defined in `data/poi.json` (toggle *Points of interest*, with a *POI size* slider and a
  *Constant screen size* switch: fixed on-screen size at any zoom, or scale with the model;
  overlapping markers are hidden by priority until you zoom in).
- **Title screen / kiosk mode** (default on; Settings → *Title screen & tour*): opens on a
  DVD-menu-style title card over a looping ~90 s camera tour — from the **"You are here"**
  kiosk marker in Walferdange town centre (in front of Maison Dufaing), an overview from above,
  the qanat, then each point of interest, with captions — over the 2019 aerial, revealing the
  qanat underground for the
  qanat and the lit shafts (Settings: *Reveal the qanat by* — cutting a trench into the
  terrain, default, or a split screen). Any touch exits; it returns after
  2 minutes idle. Shared links with a view/selection (`?cam=` / `?sel=`) skip it.
- **Town context**: a coarse (~50 m) ACT LiDAR 2019 grid + geoportail.lu topographic map/aerial
  over Walferdange and the valley (`scripts/bake-context.mjs`), shown around the modelled window,
  with **3D buildings**: the ACT national 3D buildings 2023 (LOD 2.2 roofs, oblique-photo
  façade textures; data.public.lu, CC0; `scripts/bake-buildings3d.py`) for Walferdange, and
  OpenStreetMap footprints extruded to (mostly estimated) heights where ACT has none
  (`scripts/bake-buildings.mjs`). Buildings between the camera and what it looks at dissolve
  (dithered), so they never hide the kiosk marker or the view.
  Note: the ACT2023v2 CityGML declares EPSG:2169 but lists **northing first** — the bake
  swaps the axes (`--swap-xy`; checked against the correctly ordered 2020 edition).
- **High-quality textures (big screen)** (Settings, off by default): swaps in 4096² building
  atlases (768 px façades near the kiosk / car parks / visitor's gallery) and an 8192 px
  context aerial (~0.4 m/px). Loaded on demand; needs ~1 GB of video memory.
- **Site level of detail**: from far away (the town, the overview) the whole qanat is ONE
  "Raschpëtzer" marker with the qanat shown in x-ray beneath it; the detailed POIs fade in
  as you get closer (tap the marker to fly in). While a POI is active, the others shrink and fade.
- **Title screen interaction**: touching or dragging the title screen hands the camera to
  the visitor (the tour pauses; "Resume tour" / "Explore the model" appear; it resumes by
  itself after 45 s). A "▶ Title screen" button sits on the 3D view.
- **Camera path editor** (Tools → 🎥 Camera path): place keyframes and via points with the
  normal camera controls, preview the route and the tour with a safe-area overlay; paths are
  stored as lat / lon / metres above ground in `data/render/tour.json` (`paths.town`).
- **Title tour extras**: the tour opens with one continuous flight from "You are here" past
  the town hall and over the sports complex up toward the site, always looking at the
  Raschpëtzer (the overview closes the loop); a building that covers a marker (or is right
  in front of the camera) turns into a translucent ghost, fading in and out; the other
  buildings of the town are chosen in the menu (Terrain → *Other buildings*: **none** (default),
  ghosts or full) — the landmark buildings always stay solid; the site is announced by its
  **name label** (menu: *Site name label*, on by default, replaces the floating far-away
  marker) and, while the flight climbs toward the plateau, a
  **line draws the foot route** from the town along Rue Jean Mercatoris to the visitor
  gallery (`walkway` in `data/render/tour.json`, OpenStreetMap foot route); the final overview shows it
  together with the car park route (other colour) and QR codes for the site and the car park; the tour has a **sky** (deep blue to haze at the horizon) and opens low and close
  to the kiosk before rising and pulling back; **station dots** (bottom right) show where you
  are in the tour (progress inside the current one) and any dot can be tapped to jump there
  (the sports complex in the town flight is a station of its own: the camera lingers there
  for 5 s — `hold` / `station` keys in `data/render/tour.json`);
  a station photo per stop (data/poi.json `tourPhoto`; stand-ins until real photos
  arrive), the wide qanat shot **slices the whole landscape** along the qanat line (close-ups
  still dig a trench; Settings → *Reveal the qanat by*), the town context **dissolves at the edge of the data** (the aerial drains of colour and melts into the horizon while pale elevation contour lines appear and fade out)
  into the background at its border, and an optional plain **blur behind the title and
  captions** (Settings, off by default).
- **Arrow keys** ← / →: previous / next station — tour shot on the title screen (the tour
  keeps running), or point of interest while exploring (selects it and flies there).
- **Active POI**: the selected POI (or the tour's current stop) grows ~2.4× and swaps its icon
  for its photo where one exists (P5, P-4 interior, parking sign, spring outflow).
- **Annotations** (drop notes, localStorage, import/export), **measurement tool**,
  **animated water flow**, W↔E flip, reference-image overlay.
- **Context-aware controls**: only the sliders/toggles that affect the current
  view are shown.

## Quick start

Requires [Bun](https://bun.sh) (or Node ≥ 18). The facts are in a git submodule, so clone with
`--recurse-submodules`, or after a plain clone run `git submodule update --init` (again after
pulling a commit that moves the submodule).

```bash
git submodule update --init   # the facts: vendor/raschpetzer-database
bun install
bun run dev        # bakes the data, starts Vite at http://localhost:5173
```

`predev` runs `bun run bake` automatically. Any static file server also works
(the app is zero-build):

```bash
bun run bake                 # regenerate assets/data.bundle.js
python3 -m http.server 8000  # then open http://localhost:8000/
```

## Project structure

```
index.html                 # the page: markup, three.js and the baked data, then the app (src/main.js)
css/app.css                # the styles
src/                       # the app (Three.js r187): native ES modules, no bundler; main.js imports
                           #   the rest (see docs/ARCHITECTURE.md for the module rules)
vendor/three.min.js        # three.js + OrbitControls as the global THREE (npm run vendor:three)
vendor/raschpetzer-database/   # ── the FACTS: git submodule of the raschpetzer-database repo, pinned to a commit ──
  data/*.json              #   sources, site, shafts, gallery, geology, hydrology, paradata, poi, osm-shafts
  scripts/validate.mjs     #   its validator: schemas, citation rules, credibility invariants
  docs/                    #   DATA_CREDIBILITY.md, RASCHPETZER_DATA.md (generated there), CHANGELOG.md
assets/                    # baked terrain, buildings, map drapes, photos; data.bundle.js (generated)
data/
  render/                  # ── the app's RENDER CONFIG (presentation choices, stays in this repo) ──
    model-config.json      #   camera, colours, scene scale
    tour.json              #   the title-screen tour: camera path, the shots' framing and texts, walking routes
    hillshade.json, ortho.json   # provenance of the baked map drapes
    poi.json               #   per-POI icon, colour, marker behaviour, photos (merged by id)
    gallery.json           #   boardShafts / boardSediment: the info-board look (illustrative)
    geology.json           #   boardProfile: the info-board strata trace (illustrative)
  lidar/                   #   raw LiDAR sample cache (input of bake-lidar.mjs)
scripts/
  validate.mjs             # the database's validator, then the render config + cross-checks (CI gate)
  ssot.mjs                 # merges the facts with data/render/*.json (used by bake + validate)
  bake.mjs                 # validate → assets/data.bundle.js
  bundle-diff.mjs          # compare two baked bundles (byte-identical? deep-equal?)
  build.mjs                # bake → dist/ (the deployed site)
  bake-*.mjs, sample-lidar.mjs, bake-buildings3d.py   # one-off bakes of terrain, maps, buildings
tests/                     # browser tests (Playwright): npm test, npm run test:visual
diorama/                   # standalone page /diorama/: the miniature diorama of shaft P5 under
                           #   construction (art-style preview, own ES-module three.js r187, ~5.4 MB kit glb);
                           #   reads ../data/shafts.json (served from the submodule); see diorama/README.md
docs/
  ARCHITECTURE.md          # how the app is laid out: scripts, data flow, tests, CI, database repo
  BACKLOG.md
```

## Data & provenance (SSOT)

The dataset is the source of truth; the app and the docs are generated from it.

- **Facts** are changed in the [raschpetzer-database](https://github.com/MentalGear/raschpetzer-database)
  repo, by pull request there, never in `vendor/raschpetzer-database`. To use a newer fact
  commit here, move the submodule in a pull request of this repo:
  `git -C vendor/raschpetzer-database fetch && git -C vendor/raschpetzer-database checkout <commit>`,
  then `bun run bake` and commit the submodule and the bundle together. CI fails when the
  submodule is dirty or not at the pinned commit.
- **Edit** `data/render/*.json` (presentation), then run `bun run bake`. This validates the data
  and writes the runtime bundle (`assets/data.bundle.js` → `window.SSOT`). **Never edit the
  generated files.** The knowledge base `docs/RASCHPETZER_DATA.md` is generated in the database
  repo; the deployed site still serves it under `docs/`.
- **Validate** at any time / in CI: `bun run validate` runs the database's own validator first
  (schemas, citation rules, referential integrity, the credibility invariants), then the render
  config and its cross-checks. `bun run validate:facts` runs the database's validator alone.
- **Provenance model**: values are plain scalars with a sparse `_prov` sibling map
  (per-field `source`/`locator`/`status` overriding record defaults). Two axes:
  `knowledgeStatus` (documented → inferred → reconstructed → hypothetical /
  schematic) and `confidence`. Entities carry lightweight **CIDOC-CRM** class
  tags; modeled/inferred choices are explained in `paradata.json` (London Charter
  / Seville Principles). Positions use a declared `model-schematic` CRS with real
  `geo` coordinates reserved for future survey data.

### Facts vs. visualization config

The database's `data/*.json` holds **citable facts** (with their sources, paradata and
provenance) and drives the geometry. `data/render/*.json` holds the app's **presentation choices**: camera,
colours, scene scale, the tour's camera paths, POI icons and photos, and the
illustrative info-board traces. A render file named like a fact file is merged
into it by `scripts/ssot.mjs` (it may only add keys, never change a fact); the
others become their own `SSOT` key. The parametric sliders are a *display
lens*: real-metre read-outs (info panel, measurements) are invariant to them.
See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

### Terrain data (LiDAR sampling)

Real terrain comes from the **ACT LiDAR 2019 (0.5 m) DTM** (data.public.lu),
queried point-by-point from `map.geoportail.lu/raster` and baked into a
regular grid: `scripts/sample-lidar.mjs` fetches into a `data/lidar/samples.ndjson`
cache (append-only, never re-fetches a cached point), then `scripts/bake-lidar.mjs`
interpolates that cache onto a chosen grid and writes `assets/geodata-*.js`.

The query endpoint returns one elevation per request, so resolution is a
direct points-vs-fetch-time tradeoff (~150 ms/request, sequential):

| square side | spacing | grid | points | ≈ fetch time |
|---|---|---|---|---|
| 320 m | 3.6 m (current hi-res inset) | 90×90 | 8,100 | ~20 min |
| 320 m | 2 m | 161×161 | ~25,900 | ~1 hr |
| 320 m | 1 m | 321×321 | ~103,000 | ~4.3 hr |
| 320 m | 0.5 m (native) | 641×641 | ~411,000 | ~17 hr |

0.5 m is the DTM's native resolution — nothing finer exists in the source data,
so that row is the practical ceiling regardless of fetch time.

Two grids are baked this way at different extents/densities:
- `assets/geodata-walferdange.js` — the main terrain, 240×132 over the full
  ~1724×1002 m corridor.
- `assets/geodata-inset-raschpetzer.js` — an optional denser patch over just
  the immediate qanat-shaft area (see the "Hi‑res LiDAR inset" toggle).

`bake-lidar.mjs` despikes the baked grid (clamps single-cell outliers >3 m
from their local 3×3-cell median to that median), denoising interpolation/
sensor noise without touching the raw sample cache — currently applied only
to the hi-res inset grid, not the main terrain grid; see
the database's `docs/DATA_CREDIBILITY.md` for why. On the render side, the inset mesh's
tessellation is capped independently of the fetched grid's own density
(dev-only "Native inset render res" toggle lifts the cap) — matching render
resolution 1:1 to a much denser future fetch would slow down every UI
rebuild, since the whole scene rebuilds on most setting changes.

## Scripts

| Command | Does |
|---|---|
| `bun run dev` | Bake, then serve with Vite at :5173 |
| `bun run bake` | Validate → generate `assets/data.bundle.js` |
| `bun run validate` | Validate the SSOT (CI gate) |
| `node scripts/bake-buildings.mjs` | Re-fetch OSM building footprints for the 3D-buildings layer |
| `node scripts/bake-context.mjs [--hq]` | Re-fetch the town-context map/aerial drapes (`--hq`: the 8192 px aerial; terrain grid: see the script header) |
| `python3 scripts/bake-buildings3d.py <gml> <zip> --swap-xy` | Bake the ACT 2023 LOD2 textured buildings (geometry + std/HQ texture atlases) from the commune download |
| `bun run build` | Validate + bake, then assemble the deployable site in `dist/` |
| `npm test` | Browser tests: every control, fades, tour, villa and shaft details (see Testing) |
| `npm run test:visual` | Visual comparison with a reference commit (see Testing) |

## Testing

The tests drive the real page in headless Chromium with software WebGL (no web server, no
network). One-time setup: `git submodule update --init && npm install && npx playwright install chromium`.

```bash
npm test                              # functional tests (a few minutes)
npm run test:visual:baseline          # pictures of origin/main, made on this machine
npm run test:visual                   # the working tree must match them pixel for pixel
```

- `tests/harness.js` serves the repo to the page, replaces the page's clock with a simulated
  60 fps one (fades and camera moves take the same number of frames on any machine) and
  collects page errors; every test fails on one.
- Visual baselines are **not committed**: label fonts and the software GL differ between
  machines. `test:visual:baseline [git-ref]` makes them from a reference commit instead, and
  CI does the same for every pull request against its base commit. A refactor has to come out
  pixel-identical; a change that is meant to look different shows up as a failed comparison,
  with the differences in the uploaded report, for the reviewer to accept.
- The data has its own gate: `npm run validate` (also run by `bake` and `build`). It also checks
  that the geology values copied into `diorama/data/diorama.json` still equal `data/geology.json`.

## Deploy (static / GitHub Pages)

`npm run build` validates the SSOT, bakes the data, and assembles a clean,
self-contained static site into `dist/` (index.html + `css/`, `src/`, `vendor/`, `assets/`,
`docs/`, the `diorama/` page and the `data/shafts.json` it reads, copied from the submodule with the database's two docs). Because every asset reference is relative, the output works from any
base path, so any static host will serve it — just point it at `dist/`.

A GitHub Actions workflow (`.github/workflows/deploy.yml`) auto-deploys to
**GitHub Pages** on every push to `main` (or via manual *Run workflow*). Enable
it once under **Settings → Pages → Source: GitHub Actions**; the site then lives
at `https://<user>.github.io/<repo>/`.

## Source & license

Facts are extracted from the **Brochure 2018** — Faber, S., Waringo, G. &
Werner, H. (2018), *The Raschpëtzer — A Roman Underground Water Supply System*
(SIT Walferdange, ISBN 978‑2‑9199454‑2‑9), referred to as **Brochure 2018**
throughout; terrain from **ACT LiDAR 2019 (0.5 m)** via the
Luxembourg geoportal (EU‑DEM 25 m via OpenTopoData retained only as coarse
context). Full
citations in the database's `data/sources.json` (`vendor/raschpetzer-database`). The dataset is offered under **CC‑BY‑4.0**;
third-party figures/imagery remain under their respective rights.
