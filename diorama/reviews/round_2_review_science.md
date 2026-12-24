# Round 2: science review (scientific advisor)

**Reviewed:**

- `engine/round_2/{hero,cut,close}.png` and `CHANGES.md`;
- `NOTES.md`;
- `build_diorama.py` (strip map and labels).

**Checked against:** `../../SCIENCE_FACTS.md`, the shaft data in `data/shafts.json`, and the round-1 review.

## Verdict: GO for scientific sign-off, with three plaque-text edits (no geometry changes)

- Every MUST from rounds 0–1 is fixed.
- N1–N5 are fixed.
- No new problem teaches something wrong in the scene.
- The only issues are on the **key plaque** strip map (§2). They are wording and drawing edits.
- A separate, still-open question about the *geology data itself* is being investigated (`../../GEOLOGY_INVESTIGATION.md`). The diorama already follows the brochure, so its sign-off does not depend on that outcome. If the investigation changes the reading, only the 21 m boundary would move.

## 1. Round-1 items

| # | Status | Check |
|---|---|---|
| N1 Rings | **Fixed** ✓ | The section outline now pinches inward to 0.85 m at each ring (V-notches in the cut). No hoop or lining read. The shaded "barrel" look between the rings is acceptable. |
| N2 Wood | **Fixed** ✓ | Ladders, collar, planks, plumb rod and cranks read as brown oak. No concrete or aluminium read. |
| N3 Breakthrough | **Fixed, weak** | The hole is on the section plane at chisel height and lit from the P5 side. It reads as a pale window rather than a ragged hole; the caption carries the story. Optional: darken the rim. |
| N4 Layered tint | **Fixed** ✓ | The 21 m boundary is now visible in the cut and the hero view. |
| N5 NOTES | **Fixed** ✓ | Strata, cover, scarp, the "Not shown" list, equipment and S10 are all consistent with the model. |
| S3 Scarp | **Done** ✓ | Flat to +5.5 m, then −2.8 m by +9 m (LiDAR: −2.5 m at +8, −3.4 m at +10). Minor, optional: under the scarp the beige cover is painted very thick, about 10 m+ of real depth once you account for the compressed zone. Documented: 1.5 m at P5 rising to about 11 m at P6 (fig.5-5). About 4–5 m at the block edge would be truer, but the teaching impact is low. |
| S4 Plumb lines | **Done** ✓ | Visible in the cut. |
| S9 Clothing | **Done** ✓ | Undyed wool, two hooded capes, one pair of trousers. |
| N6 Heap layers | **Done** ✓ | Grey marl and limestone on the crest. This is accurate. |
| Still open (optional) | — | S6 marl breakouts, S10 spokes, S13 lawn. None blocks sign-off. |

## 2. New labels, poles and strip map

**Section labels**

- **Verified correct:** all four Tier-1 labels, "NOT TO SCALE" plus its line, the ruler, markers ①②③, and the cut-only story caption. They match the round-1 wording and the sources.
- **Placement:** "Water seeps out here →" sits on the 35.6 m line and points at the gallery ✓.

**Optional wording tweak.** The scale line could read "People, tools and rock rings are true size". The rings are true size, but their 5 m spacing is compressed.

**Poles**

- "← to shaft P4 · 32 m" ✓ (survey: 31.6 m).
- "shaft P6 · 24 m →" ✓ (23.8 m).
- The P6 pole stands on the scarp, pointing downhill. That is a good beat.

**Main plaque:** all numbers ✓, as in round 1.

**Key plaque strip map.** Three edits are needed.

1. **"The tunnel runs 720 m" + 15 dots spread over the whole strip.**
   - **Problem.** 720 m is correct (B p.4), but the brochure adds "310 m of which has been explored". The 15 dots cover only the explored ~310 m: from the shaft coordinates, P-5 → P9 is about 300 m, plus about 6 m past P9. Spread across the full strip, they imply the shafts cover 720 m.
   - **Fix.** Draw the dotted part as solid and roughly 40 % of the strip. Continue west with a **dashed** line to a small villa symbol.
   - **Text:** "The tunnel is about 720 m long. Only the 310 m shown with dots has been explored."
2. **P-7A and P-5A drawn as the western end of the tunnel.**
   - **Problem.** These two belong to a separate, higher, dry auxiliary channel about 30 m north. "No relationship … with the main channel has been discovered so far" (B p.21–22, fig.5-14; SSOT `pd-aux-system`).
   - **Fix.** Draw them as two **hollow** dots on a short dashed side-branch just above the line, or drop them.
   - **Bonus.** The main line then shows **13** dots, which matches "Number of known shafts 13" (B p.4).
3. **"Water flows ← west to a Roman villa."**
   - **Problem.** The destination is the brochure's working hypothesis. It calls it "the assumed destination, the Roman villa" (B p.10), and says the route there "is still unknown" (B p.13). The SSOT villa record has `status: inferred` ("link not proven").
   - **Fix:** "Water flows ← west, probably to a Roman villa below."

**Dot spacing.** It comes from `modelPos`, which is a schematic CRS at about 7 m per unit. That is fine for a strip map with no scale bar: the order and relative spacing are right, with P4–P5 longer than P5–P6.

## 3. New inaccuracies

**None in the scene.** One note, which does not block sign-off: "Watertight marl: the water can't sink further" is true at P5. Further west, at P-5, the marl was eroded and the water does sink away (the "geological accident", B p.12, p.32). The tour text could mention this as a teaser; the label needs no change.

## 4. Pedagogy (brief update)

**The five key points in the hero view:**

1. **Qanat as a line of shafts:** now present (poles plus strip map). It will be clearer after edit 1.
2. **Shaft as access and spoil route:** strong ✓.
3. **Teams meeting:** in the cut only, with the caption. That is acceptable, since the hero view is the overview.
4. **Water on watertight marl:** ✓ with labels.
5. **Effort:** ✓ heap, ruler and plaque.

**Labels.** The Tier-1/Tier-2 split works. The hero view is now clean, with large cards only. The Tier-2 text on the key plaque is small (0.075–0.085 m type). That is fine on a physical plinth, but in the app it should also be shown in the tap or info panel.
