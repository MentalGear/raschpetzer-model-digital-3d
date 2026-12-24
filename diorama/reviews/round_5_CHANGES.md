# Round 5: changes

Stills:
- hero.png, cut.png and close.png: 1600×1000, rendered at DPR 2 and downsampled with Lanczos.
- Extra stills:
  - extra_P1_cut.png
  - extra_P1_platforms_on_cut.png
  - extra_P1_hero.png
  - extra_P5_platforms_off_cut.png

There were no repository edits. Snapshots of the round 4 and round 5 sources are in `snap/`.

## A. Science (data/diorama.json is the single source)

1. **Marl beds and breakouts**
   - `marlBedsM` is now [26.5, 30.3].
   - Breakouts no longer store a depth. They use `{"onMarlBed": i}`, and the engine takes the depth from the bed, so the two can never disagree again.
   - `elevM` is also supported, for P6's fig. 5-5 elevations later.
2. **Sandstone base as an elevation**
   - New block `li2BaseMasl.masl` = {P1 370, P2 372, P3 372, P4 371, **P5 370.0**, P6 367, P7 368, P8 368, P9 367}, from GEOLOGY_INVESTIGATION.md §2.
   - STRATA marks the sandstone base and the layered top with `baseFrom` / `topFrom: "li2BaseMasl"`.
   - `makeContext` computes depth = surfaceElevM − value: P5 = 22.47 m, P1 = 16.8 m.
   - Shafts without a value fall back to P5's elevation, shifted.
3. **Two water levels**
   - `waterLineDepthM` is replaced by `water`:
     - `seepLevelDepthM` 35.6: the construction moment shown here;
     - `operatingLevel` "gallery floor": the main app's operating state.
   - Each has a note saying not to "fix" one to match the other.
   - The plaque ③ now reads "…where the water seeped out while digging".
4. **On mode**
   - Where the shaft has no evidence, the in-model card reads "illustrative only: no evidence at this shaft". It shows in every view, not only the cut. See extra_P1_platforms_on_cut.
   - Auto mode on P5 reads "maybe a resting landing". The source ("brochure 2018 p.18: no wood or beam holes found") moved to plaque line ②.

## B. Per-shaft story data (`story` in diorama.json)

- **Sources:** `story.default` plus `story.byShaft`. Neighbours and distances are computed from shafts.json: LUREF where present, else lat/lon. P5 → P4 is 32 m and P5 → P6 is 24 m, matching the old hard-coded values.
- **Driven by the data:**
  - the caption;
  - the breakthrough caption and its geometry (septum, hole, P4 lamp and the P4-team kit pieces tagged `story: "breakthrough"`);
  - the west sign "tunnel from / toward shaft X (d m)";
  - "working face →" (hidden where there is no east neighbour);
  - the surface pole signs, now drawn by the engine (the kit's sign text was removed);
  - marker ② and its plaque line, which appear only where narrowings are documented; markers renumber;
  - the "middle N m" text, now exact (30.5 / 24.5 m);
  - `features` captions: P1 sounding gallery, P4 and P6 floor steps, P-4 masonry, P9 gallery end, each with its source.
- **Generic fallback:** "Each team tunnelled toward the next shaft"; one continuous gallery; no breakthrough.
- **P1 check:** no P4 digger or septum. The signs read P0 · 17 m and P2 · 15 m; there is no ② and no rings.
- `?shaft=` is still not in the UI.

## C. Engine fixes

1. **Rim**
   - The dark 5 px trough is gone.
   - Mask R now has three levels:
     - 8 cm of hewn-rock texture;
     - a 1 px crevice at ×0.7;
     - a 1 px lip, lit by N·L where it faces the key light (direction from the gradient of the opening mask).
   - Wander: a low octave of +0.13 m only in the compressed middle, clear of the ladders. Ring notches are shallower (1.2–2.8 cm).
2. **West end**
   - The block corner and west face are intact.
   - The tunnel ends 0.3 m inside, with a cap and an albedo fade to black.
3. **Septum and breakthrough**
   - The septum is 0.35 m (data) and bare rock on the face.
   - Ragged hole polygon, about 0.42 × 0.36 m, with dark walls (×0.13).
   - Five chips on the P5 side.
   - A warm 1.5 light sits on the P5 side of the hole.
4. **Teal artefacts**
   - The shaft wall now runs down to the gallery crown; it previously stopped 0.3 m short, which showed the back face.
   - A black backstop plane sits behind the cavities.
   - Cap traces are 4× denser.
5. **Labels**
   - Inter 600, ink #1f2328, 10% larger.
   - 4.5 cm card board, plus a soft contact shadow down-left.
6. **Limestone**
   - Irregular courses (0.25–0.6 m), wavy, broken every 1–3 m, ±40% darkness, sparse offset vertical fissures.
   - The east working face: ±4 cm relief at λ 0.3 m, rows of pick cups (normal only), fresh grey #b0a891, no joints.
7. **Close-up:** +0.2 EV exposure per view; grass-tuft saturation ×0.8.
8. **Landing:** 4 planks, 8 cm thick, with gaps, plus a contact-shadow strip on the wall below.

## D. Figure kit (Blender, `--kit`)

- **Heads**
  - CC0 MakeHuman base-mesh head: face, ears and eyeballs. Source and licence are in NOTES.md; the download is in `dl/makehuman/`. Only the head is used.
  - A full MakeHuman/MPFB2 body was not used: it would need a rig plus re-posing of all 11 IK-posed figures. That is the next [K] step.
  - Each head has a hair cap lifted 6.5 mm off its scalp.
  - Painted face: iris, eyeball, brows in the hair colour, lips, cheeks, stubble.
- **Capes**
  - Built ring by ring. The radius is the outermost body, tunic or sleeve surface along that direction (ray from outside in) + 1.8 cm, smoothed and flaring towards the hem.
  - Pleated folds that grow towards the hem, an uneven hem, and the hood lying on the back.
- **Tunics:** sharp pleats (72 segments, cusped creases). The skirt is pushed off thighs and shins (kneeling figures).
- **Hands:** palm, curled fingers and a thumb. Grip points are unchanged; all 11 grips are 0.0 cm.
- **Cloth check** (`kit_meta.json` → `cloth_check`). A vertex is a poke when the cloth runs inside the body there and nothing covers it.
  - The receiver's cape went from 28 poking vertices to **0**.
  - 4 of 11 figures are fully clean.
  - The other 7 have 2–5 vertices each, at the belt or at the hem over a knee. These are reported, not hidden.
  - Arms pressed against the tunic are counted separately as `arm_contacts`.
- **Spoked windlass and tree armatures:** not done (optional, out of time).

## Checks

- **Engine figure check:** 11/11 OK. Foot gaps −0.004 to 0.005 m; the gallery figures have 0 vertices through walls.
- **Blender check:** 11/11 OK.

Critic scripts:

| metric | r4 | r5 | target |
|---|---|---|---|
| outline: shaft left/right, compressed zone, RMS | — | 7.8 / 9.8 px (pick-scale 3.9 / 3.5) | wander ≥ 3 px ✓ |
| outline: floors RMS | 0.7 | 0.71 / 0.79 px | 1–2 px ✗ (unchanged) |
| outline: west end | — | 0 px | straight: the cut-plane trace of the black end cap (curved inside, not on the face) |
| bands.py ratio (738–752 / 738–760) | 1.35 | **1.44 / 1.61** | < 0.8 ✗ |
| wall-following bands (`critic/bands_follow.py`, new) | 1.26 | 1.46 | < 0.8 ✗ |
| labelcontrast, hero "Luxembourg sandstone" / "Layers…" | 0.48 / 0.39 | **0.72 / 0.63** | ≥ 0.6 ✓ |
| labelcontrast, hero "NOT TO SCALE" | 0.29 | 0.43 | ≥ 0.6 ✗ (DOF at hero distance) |
| greens, hero / close saturation | 0.63 / 0.75 | 0.61 / 0.72 | ≤ 0.62: hero ✓, close ✗ |
| close: p98 / mean L / dark fraction | 0.68 / 0.40 / 0.13 | 0.70 / 0.42 / 0.116 | brighter, still short of the refs |

**Banding is still open.** The wider wander puts the rim into the fixed strip of bands.py, so the new wall-following strip is the fairer number. Its ratio is still 1.46. A stronger fine wall texture changed nothing measurable, so it was reverted. The likely remaining sources are:
- broad lit/shaded bulges from the wander;
- the marl-bed paint and the breakouts, both intended geology, inside the measuring window.

Frame times (SwiftShader, DPR 2): hero ~17 s, cut ~17 s, close ~24 s. Engine build 0.2 s.
