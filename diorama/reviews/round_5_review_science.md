# Round 5: science and pedagogy review (scientific advisor)

**Reviewed:**

- stills: `hero.png`, `cut.png`, `close.png`, `extra_P1_cut.png`, `extra_P1_platforms_on_cut.png`, `extra_P1_hero.png`, `extra_P5_platforms_off_cut.png`;
- `CHANGES.md` and `data/diorama.json`;
- the main app's `data/geology.json` after PR #106 (commit e3447b8).

## Verdict

- **P5: GO for publishing as the art-style example.**
- **Other shafts (`?shaft=`):** safe only as a hidden preview. They are not ready to publish yet; see §4.

## 1. Breakouts on the marl beds ✓

- `marlBedsM` = [26.5, 30.3]. The breakouts use `onMarlBed: 0/1`, so they cannot drift apart again.
- In `cut.png` both bulges sit on the dark marl stripes: y ≈ 570 and ≈ 613, against the expected 568 and 614.
- These depths match the main app's `li1.marlBedsMasl` (fig. 5-5) projected to P5. The bed centres come out at 26.6 m and 30.3 m.

**Small datum gap.** The app stores the beds as elevations; the diorama stores them as P5 depths. When the database repo comes, derive `marlBedsM` from `marlBedsMasl`, as is already done for li2.

## 2. Sandstone base per shaft ✓ (identical to the app)

| | P1 | P2 | P3 | P4 | P5 | P6 | P7 | P8 | P9 |
|---|---|---|---|---|---|---|---|---|---|
| diorama `li2BaseMasl.masl` | 370 | 372 | 372 | 371 | 370.0 | 367 | 368 | 368 | 367 |
| app `geology.li2Base.masl` (PR #106) | 370 | 372 | 372 | 371 | 370 | 367 | 368 | 368 | 367 |
| GEOLOGY_INVESTIGATION.md §2 | ≈370 ±3 | ≈372 | ≈372 | ≈371 | ≈370 ±2.5 | ≈367 | ≈368 | ≈368 | ≈367 |

- **Mapping confirmed:** the key is the shaft id, and the value is m a.s.l. of the li2/li1 contact.
- **Rendered check:**
  - P5's boundary sits at 22.5 m (y ≈ 520).
  - P1's boundary sits at ≈ 17 m (16.8 computed).

**Two minor divergences to pin when the database repo arrives:**

1. `uncertaintyM` is 2.5 in the diorama and 3 in the app. Use 3 everywhere; 2.5 was P5-only.
2. **Cover thickness.** The diorama's STRATA soil is 0–1.5 m at every shaft. The app now has `cover.thicknessAtShaftM` = {P5 1.5, P6 11.1}, with up to 10 m in the Haedchen.
   - At P6–P9 the diorama would draw 1.5 m instead of about 10–11 m of soft ground.
   - Read the app's value per shaft.

## 3. Water levels: two levels, correctly named, but the keys and datum differ from the app

- **Concept ✓.** The diorama shows the construction moment, with water perched on the watertight marl. The app shows the operating state, drained to the floor. Both carry a "do not fix one to match the other" note.
- **Plaque ✓.** The new ③ line "…where the water seeped out while digging" makes the difference clear for visitors. This is good pedagogy.

**The two files use different names and a different datum:**

| Concept | diorama | app |
|---|---|---|
| Seepage level | `seepLevelDepthM: 35.6` (a P5 depth) | `seepageLevel` + `seepageLevelAboveFloorM: 0.4` |
| Operating level | `operatingLevel` | `drainedLevel` |

- **Rename** to the app's keys.
- **Store the seepage level as height above the floor (0.4 m).** At other shafts the elevation shift currently puts it at about +0.05 m at P1, i.e. effectively on the floor, which is the wrong result.

## 4. Per-shaft story texts (P1)

**Correct:**

| Item | Check |
|---|---|
| "← tunnel toward shaft P0 (17 m)" | ✓ 16.5 m by coordinates; P0 is only an approximate marking. "Toward" is the right neutral wording: no claim about who dug from where. |
| "shaft P2 · 15 m →" | ✓ 15.1 m; "unusually small distance", B p.17. |
| Caption "First all the shafts were dug. Then each team tunnelled toward the next shaft." | ✓ Generic. |
| No breakthrough at P1 | ✓ |
| "working face →" east | ✓ The gallery P1→P2 exists (B p.17). |
| No rings, no ② ring marker; markers renumbered | ✓ |
| Scale lines "middle 24.5 m" (P1) and "30.5 m" (P5) | ✓ Exact. |
| Plaque: "30 m … about 34 m³ … more than 1,600 baskets" | ✓ |

**Still wrong or missing at P1.** These do not block a hidden route; they must be done before P1 is published.

1. **The sounding-gallery caption has no geometry.** "Special here: a higher 'sounding' gallery about 10 m above the floor" is correct (B p.15–16). But nothing is drawn at about 20 m, and the card floats at about 25 m.
   - Draw a short side stub at about 20 m. Figs. 4-2 and 5-3 show it leaving the shaft, mainly eastward. Fade it out after 2–3 m.
   - Pin the card to it with an arrow.
   - This is P1's best teaching beat ("they first dug a test tunnel to find the water"), so it is worth doing.
2. **Rock at gallery level.** P5's limestone band (34.3–35.6 m) is carried to P1 by the elevation shift, so it forms the gallery walls there. B p.23 says that between P4 and P0 the gallery passes below the limestone band, which forms the crown; west of P0 it is all marl.
   - Add `galleryHost` per section, e.g. P1: walls marl, crown limestone.
3. **Terrain.** P1 sits 6 m below the plateau edge, in a natural depression on the Alzette hillside (B p.16). The still shows P5's flat plateau with its trees and heap. The extra_P1 hero makes this obvious.
4. **Cover** for P6–P9 (§2.2), and **P6 breakouts** from fig. 5-5 (elevations already in the app's `marlBedsMasl`; there is an `elevM` hook).
5. **Depth "(estimated)"** for P2, P4, P6–P9: as already handled. Fill `floorElevM` in `shafts.json` when the database repo exists.

**Summary for `?shaft=`.** No other shaft shows anything dangerous: no false breakthrough, no false rings, no false landing in Auto. It is fine behind the hidden parameter. Do **not** expose it in the UI until items 1–3 are done, at least for any shaft offered publicly.

## 5. Platform cards

**On mode at P1: "illustrative only: no evidence at this shaft" ✓.** The wording is right, it shows in every view, and Auto shows nothing at P1 ✓.

- **Optional fix.** With no ring at P1, the planks rest on nothing.
- In On mode, at shafts without a ledge, rest them on two short cross-beams (implying sockets).
- The "illustrative" card already covers that this is a guess.

**Auto at P5:**

- **Card "maybe a resting landing", acceptable.** The brochure says "perhaps … supporting platforms with ladders", i.e. a change-over landing between ladders; "resting" adds a function the source does not state.
  - **Optional, more faithful wording:** "maybe a ladder landing".
- **Source moved to plaque line ② ✓.** "brochure 2018 p.18: no wood or beam holes found".
- **Plank readability ✓.** Four 8 cm planks with a shadow, now legible.

**Off at P5:** rings and ladders only ✓.

## 6. New inaccuracies

None in the P5 scene. S10 (spoked windlass) is still open: optional, kit work.
