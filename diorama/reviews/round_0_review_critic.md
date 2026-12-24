# Critic review — round 0

## Scores: "looks like a photo of a real diorama" (out of 10)

| shot | engine | Cycles (for reference) |
|---|---|---|
| hero | **4** | 7 |
| cut | **3** | 6.5 |
| close | **4** | 7 |

**Overall read:** a clean low-poly game scene with tilt-shift. Three things give it away:
- every surface is plastic-smooth;
- the greens are lime and over-saturated;
- the shadows are razor-sharp, with no AO.

The DOF is the strongest asset.

**About the evidence:**
- Crops sit in `../../critic/round_0_crop_*.png`, with the engine on the left and Cycles on the right, both at the same pixel box.
- Metrics come from `critic/metrics.py`, `greens.py` and `edge.py`. Re-run each per round with the round folder as its argument.

## Key numbers

Refs are ref1–5; ref6 is the building facade, so it is excluded.

| metric | refs | Cycles hero / close | engine hero / close |
|---|---|---|---|
| vegetation saturation (H 45–150°) | 0.50–0.62 | 0.93 / 0.97 | **0.98 / 0.99** |
| vegetation hue | 54–63° | 64 / 58° | **76 / 69°** (lime) |
| mean saturation, whole frame | 0.35 | 0.36 / 0.73 | **0.43 / 0.81** |
| luminance p98 (highlight reach) | 0.96 | 0.79 / 0.78 | 0.77 / 0.71 |
| flat-pixel fraction (5×5 std < 0.004) | 0.01 | 0.50 / **0.30** | 0.52 / **0.49** |
| grain sigma (8-bit) | 1–8 | 0.4 | **0.00** |
| cast-shadow 10–90 % edge (cut, tree shadow on table) | — | no visible shadow | **2 px**; shadow is 27 % of lit (linear) |
| backdrop luminance, rows 300–700 | — | 122–171 (falloff) | **134–137** (flat) |

## Top 8 issues, ranked

### 1. Materials are flattened: no micro-texture anywhere

**Evidence:**
- In `close_drum`, the drum is a smooth plastic tube. Cycles shows grain and fibre.
- The basket is a plain yellow bowl in the engine; Cycles shows coiled wicker.
- In `close_collar`, the collar logs are grey PVC with no split-wood texture.
- The shaft wall shows vertical facet stripes, where Cycles has a hand-dug relief.
- The spoil heap is a smooth sand blanket.
- Close-up flat fraction is 0.49 against 0.30 for Cycles.

**Fix:** a per-material procedural bump in `paintify()`:
- take a world-space height `h = fbm(vW*k)`;
- derive the normal from it with `dFdx/dFdy` (the `perturbNormalArb` pattern), injected after `#include <normal_fragment_maps>`;
- per material class, use:
  - wood: anisotropic noise stretched along the log axis, k ≈ 8/m × 80/m;
  - spoil and cut walls: granular, k ≈ 60/m, plus chunks at 6/m;
  - rope and wicker: a `sin` lay along the axis.

**Better fix:** bake base colour and normal maps from the Cycles node graphs into a 1–2k atlas and ship them in the glb. Keep the UV attribute (`diorama-rt.js` currently deletes every attribute except position and normal).

### 2. The vegetation reads as a toy: lime flock, no static grass, facetted foam

**Evidence:**
- **Greens:** S 0.98 and H 76°, against refs at 0.5–0.6 and about 58°.
- **Trees (`hero_trees`):** the foliage is faceted icospheres with spiky vertices and smooth gradients. Cycles shows foam grain and leaves.
- **Lawn:** flat lime with no grass blades or tufts.
- **Shaft mouth (`close_collar`):** the ground round the collar is bright lime grass. Cycles has trampled brown soil there.

**Fix:**
- Cut the flock tint: `mix(vec3(.75,.85,.6), vec3(1.25,1.15,1.0))` drives the green into clipping. Use about `vec3(.85,.85,.7)–vec3(1.05,1.0,.9)` and shift the hue toward olive.
- Add a high-frequency bump (k ≈ 150/m) and cavity darkening to foliage, so the foam grain shows.
- Add grass: either InstancedMesh blades (about 40–80 k, 3-vertex tapered quads, wind-free) or 12–16 alpha-tested shell layers over `ground_flock`.
- Mask the flock to a trampled-soil colour within r < 3.5 m of the shaft axis (world XZ distance in the shader).

### 3. The lighting is CG: hard shadows, no AO, no contact shadows

**Evidence:**
- **Shadow edges (`cut_table`):** the cast shadow's penumbra is 2 px wide, the edge of a point light. The prototype softbox is 26 × 18 m.
- **Fill:** the shadow is 27 % of lit (linear), which is too contrasty for a studio box. The target is about 45–55 %.
- **Contact shadows (`zoom_figs`):** figures, rocks and collar logs sit on the ground with no darkening at contact.

**Fix:**
- Switch to `VSMShadowMap` with `shadow.radius` 15–25 and `blurSamples` 16, or to PCSS. The current `PCFShadowMap` radius of 4 on a 40 m frustum gives about 4 cm of blur.
- Add GTAO or N8AO with a radius of about 0.4 m prototype (the size of a figure's foot) and an intensity of about 1.5.
- Add a PMREM `RoomEnvironment` as `scene.environment`, with `envMapIntensity` about 0.4, for a soft wrap fill.
- Lower `key` to about 2.4.

### 4. The section faces look like a cloudy sky, not painted plaster, and the text is missing

**Evidence (`hero_section`, `cut_ruler`, `hero_plinth`):**
- **Pattern:** the low-frequency fbm makes cloud blobs. Luminance std is 8.0 in the engine against 4.2 in Cycles.
- **Detail:** there are no crack lines and no paper or plaster grain.
- **Palette drift** (scientific accuracy) in the cut view:

  | layer | engine | Cycles | board |
  |---|---|---|---|
  | cap | (209,173,110) | (219,195,169) | `#f6e4c8` = (246,228,200) |
  | marl | (144,179,143) | — | `#c0e5da` = (192,229,218) |

  The cause is `pow(...,2.2)`, then `×(0.82+0.3nA)`, then the 1.18 and 1.14 saturation boosts on top.
- **Text:** the ruler numbers (5–36 m) and the plaque text are missing. That removes a key scale cue, and the plaque reads as a blank brass bar.

**Fix:**
- Drop `0.3*nA` to about `0.06*nA`, and remove the `wob` amplitude from the colour.
- Add fine grain: `vnoise(w*150)` at ±3 %.
- Add a crack network: thin dark lines where `abs(fbm(w*1.5)-0.5) < 0.008`, gated by a second noise.
- Skip `sat()` for `section_paint`.
- Render the ruler labels and plaque text with a `CanvasTexture`, drawn on small planes or decals at the Blender font-object positions.

### 5. Colour and tone pipeline: over-saturated, no grain, flat highlights

**Evidence:**
- **Saturation:** the whole frame sits at 0.43 / 0.81 against 0.36 / 0.73 for Cycles.
- **Paint colours (close-up):** skin is H30 S0.82 (Cycles 0.69) and the drum S0.84 (Cycles 0.63). Painted H0 skin is closer to S 0.45–0.55.
- **Grain:** sigma is 0.00, so the image is perfectly clean, which no photo is.
- **Highlights:** p98 is 0.77 against 0.96 in the refs, so nothing reaches paper-white.

**Fix:**
- Remove `sat(...,1.18)` in `paintify` and set the post `1.14` to about 1.04.
- Switch the tone mapping to `AgXToneMapping` (three r187 has it) to match the Cycles AgX grade, with `toneMappingExposure` about 1.1.
- Add luminance-weighted grain after tone mapping: σ ≈ 1.5/255, with blue-noise or hash per pixel and frame.
- Dither before 8-bit output.

### 6. The studio set gives it away: a hard horizon seam, a flat backdrop and a black tree shadow

**Evidence:**
- **Seam (`round_0_hero_seam.png`, top-left of hero; also visible in cut):** there is a crisp table/wall line. The table plane (300 deep, centred at z = −30, so it reaches z = −180) pokes through the sweep (centred at z = −80, R 30).
- **Backdrop:** a flat 134–137 grey, with no light falloff. Cycles falls off from 122 to 171.
- **Cut view:** a near-black, razor-edged tree shadow is thrown on the table, which pulls the eye to the left.

**Fix:**
- Make one continuous sweep mesh: table plane, tangent quarter-cylinder, then wall, with no intersection. Clamp the table to end at the sweep tangent line.
- Give the sweep a vertical luminance gradient: either a shader `mix` by world Y, or a broad `SpotLight` on the backdrop with no shadow.
- Set `table.receiveShadow` only with the soft shadow from #3; otherwise disable it and fake a soft blob under the plinth.

### 7. The DOF has stipple halos and a CoC clamp that is too low on the close-up

**Evidence:**
- **Halos (`round_0_zoom_fringe_2x.png`):** a dotted, dark-rimmed halo runs round every defocused silhouette against the backdrop. It comes from the per-pixel random rotation (`jit`) with no denoise, and from the hard `step(r, cc+2.0+cs)` gate.
- **Close-up background:** it is about 4× sharper than Cycles. The Laplacian variance of bands 1–2 is 8.2 / 7.9 in the engine against 1.9 / 1.7 in Cycles. The thin-lens CoC at infinity for `close` is `ap` = 58 px, but `max` = 36 clamps it.
- **Hero foreground:** the plinth and plaque bands are about 2× sharper than Cycles (bands 6–7: 37.9 / 27.0 against 18.9 / 19.3).

**Fix:**
- Make it two passes:
  1. CoC plus a half-resolution near/far split, with a premultiplied gather;
  2. a 3×3 tent or 9-tap blur of the result, which removes the stipple.
- Replace `step` with `smoothstep(r-1.5, r+1.5, ...)`.
- Raise `close.max` to about 60 (half resolution makes this affordable) and `hero.max` to about 24.

### 8. Spoil and gallery details: facetted single-colour rocks, a blown lamp, no marl band

**Evidence:**
- **Spoil (`close_spoil`, `hero_mouth`):** the rocks are faceted icosahedra in exactly the heap's ochre. Cycles mixes grey and white limestone chips and soft edges.
- **Lamp (`cut_gallery`):** the point light (6, d = 4) blows a clipped orange disc onto the east face. In Cycles it is a gentle glow.
- **Gallery walls (scientific accuracy):** they are one flat ochre. Cycles shows the grey-green marl at floor level, which matches NOTES: "floor cut slightly into the marl, interface 0.4 m above floor". The engine also loses the wet darkening at the water line.

**Fix:**
- Colour the rocks per instance by hashing the world position (about 30 % grey-buff limestone, plus ±10 % value).
- Use smooth normals on the rocks: `computeVertexNormals` after merge, or a crease angle.
- Set the lamp intensity to about 1.5–2 and add a tiny emissive flame plus an additive sprite.
- In the hewn-wall material, switch to marl grey-green (about `#7d8a78`) below `Z_IF`, with a 0.1 m darker wet band above it.

## Minor (not ranked)

- **Figure paint:** the colours are flat and saturated. The faces are dot eyes on orange skin. Add a darker wash in the cavities (AO helps) and lower the skin saturation.
- **Figure proportions:** these come from the glb. Scale checks out: the gallery figure is about 96 px against a shaft of 72 px (1.2 m), which is about 1.6 m.
- **Water line:** measured (0,17,166) in the engine, against (3,103,185) in Cycles and the board's `#1a73e0`. It is too navy. In `SECTION_GLSL`, the water line is `vec3(0.02,0.25,0.80)`, which `pow(2.2)` turns into `(0.0002,0.047,0.61)`. Use the sRGB value of `#1a73e0` before the `pow`, which is `vec3(0.10,0.45,0.88)`, and skip the boosts.
- **Aliasing and banding:** no aliasing is visible at DPR 2 with MSAA ×4. The backdrop is too flat to band; it will once the gradient in #6 is added, so add the dither from #5.
