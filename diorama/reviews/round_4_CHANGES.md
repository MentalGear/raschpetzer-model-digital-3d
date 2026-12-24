# Round 4: changes

The approved architecture split is done: Blender now exports only a kit, and the engine builds the rest from data (see ARCHITECTURE.md). The user's P4-tunnel spec comes first; then the round 3 critic items and the science tweaks. No Cycles renders were made, and there are no repo edits.

## 1. The P4 team's tunnel (user spec, top priority)

**Extended to the west edge.** The incoming P4 tunnel is a real swept tunnel. It runs from the breakthrough wall (x = −0.97) to the block's west edge (x = −9), about 8 m long on the cut face.

**Fades out.** Walls, floor and colour fade into darkness over its last 5.5 m (`westFadeM`). It has no end wall: the west face is open there.

**Wider, with blocks broken out.** It is 15 cm wider than the east heading, with stepped, flat-faced recesses where whole limestone blocks came out (science r2).

**Signposted.** A card "← tunnel from shaft P4 (32 m)" sits above its faded end.

**Lit.** A second, dimmer oil lamp stands on the floor at x = −4.3, with its own warm point light, so the tunnel reads as worked and travelled.

**Meeting point.**
- The 22 cm rock septum lies on the east side of the digger's working end.
- The breakthrough is a real ragged hole through it, with dark rock walls. It also cuts the septum on the cut face, so it shows as a gap.
- The P5 side is lit (0.9), so warm light shows through.
- The caption "Here the team from shaft P4 breaks through." sits right above the septum, with "First all the shafts were dug…" above that (cut view).

**Re-posed digger.**
- The lean sign was flipped for every figure: positive lean now tips the torso forward. Round 3's backward lean is gone.
- The P4 digger kneels facing east, with weight forward and head toward the wall.
- The chisel point is on the rock at the hole's rim; the hammer is raised above and behind it.
- Spoil chips lie at the wall foot on his side, not behind him.
- Both of his hands are on their grips (error 0.0 m).

**East heading.** It ends at a slanted (14°) ragged working face with a chip pile, the pick-swinging digger and a small "working face →" card (cut view). It reads as rock being dug, not as a sealed room.

## 2. Architecture split (approved for round 4)

**Kit.** `build_diorama.py --kit --glb --lite` writes `p5_kit.glb` (4.8 MB, 185k triangles) and `kit_meta.json`. The kit holds figures, windlass, baskets, tools, trees, shelter, logs, poles, groma, rocks and lamps. Every top-level node carries `extras.anchor` (surface / floor / hoist); figures also carry `fig` and `support`.

**Engine.** `diorama-build.js` builds, at load time (about 0.24 s):
- the terrain top, with an exact shaft-mouth hole;
- the spoil heap with its section caps;
- the block faces;
- the shaft wall;
- both headings, the septum and the breakthrough;
- ladders, half-landings, the hoist rope and plumb cords;
- the plinth;
- both plaques, with the strip map drawn from shafts.json;
- all cards and markers;
- the painted ruler;
- the cut-face opening mask.

**Single source of truth.** `data/diorama.json` is read by both sides. The STRATA list (`{name, topM, baseM, color, pattern, label}`) generates the section shader, the hewn-wall colours and the tier-1 labels, so a geology change is one edit. Blender now reads terrain, heap and block values from the same file. Both sides share one value-noise function, so props placed in Blender sit exactly on the engine's terrain: engine foot gaps are 3–5 mm with no correction needed.

**Shaft id parameter.** `?shaft=P1` builds from shafts.json:
- depth, with "(estimated)" on the plaque when it is missing;
- strata shifted through the surface-elevation difference;
- rings only where narrowings are documented;
- the scarp only for P5;
- the strip-map "you are here" dot.

The extra still `extra_P1_cut.png` shows P1 (30 m, no documented rings, so Auto shows no landing; the sandstone base moves to about 15 m).

**Shaft platforms setting.** "Shaft platforms" is a select in the UI bar and the `?platforms=` parameter, per PLATFORMS.md.

| Mode | What is drawn |
|---|---|
| Auto (default) | A half-landing only where the data says "possible", which is P5 alone |
| On | Also every main shaft not marked "none", labelled "illustrative only" |
| Off | The documented rings and the top and foot ladders only (see `extra_P5_platforms_off_cut.png`) |

In every mode:
- Landings are half-landings: 4–5 planks on one side of the 33 m ring ledge, so the hoist path stays clear.
- There are no ladders or landings in the compressed middle.
- The card reads "landing: possibly (brochure p.18)". Marker ② on the plaque still says "perhaps".

## 3. Round 3 critic items

**[E] Outlines.** Every opening is drawn from the same functions as the 3D walls, with noise in drawn coordinates.

| Feature | What it does now |
|---|---|
| Shaft wall | ±12 cm at about 2.4 m, ±4.5 cm at about 0.45 m, ±1.6 cm at about 0.1 m (quieter at the mouth) |
| Galleries | the same three bands on width and height, pick bites |
| Floor | level rock under 2–8 cm of trodden mud and chips that cross the edge |
| Working faces | slanted 14° |
| Rim | a bare-rock band with shadow along every opening on the cut face |

**[E] Shaft rings.**
- Rings at 3 m and 33 m keep the true Ø 0.85 m pinch.
- The compressed-zone rings are uneven notches 2.5–5.5 cm deep, tilted ±5°, with varied height.
- The regular pick-scallop bands are gone; the wall carries fine pick-mark texture instead.

**[K+E] Grips and poses.**
- **Grip points:** the crank handles, the basket rims, the jug handle, and the P4 digger's chisel and hammer are IK targets.
- **Auto-reach:** a new pre-pass slides any figure whose grips are out of reach toward them.
- **Crank phases:** changed to 0.9 / −0.5 rad, so both handles are behind the section plane.
- **Check:** it fails above 2 cm, and all hands are now at 0.0 cm. Before the fix, crank_1 was 33 cm off, the surveyor 24 cm, the loader 17 cm and the water boy 9 cm.
- **Lean:** the sign is fixed for everyone.

**[E] Gallery walls.**
- Buff-grey limestone with bedding joints about every 0.42 m and sparse fissures.
- Wet darkening at the base; soot above the lamp.
- Pick bites in the geometry.

**[E] Ruler.** The cream strip is gone. Ticks, numbers and scale-break zigzags are painted in ink directly on the face, and "36 m: gallery floor" sits under the floor line.

**[E] Spoil.**
- The heap toes and the cut edges of the platform are limited to 35° (the angle of repose), in both Blender and engine.
- The heap is engine-built.
- Scatter keeps 0.25 m clear of every exported foot position.

**[E] Greens.** Foliage and flock saturation are halved, and the grass and scrub instance colours are at ×0.6. The hero aims 1 m lower with a 41 mm lens, so the tree tops are no longer cropped.

**Figure check, engine side.** It uses the engine's own terrain and heap (the same functions as the meshes):
- feet: gap, and vertices sunk;
- body: samples below the ground;
- gallery figures: body samples outside the dug cavity (walls and crown).

All 11 figures pass; the table is below. Blender's own raycast check also passes.

## 4. Science tweaks

| Tweak | Status |
|---|---|
| Side branch dashed, labelled "dry side channel (not connected)" | done |
| Two marl breakouts in the shaft wall at 26 m and 30 m | done (S6) |
| East-heading taper about 10 % (floor 1.20, crown 1.08 m) | done |
| Spoked windlass (S10) | **not done**: it would need new crank-turner poses (hands on spokes), so it is deferred to the kit work |

## Not done this round (open)

- **[K] Figures:** face texture, folded capes and hoods, cloth-sim tunics, shaped hands. No CC0 MakeHuman/MPFB2 base was downloaded, so `dl/` is still empty. The close-up figures are still the procedural ones (with face paint).
- **[K] Trees:** wire armature, merged clumps, crown base at 30–35 %, 2–3 species.
- **Mesh overlap with props:** the check covers ground, heap, floor and gallery walls only, not props such as baskets or logs.
- **Story texts for other shafts:** captions, "breaks through" and marker ② are still P5's when `?shaft=` names another shaft. The P1 still proves the geometry, not the story.

## Engine figure check (from rt_log.json `stats.figcheck`)

| figure | support | foot gap (m) | feet sunk | body in ground | body through gallery walls | result |
|---|---|---|---|---|---|---|
| crank_0 | ground | -0.004 | 0/104 | 0/187 | - | OK |
| crank_1 | ground | 0.004 | 0/104 | 0/226 | - | OK |
| carrier | ground | 0.004 | 0/93 | 0/194 | - | OK |
| tipper | ground | 0.004 | 0/101 | 0/181 | - | OK |
| receiver | ground | 0.004 | 0/90 | 0/226 | - | OK |
| surveyor | ground | 0.003 | 0/92 | 0/185 | - | OK |
| foreman | ground | 0.004 | 0/92 | 0/178 | - | OK |
| water_boy | ground | 0.003 | 0/98 | 0/179 | - | OK |
| loader | floor | 0.004 | 0/101 | 0/184 | 0/184 | OK |
| digger | floor | 0.004 | 0/91 | 0/181 | 0/181 | OK |
| digger_w | floor | 0.005 | 0/100 | 0/180 | 0/180 | OK |

**Grip check** (Blender, `kit_meta.json` grips): every IK hand is 0.0 cm from its grip (the limit is 2 cm).

## Critic scripts, run on round 4

**outline.py** (cut.png):

| Edge | Round 4 | Round 3 |
|---|---|---|
| Shaft left | RMS 21.1 px, max 45 px | ±1 px, ruler-straight |
| Shaft right | RMS 23.2 px | ±1 px |
| East crown | RMS 6.5 px | |
| West crown | RMS 2.5 px | |
| Floors | RMS 0.7 px | |

- The script's west-chamber window is a fixed pixel box from the old layout; the west tunnel is now about 8 m long.
- The floors are level by design (rock floor), with only 2–8 cm of mud on them.

**bands.py:** the ratio is 1.35, **still above the 0.8 target** (round 3: 1.26).
- The dips in its fixed strip are the shadows of the ring notches, which the same review asked for (3–8 cm).
- The fine texture did not rise enough to compensate.
- This is open: either lighter notch shading or a wider strip.

**greens.py:**

| View | Saturation | Round 3 | Target |
|---|---|---|---|
| Hero | 0.63 | 0.79 | 0.50–0.62 (about on target) |
| Close | 0.75 | 0.94 | 0.50–0.62 (still high: static-grass tufts dominate) |

**metrics.py:** close DOF ratio 27 (reference 8.7), noise 0.59. The rest is in the critic's metrics file.

**Frame times** (SwiftShader, 1600×1000 at DPR 2): hero about 17 s, cut about 17 s, close about 25 s. Engine build: about 0.24 s.

## Files

| File | What it is |
|---|---|
| hero.png, cut.png, close.png | 3200×2000 → 1600×1000 |
| extra_P1_cut.png | `?shaft=P1`: proof of the shaft-id parameter |
| extra_P5_platforms_off_cut.png | `?platforms=off` |
| ARCHITECTURE.md | the Blender/engine split |
| rt_log.json | frame times, stats, figcheck, grips |
| snapshots | build_diorama.round4.py, diorama-rt.round4.js, diorama-build.round4.js, diorama.round4.json |
