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

### Quality tiers

Four tiers, defined in `quality.tiers` in data/diorama.json. All of them switch at run time without a reload.

| Tier | Pixel ratio | MSAA | Ambient occlusion | Depth of field | Shadows | Scatter |
|---|---|---|---|---|---|---|
| **Ultra** | native | 4× | GTAO, full size | lens blur, 80 taps | 2048 VSM, radius 14 | all of it casts shadows |
| **High** | ≤ 2 | 4× | GTAO, half size | lens blur, 48 taps | 2048 VSM, radius 14 | all of it casts shadows |
| **Medium** | ≤ 1.25 | 2× | off (fill instead) | lens blur, 32 taps | 1024 VSM | all of it casts shadows |
| **Low** | 1 | off | off (fill instead) | lens blur, 16 taps | 1024 VSM, short blur | half the grass tufts and tree crumbs; only rubble and gravel cast shadows; the water is still |

- **Ultra** is the old full chain (`?quality=high`, the still scripts). Its settled frame is the same image as before the tiers.
- **GTAO (Ultra, High)** draws its normal/depth pre-pass with each mesh's own side and alpha test, so the cut face's openings show the gallery and shaft behind them (their ambient occlusion and depth of field had read the face plane) and double-sided meshes such as baskets and grass keep their inner faces. Its thickness is 0.6 m, so a nearer object (the windlass roller in front of the carrier's basket) no longer casts a false dark halo on what is behind it.
- **Medium and Low** have no ambient occlusion, so they *fill* instead: the hemisphere light's ground colour is 20 % darker and the grass blades darken towards the root (0.8×). Cards, signs, plaques, markers and the painted depth ruler are kept out of the blur (their materials mark the alpha channel, and the post pass uses the sharp image there), so no label is blurred.
- **Low** keeps the lens blur with 16 taps, so it still reads as a miniature (an earlier screen-space tilt-shift band blurred figures at the focus depth and kept the far heap sharp). The grade adds 5 % saturation and contrast, except on labels. (FXAA was tried and dropped: it broke up the small painted text.)
- **All tiers:**
  - The shadow map is drawn once and kept, because the scene is static. It is redrawn only on a build, a view change, a resize or a tier change. Shadow casters therefore cost little, so the scatter keeps casting above Low. The darker meadow of Ultra and High comes from the ambient occlusion, which Medium and Low leave out.
  - While the view moves, and for 150 ms after the last change, a cheap *draft* frame is drawn: scaled to 0.7, no MSAA, no ambient occlusion, 16 blur taps. When the view settles, one full frame for the tier follows.

**How the tier is chosen:**
1. `?quality=` or `?tier=` in the URL. `?quality=high` and `ultra` mean Ultra, `low` means Low, `medium` means Medium; `?tier=high` gives the High tier.
2. Otherwise, the choice saved from the **Quality** menu (localStorage).
3. Otherwise, **Auto**:
   - A prior from the GPU name (`WEBGL_debug_renderer_info`): a software or weak GPU (swiftshader, llvmpipe, Mali, older Adreno) means Low; an integrated GPU means at most Medium.
   - The prior is also capped by device memory, CPU cores, Save-Data, phones and tablets, and very high pixel ratios.
   - Then, starting from the prior and going down, a few timed frames per tier. Auto picks the first tier whose settled frame takes ≤ 50 ms and whose draft frame takes ≤ 22 ms.

**While running:** slow draft frames (> 22 ms on average during an interaction) first step the draft scale down (0.7 → 0.55 → 0.45), then, in Auto only, the tier. Raising them back needs three fast interactions in a row, and a dropped tier comes back at most once, so it never oscillates.

`window.diorama.stats()` reports `quality` (the tier), `qualityChoice`, `qualitySource` (`url`, `saved` or `auto`), `qualityReason` (why: the URL, the saved choice, or Auto's GPU prior, frame times and run-time steps), `gpu`, `timings` (prior, timed frames per tier), `draftScale` and `shadowCasters`. `diorama.frame()` draws a settled frame and `diorama.frame('draft')` a draft frame; both return milliseconds, with a full GPU sync.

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
