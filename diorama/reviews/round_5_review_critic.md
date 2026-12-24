# Round 5 review: critic

## Scores ("photo of a real diorama")

| shot | r3 | r4 | **r5** | Cycles | verdict |
|---|---|---|---|---|---|
| hero | 7 | 7 | **7.5** | 7 | **SHIP** (fix #5 if cheap) |
| cut | 6 | 6.5 | **7** | 6.5 | **SHIP after #1** |
| close | 6.5 | 6.5 | **7** | 7 | **SHIP** |
| extra P5 platforms off | | | 7 | | ship (landing gone, all else identical) |
| extra P1 cut / platforms on / hero | | | 6.5 | | **ship after #2–#4** (captions only) |

The engine now matches or beats Cycles on every shot. Nothing big remains. Fixes #1–#4 are engine/data edits of about an hour each. After them: **stop polishing.**

## What round 4 asked for and what r5 delivered

| item | result |
|---|---|
| West tunnel exit | **Fixed.** It is a dark mouth into the block and reads as a tunnel continuing. Crop: critic/round_5_hero_westexit.png |
| Teal artefacts | **Fixed.** None at the shaft foot. |
| Septum | **Mostly fixed.** It is now a ragged wall, not a drainpipe. The hole is still weak (see #7). |
| East face | **Fixed.** Relief plus a dark gap; it no longer reads as a door. |
| Rim | **Fixed.** No ink outline. |
| Shaft edge wander | **Fixed.** Pick-scale RMS 3.9 / 3.5 px (target 3–4). The large compressed-zone RMS (7.8 / 9.8) comes from the marl breakouts, as intended. |
| Labels (hero) | Fixed except "NOT TO SCALE". "Luxembourg sandstone" scores Weber 0.77 and "Watertight marl" 0.65–0.75; both read crisply. "NOT TO SCALE" is 0.36 in my tight box (r4 0.28): still soft and grey. |
| Close grade | **Fixed.** p98 0.70, dark fraction 0.116, mean L 0.42; warmer and readable. Greens S 0.72 are still above the refs (0.50–0.62) but sit in the bokeh: leave them. |
| Landing | **Fixed.** Planks read as planks. The platforms switch works: P5 auto shows "maybe a resting landing", P5 off shows none, and P1 on shows "illustrative only: no evidence at this shaft". This is honest and good. |
| Hero greens | 0.61 / H 51°: in range. |

## Answers

**Q1, banding: retarget.** The variance ratio cannot tell geology from artefact. The two biggest dips (rows 565 and 610, about −36) are exactly the marl-bed breakouts. They sit on the green marl lines and read as soft marl weathering back, which is the right lesson for a general audience: keep them.

The old complaint was *periodic* barrel banding at ring pitch. I added `critic/bands_period.py`, which measures autocorrelation of the wall-following band signal at 50–70 px lag (one ring pitch):

| r1 | r2 | r3 | r4 | **r5** | P1 |
|---|---|---|---|---|---|
| 0.70 | 0.72 | 0.57 | 0.28 | **0.09** | 0.07 |

The new target is **< 0.3. It passes.** Retire the < 0.8 variance target. bands.py and bands_follow.py (1.44 / 1.46) are informational only.

**Q2, labels and DOF: keep DOF, no sharp overlay.** A sharp overlay breaks the photo read; a sharp label on a soft face looks composited. Diorama photographers focus-stack the subject, so do the honest version:
- Set the hero focus distance to the front face's centroid, or raise the f-number, until every face label has CoC ≤ 1 px.
- Let DOF blur only the trees and the plinth front.
- Target "NOT TO SCALE" Weber ≥ 0.6. It is the key pedagogic warning, so don't accept 0.43 in the hero.

**Q3, heads and capes: yes, example quality at this framing.**
- The receiver's cape drapes over the shoulders with a hood ring.
- Faces carry eyes, brow and nose and read as painted H0 figures.
- crank_0 reads in profile, with cap, belt and hands on the crank.
- None of the cloth_check pokes (crank_0 3, loader 5, digger 4 …) are visible in any still.
- Remaining nits (#8) are not blocking.

**Q4, P1 story: almost.** The signs (P0 17 m, P2 15 m), the 30 m floor, no septum, no ② at the shaft, "no evidence" on the landing, and the 24.5 m compression all read right. Three caption faults remain: #2–#4.

## Top 8 (ranked)

1. **[E] Gallery walls read as tiled masonry.**
   - Evidence: a regular grid of horizontal *and vertical* joints in the west tunnel and gallery (critic/round_5_westend.png, round_5_gallery.png). It reads as a brick-lined cellar, not rock cut by hand.
   - Fix: drop the vertical joints (keep at most 2–3 short random cracks). Keep 2–3 bedding lines with ±2° dip variation, broken into 20–60 cm dashes at 0.3–0.6 opacity. Add the pick-cup relief already used on the east face to the walls.
2. **[E] P1: a caption card covers the "15 m" ruler tick.**
   - Evidence: extra_P1_cut, x 275–300, y 425–445 (critic/round_5_P1_ruler.png).
   - Fix: a layout pass that keeps captions out of the ruler column, plus a collision check of every card against the ruler ticks. It is data-driven, so all shafts benefit.
3. **[E] P1: the caption "higher 'sounding' gallery about 10 m above the floor" has nothing drawn.**
   - The caption points at nothing.
   - Fix: draw a dashed stub mouth with a leader line at floor − 10 m on the side the data gives. If the side or height is unknown, move the sentence to the plinth/info text. **Science advisor to confirm.**
4. **[E] Tunnelling direction is inconsistent between shafts.**
   - P5 says "each team tunnelled east → … team from P4 breaks through".
   - P1 says "toward the next shaft", with "← tunnel *toward* shaft P0" plus "working face →". Read together, it looks as if the P1 team dug both ways.
   - Fix: store one `dug_from` field per gallery segment in the SSOT and generate both side labels and the caption from it. For example, P1 west could be "← tunnel from shaft P0, already through". If P1 is the start shaft, say so. **Advisor to confirm.**
5. **[E] Hero DOF softens "NOT TO SCALE"** (Weber 0.36; the other labels score 0.65–0.77). Fix as in Q2: refocus or stop down so the whole face is sharp.
6. **[E] The P6 sign card is clipped by the slope.**
   - Evidence: the cut reads "t P6 · 24 m →" (x 1180–1290, y 185–205) and the hero reads "aft P6".
   - Fix: raise the card so its bottom clears the sampled terrain by 2 cm, or swing it to face the camera.
7. **[E] The septum hole reads as a dark brown square patch on a pale, plaster-coloured slab.**
   - Fix: cut a real through-opening (alpha or boolean) so the warm light beyond shows through. Give the septum the gallery rock albedo instead of pale grey, and light one ragged lip.
8. **[K] Figure nits, not blocking.**
   - Skin is uniform saturated peach: lower saturation by about 10 % and darken with AO at the neck, under the cape and at the armpits.
   - Feet are brown blobs: make two-segment sandals.
   - Close the cloth pokes with a shrinkwrap offset of +2 mm on the tunic's lower ring before the kit is reused at closer framings.

## Ship call
- **Hero, close and P5 extras ship now.**
- **The cut ships after #1.**
- **P1 ships after #2–#4.** They are caption and data edits, and #3/#4 need advisor input, not design rounds.
- #5–#8 are optional. No round 6 needed.
