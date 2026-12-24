# Critic review: round 2

## Scores: "looks like a photo of a real diorama" (out of 10)

| shot | r0 | r1 | **r2** | Cycles (stale geometry) |
|---|---|---|---|---|
| hero | 4 | 6 | **6.5** | 7 |
| cut | 3 | 5.5 | **6** | 6.5 |
| close | 4 | 5 | **6** | 7 |

**What is now right:**
- **Grade.** Saturation in the hero is 0.34 (target 0.30–0.35) and the black level (p2) is 0.10, down from 0.19. The backdrop is 153, below the model, so the block pops.
- **Spoil.** The heap reads as earth: angular chips, power-law sizes, grey only near the crest.
- **Close-up depth of field.** The tilt-shift read is back: the DOF ratio rose from 4.4 to 13.3, and the far lawn now melts.
- **Labels on cream cards.** They read as physical objects and are legible in the cut view.
- **Plinth.** The two plaques and the strip map make it read as a museum piece.
- **Warm wood.**

## Ship verdict

**Not yet, but one round away.** The hero would pass as a "nice render of a model". The close-up would not, and that is the shot people zoom into.

The three changes with the most impact for round 3 are:

1. **Figures.** Faces, a cavity wash, and cloth that doesn't break (issue 1).
2. **Cut surfaces as painted sculpted plaster, with the shaft as rock rather than barrels.** Plus a higher hero camera so the face is no longer two-thirds of the model (issues 2 and 3).
3. **Trees: a fuzzy foam silhouette and fuller crowns** (issue 4).

## Metrics

Scripts are unchanged; `critic/facefrac.py` estimates are by manual polygon.

| metric | refs | Cycles | r1 | **r2** |
|---|---|---|---|---|
| saturation (hero / cut / close) | 0.35 | 0.35 / 0.28 / 0.73 | 0.20 / 0.15 / 0.44 | **0.34 / 0.26 / 0.69** |
| black level p2 (hero) | 0.03 | 0.14 | 0.19 | **0.10** |
| dark fraction (hero) | 0.08 | 0.017 | 0.004 | **0.029** |
| backdrop (8-bit) / model | — | 87 | 197 / 176 | **153** |
| vegetation saturation (hero / close) | 0.50–0.62 | 0.93 / 0.99 | 0.63 / 0.79 | **0.87 / 0.97** (overshot again) |
| close DOF ratio | — | 59 | 4.4 | **13.3** |
| section face share of the model area (hero) | — | about 55 % | about 60 % | **about 62 %** |

## Top 8 issues, ranked

### 1. Figures: better anatomy, but faceless mannequins with broken cloth

**Evidence:** `critic/round_2_zoom_fig_close.png` and `round_2_zoom_gallery.png`.

- **Faces are blank.** The egg head has no features; the beard is a dark blob on the chin.
- **Cape and sleeves interpenetrate.** The receiver's cape has white squares at both shoulders: the tunic's T-sleeves poke through the cape.
- **The bending figure shows a bare backside.** The shaft-foot figure's skirt "hangs plumb from the belt", so when he bends forward the hips and thighs are exposed.
- **Flat shading.** There is no cavity darkening at the armpit, belt, folds or under the chin; screen-space AO is too coarse at 2 cm.
- **Pleats don't show.** The tunic is a straight tube with a belt.
- **Arms** are long, smooth tubes with no visible hands.
- **Skin is over-saturated again** at S 0.66 (target 0.40–0.50), pushed by the global ×1.25 post saturation.

**Fix:**
- **Skirt orientation.** Rotate the skirt with the pelvis (lean × 0.7) and let it hang only below mid-thigh. Better: Blender cloth, 30 frames, pinned at the belt, with the body as a collider.
- **Cape:**
  - add a Shrinkwrap modifier (offset 0.008) onto a body-plus-tunic proxy;
  - or delete the sleeve faces under the cape (vertex group by distance);
  - or scale the cape to clear the sleeves (+0.02 m).
- **Face paint.** No new geometry is needed. Bake a vertex-colour mask in Blender:
  - eye-socket band: skin × 0.72, a 0.025 m band at eye height on the front 120° only;
  - brows: hair colour, 0.008 m;
  - nose ridge highlight: skin × 1.08;
  - lips: skin × 0.88, a red shift of +0.03.

  Also add a nose wedge of at least 0.025 m to the head metaball (bigger than now, so it catches light at 2 cm), and turn the beard into a stubble mask (hair colour blended 40 % over skin).
- **Cavity wash.** Run `bpy.ops.paint.vertex_color_dirt(dirt_angle=100, clean_angle=180, blur_iterations=2)` per figure mesh, export it as `COLOR_0`, and in the engine use `diffuse *= mix(0.55, 1.0, vColor.r)`.
- **Pleat depth.** Raise the amplitude to 0.018 m at the hem and the count to n = 7. Pleats must be at least 2 px at close range.
- **Hands.** Make the paddle 0.09 m wide (it reads as a stump at 0.06).
- **Skin saturation.** Exclude skin from the post saturation (see issue 6), or set the skin base S to 0.38.

### 2. The shaft reads as stacked barrels or bamboo: a pedagogic misread

**Evidence (`round_2_shaft_rings.png`):**
- Seven pinches, one per metre in the 5×-compressed zone, combined with a wood-tan colour and vertical stave-like streaks, make a stack of casks.
- A visitor would read "a barrel-lined well". The rings are documented rock narrowings (Ø 0.85 m), but at 1 m spacing in the compressed zone they look 5× more frequent than they are.

**Fix:**
- Give the hewn walls the sandstone in-situ colour: `#b49a6c` with grey mottle, no vertical streaks, horizontal pick scallops at 0.15 m.
- Keep the true-size pinch only at the 3 m ring (true-scale zone) and the 33 m ring (bottom zone).
- In the compressed zone, either draw the rings only as a shading lip on the far wall (no outline pinch), or halve the outline pinch depth.
- Reduce the ladder to the bottom and top sections; it doubles the banding.

### 3. The pastel cut face dominates the hero and reads as a poster

**Is it acceptable?** Yes as a concept, no as rendered.
- Museum cut-away models do colour-code their faces: mining and geology museum block models, for example. Here the board colours are a deliberate pedagogic link to the trail panel, so keep the hues.
- What makes it read as a poster:
  - it is a perfectly flat, uniform printed-vinyl surface;
  - it covers about 62 % of the model area, while the story (people, windlass, heap) covers about 5 %;
  - the marl zone carries 10+ parallel stripes.

**Fix:**
- **Painted plaster, not vinyl.** Add sculpted relief to the section normal: amplitude 0.08–0.15 m prototype (1–2 mm at model scale), visible in the raking key light. Use low-frequency fbm (k ≈ 0.8/m) plus brush-stroke streaks along the bedding (anisotropic noise 0.3 × 3 m), value ±5 %.
- **Colour.** Make the pastels about 10 % deeper (less white) and give the face a satin varnish (roughness 0.55 instead of matte).
- **Stripes.** Merge the marl stripes to 2 dark beds and 2 limestone beds.
- **Composition.** Raise the hero camera elevation from about 14° to 25–30° (for example `pos` B(28, −34, 22), target unchanged). The top scene becomes about 50 % of the model area, which matches the high viewpoint of the MW reference photos.

### 4. The trees still read as pom-poms or cushion topiary

**Evidence (`round_2_hero_top.png`):**
- Each crown is 8–15 smooth cushion blobs with clean silhouettes and gaps between them, on long bare poles with the crown base at about 50 % of the height.
- Real model trees (clump foliage on a wire armature) have a porous, fuzzy silhouette, dense domes, dark interiors and light tips. The per-tree hue variation is in, which is good.

**Fix:**
- **Fuzzy edge.** In the foliage `onBeforeCompile`, add
  `float rim = 1.0 - abs(dot(normal, normalize(vViewPosition))); if (vnoise(vW * 22.0) < rim * 0.85 - 0.1) discard;`
  plus `alphaToCoverage` with MSAA. This erodes the blob edges into a foam fringe.
- **Foam crumbs.** Scatter about 25 k instanced crumbs (low-poly icosahedra 0.08–0.16 m, colour ±10 %) over the foliage surfaces, the same way as the gravel scatter.
- **Crown shape.** Lower the crown base to about 35 % of the height, enlarge the blobs 1.3× and overlap them so the crown is one dense mass. Let 2–3 branch stubs show.
- **Light.** Lighten the tips (+12 % value where `normal.y > 0.5`) and darken the interior via AO.

### 5. Gallery: stucco walls, a "window" breakthrough and a "vent" niche

**Evidence (`round_2_zoom_gallery.png`):**
- The limestone walls are a flat plane with fine stipple and soft diagonal bands, which read as sprayed stucco.
- The breakthrough hole is a pale window, as CHANGES.md admits.
- The empty niche is a blurred grey square, which reads as an air vent.

**Fix:**
- **Walls:** geometric displacement as in round 1 (subdivide to 5 cm, ±3 cm fbm), corner rounding, and darker AO in the crown corners.
- **Breakthrough hole:** a ragged polygon (8–10 jittered vertices), a dark interior `#1c1610`, and chips on both sides. Remove the warm light behind it, or drop it to 0.3: the far side is unlit, so it should read as dark.
- **Empty niche:** give it a hard edge and a deeper shadow, or delete it.

### 6. Post saturation is global and overshoots warm materials and greens

**Evidence:**

| material | measured | target / reference |
|---|---|---|
| vegetation | S 0.87 / 0.97 | refs 0.50–0.62; r1 was 0.63 |
| skin | S 0.66 | 0.40–0.50 |
| collar log | S 0.83 | — |

- The drum and the heap come out the same colour (H29–31, S 0.60, V 0.73), so the focal windlass is camouflaged against the spoil.

**Fix:**
- Replace `mix(vec3(l), col, 1.25)` with vibrance: `col = mix(vec3(l), col, 1.0 + 0.25 * (1.0 - sat(col)))`, which boosts only the dull colours.
- Return the flock and foliage base saturation to the r1 values.
- Separate the windlass from the heap: oak drum V about 0.50 (`#7a5634`), heap lighter and yellower (`#b89055`).

### 7. Close-up wood is still smooth: the drum is a rolling pin

**Evidence:** the drum has luminance std 0.035, with no visible grain at macro distance. The posts and planks read as dowels.

**Fix:**
- Add albedo grain, not bump: stripes along the log axis at ±10 % value, k = 35/m across and 2/m along.
- Add 3–4 dark checks or cracks per log (thin `abs(noise) < 0.01` lines along the axis).
- Darken the drum ends with end-grain rings.
- The bump fade added this round (by screen-space footprint) is correct; keep it, but the albedo must carry the grain at this size.

### 8. Hero text: much better, with three small left-overs

**What works.** The 3 layer names, "NOT TO SCALE", "Watertight marl…" and the markers ①②③ are legible, and the cards look physical.

**Left-overs:**
- "The middle 30 m are drawn 5× shorter…" (x-height about 3 px) and "Water seeps out here →" (about 3 px) are illegible in the hero.
- Seven small ruler cards make a column of white chips.

**Fix:**
- Fade the subline and the seep label by projected x-height (`smoothstep(5, 7, px)`), so they appear in the cut view.
- Make the ruler one narrow cream strip with the ticks painted on it, instead of 7 cards.
- The plaque text being unreadable in the hero is fine: that is true of real model photos.

## Files

All in `critic/`:
- `round_2_crop_*.png`
- `round_2_zoom_fig_close.png`, `round_2_zoom_fig_close2.png`
- `round_2_zoom_gallery.png`
- `round_2_shaft_rings.png`
- `round_2_hero_top.png`, `round_2_hero_face.png`
- `metrics_round_2.json`
- new script: `facefrac.py`, a rough pastel-area mask. It is unreliable after the grade change; I used the polygon estimate instead.
