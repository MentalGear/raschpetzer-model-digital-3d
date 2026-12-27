# P5 / Raschpëtzer construction: scientific fact sheet

The scientific advisor keeps this file for the diorama reviews and reuses it in later rounds.

## Sources and how to cite them

- **B = Brochure 2018.** Waringo, Faber & Werner, *The Raschpëtzer: A Roman Underground Water Supply System*, SIT Walferdange, ISBN 978-2-9199454-2-9.
  - File: `/home/user/mentalgear/raschpetzer-demo/Raschpëtzer Brochure_en.pdf`. It is a real 40-page PDF, not an LFS stub, and is byte-identical to `docs/sources/raschpetzer-brochure-2018-en.pdf`.
  - "B p.N" means the printed page, which is the same as the PDF page.
  - In the repo, this source has the id `brochure2018`.
- **SSOT = the repo's single-source-of-truth dataset**, `/home/user/raschpetzer-model-digital-3d/data/*.json`:
  - `shafts.json` holds the Werner/SIT LUREF survey (source id `werner-sit-survey`);
  - `geology.json`, `gallery.json` and `site.json` hold the rest;
  - `docs/RASCHPETZER_DATA.md` is generated from these files.
- **LiDAR = `data/lidar/samples.ndjson`.** This is the ACT 2019 0.5 m DTM, sampled by the advisor around P5. It shows the present-day surface.
- **Guide** is `/home/user/raschpetzer-guide/examples/raschpetzer/content/pages/tour-p-5/en.json`.
- **Demo** is `/home/user/mentalgear/raschpetzer-demo/app/src/lib/wikipedia/data/raschpetzer-shaft-p5.ts`.
- Both Guide and Demo are derivative texts. Where they differ from the brochure, follow the brochure.

Status keys:

- **[DOC]** stated in a source;
- **[DER]** derived by arithmetic or by reading a figure;
- **[SILENT]** the sources say nothing;
- **[CONFLICT]** the sources disagree.

---

## 1. P5 shaft

| Fact | Value | Source |
|---|---|---|
| Depth | **36 m** (caption; also the top of the 6–36 m range) | B fig.6-7 p.32; B p.4; SSOT `P5.depthM` |
| Depth reached in 1986 | **35 m**: "the base of the shaft was reached at a depth of 35 m" | B p.9; also p.31 ("the deepest one at 35 metres") |
| [DER] cross-check | P5 surface 392.47 m (Werner survey). Fig.5-5 labels the gallery floor at the west foot of P6 as 357.57 m ("vers Puits 5"). At 0.1 % over 23.8 m, the P5 floor is ≈ 357.55 m, so the depth is ≈ **35 m** to the gallery floor. This is a reading of a figure label, so medium confidence. | SSOT; B fig.5-5 p.18; B p.26 |
| Diameter | **1.2 m**, circular | B p.18; B p.31 ("circular and has a diameter of 1.2 metres") |
| Torus bulges | "regularly distributed along the height, bulges or torus-shaped narrowings of the cross section which **perhaps** were used for supporting platforms with ladders. At these points the shaft diameter is reduced from 120 to 85 cm." | B p.18 |
| Bulge spacing and count | **[SILENT]** Fig.4-2 draws two to three local narrowings or breakouts in P5's lower half, schematically. | B fig.4-2 p.15 |
| Bulges and surveying | The direction was transferred down by two plumb points, at most 80 cm apart, "dictated by the bulges and vertical deviations in the shaft walls". | B p.26 |
| Wall | "Below a depth of 1.5 m its walls consist of solid sandstone" / "sunk, with the exception of the first 1.5 metres, in solid sandstone rock" | B p.18; B p.31 |
| Breakouts | "Where it passes through two marl strata, the wall is broken out in a circular pattern." Size at P5 is **[SILENT]**. The P6 analogue (fig.5-5) has marl breakouts of Ø 3.0 m and Ø 2.0 m, with the shaft at 1.15–1.25 m. | B p.18; B fig.5-5 |
| Lining | **None at P5**: bare rock. The only dry-stone-lined shaft is P-4 (12 m deep; 0.8 m wall in 3 rows; base widened to a 1.4 m cone). | B p.18, p.20, p.31 |
| Top 1.5 m (soft cover) | **[SILENT]** on any Roman support or collar. At P4 the "shaft edge became visible at a depth of 2 m, neatly circular … chisel marks". | B p.18 |
| Tool marks | "massive sandstone; the regular pick and chisel impact marks are clearly visible" (P1/P5, 1964); "Oblique chisel marks can be clearly seen on the walls" (P5); hammer and chisel strokes show "the workers used their left and right hands alternately". | B p.8; B p.31; B p.29 |
| Footholds or steps | **[SILENT].** No footholds are reported for P5. The brochure's only access hypothesis is ladders on platforms at the bulges. | B p.18 |
| Intermediate gallery | "No intermediate gallery has been found in P5." | B p.17 |
| Base | The channel "leads laterally around the base of the shaft"; the channel passes P5 **tangentially**. Today there is a small pool of drip water at the bottom. | B p.18, p.26, p.31 |
| Position | Eastern **plateau edge**. P5 "has visual contact with all shafts in the Haedchen depression". | B p.18 |
| Surface elevation | 392.474 m a.s.l. (surveyed shaft centre) | SSOT `P5.surfaceElevM` (`werner-sit-survey`) |
| Modern state (not Roman) | Steel cover with a glass window, with lights | B p.31 |

## 2. Shaft spacing and route

| Fact | Value | Source |
|---|---|---|
| P4–P5 | **31.6 m** (LUREF); 32.0 m digitised from fig.3-1 | SSOT `pd-werner-sit-survey`; `pd-osm-georef` |
| P5–P6 | **23.8 m** (LUREF); 23.5 m from fig.3-1 | as above |
| Rule of thumb | "in qanats, the distances between shafts often correspond to their depths" | B p.21 |
| Line | P3 lies exactly on the straight P1–P5 line; P4 is halfway between P3 and P5. P2 sees P1 and P5. | B p.17–18 |
| Orientation | The qanat line runs roughly W–E at P4–P6. The water flows **east → west**. | SSOT; B p.9 |
| Elevation of P6 | P6 surface 382.74 m, so the ground is **≈ 9.7 m lower 24 m east** | SSOT |

## 3. Gallery at P5

| Fact | Value | Source |
|---|---|---|
| Overall ranges | Width 0.5–2.0 m. Height 0.5–2.3 m **"above the water conduit covers"**, so the excavated height is larger: add the channel (45 cm) + cover slab (6–20 cm) + ballast (≤ 60 cm). | B p.4, p.28 |
| P6 → P5 | The gallery "gradually intersects the marl stratum"; the section "starts to widen in a trapezoidal shape towards the interface between the strata". | B p.23 |
| P5 → P4 | "the rock forms only the crown while the walls consist of a fissured limestone band topped with a thin layer of marl"; "wider and not higher, because here the tunnellers had to break out and carry away entire blocks of limestone" | B p.23; photo fig.5-18 p.25 |
| P9 → P6 (not at P5) | "rectangular with slightly rounded corners" | B p.23, fig.5-16 |
| Profile drawing | Fig.5-15 cross-sections near P5: flat-topped, near-rectangular, width : height ≈ 0.7, with the channel and ballast filling the bottom ~25–30 %. **No round arched crown** is drawn anywhere. | B fig.5-15 p.23 [DER] |
| Standing upright today | Only near the P6 step (over 8 m) and at the east end past P9 | B p.27 |
| [DER] height | In fig.3-9 two men crouch in the gallery between P5 and P6, so the present clear height is about 1.2–1.5 m. The excavated height is therefore ≈ 1.9–2.5 m. Low confidence. | B fig.3-9 p.10 |
| Gradient | 0.1 % (10 cm per 100 m). Steps of 1.2 m under P6 and 1 m under P4. | B p.26–27 |
| Plan at P5 | The P4→P5 heading arrived **>3 m off line** (the largest error) and was joined to the shaft "at a right angle". P5→P6 left well aligned and was corrected several times along the way. | B p.26; fig.5-20 |
| Lamp niches | "small niches … at regular intervals" in both walls of the rocky sections "for placing oil lamps so as not to interfere with the transportation of materials"; soot above them is "from oil". Two superimposed rows lie between P6 and P7. | B p.29; p.27 fig.5-22 |
| Channel (built after the gallery) | Dry masonry, no mortar. Sidewalls of partly worked sandstone blocks in 2–3 courses; inside 45 cm high × 12–15 cm wide; cover slabs 6–20 cm thick, 25–50 cm long; loose sandstone ballast ≤ 60 cm on top. Flow height 5–7 cm. | B p.28; fig.5-24 |
| Floor at P5 | The channel floor is on bedrock as far as P6, **on marl** further downstream (P5 included). From P5 downstream the ballast is covered with marl rubble. | B p.28 |

## 4. Geology and water at P5

| Fact | Value | Source |
|---|---|---|
| Cover | Plateau: "the rock is covered by 2 m of soft ground". **P5 itself: solid rock below 1.5 m.** | B p.18; p.31 |
| Luxembourg sandstone (li2) | "The upper part of the plateau consists of Luxembourg sandstone up to a depth of **about 20 m** (fig. 4-2), underlain by various strata of marl, marly sandstone and limestone." | **B p.14** |
| [DER] at P5 | In fig.4-2 the li2/li1 boundary is at ≈ 62 % of P5's drawn depth, i.e. ≈ **22 m**. Below it are bedded marl, marly sandstone and several limestone beds, with the gallery among them. | B fig.4-2 p.15 |
| Gallery floor | "The channel floor coincides with the boundary between **permeable marly sandstone and impermeable marl**" (drawn near P7) | B fig.5-24 p.28 |
| Water source | "accumulates at the interface between the sandstone and the marly substrate" (general); in the gallery, "the water influx originates mostly from natural fissures on both sides of the gallery **above** the sandstone/marl interface", plus drips from the shafts and the crown | B p.14; p.28–29 |
| Water table | Before construction it was higher and flat (fig.5-3). The drainage effect of the deep shafts lowered it (p.14). Fig.4-2 draws the drained table as arcs mounded between the shafts. | B p.14; fig.5-3 p.17; fig.4-2 |
| Dip | The strata dip ~2 % to the SE, so the qanat runs against the natural drainage. | B p.14–15 |
| Section colours | The brochure itself colours the Luxembourg sandstone **blue** (fig.4-2, 4-3) and draws the "saturated zone" as a separate lighter band at the sandstone's base (fig.4-3). Blue as a rock colour is the brochure's own convention. | B p.15 |

## 5. Surface, terrain and vegetation

| Fact | Value | Source |
|---|---|---|
| [DER] LiDAR along P5 → P6 | Flat to about +6 m east (−0.5 m), then a scarp: −2.5 m at +8 m, −3.4 m at +10 m, −7.6 m at +16 m, −10 m at +24 m (P6). The ground 9 m west of P5 is level (±0.3 m). This is the present-day surface. | LiDAR (advisor's IDW sampling, r = 3 m) |
| Funnels | The funnel-shaped depressions on the plateau come from the "**1.5 m settlement of the shaft backfilling**", not from spoil. P2 shows "its excavation cone in the terrain". | B p.18; p.17; photo fig.3-2 p.7 |
| Today | The site is in the Helmsange forest, a beech wood. | B p.7 (legend), photos fig.3-11, 6-6 |
| Roman vegetation | **[SILENT].** The intervisibility of the shafts (P2↔P1/P5, P5↔Haedchen) implies cleared sightlines along the line. | B p.17–18 [DER] |

## 6. Construction method, tools and finds

| Fact | Value | Source |
|---|---|---|
| Sequence | "in a first stage, the shafts were sunk, in due course, simultaneously; they were then connected. The construction teams proceeded each time **eastwards to the next shaft**" (water drains away from the face by gravity). The only exception is P8→P7, driven from both ends. | **B p.26** |
| Generic intro | "The gallery is driven simultaneously from the bottom of several shafts and adjacent shafts are subsequently connected." This fits p.26. | B p.5 |
| Alignment | "As the compass was unknown … directions could only be determined by **two plumb lines hanging on a rod, placed across the shaft** and perfectly aligned with the overall survey axis." P1 was the key point for staking out. | B p.26; p.17 |
| P5 → P6 | The bevel at the floor near P6 "was made after the breakthrough coming from P5". | B p.27 |
| Tools (from traces) | Pick, hammer and chisel marks; oblique chisel marks; work with both hands | B p.8, p.29, p.31 |
| Tool finds | An iron-oxide clod near P6 is "probably … a forgotten tool, such as a hammer or a chisel" that has rusted away. **Two oak shovels** (separate handle, flat rounded blade; fig.3-13) were found in the mud near P9; they "probably date back to the operating period". | B p.29; fig.3-13 p.11 |
| Lighting | Oil lamps in wall niches (soot analysed as oil). **No lamps were found.** | B p.29 |
| Hoisting evidence | An oak beam fragment "with **rope rubbing marks**" was found in the backfill at the bottom of P8 (the dendro sample). The niche at the foot of P9 was a refuge "while loads were hoisted in the shaft". **The windlass type is [SILENT].** | B p.29 fig.5-27; p.19 fig.5-8 |
| Other finds | "No artefacts other than those described above were found." | B p.29 |
| Spoil handling | Spoil was reused as **backfill**: in P1's intermediate gallery (p.16), in the hillside galleries "backfilled with spoil" (p.20), and in the P3/P4 shaft fill, which is "excavated material from the galleries and the shafts" (p.18). **Surface spoil heaps or rings are [SILENT].** | B p.16, 18, 20 |
| Covers | Roman covers are **[SILENT]**; at P-4 "unable to identify the type of capping used". | B p.20 |
| Workforce | **[SILENT]**: no numbers, status or organisation. "construction teams" per section | B p.26 |

## 7. Dating

| Fact | Value | Source |
|---|---|---|
| Dendro | P8 oak beam: outer ring AD 114; "extrapolated probable year of tree felling being 131 AD" (Landesmuseum Trier). This is a terminus post quem for its use. | B p.29; SSOT `site.json` |
| Service | "approximately from 140 to 350 AD" | B p.4 |
| Construction window | **"c. AD 131–140" is the SSOT's inference** from these two dates, not a quoted range. | SSOT `site.json` |

## 8. Recorded source conflicts and how they are resolved

1. **Depth: 35 m or 36 m.**
   - B p.9 and p.31 give 35 m; fig.6-7 and p.4 give 36 m; the guide says "35–36 m".
   - Use **36 m** as in the SSOT. Say "≈ 36 m" or "35–36 m" in visitor text. The [DER] floor level favours about 35 m to the gallery floor.
2. **The torus bulges.**
   - B p.18 says they are *local* narrowings to 0.85 m, regularly spaced, and "*perhaps*" carried platforms and ladders.
   - The demo app says the shaft "narrows from 1.2 m at the top to 0.85 m by the base / steps inward as it descends". That is a **misreading**.
   - The guide says they "indicate built-in platforms with ladders", which overstates the certainty.
   - **Follow B p.18.**
3. **The geology at P5.**
   - SSOT `pd-strata-render` and the designer have sandstone down to the "sandstone/marl interface = gallery floor".
   - B p.14 has the Luxembourg sandstone only to about 20 m; fig.4-2 puts the boundary at about 22 m at P5.
   - B p.23 says the P5–P4 walls are limestone and marl.
   - Fig.5-24 puts the floor at a *marly-sandstone / marl* boundary.
   - The site info board (`geology.json` boardProfile) puts the top of the teal at about 28 m at P5.
   - **Follow the brochure.** The board is an acceptable fallback. The SSOT phrase "sandstone/marl" is shorthand for "permeable marly sandstone / impermeable marl".
4. **Soft cover:** P5 has 1.5 m (B p.18, 31); the plateau generally 2 m (B p.18). **Use 1.5 m at P5.**
5. **Surface hollows:** the designer's NOTES call them spoil rings; the brochure says they are settled backfill (p.18). **Follow the brochure.**
6. **Driving direction:** the designer's NOTES have both ways from each shaft; B p.26 has eastward from each shaft. **Follow p.26.**

## 9. The gallery floor at the moment shown (ruling for the floor detail)

The diorama shows the P4 team breaking through to P5 while the P5 team drives east. Visitors asked whether water should be running and whether part of the water channel should already be built.

| Question | Ruling | Source |
|---|---|---|
| Was seepage water running along the floor while digging? | **Yes.** The teams drove *eastwards* from each shaft so that "water was drained away by gravity from the tunnelling face". Water came mostly from fissures on both walls above the sandstone/marl interface, plus drips from the shafts and the crown. Before the shafts drained the plateau, the water table was higher (fig.5-3), so the workings were wet. | B p.26; p.28–29; p.14, fig.5-3 |
| In what form? | **[SILENT].** A shallow film and a rivulet of 1–2 cm in a trodden runnel, with puddles; no cut drainage gutter (none is reported). The finished channel carries 5–7 cm, but that is the water of the whole gallery. Shown as a reconstruction. | B p.28 |
| Where does the water go at P5? | **[DER].** The P5 heading falls west to the shaft foot. As long as the septum to the P4 tunnel is closed at floor level (the breakthrough hole is ~0.9 m up), the shaft foot is the low end of the heading, so a **sump** collects there. Today a small pool of drip water lies at the bottom of P5 (p.31). In the P4 tunnel the water runs west, away from the P4 team, toward P4. | B p.26, p.31 |
| Was a stretch of the water channel already built? | **Not at P5, not at this moment** (but see the hypothesis below for the P4 tunnel). The channel was built inside the dug gallery: ballast fills "occasional spaces between gallery walls and the outside of the channel" (p.28). At P5 it "leads laterally around the base of the shaft" / "passes P5 tangentially" (p.18, p.26), i.e. it follows the right-angle connection made after the off-line P4 heading arrived. Gallery and channel share one constant 0.1 % fall, and the floor bevel near P6 was cut after the breakthrough from P5 (p.26–27): the floor levels were finished after the stretches were connected. So neither visible heading can hold channel masonry yet. **Whether the channel was laid stretch by stretch or only after the whole gallery was connected is [SILENT].** | B p.18, p.26–28 |
| Can a laid stretch be shown at all? | **Yes, as a labelled hypothesis, and only in the P4 tunnel.** If the channel was laid stretch by stretch, the natural order is from the downstream (west) end toward each face, so the seepage always drains through what is already built and the open end catches the water from the heading. The downstream end of the P4 tunnel is the only stretch in view whose route does not depend on the P5 connection: at P5 the channel must still swing round the shaft foot (p.18, p.26), and the last metres before the septum are where the P4 team still works. So the diorama shows a short stretch in the west half of the P4 tunnel, ending ~3.5 m before the septum. **It runs on the gallery axis, and the cut face is the gallery axis**, so the cut splits the channel lengthwise exactly as it splits the gallery: the front wall and the front half of each slab are cut away, and the cut faces of slabs, ballast and water are drawn on the cut face, with small annotations ("cover slab", "ballast", "water 5 cm", a 45 cm dimension on the water space). This is the lengthwise counterpart of the cross-section in fig.5-24. Behind the cut: the back wall in 3 irregular courses of partly worked sandstone (2–3 courses in 45 cm), stepped back at the construction front; a 13.5 cm wide inside (12–15 cm, so 6.75 cm behind the cut); cover slabs up to the end of the top course, so the last 0.3–0.9 m is open and the water shows; a low, lumpy ballast layer over the downstream slabs (up to 60 cm in the finished system; ~15 cm shown here, as laying is under way); and a few stones waiting at the front. The seepage runs into the open end and inside the channel: 5 cm is drawn, the low end of the 5–7 cm of the finished system; the depth while building is [SILENT]. The water in section uses the face's dark-blue water colour (light blue on this face is sandstone). The P4 team's lamp stands on the floor by the channel front. Card: "← Water channel, cut open: perhaps laid in stretches (hypothetical)". If the gallery was connected first, this stretch would be absent; the card says the timing is not known. Wall thickness, block length along the channel, the ballast depth at this moment and the exact place are [SILENT]. | B p.18, p.26, p.28 (fig.5-24) |
| What else is shown? | **Reconstruction:** a few partly worked sandstone blocks and cover slabs still set aside on the surface (fewer than before, as most are now laid below; the small board was dropped because it was unreadable at the hero distance and the gallery card now makes the point). The channel stones are sandstone (p.28); at P5 the gallery is in limestone and marl (p.23), and the nearest sandstone is the shaft's own upper ~20 m (p.14). Where the stones actually came from is [SILENT]. Block and slab sizes follow p.28 (2–3 courses in 45 cm; slabs 6–20 cm thick, 25–50 cm long). | B p.14, p.23, p.28 |
| Label (floor) | "← seep water drains away from the diggers" (the reason the teams dug east, p.26). | B p.26 |
| How is the hypothesis shown? (round 3) | As a page setting, **Laid channel**: *Faint* by default, the stretch drawn as a pencil reconstruction (pale grey, outlined, the card in grey ink with a dashed edge), so it reads as a proposal and not as a find; *On* paints it like the rest of the model; *Off* removes it and its card, and the seepage then runs in the trodden runnel to the west end of the P4 tunnel, which is the other reading (the channel laid only after the whole gallery was connected). Both readings stay one click apart because the sources do not decide between them. | B p.26–28 [SILENT] |

Correction to section 3: B p.28 does not literally say "built after the gallery was dug"; that timing is derived as above.
