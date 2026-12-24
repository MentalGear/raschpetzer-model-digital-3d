# Round 6 (final): changes

The final deliverables are in `diorama/final/` (see README.md there). Sources are snapshotted in `snap/`. No repo edits.

## A. P5 polish

1. **Gallery and tunnel walls:** the masonry look is gone.
   - No vertical joints and no ruled courses.
   - Three bedding planes at about 0.5 m spacing, wavy, with a 2.5% dip along the tunnel, breaking off every 1–3 m and varying in darkness.
   - Diagonal pick-scar relief (in the normal map) on all gallery walls.
   - The fresh east working face is unchanged.
2. **Hero labels:** focus moved to the middle of the cut face (B(1, 0, −5)), aperture 11 → 7 px, max CoC 21 → 14 px. All face labels are sharp; trees and plinth still blur.
   - Tier-1 cards (size ≥ 0.3) are now weight 700; "NOT TO SCALE" is 15% larger.
   - Contrast: "NOT TO SCALE" 0.43 → **0.73**; "Luxembourg sandstone" **0.67**.
   - No sharp overlay pass.
3. **P6 sign:** the east ranging pole moved to the top of the scarp (x 5.7; `signs` block in data, read by both Blender and the engine). The board reads "shaft P6 · 24 m →" in full.
4. **Breakthrough hole:** the septum and rim rock now use the gallery limestone colour.
   - Hole walls: albedo ×0.45, plus warm emission growing toward the P5 side, so lamp light reads as spilling through.
   - The P5-side light is 2.2 and sits in the hole mouth.
5. **Landing card:** now reads "maybe a ladder landing".

## B. Data aligned with the main app (data/geology.json @ e3447b8, PR #106)

- `li2BaseMasl.uncertaintyM` = 3.
- **Soil cover per shaft:** new `coverAtShaftM` = {P5 1.5, P6 11.1}, plateau default 2 m. STRATA soil uses `baseFrom: coverAtShaftM`, and the strata top clamps to it.
- **Water:** now `drainedLevel` ("gallery floor"), `seepageLevel` (text) and `seepageLevelAboveFloorM` 0.4. The engine's seepage line is floor − 0.4 for any shaft (35.6 m at P5, unchanged).
- **Marl beds:** new `marlBedsMasl` (the three fig.5-5 beds). The engine derives the depths per shaft as surface − bed mid: P5 = 26.61, 27.48 and 30.20 m.
  - The breakouts sit on beds 0 and 2.
- `_alignedWith` records the source commit.

## C. Backlog

Written to NOTES.md, section "Backlog".

## D. Package (`diorama/final/`)

- hero, cut and close at 1600×1000, plus @2x.
- `turntable.mp4`: 6 s, 960×600, 144 frames at 24 fps, engine, DPR 1.
- `compare.png`: local only; contains the reference photos.
- `README.md`, `rt_log_stills.json`.

## Checks (final stills)

| metric | r5 | final | target |
|---|---|---|---|
| labelcontrast, hero "NOT TO SCALE" / "Luxembourg sandstone" | 0.43 / 0.72 | **0.73 / 0.67** | ≥ 0.6 ✓ |
| outline, compressed-zone shaft wander RMS (L / R) | 7.8 / 9.8 px | 7.4 / 10.0 px | ≥ 3 ✓ |
| outline, floors | 0.71 / 0.79 | 0.67 / 0.80 px | 1–2 px ✗ (unchanged) |
| bands.py ratio / wall-following ratio | 1.44 / 1.46 | 1.42 / 1.46 | < 0.8 ✗ (open; see r5 notes) |
| greens, hero / close saturation | 0.61 / 0.72 | 0.60 / 0.71 | ≤ 0.62: hero ✓, close ✗ |
| close: p98 / mean L / dark fraction | 0.70 / 0.42 / 0.116 | 0.70 / 0.43 / 0.119 | — |
| engine figure check | 11/11 | 11/11 (gaps −4…5 mm, 0 through walls) | ✓ |
| grips | 0.0 cm | 0.0 cm | ✓ |
