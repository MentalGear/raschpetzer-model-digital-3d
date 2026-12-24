# Critic review: round 4 (engine-from-data + Blender kit)

## Scores: "looks like a photo of a real diorama" (out of 10)

| shot | r2 | r3 | **r4** | note |
|---|---|---|---|---|
| hero | 6.5 | 7 | **7** | the tunnel story is clearer, but the labels went faint and there is a corner notch glitch |
| cut | 6 | 6 | **6.5** | best pedagogy yet; the rim outline, the septum and a cyan glitch hold it back |
| close | 6 | 6.5 | **6.5** | the grips are fixed; the grade is murkier and the figures are unchanged |

The architecture is right:
- one `diorama.json`;
- shared noise, giving engine foot gaps of 3–5 mm;
- shaft id and platform switches;
- the figure check passes 11/11 and every grip is at 0.0 cm.

The remaining tells are almost all **[E]** and cheap.

## Ship verdict

- **Hero: ship** after two quick [E] fixes: label ink and weight (issue 4), and the west corner notch (issue 2).
- **Cut: ship** after [E] issues 1, 3 and 6: the rim outline, the septum and hole, the cyan patch, and the ruled joints.
- **Close: not yet.** The faces and capes are [K] work that was not done this round.
- **`?shaft=` parameter:** do not expose it to users until the story strings and neighbour geometry come from data (issue 8). It currently tells a false story for P1.

## The five specific checks

### 1. West tunnel exit in the hero: it reads as a **glitch**, a bitten-off corner, not an open tunnel

**Evidence (`critic/round_4_hero_westexit.png`):**
- The tunnel breaks through the block's west side face, so the crisp block corner has a rectangular notch.
- Through it the key light floods the last metres. The interior that is "faded to dark" in the cut view is lit pale grey in the hero, because light enters from the open side.
- The side face is not painted as a section around the hole, so there is no rim and no strata.

In the cut view the same end reads correctly: it fades to black on the left (`round_4_westtunnel_cut.png`).

**Fix [E].** Do not open the side face. Physical cut-away models keep the block intact.
- End the tunnel 0.3 m inside the west face.
- Make the fade an albedo fade to black over the last 5.5 m, not a lighting fade, so the key light cannot lift it.
- Close the end with a black (unlit, `emissive` 0) end-cap.
- Optional, for consistency: on the west side face, paint the tunnel's cross-section as a dark arch with the rim band, because that face is a section too.
- The "← tunnel from shaft P4 (32 m)" card carries the "continues" message.

### 2. Breakthrough and re-posed digger: **the digger reads, the breakthrough does not**

**What works (`round_4_breakthrough.png`):** the digger now kneels forward toward the east, and the chisel is on the rock.

**What doesn't:**
- The 22 cm septum on the cut face is a 13-px pale-grey vertical strip with a curved top where it meets the crown. It reads as a **drainpipe or pillar**, not rock.
- The ragged hole is not visible as an opening: there is no dark void, and the warm P5 light does not read through it.

**Fix [E]:**
- Give the septum the hewn-rock albedo, rim band and fine relief of the walls.
- Show the hole on the cut face as a dark `#1c1610` ragged void, at least 0.35 × 0.30 m (21 × 18 px), with 4–6 chips on the floor below.
- Raise the P5-side light inside the hole's frustum to about 1.5, so a warm glow and a 1-px rim light show the opening.
- Drop the septum's crown fillet, which is what makes the pipe "elbow".

### 3. East working face: **half-way there**

**What works (`round_4_eastface.png`):** the 14° slant, the chip pile and the swing pose sell "digging here".

**What doesn't:** the face itself is a smooth, pale, evenly lit slab with two straight lines. It reads as a door or panel, not freshly broken rock.

**Fix [E]:**
- Displace the face ±4 cm at λ 0.3 m, with pick-strike pocks (rows of 3–5 cm cups, normal only).
- Give it a darker, fresher albedo (fresh limestone is greyer and less weathered: `#b0a891`).
- Add a lit-side highlight only where the lamp faces it.
- Drop the two straight lines; the bedding joints must not cross a fresh face as ruled lines.

### 4. Hero labels: **yes, too faint**

**Evidence (`round_4_labels_r3_vs_r4.png`, `critic/labelcontrast.py`):**

| label | round 3 Weber contrast | round 4 |
|---|---|---|
| "NOT TO SCALE" | 0.43 | **0.30** |
| "Layers of marl…" | 0.54 | **0.32** |
| "Watertight marl…" | — | ink about 125 on card 184 |

The new font is a light-weight grey sans, and the r3 cards' drop edge is gone.

**Fix [E]:**
- Font weight 500–600 (or the r3 humanist sans), ink `#1f2328`.
- x-height +10 %.
- Restore the card thickness and contact shadow.
- **Target:** Weber ≥ 0.6 on the tier-1 labels.

### 5. Extra shaft (P1): **geometry is consistent, story is not**

**Consistent:**
- strata shifted (sandstone base at about 15 m);
- "middle 24 m drawn 5× shorter";
- "30 m: gallery floor";
- no rings (none documented), so no landing;
- the plaque says "SHAFT P1 … 30 m deep … 34 m³ … 1,600 baskets";
- the ruler, water line and labels all re-flow.

**Inconsistent:**
- The cut still says "← tunnel from shaft P4 (32 m)" and "Here the team from shaft P4 breaks through."
- It still builds a P4-side tunnel with a breakthrough septum.
- The surface signs still point to P4 and P6. P1's neighbours are different, so this is a false statement, not just a stale one.

**Fix:** see issue 8.

## Outline and banding measurements

Scripts: `critic/outline.py` and `critic/bands.py`. Cut view, 60 px = 1 m.

| metric | r3 | **r4** | target |
|---|---|---|---|
| shaft left edge, compressed zone: low-frequency wander (std, λ > 40 px) | 0.43 px | **1.77 px** (≈ 3 cm) | 3–4 px (the claimed ±12 cm would give about 7 px) |
| shaft left edge p5–p95, incl. notches | 4 px | 8 px | — |
| east crown RMS / pick-scale | 6.9 / 1.3 px | 6.5 / 2.5 px | good |
| floors | 0.4 px | 0.7 px | 1–2 px (mud layer still thin) |
| east end edge RMS / pick-scale | 8.5 / 2.8 px | 5.6 / 1.4 px | slanted: good |
| shaft banding ratio (band : texture) | 1.63 | **1.35** (period now 50 px, the notch shadows) | < 0.8 |
| **rim profile across the shaft edge** (row 400) | step 182 → 150 | **182 → trough 72 → 155** | no trough |

The rim band, new this round, is a 5-px dark trough down to 72 between a face at 182 and a wall at 155. At every opening it reads as a **soft ink outline or drop shadow**: a graphic effect, not a rock edge (`round_4_breakthrough.png`, `round_4_eastface.png`).

## Top 8 issues, ranked

1. **[E] The opening rims read as an ink outline, and the outline noise is still weak.**
   - **Rim:** replace the dark gradient with a *lit bevel*: a 1-px light lip on edges facing the key light (N·L), a 1-px dark crevice, then the hewn-rock texture for 6–10 cm. No smooth gradient. The trough must not drop below the wall albedo × 0.7.
   - **Wander:** raise the low octave until std is ≥ 3 px. Check that the drawn-space noise is not damped in the compressed zone.
   - **Banding:** use lighter notch AO (×0.85, not ×0.6) and a wider bands.py strip (738–760) to confirm a ratio below 0.8.
2. **[E] West corner notch.** See check 1.
3. **[E] The septum reads as a pipe, the hole is invisible, and there is a cyan glitch.**
   - Septum and hole: see check 2.
   - **New artefact:** a flat teal rectangle of about 0.4 × 0.25 m at the shaft foot, right of the ladder, plus a vertical teal line at the septum (`round_4_cyan_patch.png`). The section paint shows through a gap between the shaft wall, crown and septum, or the opening-mask plane is z-fighting.
   - It is present in all three cut stills, including P1.
   - **Fix:** close the gap, or render the mask with `depthWrite` and polygonOffset.
4. **[E] Hero labels too faint.** See check 4.
5. **[K] Figures: faces still blank, capes poked through, lampshade capes.**
   - **Evidence (`round_4_zoom_receiver.png`):** two orange skin dots show through the receiver's cape at the shoulders (interpenetration). The cape is still a hard trapezoid. The faces show only a faint nose and brows. Tunics are still tubes.
   - **Grips are fixed** (`round_4_zoom_crank.png`): the crank turner's hands are on the handle.
   - **Fix:** the r3 [K] list still applies:
     - a 128² face decal;
     - a cape with folds plus a Shrinkwrap offset of 0.01;
     - cloth-sim tunics;
     - an MPFB2 CC0 base for the anatomy.
   - Add a [K] check: zero body vertices outside the cape/tunic shell, using an inside test along the vertex normal.
6. **[E] Gallery walls look like ruled paper, and the east face looks like a door.**
   - Bedding joints every 0.42 m are perfectly straight, evenly spaced and run the whole length (`round_4_westtunnel_cut.png`).
   - **Fix:** spacing 0.25–0.6 m, waviness ±3 cm at λ 1–2 m, joints breaking off every 1–3 m, joint darkness ±40 %, and vertical fissures offset per course so they read as blocks.
   - East face: see check 3.
7. **[E] The close-up grade is murky.**
   - **Evidence:** p98 0.68, mean luminance 0.40, dark fraction 0.13 (r3: 0.71 / 0.43 / 0.09; refs: p98 0.96). Vegetation saturation is 0.75 (target ≤ 0.62), driven by the grass tufts.
   - **Fix:**
     - a per-view `toneMappingExposure` (close +0.2 EV);
     - grass tuft instance saturation ×0.8;
     - let the key light reach the windlass top: check the key shadow from the heap on the platform.
8. **[E] Shaft-id story and landing are not data-driven or legible.**
   - **Story strings:** move every caption, sign and the incoming-tunnel geometry to `diorama.json` per shaft (`neighbours: {west: "P0", east: "P2", distM}`, `breakthrough: {from, side}`). When there is no data, show the generic caption "Each team tunnelled toward the next shaft" and no breakthrough.
   - **Landing:** in Auto the half-landing is a 2-px line under the 33 m ring, and its card has an x-height of about 4 px (`round_4_platforms_on_off.png`). Draw 4–5 planks 8 cm thick with gaps and a shadow, and word the card for the public: "maybe a resting landing". Keep the source on the plaque, not on the face.

**Carried over [K], still open:** trees (armature, merged dome, crown base at 30–35 %), and spoked windlass S10.

## Files

All in `critic/`:
- `round_4_crop_*.png`
- `round_4_hero_westexit.png`
- `round_4_breakthrough.png`, `round_4_eastface.png`, `round_4_westtunnel_cut.png`
- `round_4_cyan_patch.png`
- `round_4_labels_r3_vs_r4.png`
- `round_4_platforms_on_off.png`
- `round_4_zoom_crank.png`, `round_4_zoom_receiver.png`
- `metrics_round_4.json`
- new script: `labelcontrast.py` (label ink/card Weber contrast)
