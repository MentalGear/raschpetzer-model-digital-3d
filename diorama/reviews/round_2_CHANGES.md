# Round 2: engine version (three.js r187)

Capture is the same as round 1: Playwright Chromium (SwiftShader), deviceScaleFactor 2, downsampled to 1600×1000. The glb is re-exported from `build_diorama.py`: 9.8 MB, about 295 k triangles after merging, 46 draw calls. Snapshots of both scripts are in this folder.

## A. Science "new" items

- **N1 Rock rings.** The half-ring meshes are gone. The shaft cutter is now a lathe whose radius pinches smoothly from 0.6 to 0.425 m over about 0.34 m at 3, 8, …, 33 m. The boolean cuts the narrowing into the bare rock: the section outline pinches and the far wall shows a rock lip.
- **N2 Wood.**
  - `wood_weathered` is now warm oak `#7a5f45` / `#4a3826` (was cool grey).
  - Bark is dark brown `#4e3a28`.
  - Ladders, planks, crank handles, plumb rod and pegs all read as wood.
- **N3 Breakthrough hole.**
  - The hole now cuts through the section plane, centred at y = 0.05, about 0.35 × 0.3 m, at chisel height (floor + 0.9 m).
  - Chips have fallen on the shaft-foot side.
  - A small warm light on the P5 side lights the opening.
  - The grey-oval artefact (hole edges seen through the face) is gone.
- **N4 Layered rock.** The 21–35.6 m background is tinted about 30 % toward the board teal.
- **N5 NOTES.md** is brought in line with the model:
  - strata and the 1.5 m cover;
  - the scarp;
  - the "Not shown" list (bulges removed);
  - equipment: lamp niche, shelter without fire pit, plumb lines, ladders, poles;
  - people: S9 clothing, Skin-modifier bodies, the P4/P5 digger story;
  - hewn-wall colours and the "heap = strata upside down" note.

## B. Figures (critic appendix and science S9)

- **Body:** an edge skeleton from the existing posed skeleton, turned into a mesh with Blender's Skin modifier (Subdivision 1). Joint radii follow the critic's recipe:
  - legs and arms taper (ankle 0.034, mid-calf 0.052, knee 0.05, mid-thigh 0.072, hip 0.085; shoulder 0.052, elbow 0.038, wrist 0.027);
  - a real neck (0.058 → 0.05);
  - mitten hands.

  The old capsule limbs and the shoulder bar are gone.
- **Head:** a separate metaball cranium, jaw, nose and ears. The hair shell is thinner (+0.003 m), with no dot eyes.
- **Tunic:** a separate lathe mesh with a solidify modifier.
  - Profile: neckline, shoulder seam, chest, blouse over the belt, belt, hip, hem hitched above the knee.
  - Folds: n = 9 sine pleats growing toward the hem, gathers under the belt, and a hem wave.
  - The skirt hangs plumb from the belt and is pushed off the thighs.
  - T-sleeves.
- **Clothing (S9):**
  - mostly undyed, off-white, grey or brown wool, with one weld-yellow and one muted madder;
  - **two hooded capes** (shoulder cape plus a hood hanging down the back): crank 1 and the receiver;
  - **one pair of trousers**: the basket carrier;
  - colours follow the critic's muted palette, skin from `#d9a384` to `#8f5f45`.

## C. Text and labels

- **On cream cards, every view.** Card widths come from the real text width.
  - The three layer names, in the advisor's wording, at 0.30–0.36 m type.
  - "NOT TO SCALE" plus one line: "The middle 30 m are drawn 5× shorter. People and tools are true size."
  - "Water seeps out here →" on the dark-blue line.
  - The ruler, at 0.3 m type.
- **Story caption, cut view only.** It has its own materials (`label_cut`, `card_cut`), which the engine hides in the other views. Text: "First all the shafts were dug. Then each team tunnelled east → to the next shaft. / Here the team from shaft P4 breaks through."
- **Markers ①②③ on the face,** with their text on a new key plaque (§5 wording):
  - ① plumb lines;
  - ② rock rings;
  - ③ colours as on the trail panel.
- **Main plaque** (§5): "RASCHPËTZER · SHAFT P5 / A Roman water tunnel being dug, around AD 131–140: almost 1,900 years ago / 36 m deep, dug by hand: about 40 m³ of rock, more than 2,000 baskets, hauled up by rope".
- **Strip map** on the key plaque:
  - 15 shaft dots placed from `data/shafts.json` modelPos;
  - P5 shown as a red dot, "P5: you are here";
  - a west arrow and "The tunnel runs 720 m. Water flows ← west to a Roman villa."
- **Ranging poles** (red and white) at both cord ends, with signs "← to shaft P4 · 32 m" and "shaft P6 · 24 m →".
- **Removed from the face:** the legend sentence, the two notes beside the shaft, the third scale line, and "two moments shown together" (better kept in the app's info text, per the advisor).

## D. Look

- **Grade:**
  - environment light 0.4 → 0.2, hemisphere 0.7 → 0.45;
  - saturation 1.06 → 1.25, contrast 1.22 → 1.35 (log-space about 0.18);
  - backdrop sweep about 25 % darker.
- **Spoil:**
  - ochre sand base `#a07a44`;
  - 3,500 angular flat-shaded chips with power-law sizes (2–14 cm, exponent 3.2), plus 5,000 fines;
  - grey marl and limestone only on the crest near the mouth (last rock out lies on top; N6), also for the glb chunks, which are now flat-shaded (not "cookies").
- **Gallery:**
  - hewn walls at gallery level in buff-grey limestone with soft oblique chisel bands;
  - **lamp niches cut with real depth** (0.24 × 0.36 × 0.22 m boolean), lamp inside, soot streak above, plus an empty second niche.
- **Trees:** per-tree hue and value variation (yellower or bluer greens, ±18 % value), darker bark, and the bump fades with screen-space footprint, so there's no shimmer at hero distance. This applies to all materials.
- **Close-up re-framed for tilt-shift:** camera z 4.4 → 5.2, aim z 0.4 → 0.9. The Cycles spec is updated to match.
- **Hero:** lens 50 → 44 mm so the plinth, both plaques and the strip map fit. The Cycles spec is updated too.
- **Plumb lines** are thicker (cord r 0.014, bob r 0.05).
- **S3 plateau scarp:** flat to x = 5.5, then down 2.8 m by x = 9 (smoothstep), in both `surf()` and the section shader. The shelter and water carrier moved west of the break; the P6 sign pole stands on the slope.

## Frame time

SwiftShader software GL: hero about 13 s and close about 18–26 s at DPR 2; hero 4.5 s at DPR 1. This is not representative of a real GPU.

## Known gaps

- **Figures:**
  - no cavity wash or highlight bake yet (only screen-space AO);
  - the tunics are still a little A-line;
  - the hoods are down, not up;
  - faces are plain, with no painted eye sockets or brows.
- **Breakthrough hole:** reads as a pale window rather than a dark ragged opening.
- **Ladder and rings:** the rings show as soft bands in the cut, and the narrowing at the section outline is subtle at this distance.
- **Not done:** S6 marl breakouts, S10 spokes instead of cranks.
- **Cycles:** stills and turntable were not re-rendered this round, as instructed. They predate rounds 1 and 2.
