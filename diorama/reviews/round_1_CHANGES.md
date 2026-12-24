# Round 1: engine version (three.js r187)

Renderer and capture are as in round 0: Playwright Chromium (SwiftShader), deviceScaleFactor 2, downsampled to 1600×1000. Code snapshot: `diorama-rt.round1.js`. The glb is re-exported from `build_diorama.py` (lite, materials flattened, figures decimated to 22 %, heap to 45 %).

## Science MUSTs (review_science.md)

- **M1 Geology.** The section shader now works in real depth, through the inverse of the depth compression:
  - 0–1.5 m soft cover (S11);
  - 1.5–21 m Luxembourg sandstone in board blue;
  - 21–35.6 m layered li1 (paler teal-blue with dashes): cream limestone beds at about 23.5, 28.8 and 33.4 m, and darker marl beds at 26 and 31 m;
  - 34.3–35.6 m fissured limestone band at gallery level, with a thin marl skin and a wet lower part;
  - the `#1a73e0` water line at 35.6 m, with teal watertight marl below.

  The hewn shaft and gallery walls follow the same beds (marl bands, limestone band, marl floor). Labels on the section: "Luxembourg sandstone", "layered marl, marly sandstone & limestone", "watertight marl". A legend at the bottom reads "blue = sandstone (colour as on the trail panel) · dark-blue line = where the groundwater gathers".
- **M2 Digging direction.** The gallery is split into:
  - the P5 heading, from the shaft foot to the east face;
  - the P4 heading, from the west;
  - a 0.35 m rock septum between them, with a ragged breakthrough hole.

  The west digger now kneels facing **east** at the septum with a hammer and chisel (S8). The trickle ends at the shaft-foot puddle. Caption on the section: "Teams sank the shafts first, then each dug EASTWARDS to the next one. Here the team from P4 breaks through to P5 (two moments shown together)."
- **M3 Labels in the engine.** Font objects are converted to meshes for the glb:
  - ruler numbers 5–36 m;
  - "NOT TO SCALE / middle 30 m shown 5x shorter / (rings, figures and tools at true size)" between the break marks, next to the shaft;
  - plaque: "Shaft P5 · about 36 m deep · being dug c. AD 131-140" and "about 40 m³ of rock from this shaft alone: some 2,000+ basket loads hauled up by hand (estimate)".
- **M4.** NOTES.md no longer says the spoil rings are today's hollows. It now says the hollows come from settled backfill (B p.17–18).

## Science SHOULDs done

- **S1:** seven torus narrowings (Ø 0.85 m, every 5 m from 3 m; the spacing is an assumption) at true size, with a label. Bottom ladder up to a plank ledge at the 33 m ring, and a top ladder.
- **S2:** heap enlarged to about 70 m³ (peak about 1.4 m, outer radius 5.6 m).
- **S4:** rod across the collar with two plumb lines down to bobs above the floor, with a label "no compass: two plumb lines set the tunnel's direction".
- **S5:** gallery has a flat crown with rounded corners, 1.1 × 1.9 m.
- **S7:** soot streak above the lamp niche, plus an empty second niche.
- **S8:** hammer and chisel for the P4 digger.
- **S11:** soil 1.5 m.
- **S12:** fire pit removed; 1 amphora (was 4); 5 logs (was 9); 2 stumps (was 5); 8 field stones (was 40).

## Critic items (review_critic.md)

1. **Material micro-texture.** `paintify()` now perturbs the normal from a world-space height per material class, using the `dFdx/dFdy` (perturbNormalArb) pattern:
   - wood grain along the log axis;
   - bark fissures;
   - spoil crumbs;
   - plaster;
   - foam foliage with dark cavities;
   - cloth folds;
   - hewn rock;
   - flock;
   - rope and wicker lay.

   Instanced scatter on top of that:
   - 9 k gravel and chips on the heap, a mix of buff sandstone and grey limestone, smooth-shaded;
   - 6 k floor gravel on trodden areas;
   - 26 k static-grass tufts, plus 1.5 k at the heap toe and 2.5 k scrub in the wood.

   Rock chunks get a per-object tint (30 % grey limestone) and smooth normals.
2. **Vegetation.** Flock and foliage hue moved toward olive and saturation cut (about ×0.78). The trodden-soil mask round the mouth and along the paths uses the same polylines as Blender. Grass tufts added.
3. **Lighting.**
   - VSM soft shadows (radius 14, 16 blur samples, 2048²). The r187 PCF is a 5-tap kernel and gets noisy at large radii.
   - GTAO with radius 0.45 m, scale 1.5 and Poisson denoise, applied before the depth of field.
   - RoomEnvironment PMREM fill at 0.4; key 3.2 → 2.4; hemisphere 1.1 → 0.7.
4. **Section.**
   - Board palette restored: cap ≈ `#f6e4c8`, marl ≈ `#c0e5da`, water line `#1a73e0`.
   - Mottle cut from ±15 % to ±6 %; 150/m plaster grain added; sparse hairline cracks.
   - No `sat()` on the section.
   - Ruler and plaque text now present.
5. **Tone.**
   - Both saturation boosts removed (paint 1.18 → none, post 1.14 → 1.06).
   - AgX tone mapping with a log-space contrast curve (γ 1.22 about 0.18), standing in for "medium high contrast".
   - Luminance-weighted grain (about σ 1.5/255) and dither, applied after the colour-space conversion.
6. **Studio.** One continuous sweep mesh (table → quarter round → wall), so there is no seam. A vertex-colour gradient gives the falloff. The soft VSM shadow replaces the razor-sharp tree shadow.
7. **Depth of field.** Now two passes:
   - an 80-tap gather at half resolution with smoothstep gates and a near-field alpha;
   - a 9-tap tent upsample, then composite.

   The stipple halo is gone. Max CoC raised to close 60 px and hero 24 px (at 1600 px width).
8. **Gallery.** Marl floor band and dark wet seep band on the hewn walls; lamp light 6 → 1.6, range 3 m.

## Frame time

SwiftShader software GL, with Blender rendering Cycles on the same CPU, so slow and noisy. At 1600×1000 DPR 2: hero about 13 s, close about 18 s. A real GPU would be roughly two orders of magnitude faster.

## Known gaps, next round

- **Figures:** still read as toys in the close-up (flat paint, simple faces). They need clothing per S9 (cuculli, braccae, undyed), a cavity wash, and the slender iteration 3 metaballs at a better decimation.
- **Collar logs:** read grey; the bark is too light.
- **Hero:** the gallery figures are small; the story beats read only in the cut view.
- **Not done yet:** S3 plateau scarp, the P4 and P6 poles and the strip map, S6 marl breakouts, S9 clothing, S10 spokes.
