# Critic review: round 3

## Scores: "looks like a photo of a real diorama" (out of 10)

| shot | r1 | r2 | **r3** | Cycles (stale geometry) |
|---|---|---|---|---|
| hero | 6 | 6.5 | **7** | 7 |
| cut | 5.5 | 6 | **6** | 6.5 |
| close | 5 | 6 | **6.5** | 7 |

**Hero** improved, for four reasons:
- the camera is higher (27°), so the top scene now carries the image;
- the foam fringe and crumbs make the crowns read as clump foliage;
- the heap now has a working platform;
- the grade is stable.

**Cut** is flat. The crown edges are now ragged, but three new tells offset that gain:
- the end caps read as a capsule;
- a bright white ruler bar;
- two figures leaning backwards.

**Close** has better wood and a clear tilt-shift read. The figures are still mannequins, and the crank hands miss the handle.

Tags: **[E]** = engine (data-built strata, shaft, gallery, labels, terrain, post); **[K]** = Blender kit (figures and props).

## Ship verdict

**The hero is shippable as a style example** once two quick [E] fixes are in: the ruler bar (issue 5) and the vegetation saturation (issue 7).

**The close-up is not shippable** while the figures have no faces and their hands float.

**The cut view** is shippable for pedagogy, but not yet as a "photo of a model".

## Verification of the user's two points

### (a) No figure clips into the sand or spoil: confirmed for the terrain and heap

- In all three shots no figure is sunk. Crops: `critic/round_3_hero_mouth_zoom.png` and `round_3_zoom_crank.png`.
- `check_figs.json` shows 11/11 OK, with a foot gap of 0.4–3.7 cm.

**Gaps in the check:**
- It raycasts only upward, and only against `ground_block` and `spoil_heap`. It does not test:
  - the props (windlass, collar logs, baskets);
  - the gallery and shaft walls (sideways contact);
  - the engine-side scatter: the 3.5 k chips (2–14 cm) and 26 k tufts have no exclusion zone, so a chip can pierce a foot.
- **[K]** Use `BVHTree.overlap()` between each figure's BVH and the rock/prop BVHs, in place of up-rays only.
- **[E]** Export the foot positions as glb extras, and skip scatter instances within 0.25 m of them.

### (b) Straight, machine-made edges: partly fixed

**Measurements.** Script: `critic/outline.py`, run on cut.png. Scale: 60 px per prototype metre (shaft 1.2 m = 72 px); in the hero it is about 20 px/m.

| outline (cut view) | r2 | **r3** | reads as |
|---|---|---|---|
| shaft left edge, compressed zone: median absolute deviation | 0.0 px | **1.0 px** (= 1.7 cm) | ruler-straight; the ring notches are the only features |
| shaft left edge, p5–p95 spread incl. ring notches | 28 px | 11 px | notches shallower (good) |
| gallery crown, west: RMS dev / pick-scale RMS | 4.6 / 3.2 px | 3.1 / 2.4 px | ragged, good |
| gallery crown, east | 6.1 / 1.2 px | 6.9 / 1.3 px | wavy, slightly regular |
| gallery floor (both) | 0.4 / 2.0 px | **0.4 / 2.7 px** | a ruler line (the west one is a perfect straight edge) |
| gallery end walls (vertical edges) | 5.6 / 4.2 px | 4.3 / 8.5 px RMS, pick-scale 2.1 / 2.8 px | a smooth arc each, which together form a "pill" |
| shaft band modulation (`critic/bands.py`): p95–p5 / band:texture ratio | 57 / 1.79 | **25 / 1.63** | halved, but the bands still beat the texture (target < 0.8) |

**Diagnosis:**
- CHANGES.md claims ±13 % radius wall noise on the shaft (about ±8 cm, about ±5 px). It does not reach the section outline: the edge holds x = 731 ±1 px for 350 rows.
- The noise either lives only in the shading/bump or is sampled at angles away from the cut plane.
- The crown is the only outline that really reads hand-hewn.
- The ends and floor still read as a CNC-cut rounded rectangle.

**How to read as hand-hewn, all [E].** Build the opening as a 2D polygon from data, on the section plane, then extrude:

1. **Outline noise in *drawn* coordinates.** Do not use true depth: compressing true-depth noise 5× turns it into jitter. Three octaves, with amplitude normal to the edge:

   | wavelength | amplitude (cut view) | why |
   |---|---|---|
   | 1.5–3 m | ±10–12 cm (6–7 px) | at hero scale this is 2–2.5 px, the minimum that reads there |
   | 0.3–0.6 m | ±4 cm (2.5 px) | — |
   | about 0.1 m | ±1.5 cm (1 px) | pick bites |

   **Targets:** shaft edge median absolute deviation 3–4 px; gallery walls RMS 4–6 px after a quadratic fit; pick-scale RMS 1.5–2.5 px.
2. **Floor.** Keep the floor level, as the data says, but break the *visible* edge:
   - a 3–6 cm layer of trodden mud and chips that laps over the cut edge, plus the puddle;
   - floor geometry noise ±1.5 cm.

   The edge should then deviate 1–2 px instead of 0.4 px.
3. **Ends: no symmetric arcs.**
   - The working face slants 10–20° (the crown is dug ahead of the floor).
   - A 0.3–0.5 m bench at floor level.
   - One bulge of about 0.15 m at a random height.
   - In the section these become irregular polylines with one step.
4. **Cut rim.** A 6–10 cm band of hewn-rock colour (in-situ sandstone or limestone) plus AO darkening, inset from the painted face along the outline, with a 1-px bevel. Physical cut-away models show the material's thickness at the edge; this, more than anything else, makes the opening read as cut rock rather than a hole in paper.
5. **Shaft banding.**
   - Draw the compressed-zone rings as notches only, of uneven depth (0.03–0.08 m) and tilt (±5°).
   - Cap the ring-lip AO and specular so each segment does not get a cylinder highlight.
   - Add irregular, non-periodic seep stains (low-frequency, vertical, ±8 % value) to break the period.
   - **Target:** band:texture ratio < 0.8, band p95–p5 < 12.

## Top 8 issues, ranked

### 1. [K] Figures are still mannequins: no faces, lampshade capes, boxy tunics

**Evidence (`round_3_zoom_receiver.png`, `round_3_zoom_crank.png`):**
- **Faces are blank at close range.** The vertex-colour face paint falls between vertices: the head has about 60 vertices, so a 2.5 cm eye band at about 3 cm vertex spacing cannot show. On the darkest skin (`#8f5f45`), a ×0.72 band would be invisible anyway.
- **The cape** is a hard-edged trapezoid lampshade, with bare arms emerging from under it with no sleeve.
- **Tunic pleats** (0.018 m) don't show under the soft key light: the tunic reads as a box.
- **Hands** are stubs.

**Fix:**
- **Face decal texture:**
  - a 128² face texture on a front-projected UV island of the head (eyes as 2-px dark ovals, brow band, nose shadow, lips);
  - or 10 k+ verts on the head alone;
  - lift the darkest skin to `#9c6a4c`.
- **Cape:** 6–8 radial folds (±0.02 m), a rolled hood bulk at the back of the neck, and a soft rounded hem (solidify 0.012 plus a bevel). Better still: a cloth sim pinned at the neck.
- **Tunic:**
  - cloth sim (pinned belt and shoulders, 30 frames);
  - or pleat amplitude 0.03 m with sharpened crests (`abs(sin)^0.6`), so the key light rakes them.
- **Hands:** a paddle with 4 grooves and a thumb, as in the round-1 recipe, curled round grip sockets (issue 2).
- **Web models, as the user allows.**
  - **Style fit:** an MPFB2/MakeHuman CC0 base, decimated to about 3 k triangles, matches the Preiser look best. Quaternius CC0 characters are too stylised (big hands and heads) for H0.
  - **Licensing:** record the URL and licence in NOTES.
  - **Use:** take the anatomy, head and hands from the base; keep the procedural clothes.

### 2. [K+E] Grips and poses break the story

**Evidence:**
- **Crank turner 1:** his hands stop about 0.12–0.15 m short of the crank grip (`round_3_zoom_crank.png`), with both arms straight out and parallel.
- **Receiver:** his hands sit beside the basket, not on its rim.
- **Gallery (`round_3_zoom_gallery.png`):** the loader and the west digger both **lean backwards** about 20–30°. They read as falling or recoiling.
- **Pedagogy:** the breakthrough moment needs the west digger driving forward into the septum.

**Fix:**
- **[K] Grip sockets.** Props export `grip_*` empties (crank handles, basket rims, pick and hammer hafts). The pose solver puts the IK hand target on the socket with a palm-normal constraint. The check fails if hand-to-socket is more than 2 cm.
- **[K] Lean sign.** The lean has flipped since r2: working poses need lean +15–35° forward with bent knees and the head toward the task.
- **[E]** The engine places the kit figures at data-driven anchors (the windlass axis, the face position), so the grips stay valid when the geometry changes.

### 3. [E] Gallery and shaft outlines

See (b) above. This is the most important engine item for the cut view.

### 4. [E] The gallery interior still reads as grey stucco

**Evidence:** the far walls show the same fine stipple and soft diagonal banding as r2. The fissured-limestone band at gallery level is the best teaching opportunity, and it is shown as plain grey.

**Fix:**
- A triplanar hewn-rock material.
- Pick-scallop normals: rows of `1-abs(sin)` at 0.12–0.18 m, warped, depth 1.5 cm, as normal not albedo.
- Bedding joints every 0.25–0.4 m as dark 1–2 px lines, plus vertical fissures that break the limestone into blocks.
- Albedo: buff-grey `#bdb29a` ±8 %.
- Wet darkening below the water line.

### 5. [E] The ruler strip is the brightest object on the face

**Evidence:** in the cut view it is a 70-px-wide white bar from 5 to 36 m, near 255 in brightness with a grey gradient. In the hero it reads as a glass edge. The tick marks are not visible.

**Fix:**
- Narrow it to about 0.25 m (15 px) and set the card colour `#efe6d2` with the same satin finish as the other cards.
- Paint 2-px ticks with the zig-zag scale-break marks on it.
- Or drop the strip and paint the ticks straight onto the face, which is how museum section models do it.

### 6. [E] The spoil heap now stands in vertical walls

**Evidence:**
- **Close-up:** behind crank turner 1 and the receiver, the heap is a near-vertical sand cliff, like a quarry face.
- **Hero:** the heap reads as a crater ring with a flat floor.
- **Cause:** the 0.7 m soft edge on a heap about 1.4 m high gives about 63°. Loose spoil stands at the angle of repose, about 35°.

**Fix:**
- Carve the platform with an edge width of `h / tan(35°)` (about 2.0 m for 1.4 m), and shrink the platform, or widen the heap ring to keep the same footprint.
- Add a few chips rolled to the toe of each slope.

### 7. [E] Vegetation is still over-saturated, and the hero frame clips the tree tops

**Evidence:**
- Green saturation is 0.79 in the hero and 0.94 in the close-up, against 0.50–0.62 in the refs (r1 had 0.63). The base flock and foliage colours never came back down.
- The top edge of the hero cuts 4 crowns.

**Fix:**
- **Colour:** flock and foliage base saturation ×0.8, keeping vibrance as it is.
- **Framing, one of:**
  - move the hero target `z` −1.0 m;
  - or keep the camera and drop the tree heights 10 %;
  - or lens 44 → 40 mm.

### 8. [K] The trees are still cabbage-clumps on poles

**Evidence (`round_3_hero_trees.png`):** the fringe and crumbs fixed the surface, but the structure has not changed:
- separate head-sized clumps with sky gaps;
- the crown base at about 50 % of the height;
- bare, straight, thin trunks.

**Fix:** a kit tree builder:
- a wire-armature trunk with 3–5 forking branches (taper, slight twist);
- clumps placed on branch tips, overlapping by 30 %, forming one dome;
- crown base at 30–35 % of the height;
- 2–3 species silhouettes (beech dome, oak broad-irregular, a young birch);
- export as instanced LODs.

## Engine vs kit split, round 4

| [E] engine (from data) | [K] Blender kit |
|---|---|
| section outline polygons with drawn-space noise, floor debris, slanted ends, cut rim band | figure bodies: MPFB2 base or Skin modifier, face decals, hands |
| shaft ring notches, seep stains, banding control | cape and tunic cloth sims |
| hewn-rock triplanar material, limestone joints | pose library with grip-socket IK, pose QA (lean sign) |
| heap carve at the angle of repose, scatter exclusion round the feet | props with `grip_*` sockets (windlass, baskets, tools) |
| ruler and label cards; text LOD | tree builder (armature plus clumps, LODs) |
| grade: vegetation saturation, framing | figure-placement QA: BVH overlap against rock and props |

## Files

All in `critic/`:
- `round_3_crop_*.png`
- `round_3_zoom_gallery.png`, `round_3_shaft.png`
- `round_3_zoom_crank.png`, `round_3_zoom_receiver.png`
- `round_3_hero_mouth_zoom.png`, `round_3_hero_trees.png`, `round_3_hero_ruler.png`
- `outline_mask.png`
- `metrics_round_3.json`
- new scripts: `outline.py` (straightness of the outlines) and `bands.py` (shaft banding)
