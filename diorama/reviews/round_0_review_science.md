# Round 0: science review (scientific advisor)

**Scope reviewed:**

- `NOTES.md` and `build_diorama.py` (Cycles v2);
- `index.html` and `diorama-rt.js`;
- the stills `engine/round_0/{hero,cut,close}.png`, `v2/render_*.png` and `render_*.png`.

**Fact base.** Everything is checked against `../../SCIENCE_FACTS.md`. Citations such as "B p.N" refer to the 2018 brochure page, and the fact sheet gives the full references.

**Brief.** The diorama exists to **teach a general audience**. **MUST FIX** is reserved for contradictions of documented data that would teach something wrong. Simplifications that help understanding are kept, and I say how to label them honestly. Each item carries an **Accuracy** class and a **Teach** value (H/M/L).

**Verdict.** The diorama is a good start. The windlass → rope → basket → shaft foot → working face chain reads instantly. Four things teach something wrong or leave the visitor unable to read the model:

1. the geology column;
2. who digs which face;
3. the missing labels in the engine version;
4. the explanation of the surface hollows.

None of these needs a rebuild.

---

## 1. Summary table

| # | Item | Accuracy | Teach | Effort |
|---|---|---|---|---|
| M1 | Rock column: sandstone drawn down to 35.6 m; documented to about 20–22 m, with layered marl, marly sandstone and limestone below | **MUST FIX** | H | M |
| M2 | One P5 team digging both ways; documented: each team drove **east** to the next shaft | **MUST FIX** (keep two faces, change the story) | H | M |
| M3 | Engine version has no depth labels, no "NOT TO SCALE" and a blank plaque | **MUST FIX** | H | L |
| M4 | NOTES: "spoil rings = the hollows visible today"; documented: the hollows are settled backfill | **MUST FIX** (in any caption, panel or tour text) | M | L |
| S1 | Torus bulges and the means of access (ladder) are missing | SHOULD FIX (documented feature) | H | M |
| S2 | Spoil heap holds about half the rock of the shaft alone | SHOULD FIX | H | L |
| S3 | Plateau edge missing: terrain falls 0.5 m across the block; real drop ≈ 3 m by the east edge | SHOULD FIX | M | M |
| S4 | No plumb lines across the shaft (the documented way to set direction underground) | SHOULD FIX (add) | H | L |
| S5 | Gallery profile: round arch, 0.8 m wide; documented: flat crown, rounded corners, wider at P5 | SHOULD FIX | L | L |
| S6 | Two marl beds with circular wall breakouts in P5 not shown | SHOULD FIX (fold into M1) | M | L |
| S7 | Lamp on a ledge; documented: carved wall niches with oil soot | SHOULD FIX (small) | M | L |
| S8 | No hammer and chisel; tool marks documented as pick + hammer/chisel | SHOULD FIX (small) | M | L |
| S9 | Clothing reads Mediterranean rather than Gallo-Roman/Treveran | SHOULD FIX (small) | M | L |
| S10 | Windlass with iron-style double cranks | Trade-off: optional | L | L |
| S11 | Soft cover 1.8 m; P5 documented 1.5 m | SHOULD FIX (trivial) | L | L |
| S12 | Background clutter (amphora row, fire, log stack, 5 stumps, 40 field stones) | Pedagogy: trim | M | L |
| S13 | Lush lawn in a freshly cleared beech-wood work site | Optional | L | L |
| OK | Depth 36 m, Ø 1.2 m, unlined rock shaft, channel not yet built, water flowing W, dating "c. AD 131–140", figure scale, wooden spades, windlass + rope + baskets, compressed depth with break marks | see §4 | | |

---

## 2. MUST FIX

### M1. The rock column at P5 teaches the wrong geology

**What the model shows.**

- A 1.8 m beige cap.
- Uniform light-blue "sandstone" from 1.8 m to 35.6 m.
- The water line at 35.6 m.
- Teal marl only from 0.4 m above the gallery floor downwards.
- The designer deliberately overrode the site board, which draws the teal higher at P5, in favour of "floor = sandstone/marl boundary" (NOTES).

**What is documented.**

- "Luxembourg sandstone up to a depth of **about 20 m**, underlain by various strata of marl, marly sandstone and limestone" (B p.14).
- Fig.4-2 (B p.15) puts the li2/li1 boundary at about 22 m at P5, with several limestone beds in the lower part.
- P5's shaft "passes through **two marl strata**", where the wall is broken out (B p.18).
- At gallery level the walls on the P4 side are a "fissured limestone band topped with a thin layer of marl", and only the crown is rock (B p.23, photo fig.5-18).
- The gallery floor sits at the boundary between **permeable marly sandstone and impermeable marl** (fig.5-24), and the floor is on marl from P6 downstream (B p.28).
- The site info board, in the repo's `geology.json` boardProfile, has the top of the teal at about 28 m at P5. That is closer to the brochure than the model is.

**Why it matters for teaching.** A visitor learns that the shaft is "34 m of one rock and the water sits at its very bottom". The real lesson is more interesting and no harder to read. Under the sandstone the diggers met layered marl and limestone, and the water comes out of the walls just above a watertight marl bed, which is where the gallery runs.

**Fix.** Same palette family, new boundaries. All depths are real; the model z is `zd(d)`.

| Real depth | Model z | Paint |
|---|---|---|
| 0–1.5 m | 0 → −1.5 | beige cover / humus (`SOIL = 1.5`, see S11) |
| 1.5–21 m | −1.5 → −6.2 | **li2 Luxembourg sandstone**: keep the board's light blue |
| 21–35 m | −6.2 → −10.6 | **li1 layered**: paler teal-blue with fine dashes (fig.4-2 "sandstone marl"), 2–3 thin cream **limestone beds** and 2 darker **marl beds** at schematic depths ≈ 26 m (z −7.2) and ≈ 31 m (z −8.2) |
| ≈ 34.3–35.6 m | −9.9 → −11.2 | gallery walls: one cream **limestone band** with fissure lines; a thin marl skin above it |
| ≈ 35.6 m | −11.2 | **dark-blue water line** (keep it) = top of the impermeable marl. Keep the darker "wet" band, but only about 1 m thick and only in the li1 marly sandstone just above the line |
| 35.6 m → base | −11.2 → −14.2 | **solid teal impermeable marl** (gallery floor), with the existing limestone beds |

- **Blender:** `IFACE` stays 35.6 (it is now the marl-floor line). Add `LI2_BASE = 21.0` and the bed list to `mat_section()`.
- **Engine:** add the same constants next to `Z_IF` in `diorama-rt.js` and extend the section shader's band function.
- **Trade-off, colour.** Keeping blue for the sandstone is fine. The brochure itself colours the Luxembourg sandstone blue (fig.4-2/4-3), and so does the panel on the trail. **Add a tiny legend** on the section face or plaque, e.g. "blue = sandstone (rock colour as on the trail panel) · dark-blue line = where the groundwater gathers". Without it, "blue" reads as "full of water".
- **Trade-off, depth.** I recommend about 21 m, the brochure's value. If the team prefers to match the on-site panel exactly, about 28 m (z −7.7) is an acceptable fallback. **35.6 m is not acceptable.**

### M2. Who digs which face: keep two faces, fix the story

**What the model shows.** Diggers at both gallery ends, both working away from P5's foot. NOTES: "from each shaft foot the gallery is driven in both directions".

**What is documented** (B p.26):

- "The shafts were sunk … simultaneously; they were then connected. The construction teams proceeded each time **eastwards** to the next shaft" (so water drained away from the face).
- Only P8→P7 was dug from both ends.
- The heading from P4 reached P5 **more than 3 m off line**, the largest error on the route, and was "connected … at a right angle". That is why the channel passes P5 tangentially.

**Teaching and trade-off.** "Teams dig from the shaft feet and meet" is the core qanat lesson, and the brief asks for it. The Raschpëtzer evidence lets us show it accurately, with a better story: **"the team from P4 breaks through"** (compare the 1986 "Il y a un trou!", B p.9).

**Fix (recommended).**

- **East face:** the P5 team keeps the east face, unchanged.
- **Gallery cutter:**
  - split it into the P5 heading, running from the shaft foot (x ≈ −0.6) to the east face (+4.0);
  - and the **P4 heading**, running from x −3.2 to −0.95;
  - leave a 0.3–0.4 m **rock septum** at about x −0.8, with a small ragged hole.
- **West digger (`digger_w`):** turn him to face **east** (`wyaw2 = +π/2`), striking the septum.
- **Water:** a thin trickle or seep of light can come through the hole.
- **Spoil:** the west chunks stay on his side; his spoil goes back to P4.
- **Water at P5:** the puddle at P5's foot is now *correct*. Until the breakthrough, water from the east face pooled at the shaft foot and had to be bailed up, and afterwards it drained west.
- **Label (caption or plaque):**
  - "Teams sank all the shafts first, then each dug eastwards to the next shaft. Here the team from P4 is breaking through to P5. In reality they arrived 3 m to one side and had to cut across."
  - Also "Two moments shown together". When P4's team arrived, P5's team would already have been far east. That is an acceptable composite, but say so.

**Minimal alternative.** If the septum is too costly, delete the west digger. End the gallery 0.3 m west of the shaft as a sump. Paint a dashed arrow on the section face: "← team from P4 digging towards P5".

### M3. Engine version: the compression and the date are unlabelled

- In `engine/round_0/cut.png` and `hero.png`, the ruler shows ticks and zig-zag breaks but **no numbers, no "NOT TO SCALE"**, and the brass plaque is **blank**.
- The Cycles `v2/render_cut.png` has the numbers. Its "NOT TO SCALE / middle 30 m drawn 5× shorter" text is not visible there either.
- A visitor therefore cannot know that 36 m is drawn as 11.6 m. They will read the shaft as about 12 m deep, and the 1.8 m soil cap as a sixth of the depth.

**Fix.**

- Re-export the glb with `--glb` from the current script, which converts font objects to meshes. Alternatively, render the labels in the engine as `CanvasTexture` planes or HTML overlays.
- Make "NOT TO SCALE: middle 30 m shown 5× shorter" sit **between the two break marks, next to the shaft**, not only on the ruler.
- Plaque: "Shaft P5 · about 36 m deep · being dug c. AD 131–140" (see §4 on the "c.").

### M4. "Spoil rings = the hollows visible today" is wrong

- NOTES says the ring heaps "are the surface hollows and rings visible today".
- The brochure explains the funnel-shaped hollows as the **≈ 1.5 m settlement of the backfill inside the shafts** (B p.18; "excavation cone", p.17).
- Spoil was largely reused as **backfill**: shafts P3/P4 are filled with "excavated material from the galleries and the shafts" (B p.18), and the hillside galleries were "backfilled with spoil" (B p.20).
- The heap itself is a fine, plausible reconstruction (see S2). **The claim must not reach any caption, tour text or panel.**
- If you want a line, use: "This rock was later shovelled back into the finished shaft; its slow settling made the hollows you see on the trail today."

---

## 3. SHOULD FIX

### S1. Torus bulges and access ladder (Teach H)

**Documented.** P5 has "regularly distributed along the height … torus-shaped narrowings", Ø 1.20 → **0.85 m**, "**perhaps** used for supporting platforms with ladders" (B p.18). They also limited the plumb-line spacing to at most 80 cm (B p.26).

- The designer omitted them because "position not documented". Their *spacing* is undocumented; their *existence and regularity* are documented. This is P5's signature feature, and the fig.6-7 photo shows them.
- It also answers the visitor's first question: **"how did the man at the bottom get down?"** The model has no means of access at all.

**Fix.**

- **Bulges.** Put them every **5 m** (assumption, about one ladder length) at real depths 3, 8, 13, 18, 23, 28, 33 m, i.e. z −2.6, −3.6, −4.6, −5.6, −6.6, −7.6, −8.6.
- **Shape.** Each bulge is a ring lip about 0.3 m tall with inner Ø 0.85 m.
- **Size in the compressed zone.** Draw them **at true size, not squashed**: the features are true-scale and the gaps between them are compressed. Say so in the compression label.
- **Ladder.** In the bottom true-scale zone, add a **ladder** of two rails plus rungs, 0.35 m wide, standing on the gallery floor against the shaft wall and reaching the platform at the 33 m bulge, a 0.15 m plank ledge. Add one more short ladder in the top zone.
- **Clearance.** Keep the hoist basket on the opposite side. The basket (Ø 0.48 m) passes a 0.85 m bulge with room to spare, which is consistent.
- **Label.** "Ring-shaped narrowings: possibly ledges for ladder platforms." Keep the "possibly". The guide text overstates it ("indicate built-in platforms").

### S2. The spoil heap is too small to convey the effort (Teach H)

**Arithmetic** (fact sheet; [DER]):

- **Shaft:** π·0.6²·36 ≈ **41 m³ of solid rock**, about 57 m³ loose (bulking ×1.4), ≈ 2,300 loads in 25-litre baskets.
- **Gallery:** the 24 m to P6 adds about 45 m³ solid.
- **The heap today:** `heap_h` gives a peak of about 0.9 m and about 33 m³ for the full ring. The visible half implies the ring.

**Fix.** Raise `heap_h`'s factor 1.25 → 2.0 and `HEAP_R1` 4.8 → 5.6 m. That gives a peak of about 1.4 m and about 70 m³: the shaft plus the start of the gallery.

**Plaque line** (high teaching value, labelled as an estimate): "≈ 40 m³ of rock came out of this shaft alone: some 2,000+ basket loads, each hauled up 36 m by hand."

- The ring form with a gap for the path is an **OK labelled assumption**. It is the classic qanat look, but it is undocumented here.

### S3. P5 sits on the plateau edge (Teach M)

- LiDAR along P5→P6: flat to about +6 m east, then a scarp of −2.5 m at +8 m, −3.4 m at +10 m, and −10 m at P6 (+24 m).
- B p.18: P5 "has visual contact with all shafts in the Haedchen depression".
- The model's `SLOPE_X = −0.06` gives only −0.5 m at the east edge.

**Fix.**

- **Terrain.** In `surf()`, keep it flat to x ≈ +5.5. Then fall smoothly to about −2.8 m at x = +9, a slope of about 35°, which shows on the east side face and in the hero view.
- **Props.** Move the shelter (5.6, 8.3) and the water carrier (5.3, 5.6) west of the break.

**Story beat.** A foreman or surveyor at the edge pointing east, with a peg or ranging pole on the far side labelled "→ P6, 24 m, in the Haedchen hollow where the water comes from".

### S4. Add the documented plumb lines (Teach H, cheap)

**Documented.** "As the compass was unknown … two plumb lines hanging on a rod, placed across the shaft and perfectly aligned with the overall survey axis"; at the foot they are at most 80 cm apart (B p.26).

**Fix.**

- A rod across the collar, along x.
- Two thin cords down the shaft, about 0.7 m apart, with bobs just above the gallery floor.
- At the foot, the loader (or a third figure) crouches and sights along the two cords towards the east face.

**Label.** "No compass: two plumb lines set the tunnel's direction."

**Trade-off.** This is the documented, site-specific version of "one surveyor visibly aligning". It is more instructive than the generic groma (see §4). If clutter must go, cut the groma, not this.

### S5. Gallery profile (Teach L)

- **Documented.** Fig.5-15 sections are flat-topped and near-rectangular, width : height ≈ 0.7 (B p.23). P6→P5 "widen[s] in a trapezoidal shape towards the interface"; P5→P4 is "wider and not higher". **No round arch** is drawn.
- **Heights.** The 0.5–2.3 m height range is measured *above the channel covers* (B p.4). The excavated height is therefore about 0.7–1.2 m more.

**Fix.**

- Replace the semicircular crown (`cut_arch`, radius = `GAL_W`/2) with a flat crown and corner radius about 0.12 m.
- Set `GAL_W` 0.8 → about 1.1 m at the crown, widening to about 1.3 m at the floor on the east (trapezoid).
- Set `GAL_H` 1.7 → about 1.9 m.
- In the section cut only the end faces show the width, so this is cheap and low-risk.

### S6. Two marl breakouts in the shaft wall (fold into M1)

- B p.18: "Where it passes through two marl strata, the wall is broken out in a circular pattern."
- Size at P5 is undocumented. In the P6 analogue (fig.5-5) the breakouts are Ø 2–3 m.

**Fix.** At the two marl beds from M1 (≈ 26 m and ≈ 31 m), widen the shaft cutter to Ø about 2.0 m over about 0.6 m real height, drawn at true size as in S1. These read well in the cut and explain "why bad rock was dangerous".

### S7. Oil-lamp niche (Teach M)

**Documented.** Small wall niches "at regular intervals … for placing oil lamps so as not to interfere with the transportation of materials", with black soot above from oil (B p.29). No lamps were found.

**Fix.**

- Turn `lamp_niche_shadow` into a real recess about 0.2 × 0.2 × 0.15 m cut into the north wall, with a soot streak above.
- Add a second, empty niche about 2 m west of the east face.
- The clay lamp is fine (an assumption).

### S8. Hammer and chisel (Teach M)

- **Documented traces:** pick, hammer and chisel; oblique chisel marks on P5's walls; strokes made with left and right hands alternately (B p.8, 29, 31). The iron clod near P6 is probably a forgotten hammer or chisel.
- **Fix:** give the kneeling digger an iron point (chisel) and a short hammer instead of the pick.
- **Optional detail for the curious:** in the Cycles close-up the east digger strikes left-handed.

### S9. Clothing: make the workers read as local Gallo-Romans (Teach M)

- **What the sources say.** The sources are silent. Regional reliefs (Igel column, Neumagen, Treveri territory, 2nd–3rd c.) show working men in short tunics, often with the **hooded Gallic cape (cucullus)**, some in **trousers (braccae)** and closed leather shoes.
- **What the model shows.** Bare legs and sandals in bright madder and woad read "generic Roman".

**Fix.**

- Make undyed, brown and grey the dominant colours, with at most one or two dyed tunics, e.g. the foreman.
- Put **one or two hooded cuculli** on the surface crew; this is the most recognisable regional cue.
- Put one figure in braccae.
- Shoes on the surface crew; the gallery workers can stay barefoot.
- The felt cap and the straw hat are acceptable.

### S10. Windlass cranks (optional, trade-off)

- **Hoisting evidence:** an oak beam with **rope-rub marks** from the base of P8, and the P9 niche used "while loads were hoisted" (B p.29, p.19). A rope hoist is therefore well supported; **the type is not**.
- **Cranks:** iron cranks on 2nd-century hoists are debated. The safest Roman form is a drum turned with **handspikes or spokes** (Vitruvius' *sucula*).
- **Recommendation:** keep the cranks if the designers find spokes harder to read. Otherwise swap each crank for 4 spokes through the drum ends, which stays just as readable.
- Drum length 2.64 m is generous for a 1.2 m shaft; 2.0 m would do. This is cosmetic.

### S11. Soft cover thickness

Set `SOIL` 1.8 → **1.5 m** for P5 (B p.18, p.31: solid rock below 1.5 m). The plateau-wide value of 2 m is a generalisation.

### S12. Clutter (pedagogy)

- **Low story value:**
  - the row of four amphorae;
  - the fire pit with embers;
  - the nine-log stack;
  - five stumps;
  - 40 field stones;
  - the bench.
- **Fix:**
  - keep **one** amphora or water jug (the water carrier) and the shelter;
  - keep **two** stumps as the "cleared corridor" cue;
  - drop the fire and most field stones.
- **Free the sightline.** Keep the W–E survey line (pegs and cord) clear of trees on both edges, so the "line of shafts" corridor reads.

### S13. Ground cover (optional)

Vegetation is undocumented for AD 130. The plateau is beech and oak wood today, and a beech/oak wood is plausible then. A busy work site in a fresh clearing would be mostly **trampled earth, chips and leaf litter**, with grass only at the margins. The lawn reads as a park. This is a design call; I'd shrink the green near the mouth.

---

## 4. OK: documented or labelled assumption

- **Depth 36 m: OK, documented.** B fig.6-7 caption, p.4; SSOT.
  - The text gives 35 m (B p.9, p.31), and my floor-level cross-check also gives about 35 m.
  - Keep 36 m (SSOT), but use "about 36 m" or "35–36 m" in visitor text.
- **Diameter 1.2 m, irregular hand-cut wall, no lining: OK, documented.** B p.18, p.31.
  - **Wall texture:** in Cycles, add oblique chisel marks (B p.31); in the engine it can stay flat.
- **Timber collar at the mouth: OK, labelled assumption.** Support in the 1.5 m soft cover is undocumented, but plausible.
- **Channel, slabs and ballast not yet built: OK and correct.** The channel was built after the gallery. The floor bevel near P6 came "after the breakthrough" (B p.27).
- **Water trickle flowing from the east face west to the shaft foot, and the puddle: OK, documented.**
  - Direction: flow east → west, B p.9; driving east so water drained away from the face, p.26.
  - Puddle: there is a drip pool at P5's foot today, p.31.
  - **This is the best story beat in the cut. Keep it.**
- **Wooden spades: OK, documented.** There are oak shovels from P9 (fig.3-13; B p.29). An iron shoe is a plausible Roman addition.
- **Picks: OK, documented** (impact marks, B p.8).
- **Baskets, hemp rope: OK, assumption.** Fine.
- **Windlass and rope hoist: OK, supported** by the P8 rope-rubbed beam and the P9 hoisting niche (B p.29, p.19). The type is an assumption; see S10.
- **Groma, pegs and cord: OK, assumption.**
  - Staking out from P1, and intervisibility P2↔P1/P5 and P5↔Haedchen, are documented (B p.17–18); the groma itself is not.
  - It is a fine generic Roman cue. The documented, site-specific cue is the plumb lines (S4).
- **Figure count (11), crew roles and child water carrier: OK, assumption.**
  - The workforce is undocumented. The count is reasonable for teaching "each task".
  - A note on scale: the 0.8–1.1 m gallery fits only **one** digger per face, and the model respects this.
- **Scale and proportion.**
  - **Figures** are about 1.7 m tall, with a shoulder width of about 0.45 m.
  - **Shaft:** in the 1.2 m shaft a climber has about 0.35 m to spare each side; at a 0.85 m bulge about 0.2 m, which is tight but passable, and a 0.48 m basket clears it.
  - **Gallery:** a 1.7–1.9 m gallery fits a 1.7 m man working slightly stooped, with a raised pick tip at about 1.45 m.
  - All the true-scale zones (top 2.5 m, bottom 3 m) are honest.
- **Depth compression of 5× in the middle 30.5 m, with break marks and a ruler: OK, good practice.**
  - It must be **visibly labelled** (M3).
  - Features at true size inside the compressed zone (bulges, breakouts) must be mentioned in the same label (S1).
- **Gallery centred on the shaft rather than tangential: OK, a kept simplification.** The M2 caption covers the off-line arrival. No geometry change is needed.
- **Section palette** (beige, blue, teal; the info board's look): **OK**, with the legend from M1.
- **Dating "c. AD 131–140": OK, documented with a caveat.**
  - The evidence is the P8 oak beam, with felling *extrapolated* to about 131 (B p.29), and service "from about 140" (B p.4).
  - The range is the SSOT's inference. The "c." must stay, and "2nd century AD" is a safe alternative wording.
- **No intermediate gallery at P5: OK** (B p.17).
- **No cover on the shaft: OK.** Roman covers are undocumented (B p.20); none is needed during the work.

## 5. Where the sources are silent: recommended reconstructions

| Topic | Sources | Recommended reconstruction |
|---|---|---|
| Bulge spacing | silent | every 5 m (one ladder length), labelled "positions schematic" |
| Access | "perhaps" ladders on platforms (B p.18) | ladders + plank ledges at the bulges, labelled "possibly" |
| Footholds | silent; none reported | do not add |
| Hoist type | rope hoist implied (B p.19, 29) | windlass, preferably with spokes (S10) |
| Spoil at the surface | silent; reuse as backfill documented | ring heap ≈ 60–70 m³, captioned "later shovelled back into the shaft" |
| Workforce | silent | 8–11 visible figures; no soldiers (a private estate supply; no evidence of military work) |
| Clothing | silent | regional Gallo-Roman work dress (S9) |
| Vegetation | silent | beech/oak wood edge, a cleared corridor along the line, trampled earth at the work floor |
| Top 1.5 m support | silent | timber collar (as modelled) |

## 6. Source conflicts

All six are recorded in `SCIENCE_FACTS.md` §8. In brief:

1. **Depth.** 35 m (B text p.9, 31) or 36 m (fig.6-7 caption, p.4, SSOT). Use 36 m, and "≈ 36 m" in text.
2. **Torus bulges.** The demo app article misreads them as a gradual 1.2 → 0.85 m taper, and the guide overstates the ladder purpose. Follow B p.18: local narrowings, "perhaps" for ladders.
3. **Geology.**
   - The SSOT/designer reading is "sandstone down to the gallery floor".
   - The brochure has sandstone to about 20–22 m and layered marl/limestone below (B p.14, fig.4-2, p.23, fig.5-24); the trail panel about 28 m.
   - **Follow the brochure.** The SSOT `pd-strata-render` wording "sandstone/marl interface = floor" should be read as "marly-sandstone / impermeable-marl boundary". It is worth flagging to the main app's maintainers, but this review edits nothing there.
4. **Cover.** 1.5 m at P5, or 2 m plateau-wide. Use 1.5 m.
5. **Hollows.** Spoil rings (NOTES) or settled backfill (B p.18). Follow the brochure.
6. **Driving direction.** Both ways from each shaft (NOTES) or eastwards from each shaft (B p.26). Follow B p.26.

---

## 7. Pedagogy

### What a visitor should take away in about 10 seconds

1. **How a qanat works.** A line of shafts, joined at the bottom by a gently sloping tunnel that collects groundwater and lets it run by gravity to the villa.
2. **The shaft is the workers' way in and the spoil's way out** (and air).
3. **Teams dig from the shaft feet and meet underground.** At Raschpëtzer each team dug eastwards to the next shaft.
4. **The water gathers on a watertight layer.** It seeps from the rock above the marl and runs along the gallery floor.
5. **The scale of the effort:** 36 m down, by hand, basket by basket.

### Does the scene convey it?

| Point | Now | Why |
|---|---|---|
| 2. Shaft as access and spoil route | **Yes, strongly** | windlass, crank crew, rope, basket mid-shaft, loader, heap |
| 5. Scale of the effort | **Partly** | the depth reads (with labels), the heap is undersized, and there is no number |
| 4. Water at a boundary | **Partly** | the water line and the trickle are good. Blue everywhere reads as "rock full of water", and the geology is wrong (M1) |
| 3. Digging and meeting | **No, misleading** | it shows one team digging both ways (M2) |
| 1. Qanat principle | **Missing** | one shaft in isolation; no neighbours, slope or destination |

### What it misses: add as readable story beats, not detail

- **The breakthrough** (M2): one hole, one digger from P4, one caption. This carries point 3.
- **The water beat:** a few wet glints where the dark-blue line meets the gallery wall, feeding the single trickle → puddle at the shaft foot (already there). Caption: "Water seeps out above the watertight marl; the gallery collects it." This carries point 4.
- **The line of shafts:**
  - At each end of the W–E cord, put a ranging pole with a small tag: "← P4 (32 m)" west and "P6 (24 m) →" east, the latter beyond the scarp (S3).
  - On the plaque, a 1-line **strip map** of the whole route (P-7A … P9, about 720 m) with P5 highlighted and "water flows ← to the Roman villa".
  - This carries point 1 with almost no scene clutter.
- **The plumb lines** (S4): "No compass: two plumb lines set the direction."
- **The effort number** (S2) on the plaque: "≈ 40 m³ of rock, 2,000+ basket loads from this shaft alone."
- **A depth comparison** a family understands: "36 m ≈ a 12-storey building". Put it next to the ruler or the "NOT TO SCALE" note.

### What could confuse

- **Unlabelled compression in the engine version** (M3). This is the biggest risk: the shaft looks 12 m deep.
- **Thick true-scale bands at the top and bottom next to the compressed middle.** The 1.5–1.8 m soil looks like a big fraction of the depth. The compression label and the ruler fix this; keep the break marks prominent.
- **The large uniform blue face** (70 % of the cut view) is empty space. Use it:
  - for the li1 banding (M1);
  - for the legend;
  - for 2–3 short labels on the face ("Luxembourg sandstone", "layered marl & limestone", "watertight marl: the water gathers here").
- **Background props** (S12) pull the eye away from the vertical story mouth → rope → basket → foot → faces.
- **The groma surveyor, the foreman and the water boy** in the far west corner are a second focal cluster.
  - Keep one surveyor, ideally the plumb-line scene at the mouth, or the edge-pointing figure facing east (S3).
  - Keep one carrier, and let the rest go if the image feels busy.

### Trade-offs (accuracy against clarity), with recommendations

| Trade-off | Recommendation |
|---|---|
| Compressed depth vs. true depth | **Keep the compression**; label it in the scene, not only on the ruler (M3) |
| Gallery centred vs. tangential | **Keep it centred**; mention the off-line arrival in the M2 caption |
| "Both directions" (generic qanat) vs. "eastwards only" (Raschpëtzer) | **Two faces, two teams**: the breakthrough version (M2) teaches both accurately |
| Board-blue sandstone vs. naturalistic rock colour | **Keep the board palette** (it matches the trail panel and the brochure) + a legend (M1) |
| Bulges at true size inside a compressed zone | **True size**, and say "features true size, gaps compressed" |
| 11 figures vs. a probable real crew | **Keep about 9–11**; each shows one task. Trim the second cluster if needed |
| Cranks vs. spokes | **Either**; spokes if equally readable (S10) |
| Composite moment (P4 team arriving while P5 team is still near the shaft) | **Keep it**; caption "two moments shown together" |

---

## 8. For the next round, the advisor will check

- li2 base at about 21 m, li1 banding, the marl floor line, and the legend (M1);
- septum and breakthrough with the west digger facing east, plus the caption (M2);
- readable labels in the engine stills (M3);
- bulges and a ladder (S1);
- heap size (S2);
- plateau-edge scarp (S3);
- plumb lines (S4).
