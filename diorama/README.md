# Raschpëtzer shaft P5: miniature diorama (final, round 6)

## What it is

This is a real-time 3D diorama of **shaft P5 of the Raschpëtzer Roman qanat** (Walferdange, Luxembourg) while it is being dug, around AD 131–140. It is styled like a model-railway miniature. It runs in the browser on the same three.js build as the main app (r187). The audience is general visitors: the diorama teaches, and accuracy supports that, with every simplification labelled in the model.

What it shows:

- **The surface:** the spoil heap at its angle of repose, the windlass team, a surveyor with a groma, and signposts to the neighbouring shafts.
- **The cut face:** the geology, a depth ruler, and the shaft drawn "not to scale" (the middle section is drawn 5× shorter and says so).
- **The gallery:** the P5 team digging east at a fresh working face, and the team from P4 breaking through a rock septum, with lamp light showing through the hole.
- **The seepage line:** where the water came out while the gallery was being dug.
- **Plaques:** a brass plaque with volume and basket counts, and a strip map of the 720 m tunnel.

### Files in this folder

| file | content |
|---|---|
| `hero.png`, `cut.png`, `close.png` | final stills, 1600×1000 (rendered at 2× and downsampled with Lanczos) |
| `hero@2x.png`, `cut@2x.png`, `close@2x.png` | the same stills at 3200×2000 |
| `turntable.mp4` | engine turntable, 6 s, 960×600, 24 fps |
| `compare.png` | contact sheet: final stills next to the reference photos. **Local only: the reference photos must never be committed or published.** |
| `rt_log_stills.json` | frame times and engine statistics, including the figure contact check |

## How to run it locally

```bash
cd diorama            # this folder's parent
python3 -m http.server 8765 --bind 127.0.0.1
# open http://127.0.0.1:8765/index.html
```

The UI bar has three view buttons (hero, cut face, windlass), the "miniature look" toggle, and the **Shaft platforms** setting.

URL parameters:

| parameter | values | meaning |
|---|---|---|
| `platforms` | `auto` (default), `on`, `off` | Shaft half-landings. **Auto:** only where the data supports them (P5: "maybe a ladder landing", brochure p.18). **On:** also on shafts without evidence, with a card saying "illustrative only". **Off:** no landings. |
| `shaft` | e.g. `P1` | Builds the scene for another shaft from the data. **Developer preview only:** it is deliberately not in the UI. Only P5 has been reviewed. P1 and other shafts work, but some of their features are still on the backlog. |
| `view` | `hero`, `cut`, `close` | starting camera |
| `headless` | (flag) | hides the UI, for the capture scripts |

To re-capture the stills:

```bash
NODE_PATH=<repo>/node_modules node render_rt.js stills
```

Use `turntable` instead of `stills` for the frames, and `TT_DPR=1` for speed.

To rebuild the hand-made kit (needs Blender 4.5):

```bash
blender -b -P build_diorama.py -- --lite --glb --kit --out <dir>
```

Then copy `p5_kit.glb` and `kit_meta.json` next to `index.html`.

## Architecture

| part | file(s) | role |
|---|---|---|
| Data (single config) | `data/diorama.json`, `data/shafts.json` (copy of the app's) | strata, compression, terrain, heap, gallery, platforms evidence, per-shaft story, signs, water levels |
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
- **Engine figure contact check:** 11/11 figures OK, foot gaps ≤ 5 mm, nothing through walls.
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
- **Main app `data/shafts.json`:** depths, diameters, elevations, LUREF positions. Neighbour distances are computed from these: P5 → P4 32 m, P5 → P6 24 m.
- **Advisor files:** `GEOLOGY_INVESTIGATION.md`, `PLATFORMS.md` and `SCIENCE_FACTS.md`.

## What is assumed or simplified (and labelled)

- **Depth compression:** the middle of the shaft is drawn 5× shorter. People and tools are true size. The "NOT TO SCALE" card says so.
- **Flat beds:** strata are horizontal across the block. In reality they dip about 2% SE.
- **Rock rings:** drawn every 5 m. The brochure only says they are "regularly distributed".
- **Landing:** the half-landing on the lowest ring is "maybe a ladder landing". No wood or beam holes were found.
- **Breakthrough scene:** the P4 and P5 teams meeting at the septum is a teaching scene, not a documented event. The section P5 → P4 is described on B p.23.
- **Water line:** the seepage line is schematic (construction time). It is not the operating water level.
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
| **A. Standalone page** (link from the app) | Ship `diorama/` as its own page, for example `/diorama/?shaft=P5`, reached from the P5 info panel. | **1–2 days** | Copy the files, point `data/` at the app's data files, build step for the kit glb (~5 MB) plus a size budget, and a mobile performance check. Lowest risk. Its own camera and UI. |
| **B. Tour stop** | One stop in the app's guided tour opens the diorama (iframe or route) at the cut view, with a "back to the 3D model" button. | **2–4 days** | A plus tour wiring, camera hand-off, and loading UX. Good for storytelling: the tour explains, the diorama shows. |
| **C. "Diorama" view mode** | A view-mode switch in the main 3D viewer that renders the app's own model with the diorama materials and post-processing. | **2–4 weeks** | Port the paintify detail shaders, section shader, post chain (GTAO, DOF, grade) and scatter onto the app's meshes. Needs per-shaft cut faces and a performance budget (SwiftShader frame ~17 s at 2×; real GPUs are fine, but mobile needs a lighter post chain). Most consistent, most work. |

**What the SSOT database repo changes:** today `data/diorama.json` holds copies of the app's geology values, recorded in `_alignedWith`. With a raschpetzer-database repo (git submodule until v1, pinned releases after that), both the app and the diorama read:
- geology (`li2Base`, marl beds, cover, water levels);
- shafts (positions, depths, narrowings);
- the per-shaft story.

`diorama.json` then shrinks to presentation-only settings: compression, block size, heap shape, camera. Corrections reach both the app and the diorama at once. Options A and B get cheaper, because the data plumbing disappears. Option C benefits most, because the app's section and the diorama can no longer disagree.

## About this branch

This folder is a saved snapshot of the P5 diorama work, kept on the `claude/diorama-p5` branch. It is not merged into the app.

- **Included:** the engine build, data config, Blender kit script and glb, final stills and turntable, notes, science docs, the reviews of every round, and the critic scripts.
- **Not included:** the reference photos used for comparison (`ref/`) and the side-by-side `compare.png`. Those were for local comparison only and must not be published.
- **MakeHuman base mesh (`dl/makehuman/`):** its assets are CC0 1.0; see `dl/makehuman/LICENSE.md`.
