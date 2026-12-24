# Critic review: round 1

## Scores: "looks like a photo of a real diorama" (out of 10)

| shot | round 0 | **round 1** | Cycles |
|---|---|---|---|
| hero | 4 | **6** | 7 |
| cut | 3 | **5.5** | 6.5 |
| close | 4 | **5** | 7 |

Note: the Cycles stills predate the round-1 geometry, so they are a style reference only.

**What is now right:**
- soft VSM shadows and GTAO contact darkening;
- static grass;
- the seamless sweep;
- no stipple halo;
- vegetation hue and saturation now sit inside the ref range (S 0.63 / H 55°, refs 0.50–0.62 / 54–63°);
- the board palette is restored;
- the cut-face labels are legible in the cut view.

**What still gives it away:**
- the figures;
- a milky, washed-out grade;
- a white backdrop brighter than the model;
- granola spoil;
- a white-box gallery;
- text clutter in the hero.

**Scripts:** `critic/metrics.py` now measures sharpness on a σ1 pre-blurred copy. The new grain added a flat Laplacian floor of about 7, which was faking sharpness in round 1. The round-0 numbers below have been recomputed the same way.

| metric | refs | Cycles hero / cut / close | r0 engine | **r1 engine** |
|---|---|---|---|---|
| mean saturation | 0.35 | 0.35 / 0.28 / 0.73 | 0.43 / 0.35 / 0.81 | **0.20 / 0.15 / 0.44** |
| luminance p2 (black level) | 0.03 | 0.14 / 0.13 / 0.21 | 0.09 / 0.06 / 0.09 | **0.19 / 0.21 / 0.15** |
| dark fraction (L < 0.12) | 0.08 | 0.017 / 0.019 / 0.003 | 0.034 / 0.050 / 0.026 | **0.004 / 0.002 / 0.006** |
| backdrop luminance (8-bit, hero top-left) | — | 87 | ~135 | **197** (model 176) |
| close DOF ratio (max/min band sharpness) | — | 59 | 130 | **4.4** |
| close top-band sharpness | — | 0.27 | 0.14 | **7.3** |
| grain σ (8-bit) | 1–8 | 0.4 | 0.0 | 0.55 (good) |

## Top 8 remaining issues, ranked

### 1. The figures read as toys (detailed recipe in the appendix)

**Evidence:** `critic/round_1_zoom_fig_close.png` and `round_1_zoom_fig_cut.png`. Every limb in `figure()` is a constant-radius metaball capsule, which gives noodle limbs with no knee, calf, elbow, wrist or hand. Measured from the code:

| part | now | real adult |
|---|---|---|
| upper arm | Ø 8.6 cm | about 10.5 cm |
| forearm | Ø 6.8 cm, constant | 8 cm tapering to a 5.5 cm wrist |
| thigh | Ø 13.6 cm, constant | 17 cm tapering to an 11 cm knee |
| shin | Ø 9.4 cm, constant | 12 cm calf belly, 7 cm ankle |
| neck | Ø 8.4 cm | about 12 cm |

- **Head and neck:** the thin neck plus a 1.5–2 cm hair shell gives a lollipop head. Height over (head + hair) is about 6.9 heads; Preiser H0 figures are about 7.5.
- **Shoulders:** the cross-shoulder capsule (r 0.065 m) plus the sleeve capsules make shoulder pads about 0.48–0.50 m wide (real: 0.40–0.42 m).
- **Tunic:** built from capsules, so the torso is a straight tube and the skirt is two fused leg tubes. There are no folds, no hem and no neckline.
- **Paint:** skin and wood are now the same colour. In the close-up, skin is H25 S0.45 and the drum is H29 S0.42.
- **Face:** the black dot eyes plus a drawn beard read as a cartoon.

**Fix:** see the appendix: Skin-modifier body, cloth-simulated or lathe-and-fold tunic, and a cavity-wash paint scheme.

### 2. The grade is milky and washed out, and the backdrop outshines the model

**Evidence:**
- Saturation is 0.20 / 0.15 against 0.35 in Cycles and the refs. Round 1 overshot round 0's over-saturation.
- The black level is 0.19–0.21, against 0.03 in the refs, and almost nothing is darker than 0.12.
- The backdrop (197) is brighter than the model (176), so the block does not pop. Cycles is 87 against 172.

**Fix:**
- `scene.environmentIntensity` 0.4 → 0.2.
- `hemi` 0.7 → 0.45.
- Post saturation 1.06 → about 1.25, because AgX itself desaturates about 20 %.
- Contrast γ 1.22 → 1.35, plus a toe `col = max(col - 0.003, 0.0)` before tone mapping.
- Studio vertex colours: drop to about 0.30 linear at the table front and 0.12 at the top of the wall, for a warm grey-brown.
- **Targets:** S ≈ 0.30–0.35, p2 ≤ 0.08, backdrop 90–130 (8-bit).

### 3. The hero cut face is cluttered and mostly illegible (detailed in the text section below)

**Evidence:** about 20 lines of text in 11 blocks and 5 type sizes. Most body text has an x-height of 3–4 px at 1600 px, and the caption and legend are also defocused.

**Fix:**
- Fade text by screen size.
- Use 3 labels maximum in the hero.
- Use numbered markers instead of sentences.
- Put the text on physical label cards.

### 4. The spoil heap reads as granola or cookie crumbs, not rock spoil

**Evidence (`round_1_crop_close_spoil.png`, `round_1_crop_hero_mouth.png`):**
- 9 k chips with sizes uniform in [0.015, 0.065] and grey limestone sprinkled uniformly over the whole heap give an even, pepper-like speckle.
- The big chunks are rounded potato shapes, all about the same size.
- The heap colour is beige-grey (S 0.40, against 0.76 in Cycles).

Fresh sandstone spoil is:
- a fine yellow-ochre sand matrix;
- a few angular, tabular slabs (the Luxembourg sandstone splits on its bedding);
- a power-law size spread.

**Teaching cue that is being missed:** the heap is the stratigraphy upside down. The grey limestone and marl came out last, from 33–36 m, so they belong on top, near the mouth.

**Fix:**
- Sample sizes as `s = smin * pow(1.0 - u, -1.0/1.6)`, clamped to `smax`.
- Cut the count to about 3.5 k and sink the chips 40–60 %.
- Use flattened angular chips (box or dodecahedron scaled (1, 0.45, 0.8), random yaw, flat-shaded edges with smooth faces).
- Restrict the grey or teal tint to heap height > 0.7 × peak and r < 3 m.
- Heap base colour about `#b88a45`.
- Chunks: replace the spheres with 3–4 angular slab variants.

### 5. The gallery and shaft read as a white plastered box, and the narrowing rings read as sacking

**Evidence (`round_1_crop_cut_gallery.png`):**
- The walls are perfectly flat planes at 90° with uniform pale grey; only the plaster-grain bump is visible.
- The lamp niche is a flat black square.
- The 7 torus narrowings look like beige burlap bandages wrapped round the shaft, with seams and a cloth sheen.

**Pedagogic risk:** a visitor reads the rings as added timbering or cloth. They are narrowings in the rock itself.

**Fix:**
- **Rings:** `half_ring()` in `build_diorama.py` uses `M["rock"]`, which maps to KIND 0 (generic paint): a lighter beige with no hewn relief. Switch it to `rock_hewn` (KIND 7), so the rings are the same rock as the wall and show only a shading lip. The half-ring end caps at the section plane probably add the pale bands as well (not verified); if so, paint those cut faces with `section_paint`.
- **Walls and crown:** subdivide to about 5 cm in Blender (or in the engine) and displace ±2–3 cm along the normal with fbm (k ≈ 4/m), plus pick-mark scallops (`abs(sin)` rows at 0.15 m, 1 cm deep).
- **Corners:** round them at 8–10 cm.
- **Limestone band colour:** buff-grey `#c9bfa6` rather than near-white `#e6e6e2`.
- **Niche:** a real 12 cm recess with a soot gradient, lit by the lamp (PointLight decay 2, which it already has).

### 6. The trees look like khaki topiary pom-poms

**Evidence (`round_1_crop_hero_trees.png`):**
- The clumps are stacked flat-bottomed discs: a bonsai or topiary silhouette.
- Every tree is one khaki tint, with no per-tree hue variation (Cycles has yellow-green against deep green).
- The new foliage bump is a 1-px stipple: it aliases now and will shimmer in any orbit.
- The trunks are pale grey poles.

**Fix:**
- Fade the bump frequency by `fwidth(vW)` so each feature stays ≥ 2 px:
  `amp *= 1.0 - smoothstep(0.3, 0.6, fwidth(vW.x) * k)`.
- Add clump-scale lumps (0.3–0.6 m) to the foliage height.
- Give each tree a hue/value jitter of ±8° and ±15 % (hash of the clump centre; trees can use instance or vertex colour).
- Add a wrap/translucency term on the sun side, about `+0.15 * max(dot(-N, L), 0)` in light green.
- Randomise clump rotation and squash so the discs stop stacking.
- Use darker bark (`#5a4f44`) and expose 2–3 branch stubs in the crown gaps.

### 7. Close-up materials don't separate: drum, posts, skin and spoil are all one beige

**Evidence:**
- The drum is H29 S0.42 V0.75; Cycles is S0.69.
- The arms are H25 S0.45, the heap S0.40.
- The collar logs are uniform grey-brown with no bark.
- The basket held in the hands is plain stacked rings.
- The wood bump is invisible at this macro distance, because albedo variation carries wood grain more than relief does.

**Fix:**
- **Wood:** add albedo grain in `paintify` (stripes along the log axis, ±12 % value, k about 40/m across and 2/m along), end-grain rings on cut faces, and an oak base of about `#8b5a2b`.
- **Collar logs:** bark albedo with fissures (`#5e5246`, dark cracks at 30 %).
- **Basket:** albedo stripes for the coils or wicker.
- **Value targets:** keep skin at least 0.1 V brighter and pinker than wood.

### 8. The close-up lost its tilt-shift read

**Evidence (`round_1_close_bg_r0_r1_cyc.png`):**
- The S2 heap (peak 1.4 m) now fills the top of the frame. There is no far field, so the top band is as sharp as the focus band: DOF ratio 4.4, against 130 in r0 and 59 in Cycles.
- The miniature cue (crisp windlass, melting background) is gone.

**Fix:**
- Re-frame the `close` camera so the heap crest sits at about 70 % of the frame height and the lawn and trees beyond fill the top 25 %. Raise `pos.z` 4.4 → about 5.2 and the target `z` 0.4 → 0.9, or lower the heap crest locally on the camera side.
- Add a `?debug=coc` view (output `coc / maxCoC`) to verify that the far heap gets its expected CoC of about 15–25 px.

## Text on the cut face in the hero shot

**Verdict:** cluttered, and about 60 % illegible at hero size. The crops are in `critic/round_1_text_sheet.png` (3×).

| block | x-height at 1600 px | reads? |
|---|---|---|
| NOT TO SCALE (caps about 12 px) | — | yes |
| layered marl… | 6–7 px | yes |
| Luxembourg sandstone | 5–6 px | yes, but low contrast (mid-grey on pale blue) |
| no compass… | about 4 px | barely |
| ring-shaped narrowings… | about 4 px | barely |
| middle 30 m shown 5x shorter | about 4 px | barely |
| (rings, figures and tools…) | about 3 px | no |
| Teams sank… (2 lines) | about 3 px, in the defocused zone | no |
| legend line | about 3 px, defocused | no |
| plaque subtitle | about 3 px, defocused | no |
| ruler numbers | about 4 px | marginal |

**Problems:**
- 5 type sizes, mixed alignments, and sentences that cross the strata stripes, which lowers contrast.
- In the hero, the text competes with the shaft for attention.
- A physical museum diorama carries a handful of painted names; the explanation lives on the rail or plaque.

**Fix, pedagogy-first:**
1. **Hierarchy, hero view:** show only the 3 strata names, NOT TO SCALE and the ruler. Make the strata names medium weight, x-height ≥ 7 px at 1600 px, and darker (`#2a3440`).
2. **Explanations:** replace sentences with numbered markers: printed 4 mm discs ①–④ next to the plumb lines, rings, septum and water line. Put the legend sentences on the plinth rail or plaque, and show them in the cut and close views, or as engine HTML labels on hover.
3. **Text LOD in the engine:** per-label opacity `smoothstep(5.0, 7.0, xHeightPx)`, where `xHeightPx = worldXHeight * focalPx / viewZ`. Sentences fade in as the user zooms in, which is an engine advantage over a physical model.
4. **Physical label cards:** cream card, 1 mm thick at model scale, with a soft shadow and a 1.5 mm margin. This improves legibility over the stripes and the "real object" read.
5. **Captions out of the defocused band:** move "Teams sank…" next to the gallery in the cut view only.

## Appendix: procedural H0 (Preiser-like) figure recipe

The target is 1.75 m = 20.1 mm at 1:87, about 7.5 heads, matte enamel paint, with a cavity wash and a highlight drybrush.

### A. Body: Blender Skin modifier

This replaces the metaball capsules in `figure()`. The forward-kinematics code stays: use its joint positions as the vertices of an edge skeleton, give each vertex a Skin radius, add a Subdivision modifier (level 2) and apply.

| vertex (prototype m) | skin radius x, y (x = side, y = front-back) |
|---|---|
| ankle | 0.035, 0.035 |
| mid-calf (0.35 m up the shin, offset back 0.015) | 0.055, 0.060 |
| knee | 0.050, 0.050 |
| mid-thigh | 0.075, 0.080 |
| hip | 0.085, 0.085 |
| pelvis centre | 0.16, 0.11 |
| waist | 0.14, 0.10 |
| chest | 0.16, 0.115 |
| shoulder joint | 0.055, 0.055 |
| mid upper arm (biceps) | 0.050, 0.052 |
| elbow | 0.040, 0.040 |
| mid forearm | 0.042, 0.038 |
| wrist | 0.028, 0.022 |
| neck base | 0.060, 0.060 |
| neck top | 0.055, 0.055 |

Landmark heights from the ground:

| landmark | height (m) |
|---|---|
| ankle | 0.08 |
| knee | 0.50 |
| hip joint | 0.88 |
| wrist | 0.84 |
| elbow | 1.08 |
| shoulder | 1.42 |
| chin | 1.50 |
| crown | 1.75 |

The shoulder-to-shoulder span is 0.36 m, which gives a 0.42 m outer width. Remove the shoulder-bar capsule.

```python
bm = bmesh.new(); verts = [bm.verts.new(p) for p in joints]   # p from the FK skeleton
for a, b in EDGES: bm.edges.new((verts[a], verts[b]))
bm.to_mesh(me); ob.modifiers.new("skin", "SKIN"); ob.modifiers.new("sub", "SUBSURF").levels = 2
for i, r in enumerate(RADII): me.skin_vertices[0].data[i].radius = r          # (rx, ry)
me.skin_vertices[0].data[ROOT].use_root = True
```

- **Head:**
  - a separate ellipsoid 0.155 w × 0.20 d × 0.23 h m, with the jaw 0.12 wide;
  - nose wedge 0.03 m;
  - brow ridge 0.01 m;
  - ears as 0.05 × 0.03 discs.
- **Hair:** a shell of +0.008 m, not +0.02 m. This and the thicker neck fix the lollipop.
- **Hands:** mitten paddles 0.18 × 0.085 × 0.03 m, with a thumb nub of 0.05 × 0.022. Curl them round tool handles: put the handle through a 0.03 m hole and bend the paddle 70°.
- **Feet:** wedges 0.26 × 0.09 × 0.08 m, with a sandal sole 0.012 m thick in `#4a3424`.
- **Budget:** about 2–3 k triangles per figure after a 0.25 decimate. Avoid decimating to 22 % uniformly, which faceted the round-1 faces; use the planar or collapse decimate with a symmetry axis.

### B. Tunic: a separate cloth mesh

Do not build the tunic from metaballs.

1. **Lathe profile.** Radius in x; y = x × 0.72; height in m:

   | point | height (m) | radius (m) |
   |---|---|---|
   | neckline | 1.45 | 0.08 |
   | shoulder seam | 1.41 | 0.21 |
   | chest | 1.25 | 0.175 |
   | kolpos (blouse over belt) | 1.06 | 0.17 |
   | belt | 1.02 | 0.15 |
   | hip | 0.88 | 0.185 |
   | hem | 0.50–0.55 | 0.23 |

   Workers hitched the tunic above the knee.
2. **Sleeves:** T-shaped tubes from the shoulder seam to mid upper arm, r 0.065 → 0.06, open ends.
3. **Folds:**
   - `r += A(y) * sin(n*θ + φ_i)` with n = 9 ± 2 and A ramping from 0 at the belt to 0.012 m at the hem;
   - under the belt, 0.006 m gathers at n = 18;
   - hem wave `y += 0.012 * sin(5θ + φ)`.
4. **Drape over posed legs:** for each skirt vertex, project it out of each thigh capsule (r_thigh + 0.012) and pull it down 0.02 m behind a forward knee. This gives a wrap over the stepping knee and a hollow between the legs.
5. **Better option, still procedural:** a Blender cloth sim per figure.
   - Pin group: the neckline, shoulder ring and belt ring.
   - Body mesh as a collision object, thickness 0.005.
   - quality 5, mass 0.15, 30 frames.
   - Apply at frame 30.

   About 2 s per figure on a CPU.
6. **Belt:** a 0.035 m band with a knot and dangling ends of 0.12 m.
7. **Clothing variety:** cucullus hood on 2 figures, braccae on 1, felt pilos 0.09 m tall on 2, straw hat (brim r ≤ 0.20 m, crown 0.09 m) on 1.

### C. Paint: Preiser-style matte enamel

- **Skin:** S 0.40–0.50 (round 1: 0.45, but too close to the wood).

  | tone | colour |
  |---|---|
  | light | `#d9a384` |
  | tanned | `#c08566` |
  | dark | `#8f5f45` |

  Use roughness 0.75, no sheen, no SSS in the engine.
- **Wool:** roughness 0.95, `MeshPhysicalMaterial.sheen` 0.25, `sheenRoughness` 0.8.

  | dye | colour |
  |---|---|
  | undyed | `#bdb196` |
  | off-white | `#d6cdb8` |
  | madder (muted, not orange) | `#8e4a3b` |
  | woad | `#5a6b82` |
  | weld/ochre | `#a8894f` |
  | brown | `#6a5038` |

  Keep S ≤ 0.45.
- **Cavity wash:** bake vertex AO in Blender, either `bpy.ops.paint.vertex_color_dirt(blur_strength=1, blur_iterations=2, clean_angle=180, dirt_angle=90)` or Cycles AO baked to a colour attribute. In the engine: `diffuse *= mix(0.55, 1.0, vAO)`. This darkens the armpits, belt line, folds and under the chin.
- **Drybrush highlight:** `diffuse *= 1.0 + 0.12 * convexity`, using the same dirt bake inverted.
- **Face:**
  - drop the black dot eyes; at H0 they read as cartoon;
  - paint a darker eye-socket band (skin × 0.75) and brow line (hair colour × 0.8);
  - lips skin × 0.9, slightly redder.
  - stubble beard: hair colour at 35 % over skin, not a solid mass.
- **Poses:**
  - contrapposto: weight on one leg, pelvis tilt 4°, shoulders counter-tilted;
  - working figures lean 15–30°;
  - elbows never straight (25–90°);
  - the head turns toward the task;
  - no two figures with the same arm angles.

### D. Fallback if procedural is too slow

Generate the base body with MPFB2 (MakeHuman for Blender). The output meshes are CC0. Use the low-poly proxy and rig, pose it with the same FK targets, then apply recipe B and C. This gives the most Preiser-like anatomy for the least code.

## Files

All in `critic/`:
- `round_1_crop_*.png`
- `round_1_zoom_fig_close.png`, `round_1_zoom_fig_cut.png`
- `round_1_text_sheet.png`
- `round_1_close_bg_r0_r1_cyc.png`
- `metrics_round_1.json`
