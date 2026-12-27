# Raschpëtzer shaft P5: miniature diorama (final, round 6)

A standalone page of the site, served at `/diorama/` and linked from the app's main panel (Views → "Art-style preview" → **Miniature Diorama: Shaft P5 (AD 131–140)**, marked *Preview*). The page has a "← Back to the 3D Model" link to `../`.

## What it is

This is a real-time 3D diorama of **shaft P5 of the Raschpëtzer Roman qanat** (Walferdange, Luxembourg) while it is being dug, around AD 131–140. It is styled like a model-railway miniature. It runs in the browser on the same three.js build as the main app (r187). The audience is general visitors: the diorama teaches, and accuracy supports that, with every simplification labelled in the model.

What it shows:

- **The surface:** the spoil heap at its angle of repose, the windlass team, a surveyor with a groma, and signposts to the neighbouring shafts.
- **The cut face:** the geology, a depth ruler, and the shaft drawn "not to scale" (the middle section is drawn 5× shorter and says so). A painted square bracket "[" beside the ruler spans exactly that compressed band, and a short leader from its middle points at the "NOT TO SCALE" card.
- **The gallery:** the P5 team digging east at a fresh working face, and the team from P4 breaking through a rock septum, with lamp light showing through the hole.
- **The seepage line:** where the water came out while the gallery was being dug.
- **The gallery floor:** wet trodden marl with rubble and pick scars; seepage water running west in a shallow runnel to a sump at the shaft foot; wet streaks below the seepage line. A short stretch of the dry-masonry water channel is shown already laid at the west end of the P4 tunnel, labelled as hypothetical (the timing is not recorded). It runs on the gallery axis, so the cut face shows it cut open lengthwise: back wall, water space with 5 cm of seepage, cover slabs and ballast, with small annotations. A few channel stones still lie on the surface (SCIENCE_FACTS.md section 9).
- **Plaques:** a brass plaque with volume and basket counts, and a strip map of the 720 m tunnel.

### Files in this folder

| file | content |
|---|---|
| `index.html` | the page: back link, one-line intro, view buttons, loading and error messages |
| `diorama-rt.js`, `diorama-build.js` | the engine (see Architecture below) |
| `data/diorama.json` | presentation settings plus geology values copied from the app's `data/geology.json` (see `_alignedWith`); `scripts/validate.mjs` fails if the copies drift |
| `kit_meta.json`, `p5_kit.glb` | the hand-made kit from Blender (glb ~5.4 MB) |
| `vendor/` | three.js r187 as an ES-module build plus the jsm addons used here, byte-identical to the npm package `three@0.187.0` (`build/` and `examples/jsm/`). MIT, see `vendor/LICENSE`. The app's own `vendor/three.min.js` is a classic-script (IIFE) bundle, so it cannot serve this page's import map. |
| `fonts/Inter.woff2` | Inter (SIL Open Font License 1.1, see `fonts/OFL.txt`) |
| `docs/`, `NOTES.md` | science facts, architecture, platforms, geology investigation, the working log |

Shaft data is the app's own `data/shafts.json`, read at `../data/shafts.json`; there is no copy here. `scripts/build.mjs` ships `diorama/` and `data/shafts.json` into the built site.

**Kept on the `claude/diorama-p5` branch, not here:** the final stills and turntable video, the review rounds, the critic scripts, the Blender script `build_diorama.py`, the capture scripts (`render_rt.js`, `render_extra.js`), the MakeHuman download (`dl/`) and `make_compare.py`. The reference photos and `compare.png` were for local comparison only and are never committed or published.

## How to run it locally

Serve the repository root (the page reads `../data/shafts.json`):

```bash
npm run dev           # then open /diorama/index.html
# or: python3 -m http.server 8765 --bind 127.0.0.1   (from the repo root), open http://127.0.0.1:8765/diorama/
```

The UI bar has four view buttons (hero, cut face, windlass, gallery floor), the "miniature look" toggle, and the **Shaft platforms** and **Laid channel** settings.

URL parameters:

| parameter | values | meaning |
|---|---|---|
| `platforms` | `auto` (default), `on`, `off` | Shaft half-landings. **Auto:** only where the data supports them (P5: "maybe a ladder landing", brochure p.18). **On:** also on shafts without evidence, with a card saying "illustrative only". **Off:** no landings. |
| `channel` | `faint` (default), `on`, `off` | The hypothetical stretch of water channel already laid in the P4 tunnel (SCIENCE_FACTS.md section 9). **Faint:** drawn as a pencil reconstruction (stones and ballast washed to a pale grey with dark outlines, the cut-face plate washed the same way, the card in grey ink with a dashed edge). **On:** painted like the rest of the model. **Off:** no stretch and no card; the seep water runs in the trodden runnel to the west end of the tunnel, with dark wet streaks along it. The default is `channel.laid.display.default` in diorama.json. |
| `shaft` | e.g. `P1` | Builds the scene for another shaft from the data. **Developer preview only:** it is deliberately not in the UI. Only P5 has been reviewed. P1 and other shafts work, but some of their features are still on the backlog. |
| `view` | `hero`, `cut`, `close` | starting camera |
| `quality` | `low`, `high` | post-processing quality, see below |
| `headless` | (flag) | hides the UI, for the capture scripts |

### Quality fallback

The post chain (GTAO ambient occlusion, depth of field, grade and grain) is heavy. **Low quality** caps the pixel ratio at 1.5 and turns off the ambient-occlusion pass (its extra scene render, the AO and its denoise); the depth of field reads the scene's own depth buffer instead, and the grade stays. Low quality is chosen:

- on phones and tablets (user agent, or a coarse touch pointer);
- when `devicePixelRatio > 2`;
- with `?quality=low` (the tests use this; software rendering is slow).

`?quality=high` forces the full chain. `window.diorama.stats().quality` says which one runs.

While the 5.4 MB kit loads, the page shows a progress message; if WebGL2 is missing or loading fails, it shows a visible error with the back link.

### Re-capturing stills, rebuilding the kit

The capture scripts (`render_rt.js`) and the Blender kit script (`build_diorama.py`, needs Blender 4.5) are on the `claude/diorama-p5` branch. Rebuild with `blender -b -P build_diorama.py -- --lite --glb --kit --out <dir>`, then copy `p5_kit.glb` and `kit_meta.json` next to `index.html`.

## Architecture

| part | file(s) | role |
|---|---|---|
| Data (single config) | `data/diorama.json`, the app's `../data/shafts.json` | strata, compression, terrain, heap, gallery, platforms evidence, per-shaft story, signs, water levels, floor water, channel dimensions, the hypothetical laid stretch and stones |
| Engine builder | `diorama-build.js` | builds everything that follows from data at load time (~0.2 s): block faces and section shader, terrain, heap, shaft, galleries, septum and hole, ladders and landing, ropes, plinth, plaques, strip map, all cards and the painted ruler |
| Engine runtime | `diorama-rt.js` | loads the kit, merges meshes by material, the "painted resin" detail shaders, lighting, the figure contact check, scatter (gravel, static grass), post-processing |
| Hand-made kit | `build_diorama.py` → `p5_kit.glb` + `kit_meta.json` | figures, windlass, baskets, tools, trees, shelter, poles, lamps |

Kit details:
- Figures use CC0 MakeHuman heads.
- Kit pieces carry anchors (surface, floor, hoist), so they re-seat on any shaft. Pieces tagged `story: breakthrough` are dropped where a shaft has no such story.

Post-processing in `diorama-rt.js`:
- GTAO;
- thin-lens depth of field for the tilt-shift look;
- a grade and film grain;
- AgX tone mapping.

Blender and the engine share one value-noise function, so props sit exactly on the engine's terrain.

Checks:
- **Engine figure contact check:** 11/11 figures OK, ground foot gaps ≤ 5 mm, floor figures at most 1.5 cm deep in the trodden mud, nothing through walls.
- **Engine overlap check** (round 3, `stats().overlaps`): figure vs figure (2 cm clearance), figure vs props (kit props, ladders, landing, ropes, plumb cords, channel and stockpile stones; held props only where the hands may touch them), feet sunk in the mud, gallery figures through the cut plane. Placement fixes are data (`figures.adjust` in diorama.json). `window.diorama.screenCheck()` reports, for the current view, figures covered by other figures or by cards.
- **Blender grip check:** all hands at 0.0 cm from their grip.
- **Blender cloth-poke check.**

Critic scripts are in `critic/`.

## Data sources

- **Brochure:** Faber, Waringo, Werner, *Raschpëtzer* (2018), cited by page and figure in the data:
  - geology p.14, fig.4-2, fig.5-5;
  - shaft narrowings p.18;
  - gallery shapes and host rock p.23;
  - water p.28.
- **Main app `data/geology.json`** (merged PR #106), copied here:
  - Luxembourg sandstone base per shaft (`li2BaseMasl`, P5 = 370 m a.s.l., ±3 m);
  - marl beds as elevations (fig.5-5);
  - weathered cover per shaft (P5 1.5 m, P6 11.1 m, otherwise 2 m);
  - the two water levels `seepageLevel` (construction time, 0.4 m above the floor, shown here) and `drainedLevel` (operation: gallery floor).
- **Main app `data/shafts.json`** (read directly, no copy): depths, diameters, elevations, LUREF positions. Neighbour distances are computed from these: P5 → P4 32 m, P5 → P6 24 m.
- **Advisor files:** `GEOLOGY_INVESTIGATION.md`, `PLATFORMS.md` and `SCIENCE_FACTS.md`.

## What is assumed or simplified (and labelled)

- **Depth compression:** the middle of the shaft is drawn 5× shorter. People and tools are true size. The "NOT TO SCALE" card says so; the bracket beside the ruler marks the squashed span (2.5 m to 32.5 m at P5). The bottom true-scale zone is made deep enough to hold the lowest rock ring and the possible landing on it, so no landing is ever drawn squashed (docs/PLATFORMS.md, section 3a).
- **Flat beds:** strata are horizontal across the block. In reality they dip about 2% SE.
- **Rock rings:** drawn every 5 m. The brochure only says they are "regularly distributed".
- **Landing:** the half-landing on the lowest ring is "maybe a ladder landing". No wood or beam holes were found.
- **Breakthrough scene:** the P4 and P5 teams meeting at the septum is a teaching scene, not a documented event. The section P5 → P4 is described on B p.23.
- **Water line:** the seepage line is schematic (construction time). It is not the operating water level.
- **Floor water and channel stones:** the runnel, sump and puddles (`floor` in diorama.json) the stockpile of channel stones (`channel.stockpile`) and the laid channel stretch (`channel.laid`) are reconstructions; the brochure says nothing about drainage while digging, where the stones came from, or whether the channel was laid in stretches. The laid stretch carries a "(hypothetical)" card, and it is a setting (**Laid channel**): by default it is drawn *faint*, like a pencil reconstruction.
- **Views:** `?view=floor` is a low close-up of the gallery floor (also the "gallery floor" button).
- **Colours:** blue is sandstone, not water, as on the trail panel; the plaque says this.
- **Clothing:** wool tunics and hooded capes in muted dyes. Generic Gallo-Roman workwear.

## Backlog

See NOTES.md, section "Backlog". In short:
- the P1 sounding gallery;
- the host rock per gallery section (a limestone roof from P4 to P0);
- per-shaft terrain and P6's breakouts;
- an automatic caption/ruler collision check;
- tunnelling direction stored once per stretch;
- figure skin variation, feet and the remaining cloth pokes;
- the spoked windlass, tree armatures and full MakeHuman bodies;
- reading the geology from the planned database repository instead of copied values.

## Integration options into the main app (as an art style)

| option | what it means | rough effort | notes |
|---|---|---|---|
| **A. Standalone page** (link from the app) — **done:** `/diorama/`, linked from the main panel | Ship `diorama/` as its own page, reached from the app. | **1–2 days** | Copy the files, point `data/` at the app's data files, build step for the kit glb (~5 MB) plus a size budget, and a mobile performance check. Lowest risk. Its own camera and UI. |
| **B. Tour stop** | One stop in the app's guided tour opens the diorama (iframe or route) at the cut view, with a "back to the 3D model" button. | **2–4 days** | A plus tour wiring, camera hand-off, and loading UX. Good for storytelling: the tour explains, the diorama shows. |
| **C. "Diorama" view mode** | A view-mode switch in the main 3D viewer that renders the app's own model with the diorama materials and post-processing. | **2–4 weeks** | Port the paintify detail shaders, section shader, post chain (GTAO, DOF, grade) and scatter onto the app's meshes. Needs per-shaft cut faces and a performance budget (SwiftShader frame ~17 s at 2×; real GPUs are fine, but mobile needs a lighter post chain). Most consistent, most work. |

**What the SSOT database repo changes:** today `data/diorama.json` holds copies of the app's geology values, recorded in `_alignedWith` and checked against `data/geology.json` by `scripts/validate.mjs`. With a raschpetzer-database repo (git submodule until v1, pinned releases after that), both the app and the diorama read:
- geology (`li2Base`, marl beds, cover, water levels);
- shafts (positions, depths, narrowings);
- the per-shaft story.

`diorama.json` then shrinks to presentation-only settings: compression, block size, heap shape, camera. Corrections reach both the app and the diorama at once. Options A and B get cheaper, because the data plumbing disappears. Option C benefits most, because the app's section and the diorama can no longer disagree.

## Where the rest lives

The full working snapshot of the P5 diorama (final stills and turntable, the reviews of every round, the critic scripts, the Blender kit script, the MakeHuman download) is kept on the `claude/diorama-p5` branch.

- **MakeHuman base mesh:** its assets are CC0 1.0 (`dl/makehuman/LICENSE.md` on that branch); the heads are baked into `p5_kit.glb`.
- **Never published:** the reference photos used for comparison (`ref/`) and the side-by-side `compare.png`.
