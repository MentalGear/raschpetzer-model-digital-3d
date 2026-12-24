# Round 1: science review (scientific advisor)

**What I reviewed:**

- `engine/round_1/{hero,cut,close}.png` and `CHANGES.md`;
- the updated `NOTES.md`, `build_diorama.py` and `diorama-rt.js`.

**What I checked against:** `../../SCIENCE_FACTS.md` (citations "B p.N" = Brochure 2018) and the round-0 review (`../round_0/review_science.md`).

**Brief, unchanged.** Teaching a general audience comes first. MUST FIX is only for things that would teach something wrong.

**Verdict.** This is a big step forward.

- All four MUSTs are fixed in substance. Depths, layer boundaries, the ruler and the caption facts all check out against the sources.
- This round introduced **three new visual problems** that would teach something wrong:
  - the shaft rings look like padded hoops, i.e. a lining;
  - the ladders and collar logs read as grey metal or concrete;
  - the breakthrough hole is invisible from the front.
- All three are cheap to fix.
- Text labels now help in the cut view but are noise in the hero view. §5 proposes a hierarchy and final wording.

---

## 1. MUST items from round 0: status

| # | Item | Status | Check |
|---|---|---|---|
| M1 | Geology column | **Fixed** (one small tweak: N4) | Verified on `cut.png` against `zd()` (60 px per model m): sandstone base 21 m at z −6.2 (y≈502 ✓); marl beds 26 m and 31 m (y≈562, 622 ✓); limestone beds 23.5 / 28.8 / 33.4 m ✓; limestone band 34.3–35.6 m with a thin marl skin ✓; water line 35.6 m (y≈802 ✓); watertight marl below, floor at 36 m cut into it ✓. Labels sit at 12 m, 27.5 m and 37.2 m, each inside its own layer ✓. Hewn shaft walls carry the marl bands ✓. Legend present ✓. Matches B p.14, fig.4-2, p.18, p.23, fig.5-24. |
| M2 | Digging direction | **Fixed in the facts; the story beat is weak** (N3) | The P5 heading runs from the shaft foot to the east face. The P4 heading runs from the west and stops at a 0.35 m septum (`SEPT_X0 = −0.97`). The west digger faces east with hammer and chisel ✓ (B p.26, p.29). The caption is factually right. The trickle ends at the puddle at the shaft foot ✓. |
| M3 | Labels in the engine | **Fixed** | Ruler 5–36 m with ticks at the right depths (25 m y≈550, 30 m y≈610, 36 m y≈826 ✓). "NOT TO SCALE / middle 30 m shown 5x shorter / (rings, figures and tools at true size)" sits between the break marks beside the shaft ✓. Plaque text present ✓ (illegible in the hero view, which is expected). |
| M4 | Origin of the hollows | **Fixed** | NOTES now says the hollows come from settled backfill (B p.17–18) ✓. No visitor-facing text repeats the old claim ✓. |

**Numbers on the plaque** (all ✓):

| Claim | Source or arithmetic |
|---|---|
| "about 36 m deep" | SSOT; fig.6-7 |
| "c. AD 131-140" | SSOT, from the P8 beam (felling ≈ 131) and service from ≈ 140 (B p.29, p.4) |
| "about 40 m³ … 2,000+ basket loads" | π·0.6²·36 ≈ 41 m³ solid, ≈ 57 m³ loose, ≈ 2,300 loads of 25 litres |

## 2. SHOULD items: status

| # | Item | Status |
|---|---|---|
| S1 | Torus narrowings and ladder | **Done in geometry, but the look is wrong.** See N1. Seven rings at 3–33 m, Ø 0.85 m inner, true size ✓. Foot ladder to a ledge at the 33 m ring, plus a top ladder ✓. Plumb cords at x ±0.35 pass the 0.425 m ring radius ✓ (B p.26: at most 80 cm apart). |
| S2 | Heap ≈ 70 m³ | **Done** ✓. Peak about 1.4 m, outer radius 5.6 m. |
| S3 | Plateau-edge scarp | **Open.** NOTES still says "gentle fall to the east". LiDAR: flat to +6 m east, then −2.5 m at +8 m and −3.4 m at +10 m. |
| S4 | Plumb lines | **Done, but hard to see.** The cords (r = 0.005 m) are under a pixel in the hero and faint in the cut, so the label points at something a visitor can't find. Make the cords r ≈ 0.012 and the bobs r ≈ 0.05, and give the bobs a dark iron colour that stands out against the floor. |
| S5 | Gallery profile 1.1 × 1.9 m, flat crown with rounded corners | **Done** ✓ |
| S6 | Two marl breakouts in the shaft wall (≈ Ø 2 m) | **Open.** Cheap once N1 is solved the same way (widen the shaft cutter at 26 m and 31 m). |
| S7 | Lamp niche with soot | **Done** ✓. The soot streak at the east face is a tall black bar and reads as a slot or door. Make it a soft grey smudge about 0.3 m high, fading upward. |
| S8 | Hammer and chisel | **Done** ✓ |
| S9 | Gallo-Roman clothing (hooded cape, trousers, mostly undyed, shoes) | **Open** (also listed under known gaps in CHANGES). The close-up still shows bright green, red and brown tunics with bare legs. |
| S10 | Windlass spokes instead of cranks | **Open, optional.** The crank arms now render grey and read as iron (`close.png`), which makes them look more modern. If they stay, make them wood-coloured. |
| S11 | Soil 1.5 m | **Done** ✓ |
| S12 | Clutter | **Done** ✓ (fire pit gone; 1 amphora, 5 logs, 2 stumps, 8 field stones) |
| S13 | Lawn vs. trampled earth | **Open, optional.** Still a lush lawn up to the heap toe in the hero view. |
| Pedagogy | P4 and P6 poles, strip map of the route | **Open.** This is now the biggest teaching gap (§4). |

## 3. New problems introduced in round 1

### N1. The shaft rings read as padded hoops, i.e. a lining (fix before sign-off; Teach H)

**What I see.**

- In `cut.png` and `hero.png` each narrowing is a rounded, light-buff "cushion" **wider than the shaft**.
- `half_ring()` has an outer radius of 0.66 m against a shaft radius of 0.6 m, so it pokes 6 cm into the section face.
- Its end caps on the section plane are shaded like the wall.

**Why it matters.** Visitors will read them as straw or timber hoops holding the shaft up. P5 is documented **unlined, bare rock** (B p.18, p.31). This undoes S1's message.

**Fix.**

- Make the narrowing part of the **rock**, not an object:
  - narrow the shaft *cutter* profile itself at each ring depth, from radius 0.6 to 0.425 m over about 0.3 m (a smooth pinch), so the boolean produces it;
  - remove the `half_ring` meshes.
- The section face then shows the opening pinching inward, painted in the section colours, and the far wall shows a shadowed rock lip.
- If you keep the meshes instead: set the outer radius to 0.6, delete the end caps, and use the hewn-wall colour with some darkening (AO).
- **Test:** a visitor should see "the hole gets narrower here", not "something is wrapped round it".

### N2. Ladders, collar logs and the plumb rod read as metal or concrete (Teach M)

**What I see.**

- The `wood_old` material renders **cool grey** in the engine.
- The ladders in the shaft look like aluminium.
- The collar logs and planks round the mouth look like **concrete pipes and paving slabs** (`close.png`).

**Why it matters.** P4 and P-1 today really do have concrete rings and slabs (B p.18, p.20), so visitors who know the trail will read the scene as the modern restoration.

**Fix.** Warm brown, weathered oak for `wood_old`, about `#7a5f45`, with lighter, greyer end grain. Give the bark a darker brown, as CHANGES already notes.

### N3. The breakthrough can't be seen (Teach H)

**What I see.**

- The `cut_hole` sits at y = 0.14–0.46, behind the section plane.
- From the front the septum is a plain strip of section paint. The west digger appears to hammer at a wall, so the story "two teams meet" is not visible.
- A grey oval artefact shows on the septum (the hole's boolean edges seen through the face).

**Fix.**

- Move the hole so it **cuts through the section plane**: centre at y ≈ 0.05, about 0.35 m wide and 0.3 m high, at the digger's chisel height (floor + 0.9 m).
- Give it a ragged outline and a few chips fallen on the shaft-foot side.
- Let the east-side lamp light spill through it, a small warm patch on the west digger. That shows "light from the other side" at a glance.
- Removing the hole fixes the artefact too.

### N4. The layered zone and the sandstone above it look the same (Teach M)

- From 21 to 35.6 m the background tint is the same light blue as the sandstone above; only the bands differ.
- In the hero view the boundary at 21 m isn't visible, so "a different kind of rock below" is carried only by the label.
- **Fix:** tint the li1 background toward the board teal by 25–35 % (e.g. a mix of `#bfdcf2` and `#c0e5da`). This matches fig.4-2, where the layered strata are a lighter, greener blue than the Luxembourg sandstone.

### N5. NOTES.md contradicts itself (internal; not seen by visitors)

These lines still need updating:

- "Strata … interface, which is also the gallery floor … weathered cover is about 2 m";
- "The model therefore has a gentle fall to the east";
- "Not shown: the torus bulges";
- "Equipment": lamp "on a ledge", "lean-to shelter with amphorae and a fire pit", "a 2.6 m drum".

Bring them in line with the assumptions section, so the next round isn't built from stale text.

### N6. Optional: let the heap show the layers in reverse (accurate, Teach M, cheap)

- The first 20 m dug out was buff sandstone. The last 15 m and the gallery were grey marl and limestone.
- The heap's **top and outer layer** would therefore be greyer and its core buff.
- The 30 % grey chunks added this round are already right in kind.
- Biasing the grey toward the heap's crest and the fresh tipping point gives a subtle "what came out last lies on top" story for curious visitors. It is not required.

### Checks that turned up no problems

- Gallery floor 0.4 m below the water line: OK. The floor is cut into the watertight marl (fig.5-24 puts the floor at the boundary; the 0.4 m is within drawing tolerance).
- Limestone band drawn on both sides of P5: OK as a simplification. It is documented on the P4 side; on the P6 side the gallery is "gradually intersecting" the marl.
- Plumb cords and hoist basket both in the shaft: they don't clash (basket x −0.19…0.29, cords ±0.35), which is plausible.
- Ladders stop at the rings: consistent with the "ledges for ladder platforms" reading.

---

## 4. Pedagogy (updated)

### Five key points: does the hero shot carry them?

| Point | Round 0 | Round 1 hero | Remaining fix |
|---|---|---|---|
| 1. How a qanat works (a line of shafts and a sloping tunnel carrying water to the villa) | missing | **still missing** | Ranging poles "← P4 · 32 m" and "P6 · 24 m →" at the ends of the cord. A strip map of the route on the plaque, with a flow arrow "water ← to the Roman villa". |
| 2. Shaft = way in and spoil route | strong | **strong**: ladders add "how they got down" | N2 (ladders must look like wood) |
| 3. Teams dig from shaft feet and meet | misleading | **right but invisible** in the hero (tiny caption, hidden hole) | N3. Optionally a small "→" arrow painted on each heading |
| 4. Water collects on a watertight layer | partial | **good in the cut**: water line, legend, "watertight marl" label, trickle and puddle. Weak in the hero: the water reads only as a thin line. | Add a short label on the line itself ("water seeps out here"); N4 tint |
| 5. Scale of the effort | partial | **much better**: a big heap, an honest ruler, "NOT TO SCALE" readable, the number on the plaque | — |

**Overall.** The *cut* view now carries points 2–5. The *hero* view carries 2 and 5 well, and 4 partly. Point 1 is missing from both, and it is the one a first-time visitor most needs. It costs two poles and one plaque line.

### Labels: helping or cluttering?

**Helping:**

- the three strata names;
- "NOT TO SCALE" with its second line;
- the ruler;
- the legend.

All read at a glance in the cut view and stay readable in the hero view.

**Cluttering in the hero view:**

- the two small notes beside the shaft (plumb lines, rings);
- the two-line story caption;
- the third "NOT TO SCALE" line;
- the legend line at the bottom.

At hero distance these become grey scribbles that compete with the figures.

**Recommended hierarchy.**

- **Tier 1, painted on the section (≤ 6 items):**
  - three strata names;
  - "NOT TO SCALE" + one line;
  - one water label on the dark-blue line;
  - one short story caption above the gallery.
- **Tier 2, small numbered markers ①–③ on the section, with the text on the plaque or in the app's tap/hover panel:**
  - ① plumb lines;
  - ② rock rings and ladders;
  - ③ legend about the colours.
- In the engine, Tier 2 can fade in only in the "cut face" camera.

**Wording rules for visitors:** no jargon ("li1", "septum", "two moments"); "east" with an arrow (→), since visitors don't know which way east is; at most about 12 words per label.

---

## 5. Proposed final wording

Everything below is checked against the sources.

**Plaque (brass, 3 lines)**

> **RASCHPËTZER · SHAFT P5**
> A Roman water tunnel being dug, around AD 131–140: almost 1,900 years ago
> 36 m deep, dug by hand: about 40 m³ of rock, more than 2,000 baskets, hauled up by rope

- Drop the duplicated "Shaft P5" on line 2.
- "(estimate)" can go into the app's info text.
- "around AD 131–140" keeps the SSOT dates; "almost 1,900 years ago" is 2026 − 135 ≈ 1,891.

**Section face, Tier 1**

| Where | Text |
|---|---|
| Upper rock | **Luxembourg sandstone** |
| Layered zone | **Layers of marl, sandstone and limestone** |
| On the dark-blue line, near the gallery | **Water seeps out here →** (or "Groundwater collects here") |
| Bottom rock | **Watertight marl: the water can't sink further** |
| Between the break marks | **NOT TO SCALE** / *The middle 30 m are drawn 5× shorter. People and tools are true size.* |
| Above the gallery (story) | **First all the shafts were dug. Then each team tunnelled east → to the next shaft. Here the team from shaft P4 breaks through.** |

**Section face, Tier 2** (numbered markers, with the text on the plaque or in a panel)

1. **No compass:** two plumb lines hung down the shaft to set the tunnel's direction.
2. **Rock rings** narrow the shaft every few metres; they perhaps held ladder platforms.
3. **Colours as on the trail panel:** blue is the sandstone, not water. The dark-blue line shows where the water collects.

**Ranging poles at the cord ends** (once added)

- West: **← to shaft P4 · 32 m**
- East: **shaft P6 · 24 m →**

**Strip map on the plaque** (once added): **The tunnel runs 720 m. Water flows ← west to a Roman villa.** Mark P5 with a dot labelled "you are here".

- "Roman villa" is the brochure's working hypothesis (B p.7, p.10). If you want to be strict, say "towards the Roman villa below".

**Wording notes, with sources**

- **"two moments shown together"** (and the composite moment generally): I now recommend moving it off the face and into the app's info text: "The P4 team's breakthrough and the P5 team's work at the far face are shown at the same time." It is honest but confusing on a museum label, and the scene is otherwise plausible.
- **"First all the shafts were dug"**: B p.26, "the shafts were sunk … simultaneously; they were then connected".
- **"perhaps"** for the platforms: B p.18. Do not write "were".
- **"36 m"**: keep it. The brochure text also gives 35 m; the app's info text can say "35–36 m".

---

## 6. For round 2 the advisor will check

1. N1: the rings are part of the rock, not hoops.
2. N2: wood looks like wood.
3. N3: the breakthrough hole is visible on the section plane.
4. The P4/P6 poles and the strip map (teaching point 1).
5. S3 scarp and S9 clothing.
6. Label hierarchy and the final wording above.
7. S4 plumb lines visible.
8. N4 tint.
9. NOTES.md cleaned up.
