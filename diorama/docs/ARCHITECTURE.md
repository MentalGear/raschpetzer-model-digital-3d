# Diorama architecture (round 4): Blender kit + data-driven engine

## The split

| | Blender (`build_diorama.py --kit --glb --lite`) | Engine (`diorama-build.js` + `diorama-rt.js`, three.js r187) |
|---|---|---|
| **Role** | Hand-made assets only | Everything that follows from data, built at load time (about 0.25 s) |
| **Produces** | `p5_kit.glb` and `kit_meta.json` | the full scene |
| **Content** | figures (cloth, crease and face paint baked into COLOR_0), windlass, baskets, tools, trees, shelter, logs, poles, groma, rocks/chips, lamps, the trickle | block faces, terrain top, spoil heap (with work platform and pads), shaft wall, both headings, septum and breakthrough, ladders and half-landings, hoist rope, plumb cords, plinth, plaques (strip map from shafts.json), all labels/cards, the painted ruler, the opening mask with its rim band |
| **Checks** | grip check (IK hand vs grip target, fail above 2 cm) and its own figure/terrain raycast | figure contact check (feet, body in ground, body through gallery walls, feet in the mud), overlap check (figure vs figure, figure vs props, through the cut plane), per-view screen check (figures behind figures or cards), scatter kept 0.25 m from feet |

Cycles renders are retired.

Rendering is on demand: `diorama-rt.js` draws a frame only when the camera, view, size or a toggle changes, never while the tab is hidden, and redraws for the flowing water at most 30 times a second while the camera is near the gallery (none at `?quality=low`).

## Single source of truth

**`data/diorama.json`** is the one config. Both sides read it.

| Key | What it holds |
|---|---|
| `STRATA` | `[{name, topM, baseM, color, pattern, label…}]`: the geology. The section shader is generated from it (`sectionGLSL()`), along with the hewn-wall colours and the tier-1 labels. Changing the sandstone base means editing one number here. |
| `compression` | top and bottom true-scale zones and the middle factor k; `bottomZone`: the bottom zone is deepened to hold the lowest ring, its ledge and the landing card (P5: 3.5 m, band 2.5–32.5 m); `bracket`: the painted "[" that spans the compressed band (offset from the ruler, tick and line weights, leader, the card it pairs with, the explanation lines, the clearance kept by the cut-view captions) |
| `terrain` | slope, noise bands, mouth flat, scarp per shaft |
| `heap` | radii, height, angle of repose 35°, gap, work platform, standing pads. Blender reads the same values, so props it places sit exactly on the engine's terrain. |
| `gallery` | height, widths, east working face, septum, hole, west tunnel width/blocks/fade, P4 distance |
| `shaft` | default diameter, first ring and ring spacing (assumptions), ring half-height, ladder rails, breakouts per shaft |
| `platforms` | the per-shaft evidence table from PLATFORMS.md, plus the label |
| `floor` | the construction-time gallery floor: seepage runnels (paths, widths, depths), the sump at the shaft foot, puddles, the floor label. The engine builds a wet-marl floor skin and the resin water from it (`buildFloor`). |
| `channel` | the water channel's dimensions (copied from `data/gallery.json`, checked by the validator), `builtAtThisMoment`, the hypothetical laid stretch in the P4 tunnel (`laid`, `buildChannel`: on the gallery axis, so only the back half is built: back wall, half slabs, a low ballast layer, plus `section`, a canvas plate in the cut plane with the cut faces and annotations, added beside the cards; `floorH` levels its bed, the P4 runnel ends at `laid.x1` and the water continues inside it), and the stockpile of channel stones on the surface (`buildStockpile`) |

| `figures` | the overlap check and placement fixes: what each figure holds (moves with it, may touch it only with the hands), grips, what it stands on, how deep floor figures may stand in the mud, loose stones pushed aside, and `adjust` (move / turn / swing / turn about a point / lay a tool flat on the floor, per kit node) |

`channel.laid.display` holds the **Laid channel** setting (`?channel=faint|on|off`, default faint). Faint builds the stretch with its own materials (`channel_stone_faint`, `channel_ballast_faint`) that `paintify` draws desaturated, washed toward a pale paper grey and outlined at the silhouettes; the section plate gets the same wash before its annotations, and the card gets grey ink and a dashed edge. Everything stays opaque, so nothing z-fights or shows through. Off drops the stretch and its card; the P4-tunnel runnel then follows `floor.runs[].pathWithoutChannel` to the west end, with a streaky dark wet margin (`withoutChannelLook`) so the water path still reads.

**`data/shafts.json`** is the app's own file, read at `../data/shafts.json` (one source, no copy). It supplies depth, diameter, surface elevation, roles (main/auxiliary) and modelPos for the strip map.

**Shared noise.** Blender and engine share one value-noise function: `vn()` in both languages (same hash as the GLSL `vnoise`). The terrain and heap functions are therefore identical on both sides, and the engine figure check reports foot gaps of 3–5 mm with no corrections needed.

## Shaft id parameter

`index.html?shaft=P1` builds the same scene for any shaft in shafts.json:

- **Depth:** `depthM`. If it is missing, it is estimated from `surfaceElevM` minus the gallery floor elevation, and the plaque says "(estimated)".
- **Strata:** converted through the elevation difference to the reference shaft (horizontal beds, a labelled simplification).
- **Compression:** the bottom true-scale zone follows the depth.
- **Rings:** drawn only where `narrowings.documented`.
- **Breakouts:** drawn per shaft.
- **Scarp:** per shaft (only P5 has one).
- **Strip map:** the "you are here" dot.
- **Kit pieces:** re-seated through their anchors.

## Shaft platforms setting

The setting is `?platforms=auto|on|off`, also available as a select in the UI bar ("Shaft platforms"). It follows PLATFORMS.md.

- **Auto (default):** a half-landing only where `platforms == "possible"`, which in the data is P5 alone.
- **On:** also on every main shaft whose entry is not "none", labelled "illustrative only".
- **Off:** no landing; the documented rings and the top and foot ladders stay.

In every mode:

- Landings are half-landings (planks on the ring ledge on one side), so the hoist path stays clear.
- There are no ladders or landings in the compressed middle: the bottom true-scale zone is deepened to hold the lowest ring and the landing (`compression.bottomZone`, PLATFORMS.md section 3a).
- The landing card reads "landing: possibly (brochure p.18)".

## Kit anchors

Every top-level kit node carries `extras.anchor`, which the engine uses to re-seat it:

| Anchor | Meaning | How the engine places it |
|---|---|---|
| `surface` | on the shared terrain | as is |
| `floor` | in the gallery | shifted to this shaft's gallery floor |
| `hoist` | the basket on the rope | shifted to its depth fraction |

Figures also carry `extras.fig` and `extras.support` (`ground` or `floor`).
