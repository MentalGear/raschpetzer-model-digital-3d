# P5 under construction — miniature-diorama study

An art-style test of shaft P5 of the Raschpëtzer qanat (Walferdange, LU) as it may have looked while it was being dug, c. AD 131–140. It is shown as a museum-style model-railway diorama: a cut-away block on a walnut plinth, photographed with a macro lens on a studio table.

## Files (this folder)

> Working log from the `claude/diorama-p5` branch. In the app repo, `diorama/` holds only the runtime files and docs; the Blender script, renders, capture and compare scripts listed below stay on that branch. The reference photos (`ref/`) were never committed anywhere.

| file | what |
|---|---|
| `build_diorama.py` | the whole scene, built procedurally for Blender 4.5 LTS (Cycles CPU). `blender -b -P build_diorama.py -- --views hero,cut,close,site --samples 128 --save`, plus `--turntable` and `--glb` |
| `p5_diorama.blend` | the saved scene (compressed) |
| `render_hero.png`, `render_cut.png`, `render_close.png`, `render_site.png` | Cycles stills, 1600×1000 |
| `p5_turntable.mp4` | Cycles turntable: 6 s, 24 fps, 960×600, H.264 |
| `p5_diorama.glb` | glTF export (flattened PBR materials) |
| `index.html`, `diorama-rt.js`, `vendor/` | **real-time** version in the app's own three.js r187: loads the glb and adds the miniature look in the engine |
| `render_rt.js` | Playwright/Chromium headless capture and timing for the real-time version |
| `rt_hero.png`, `rt_cut.png`, `rt_close.png` (+ `@2x`) | real-time stills (rendered at deviceScaleFactor 2, downsampled) |
| `compare.png` | contact sheet: our stills next to reference photos |
| `make_compare.py` | builds the contact sheet |
| `ref/` | reference photos from Wikimedia Commons (Miniatur Wunderland). **Local comparison only: do not commit or publish.** |

## Data used (repo `raschpetzer-model-digital-3d`, read-only)

- **Depth 36 m.** From `data/shafts.json` → `P5.depthM = 36`. Source: brochure2018 p.9, fig.6-7 ("shaft quoted 36 m; 35 m measured to gallery base"). It is also the deepest shaft (`docs/RASCHPETZER_DATA.md`). The shaft runs from the surface to the gallery floor, 36 m.
- **Diameter 1.2 m.** From `data/shafts.json` → `P5.diameterM = [0.85, 1.2]` and its notes: "Diameter 1.2 m, narrowing to 0.85 m at torus bulges; the channel passes tangentially" (p.18; p.32). The model uses 1.2 m, with a slightly irregular, hand-dug wall.
- **Gallery size.** `docs/RASCHPETZER_DATA.md` gives a gallery width of 0.5–2 m and a height of 0.5–2.3 m. `data/gallery.json` gives the P5→P4 section as `limestone-walls / wide` and P6→P5 as `intersecting-marl / trapezoidal`, with `floorFollows: "sandstone/marl boundary"` (p.28, fig.5-24) and a gradient of 0.1 %.
- **Strata.** From `data/geology.json`: li2 is the Luxembourg sandstone (aquifer) and li1 the sandy marl with limestone beds (aquitard). Groundwater collects above the watertight marl; the gallery floor is cut at that boundary (p.6, p.14, fig.5-24). At P5 the sandstone ends at about 21 m and layered marl, marly sandstone and limestone follow (B p.14, fig.4-2); see the geology assumption below. The plateau-wide weathered cover is about 2 m (`pd-strata-render`); at P5 solid rock starts at 1.5 m (B p.18, p.31), which the model uses.
- **Cut-face palette.** The app's info-board look, `index.html` `BOARD`: dry `#f6e4c8` (beige soil cap), wet `#bfdcf2` (light-blue speckled sandstone), marl `#c0e5da` (teal with white dashes), water `#1a73e0` (water line). These are slightly saturated and textured for the model look.
- **Setting.** P5 sits on the eastern plateau edge, with a surface at 392.47 m (`P5.surfaceElevM`, Werner/SIT survey). The ground falls about 10 m towards P6 and the Haedchen depression (`pd-osm-georef` LiDAR profile). The model keeps the work floor flat and adds the plateau scarp on the east edge: flat to x ≈ +5.5 m, then a fall of about 2.8 m by the block edge at +9 m (S3), with a sign pole pointing down to P6. The qanat line runs roughly W–E (P4–P5–P6), so the gallery is modelled along x.
- **Dating.** From `data/site.json` timeline: construction AD 131–140 (P8 oak beam felled about 131, p.29; in service from about 140, p.4); service period AD 140–350.

## Reconstruction assumptions (not documented, informed guesses)

- **Gallery size: about 1.9 m high × 1.1 m wide, flat crown with rounded corners** (science review S5; B fig.5-15, p.23; the 0.5–2.3 m height range is measured above the channel covers). The section shows the gallery centred on the shaft; in reality the P4 heading arrived more than 3 m off line and the channel passes P5 tangentially.
- **Geology at P5** (science review M1; B p.14, fig.4-2, p.18, p.23, fig.5-24):
  - 0–1.5 m soft cover (B p.18, p.31);
  - 1.5–21 m Luxembourg sandstone (li2), drawn in the trail panel's blue;
  - 21–35.6 m layered marl, marly sandstone and limestone (li1), with two marl beds the shaft passes (about 26 and 31 m; depths schematic) and thin limestone beds;
  - 34.3–35.6 m a fissured limestone band at gallery level, with a thin marl skin on top;
  - 35.6 m the dark-blue water line: top of the watertight marl, where the groundwater gathers; the gallery floor (36 m) is cut into it.
  - A legend on the section explains that blue is the rock colour of the trail panel, not "water".
- **Construction method:**
  - the line is staked out at the surface with pegs and cord (a groma is shown as a generic Roman cue; not documented here);
  - direction underground is set with **two plumb lines hung on a rod across the shaft** (B p.26);
  - all shafts are sunk first, then **each team digs eastwards to the next shaft** (B p.26). The model shows the P5 team at the east face and, as a second moment shown together, the P4 team breaking through a thin rock septum into P5's shaft foot (labelled on the section);
  - access by ladders; the shaft has **torus-shaped narrowings (Ø 0.85 m)**, possibly ledges for ladder platforms (B p.18). Their 5 m spacing is an assumption; they are drawn at true size inside the compressed zone;
  - spoil is hoisted by a hand windlass (type assumed; rope hoisting is supported by the P8 rope-rubbed beam and the P9 hoisting niche, B p.29, p.19) in wicker baskets and tipped into a ring-shaped heap round the mouth, with a gap for the path (ring form assumed). The heap holds about 70 m³ loose, i.e. the shaft (about 41 m³ solid, 2,000+ basket loads) plus the start of the gallery. Most of this rock was later shovelled back into the finished shafts as backfill; **the funnel-shaped hollows visible on the trail today come from that backfill settling** (B p.17–18), not from the spoil heaps.
- **Not shown.**
  - footholds;
  - the dry-masonry channel and cover slabs at P5: there the channel follows the connection round the shaft foot, so it cannot be in place yet. As a labelled hypothesis, a short stretch is shown already laid at the downstream (west) end of the P4 tunnel; a few stones still lie on the surface (SCIENCE_FACTS.md section 9).
- **Equipment.**
  - a timber collar of three logs and planks round the mouth;
  - a windlass on forked oak posts with braces, a 2.6 m drum and two opposed cranks (crank type debated; spokes would be the safer Roman form, S10);
  - picks, wooden spades, baskets and rope coils;
  - clay oil lamps: one burning in a wall niche near the east face, with soot above it, and an empty second niche (B p.29);
  - a lean-to shelter with one amphora and baskets (fire pit and most props removed to keep the story clear, S12);
  - a small log pile and two fresh stumps: the wood was cleared for the work site;
  - a rod across the shaft mouth with two plumb lines down to the gallery floor (B p.26);
  - ladders: one from the gallery floor to a plank ledge at the lowest rock ring, one from the surface to the first ring;
  - red-and-white ranging poles at both ends of the survey cord, signed "← to shaft P4 · 32 m" and "shaft P6 · 24 m →".
- **People.** Eleven figures in Gallo-Roman work dress (S9; regional reliefs such as Igel and Neumagen): short wool tunics hitched above the knee, mostly undyed, grey or brown, one weld-yellow and one muted madder; two hooded capes (cuculli), one pair of trousers (braccae), leather belts, sandals or bare feet, a felt pilos and a straw hat. Bodies are built with Blender's Skin modifier on the posed skeleton, with a separate head, a thin hair shell, a lathe-modelled tunic with folds, and no painted dot eyes:
  - 2 turning the cranks;
  - 1 receiving baskets;
  - 1 carrying a basket to the heap;
  - 1 tipping a basket;
  - a surveyor at the groma (a generic Roman cue) and a foreman;
  - a water carrier;
  - 1 loading at the shaft foot;
  - 2 diggers: the P5 team at the east face, and the P4 team breaking through from the west with hammer and chisel (the two moments are shown together).

  This is a generic model-railway figure style; no branded figures or likenesses are used.
- **Vegetation.** Beech/oak-like model trees (armature plus foam-clump foliage), bushes, static grass with clumped tufts, and leaf litter.
- **The two kinds of cut faces.** The *outer* section faces are painted in the info-board palette, as a didactic section. The *hewn* walls of the shaft and gallery show real rock colours: buff-ochre sandstone, darker marl beds, buff-grey limestone at gallery level with chisel bands, and grey-green marl at the floor. The rock rings are cut into the bare rock; the shaft is unlined. The spoil heap is ochre sandstone, with the last rock out (grey marl and limestone) on top near the mouth: the heap is the strata upside down.

## Scale and exaggeration

- **Prototype units and model scale.** 1 Blender unit = 1 prototype metre. The model is notionally H0, 1:87. The 18 × 12 m block footprint would be a 20.7 × 13.8 cm model, and figures are 1.7 m (about 2 cm at H0).
- **Depth compression.** The top 2.5 m and the bottom zone (from 32.5 m depth down) are at true scale, so the surface, figures, windlass, gallery and the possible landing on the lowest ring keep honest proportions. The 30 m in between is **compressed 5×**. The 36 m shaft is therefore drawn 12 m deep (overall 3× shorter). (Round 3: the bottom zone was 3 m, which put the landing on the 33 m ring just inside the squashed band; see docs/PLATFORMS.md section 3a.)
- **Painted depth ruler.** It sits on the west edge of the section, with zig-zag scale-break marks at the two compression joints. Ticks at 5, 10, 15, 20, 25, 30 and 36 m are placed through the compression.

## Look: how the miniature feel is made

- **Physical depth of field (Cycles).** The scene unit scale is 1:87 and each camera has a real macro f-number: hero f/8, site f/8, close-up f/16, cut face f/32, turntable f/22. Cycles sizes the aperture in scene units, so the Blender f-stop is set to N/87. This gives the true depth-of-field falloff of a lens photographing a 21 cm model. The focus is on the shaft mouth (close-up: on the windlass).
- **Matte painted materials.** Base colour comes from noise-varied paint, with fine bump and roughness 0.55–0.95:
  - wood with long grain;
  - three-strand rope with visible lay;
  - wicker baskets;
  - spoil with chunk texture;
  - section paint with pebbles, speckles, dashes, bedding, cracks and tool scratches;
  - skin with a little subsurface scattering, and cloth with sheen.
- **Lighting.** A large warm softbox key from front-right above (26 × 18 m at prototype scale, about 30 × 20 cm at model scale), a cooler broad fill from the left, and a warm rim from behind. The world is warm grey. The softbox lights are hidden from the camera.
- **Grading.** AgX (Medium High Contrast) with exposure −0.5, then in the compositor: saturation ×1.12, a warm gain and a soft elliptical vignette.
- **Studio.** A felt tabletop and a curved backdrop sweep. The walnut plinth has a black lip and a brass plaque.

## Render settings and times (4-core CPU, no GPU)

- **Settings.** Cycles CPU, adaptive sampling, OpenImageDenoise (albedo + normal), 6 bounces, indirect clamp 4.
- **Stills:** 1600×1000, 128 samples (adaptive threshold 0.015). Render times:
  - hero: __HERO__;
  - cut face: 429 s (≈7 min; partly while other jobs ran);
  - close-up: __CLOSE__;
  - site: __SITE__.
- **Scene build:** a few seconds (everything procedural; Skin-modifier bodies and metaball heads are converted to meshes).
- **Turntable:** 144 frames at 960×600, 12 samples plus denoise, persistent data. It took __TT__ in total (≈ __TTF__ s/frame). Encoded as H.264 CRF 20.
- **Geometry.** About 450 k triangles of modelled geometry, plus hair: 60 k static-grass strands with 4 interpolated children each, and 2.2 k clumped tufts. There are also 5 k instanced leaves.

## glTF export (`p5_diorama.glb`)

- **Stats.** 10.1 MB, 423 k triangles, 1,178 meshes / 1,194 nodes, 45 materials, no textures.
- **What survives.** Geometry and material *identity* survive: names, base colour, roughness, metalness, emission. The Cycles procedural node graphs (noise, speckles, grain, bump) cannot be expressed in glTF, so the export flattens every material to its painted base colour. The section faces export as one material (`section_paint`), which the real-time page re-paints in a shader.
- **What doesn't.**
  - static grass, tufts and leaf litter (particles);
  - the plaque and ruler text (font objects);
  - lights, cameras, the table and the backdrop.
- **Making it lighter.** Merging by material (done at load time in the page) takes it from 1,180 to **45 draw calls**. A production version would decimate the metaball figures (about 20 k triangles each; 3–5 k would do at this scale) and instance the rocks and trees. That would bring the file to roughly 2–3 MB and about 120 k triangles.

## Real-time version (three.js r187, `index.html`)

- **Engine.** It uses the same three.js build as the app (`node_modules/three` 0.187, the ES-module build of the app's `vendor/three.min.js`). Nothing in the repo was modified.
- **Passes in the engine:**
  1. glb loaded and merged by material;
  2. `paintify()` `onBeforeCompile` patch on MeshStandardMaterial: world-space paint variation, saturation ×1.18, ground flock noise;
  3. a section shader for the cut faces that rebuilds the info-board strata from world Y, using the same `zd()` compression and constants as the Blender script: beige cap with drips, speckled light-blue sandstone, wetter base, blue water line, teal marl with dashes and limestone beds, humus;
  4. a warm directional key with a 4096² PCF shadow map, hemisphere fill, a fill/rim pair and a point-light "oil lamp";
  5. post: the scene goes into a HalfFloat MSAA×4 target with a depth texture, then a single full-screen pass does:
     - thin-lens depth of field: circle of confusion from linear depth, calibrated to the Cycles cameras (r_px = lens/(2N)·f_px/S·|z−S|/z);
     - a 96-tap golden-angle gather with interleaved-gradient jitter, and background samples clamped so sharp foreground doesn't bleed;
     - a saturation lift, warm grade and vignette;
     - ACES tone mapping and sRGB output via three's own shader chunks.
- **Performance, headless Chromium (SwiftShader, i.e. CPU-emulated WebGL, no GPU):**
  - **1600×1000 at DPR 1:** __RT1__ ms per frame;
  - **1600×1000 at DPR 2 (3200×2000):** __RT2__ ms per frame.

  These are CPU-rasteriser numbers and say nothing about real GPUs. The cost is about 45 draw calls, 423 k triangles, one 4096² shadow pass and one post pass with 96 taps × 2 fetches per pixel. That is a light load for any discrete or recent integrated GPU (estimate: well under 16 ms at 1080p). The tap count and shadow-map size are the knobs for mobile.
- **Honest gap to Cycles.** The real-time version has:
  - no static grass or tufts (flat flocked ground);
  - no global illumination or ambient occlusion (the shadows are harder, the hollows less dark);
  - no wood grain, rope lay or plaster bump (they were flattened in the glb);
  - facetted rocks.

  It reads as a "nice low-poly diorama", whereas the Cycles stills read as photographs of a physical model. What closes most of the gap in three.js:
  - SSAO/GTAO (N8AO or the `GTAOPass` from three's examples);
  - baked textures from the Cycles materials: bake base colour and normal per material into a small atlas, which the glTF can carry;
  - instanced grass cards;
  - a PMREM studio environment for soft fill.

## Adding this style to the app as a "miniature" option

1. **Pre-rendered media (cheap, immediate).** Use these Cycles stills and the turntable as illustrations: a tour step or info panel for P5, the time slider at "construction AD 131–140", or an `<img>`/`<video>` in the POI card. The same script can render other shafts by changing the depth and diameter constants (P1 30 m, P3 35 m, ...) to make a series.
2. **Real-time art-style toggle (more valuable).** The passes are engine-local and can be applied to the app's existing terrain and qanat scene:
   - **Tilt-shift depth of field.** Render the main scene into a MSAA render target with a `DepthTexture`, then run the post shader from `diorama-rt.js` with the focus at the orbit target (or the selected shaft). This needs no new dependencies, and the app already uses r187 with WebGL2.
   - **Paint and flock.** Add the `paintify()` `onBeforeCompile` patch to the terrain, building and shaft materials, plus a slight saturation lift and a warm key/hemisphere light rig.
   - **Section faces.** The app already draws the info-board strata ("Detailed geology"). In miniature mode, add the speckle and dash noise and the humus band, so the section looks painted rather than flat.
   - **Model-base framing.** Clip the terrain to a rectangle and add a plinth mesh around the extent, plus a table plane and a neutral background. This instantly reads as "museum model".
   - **Props layer (optional).** Load per-shaft "construction diorama" glbs (windlass, spoil ring, figures) only when the time slider is in the construction period.
   - **Quality tiers.** On low-end devices, turn the depth-of-field taps down (32) and use a 2048² shadow map.

## Downloaded third-party assets (round 5)

| Asset | Source URL | Licence | Local path | Use |
|---|---|---|---|---|
| MakeHuman base mesh `base.obj` | https://raw.githubusercontent.com/makehumancommunity/makehuman/master/makehuman/data/3dobjs/base.obj | CC0 1.0 (assets, see LICENSE.md section C; header of the file: "explicitly released as CC0 in september 2020") | `dl/makehuman/base.obj` | Head geometry only (face, ears, eyeballs). Extracted as data by `scratchpad/mh/extract_head.py` (run with `python3 -I`) into `dl/makehuman/mh_head.json`; `build_diorama.py` reads that JSON. No MakeHuman code was run. |
| MakeHuman `LICENSE.md` | https://raw.githubusercontent.com/makehumancommunity/makehuman/master/LICENSE.md | (licence text) | `dl/makehuman/LICENSE.md` | Licence record. |

Nothing from `dl/` is committed or published.

## Backlog (after round 6; not built; P1 and other shafts stay behind the undocumented `?shaft=` parameter)

- **P1 sounding gallery**: draw the intermediate gallery about 10 m above the floor (~20 m deep) with its card (`story.byShaft.P1.features`, B p.15-16, fig. 5-1 to 5-3). Today only the caption exists.
- **Gallery host rock per section**: limestone forms the roof between P4 and P0 (B p.23); west of P0 all marl. Needs a per-section rock field (`galleryHost: {walls, crown}`) instead of the single P5 limestone band.
- **Per-shaft terrain**: P1's natural hollow on the Alzette hillside (B p.16); LiDAR-based slope/scarp per shaft. **P6 breakouts** from fig. 5-5 (stored as elevations, `elevM`).
- **Caption/ruler collision check**: automated overlap test of cards, ruler labels and markers per shaft (P1 needed a manual move in round 5).
- **Tunnelling direction stored once per stretch** (which team dug which way between two shafts), so captions, "working face" and the breakthrough side all read from one field.
- **Figures**: skin-tone variation, sculpted feet, and the remaining cloth pokes (2-5 vertices at belt/hem on 7 of 11 figures; see kit_meta.json `cloth_check`).
- **Kit**: spoked windlass (science S10), tree armatures (branch structure under the foam crowns), full MakeHuman bodies (needs a rig + re-posing of the 11 IK poses; the CC0 head is already used).
- **SSOT**: replace the copied geology values (`_alignedWith` in data/diorama.json) with a read from the planned raschpetzer-database repository (git submodule until v1).
