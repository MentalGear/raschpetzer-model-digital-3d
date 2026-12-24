# Round 4: science and pedagogy review (scientific advisor)

**Reviewed:**

- `hero.png`, `cut.png`, `close.png`, `extra_P1_cut.png`, `extra_P5_platforms_off_cut.png`;
- `CHANGES.md`;
- `diorama.round4.json`: `STRATA`, `shaft`, `gallery` and `platforms`.

## Verdict: sign-off holds for P5 (GO)

Fix one data mismatch before the database repo freezes numbers: the second breakout and the marl bed are 1 m apart (§4a). Other shafts are a proof of the build only: not for sign-off until the per-shaft texts in §3 exist.

## 1. P4 tunnel and story labels: correct, and the story reads

| Item | Check |
|---|---|
| "← tunnel from shaft P4 (32 m)" | ✓ P4–P5 is 31.6 m (survey). It sits on the west side; the galleries "were driven from the west" (B p.26). The faded, open-ended tunnel plus the surface pole "← to shaft P4 · 32 m" tell the same story, top and bottom. In the hero the open west end reads as "continues off the model". That is what the user asked for. |
| "Here the team from shaft P4 breaks through." | ✓ The caption is directly above the septum, with the kneeling digger chiselling the hole from the P4 side. Simplification: in reality the P4 heading arrived more than 3 m off line and was connected at a right angle; the channel passes P5 tangentially (B p.26). This is already listed in NOTES as "gallery centred on the shaft". No label needed. |
| "working face →" (east heading) | ✓ The P5 team is driving east toward P6 at the same time. That fits "each team tunnelled east" (B p.26). The slanted, ragged face with a chip pile no longer reads as a sealed room. |
| "← Water seeps out here" (now on the east side) | ✓ It points at the working face, where the fresh rock is cut. |
| West tunnel: wider, broken-out limestone blocks, bedded grey walls | ✓ B p.23, fig. 5-18. |
| Gallery level: thin marl over a limestone band (34.1–35.6 m) as the walls; floor (36 m) cut into the watertight marl | ✓ This matches B p.23 (P5→P4: "fissured limestone band topped with a thin layer of marl"; rock crown) and p.28 (floor on marl downstream of P6). |
| Floor lamp in the P4 tunnel | ✓ Plausible. Lamp niches are documented (B p.29); a floor lamp during the works is fine. |

**Pedagogy.** The cut now tells three beats in reading order:

1. "dug from P4, coming this way";
2. "breaking through here";
3. "and digging on eastward".

That is the clearest version so far. No change needed.

## 2. Platform setting: matches PLATFORMS.md

| Check | Result |
|---|---|
| Auto, the default, shows a landing at P5 only (`byShaft.P5.platforms = "possible"`) | ✓ |
| P6 = "none" (breakout), P-4 = "none" (masonry); every other shaft defaults to "unknown" | ✓ Same as the PLATFORMS.md table. |
| On = also "unknown" rock-cut main shafts, tagged "illustrative only" | ✓ Per CHANGES.md; not rendered in this round. Make sure the tag shows on the card, not only in the UI. |
| Off: rings plus the top and foot ladders only | ✓ `extra_P5_platforms_off_cut.png`: no plank; the ladder ends at the 33 m ring. |
| Half-landing on one side, hoist path clear, nothing in the compressed middle | ✓ |
| Card "landing: possibly (brochure p.18)"; data label adds "no wood or beam holes found" | ✓ Wording correct. |

**Optional (readability).** The landing is a single thin true-scale plank line, so it is easy to miss. Show two or three plank ends in section, plus a contact shadow on the ring ledge. Keep it true size.

## 3. P1 still (`?shaft=P1`)

**Correct:**

| Item | Check |
|---|---|
| Depth | ✓ 30 m (`shafts.json`). |
| Plaque | ✓ "about 34 m³" (π·0.6²·30 = 33.9) and "more than 1,600 baskets", using the same per-basket ratio as P5. |
| Ruler | ✓ "30 m: gallery floor". |
| Rings and landing | ✓ None: P1's narrowings are "unknown". |
| Breakouts and scarp | ✓ None: they are tied to P5. |
| Sandstone base | ≈ 15.4 m (P5's 371.5 m shifted by the surface difference). The investigation's best estimate for P1 is ≈ 370 ± 3 m, i.e. ≈ 17 m, so it is acceptable. |

**Wrong or P5-specific.** These must become per-shaft data before any other shaft is offered to visitors.

| Text or feature now shown | Problem at P1 | Per-shaft data needed |
|---|---|---|
| Marker ② "Rock rings narrow the shaft every few metres…" | **Wrong at P1.** No rings are documented there, yet ② is still drawn. | Show ② only if `narrowings.documented`. Its text comes from `narrowings`. |
| "← tunnel from shaft P4 (32 m)", "Here the team from shaft P4 breaks through." | The incoming team at P1 would be from P0 (not excavated). Whether P1's gallery was driven at all in this sequence is debated (sounding-gallery theories, B p.15–16). | `incoming: {fromShaft, distanceM, status}`; the distance comes from shafts.json. A `breakthroughStory` flag (on/off, or the text). |
| "working face →" toward the next shaft | Generic. OK if the next shaft exists. | `outgoing.toShaft`; none at P9, where the gallery ends 6 m east (B p.19). |
| Surface poles "← to shaft P4 · 32 m" / "shaft P6 · 24 m →" | Must show P0 and P2 with their distances. | Neighbours W/E, computed from `shafts.json` geo. |
| Terrain: flat plateau, scarp only for P5 | P1 sits 6 m below the plateau edge, in a natural depression on the Alzette hillside (B p.16). | A per-shaft terrain profile from LiDAR (`slope`, `scarp`, `depression`). |
| No sounding gallery | P1's defining feature is the intermediate "sounding" gallery about 10 m above the floor (B p.15–16, fig. 5-1–5-3). | `features: [{type:"intermediateGallery", depthM, source}]`. Other entries in the same list: the P6 1.2 m step (B p.26–27), P4's 1.0 m step, and the P-4 masonry lining with its overflow weir. |
| The limestone band in the gallery walls (P5's band carried over by the elevation shift) | At P4→P0 the gallery passes **below** the limestone band, which forms the crown (B p.23). West of P0 it is all marl. | `galleryHost` per gallery section, from p.23 (e.g. `{walls:"marl", crown:"limestone"}`). |
| Breakouts | P5 only (correct). P6 has documented breakouts at 366.42–365.29 and 362.62–361.92 m (fig. 5-5). | Already keyed per shaft. Add P6 from fig. 5-5, stored as elevations. |
| Depth status | P2, P3?, P4 and P6–P9 have no `depthM` in shafts.json ("(estimated)" is handled). | `floorElevM` per shaft (see §4c). |
| Scale line "The middle 24 m…" | 30 − 5.5 = 24.5 m, so the text rounds down. | Compute it and round to "about 25 m", or print 24.5. |

**Generic, fine as they are:**

- plaque line 1 (Roman water tunnel, AD 131–140);
- marker ① (plumb lines);
- marker ③ (colours);
- the three layer labels;
- "Water seeps out here";
- the story caption line "First all the shafts were dug…";
- the strip map dot (already computed).

## 4. STRATA against GEOLOGY_INVESTIGATION.md: aligned in substance, three numbers to fix or pin

| STRATA value | Investigation | Action |
|---|---|---|
| Soil 0–1.5 m | P5: solid rock below 1.5 m (B p.18, p.31) ✓ | Keep. The main app uses COVER_M = 2 plateau-wide. Both are right, at different scales; in the shared data make cover per shaft: P5 1.5, P6 11.1 (fig. 5-5), Haedchen ≈ 10. |
| **Luxembourg sandstone base 21.0 m (= 371.5 m)** | Best estimate at P5 ≈ 370 m (≈ 22.5 m), ± 2.5 | **Align before the main-app fix:** store `li2Base.P5 = 370.0` m a.s.l. (elevation, not depth) in the shared data. The diorama then reads 22.5 m (an 18 px shift in the compressed zone, invisible to visitors). For other shafts, read the per-shaft `li2Base` (dips east) instead of shifting P5's column. For P1 this changes the base from 15.4 m to ≈ 17 m. |
| Layered zone 21–34.1 m, limestone beds at 23.5 and 28.8, marl beds at 26.0 and 31.0 | Fig. 5-5 marl beds projected to P5 (near-level): **26.1–27.2 and 29.9–30.6 m** | **(a) Mismatch:** the breakouts are at 26.0 and **30.0** m, but the marl bed is at **31.0** m. The second breakout visibly sits 1 m above its bed in `cut.png`. Set `marlBedsM = [26.5, 30.3]` and the breakouts to the same depths, or derive the breakouts from `marlBedsM`. |
| Marl skin 34.1–34.3 + limestone band 34.3–35.6 at gallery level | ✓ B p.23 (P5→P4) | Keep. Add it to the main app as an optional `galleryHost`; the investigation's proposal lacks it. |
| **Water line 35.6 m** (top of the watertight marl, 0.4 m above the floor) | The main app's upcoming fix: drained water line = **gallery floor** | **(b) Not a contradiction:** the diorama shows the construction moment (water seeping, perched on the marl); the app shows the operating state (drained to the channel). Name both in the shared data so nobody "fixes" one to match the other: `seepageLevelM` (construction) vs `drainedLevel: "gallery floor"` (operation). |
| `galleryFloorElevFallbackM` 356.5; P5 depth 36 m | `shafts.json` P5 has `floorElevM: null`. The app computes ≈ 356.6 m. Fig. 5-5 implies ≈ 357.55 m, which is the brochure's "35 m to base". | **(c) Pin one value:** fill `P5.floorElevM` (suggest 356.5, with a note "36 m quoted; 35 m measured to base, fig. 6-7") so the diorama and app read the same floor. |
| Colours #f6e4c8 / #bfdcf2 / #c0e5da | Same as the app's BOARD palette and the trail panel ✓ | Keep. |
| Bottom marl 35.6–60 m | The li1 base sits far deeper (Keuper ≈ floor − 17 m in the app) | Fine for display. |

## 5. New inaccuracies

**None** beyond §4a. S10 (spoked windlass) is still open and deferred to the kit work, which is acceptable.
