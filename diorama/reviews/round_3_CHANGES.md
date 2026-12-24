# Round 3: changes

The brief was the user's three points: no figures in the sand, an organic qanat, and web human models. The round 2 critic issues 1–8 and the round 2 science plaque edits are folded in as well.

## 1. Figures no longer stand in the spoil (user point 1)

**Cause.** Both crank-turners stood at r ≈ 2.2 m, inside the heap's half ring (r 1.5–5.6 m, y > 0), so they were waist-deep. The tipper was also sunk 5 cm on purpose.

**Fix.**
- **Work platform.** A trodden platform is carved into the heap: a rounded box of |x| < 2.85 m and y −0.45…1.95 m, with a 0.7 m soft edge. It holds the windlass, both crank-turners and the receiver.
- **Standing pad for the tipper.** He has a flattened pad (r 0.42 m) on the heap flank at (−3.05, 2.75). His −5 cm offset is removed.
- **Settling.** Each surface figure is settled after placement: its lowest shoe point is put onto the terrain or heap below it (corrections of 1–4 cm).
- **Loader.** He moved inside the shaft-foot chamber, at (0.32, 0.2). He was 2.6 m off the floor and had been standing in the rock.
- **Loose rocks.** Heap chunks and floor chips keep 0.55 m clear of every figure.

**Automated check.** This is `check_figs()` in build_diorama.py. It runs on every build and writes `check_figs.json`, copied here. It uses BVH raycasts against the evaluated `ground_block` and `spoil_heap`:

- **foot gap:** the lowest shoe vertex compared with the surface hit straight below it. It must be between −2 cm and +6 cm.
- **sunk feet:** shoe vertices that have the ground or heap top (normal facing up) more than 2 cm above them. At most 3 % are allowed.
- **body inside:** every 7th body, tunic, cape, skin and hair vertex, tested the same way. Zero are allowed.

| figure | foot gap (m) | sunk feet verts | body samples inside | result |
|---|---|---|---|---|
| crank_0 | 0.037 | 0/404 | 0/322 | OK |
| crank_1 | 0.007 | 0/404 | 0/362 | OK |
| carrier | 0.004 | 0/360 | 0/350 | OK |
| tipper | 0.007 | 0/392 | 0/316 | OK |
| receiver | 0.004 | 0/356 | 0/361 | OK |
| surveyor | 0.006 | 0/356 | 0/318 | OK |
| foreman | 0.004 | 0/356 | 0/310 | OK |
| water_boy | 0.009 | 0/382 | 0/312 | OK |
| loader | 0.005 | 0/392 | 0/322 | OK |
| digger | 0.004 | 0/354 | 0/317 | OK |
| digger_w | 0.005 | 0/390 | 0/318 | OK |

On its first run, before the fixes, the check flagged crank_0 (256 of 404 foot vertices sunk), water_boy (49 of 382 sunk) and the loader (177 of 322 body samples inside rock). All 11 now pass. crank_0 floats 3.7 cm on one heel because the platform edge is uneven; that is inside tolerance.

## 2. The qanat is organic, not straight-edged (user point 2; critic issues 2 and 5)

**Gallery.** The box-plus-bevel cutter is replaced by a swept hand-hewn profile (`gal_box`), with a station every 6 cm and 36 points per ring:
- The floor stays exactly level at the documented gallery floor.
- The profile is trapezoidal: about 1.26 m wide at the floor, about 1.02 m at the crown, and about 1.9 m high on average. The crown is flat-ish with rounded corners, from a superellipse.
- The widths, the height (±0.13 m low frequency, ±0.09 m mid, ±0.05 m pick scale) and the axis (±5 cm) all wander along its length.
- Pick marks: ±3 cm and ±1.4 cm noise, plus scalloped pick bites (about 0.3 m pitch, warped) that are strong in the crown and diagonal and weak on the walls.
- The ends are domed, ragged working faces with three inner rings and up to 17 cm of bulge, so a section through the axis is not a straight line.
- The shaft-foot chamber is about 14 cm wider.

**Science r2 gallery shapes.**
- The east heading (P5→P6) is trapezoidal, as described above.
- The west heading (P5→P4) is 15 cm wider and has stepped, flat-faced recesses from whole limestone blocks that were broken out.

**Shaft.**
- Hand-dug wall noise was raised from ±3.5 % to about ±13 % of the radius, over three frequencies down to pick-mark scale. The section edges now wander.
- The full ring pinch (Ø 0.85 m) is kept only at the 3 m and 33 m rings. The rings in the compressed zone are drawn at a third of the depth (6 cm), which removes the "stacked barrels" misread.
- The shaft cutter now ends inside the gallery void, which fixes a coplanar-boolean sliver.
- The shaft wall colour is now sandstone in situ: about #b49a6c with grey mottle and horizontal pick scallops every 0.15 m, with no vertical streaks.

**Cut face.** It stays a flat painted plane; all its openings come from the organic cutters above.

**Breakthrough.** The hole is dark inside (#1c1610). The warm light behind it is cut from 0.9 to 0.3.

**Niche.** The empty niche is removed, because it read as a vent. The lamp niche with soot stays.

## 3. Web human models (user point 3): not used this round

Nothing was downloaded, and `dl/` stays empty.

**Why.** The deciding problems were the brief's issues: clipping, blank faces, the bare-backside skirt and the sleeves showing through the cape. All of these are now fixed in the procedural figures, which stay fully in the H0 style. A rigged base body would also need retargeting to all 11 poses (cranking, kneeling with a chisel, bending to load), plus fitting the tunic and cape.

**Plan.** Round 4 moves figures into a Blender asset kit, which is the right place to try a CC0 MakeHuman/MPFB2 or Quaternius base. Its source URL and licence will go into NOTES.md, as the rules require.

## 4. Figures (critic issue 1)

- **Face paint.** It is baked into vertex colours (exported as COLOR_0, used by the engine): an eye-socket band (× 0.72), hair-coloured brows, red-shifted lips, and a stubble mask in place of the beard blob. The nose wedge is bigger (0.02 m ellipsoid) so it catches light.
- **Cavity wash.** It is baked per vertex from local concavity: × 0.5 in creases, up to × 1.12 on convex edges. It covers the body, tunic, cape and head.
- **Skirt.** It rotates with the pelvis (lean × 0.7) and flares with the lean, so the bending loader no longer shows a bare backside.
- **Cape.** Figures with a cape get no T-sleeves, which removes the white squares at the shoulders.
- **Pleats.** The amplitude goes from 0.013 to 0.018 m, with n = 7 plus a 13-fold overtone.
- **Hands.** The hand paddle goes from 0.034 to 0.045 m.

## 5. Look (critic issues 3, 4, 6, 7, 8)

**Cut face.**
- Sculpted plaster relief: low-frequency fbm plus brush streaks along the bedding, bump × 3. The streaks also carry ±5 % albedo.
- A satin varnish (roughness 0.55).
- Pastels about 10 % deeper.
- The marl zone is down to 2 limestone and 2 marl beds; the extra lines in the bottom marl are removed.

**Hero camera.** It is raised from about 14° to about 27° (pos B(28, −34, 22)), so the top scene is about half of the model area.

**Trees.**
- Foam-fringe rim discard in the foliage shader.
- About 26,000 instanced foam crumbs on the crowns.
- Tips lightened by up to 12 % where the world normal points up.

Not done: lowering the crown base and enlarging the blobs (Blender tree builder). That is round 4 kit work.

**Colour.**
- Vibrance replaces the global ×1.25 saturation, so foliage and skin are no longer pushed.
- Dark-oak drum and beams (#7a5634).
- The heap is lighter and yellower (#b89055, chips shifted to match).

**Wood.** Grain is in the albedo (35/m across, 2/m along) with thin dark checks and cracks. End-grain rings are not done yet.

**Text.**
- The scale subline and "Water seeps out here →" use their own materials and are hidden in the hero, where they were about 3 px tall. They appear in the cut and close views.
- The ruler is one cream strip with painted ticks; the 7 cards are gone.

## 6. Science round 2 plaque edits (key plaque strip map)

- The dotted (explored) part is now about 40 % of the strip, with 13 main-line dots (P-5 … P9). A dashed line runs west to "←".
- P-7A and P-5A are drawn as hollow dots on a short side branch labelled "dry side channel".
- The text now reads:
  - "The tunnel is about 720 m long. Only the 310 m shown with dots has been explored."
  - "Water flows ← west, probably to a Roman villa below."
- Geology: the sandstone base at 21 m is confirmed, so there is no change.
- Platforms (Auto, On, Off, half-landings): deferred to round 4, as the coordinator asked.

## Known gaps / next

- **Tree crowns.** The pole-and-blob geometry is unchanged; it needs the Blender kit.
- **Gallery walls.** They are still somewhat smooth and grey in the engine shader. The geometry carries the hewn shape, but the material still reads a little like stucco.
- **Shaft rings.** In the compressed zone the half-depth pinch still reads faintly as bands.

## Captures

hero, cut and close: Playwright with SwiftShader at deviceScaleFactor 2 (3200×2000), downsampled with Lanczos to 1600×1000. Draw calls after the merge: 48; scatter instances: about 70,000, including 26,000 foam crumbs. glb: lite export, about 10 MB. Timings are in rt_log.json.
