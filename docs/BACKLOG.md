# Backlog — Raschpëtzer Qanat visualization

Planned / deferred ideas for `index.html`.

## Next — integrated map & data layers (geoportail.lu)

All layers below are Luxembourg open data (geoportail.lu WMTS / WMS / WFS), so each
plugs into the existing bake pipeline: raster drapes via `scripts/bake-ortho.mjs`,
vector features via `scripts/bake-vectors.mjs`.
**Done so far:** base layers — Contour lines · Topographic map (`topomap`) · Satellite
(ACT 2019) · Winter leaf-off (2019) · Historical (1967) · LiDAR relief (hillshaded DTM
2019). Overlays — Aquifer extent (`GE.Aquifer`) · Official contours (`EL.ContourLine`) ·
Spot elevations (`EL.SpotElevation`) · Break lines (`EL.BreakLine`). Vectors — surveyed
springs + boreholes (WFS) · surveyed P-4 overflow resurgence. UI — compass widget,
animated timeline, clickable spots + GPS.

### Tier 1 — highest value (serve the science / retire "illustrative" caveats)
- ~~**LiDAR hillshade / local-relief model**~~ — DONE ("LiDAR relief (2019)" base layer,
  `scripts/bake-hillshade.mjs`). Follow-up: a true LRM / slope render would sharpen the
  shaft-funnel depressions (P-2 / P-3 / P-6A) further than the default hillshade.
- **Surveyed geological faults** (`ge:GE.GeologicFault`) — would replace the ILLUSTRATIVE
  horst faults, BUT the WFS has zero faults within ~3 km of the qanat (nearest ~3.9 km,
  checked 2026-07-02): the Pëtschend horst faults are below the national map's scale, so
  the illustrative faults stay. A regional-geology **map** drape (WMS) is still possible.
- ~~**Aquifer extent**~~ — DONE (`GE.Aquifer` overlay, `scripts/bake-overlays.mjs`).
- **Watercourses + catchments** (`hy` WFS) — the Alzette + tributaries and the catchment
  polygons. NOTE: watercourses come as polygons (area), so drape as filled/outlined
  ribbons on the terrain, not polylines.
- ~~**Forest paths toggle**~~ — DONE via **OpenStreetMap** (`scripts/bake-paths.mjs`,
  highway=path/track/footway/bridleway) — geoportail has no clean path vector (only the
  `topo_tour_20k` tourist raster). Swap to `topo_tour_20k` if a geoportail-only source is
  preferred.

### Tier 2 — context & storytelling
- ~~**Historical ortho**~~ — DONE (1967 base layer). Follow-up: a multi-epoch ortho
  slider (1967 → 2025) tied to the timeline would show land-use change over the plateau.
- ~~**Topographic base map**~~ — DONE (`topomap` base layer).
- **Borehole logs** — upgrade the current surface markers to real cores if depth/log
  data becomes available (the WFS `GE.Borehole` carries no depth attribute today).

### Tier 3 — niche
- Infrared ortho (`ortho_irc`) for vegetation/moisture · land cover (forest vs open —
  explains where the LiDAR DTM sees ground) · flood hazard / Alzette floodplain (the
  valley / villa-recipient end) · geophysics grids
  (`ge:GE.RectifiedGridCoverage_GEOPHY…` — gravity / magnetics).

## Data-honesty decisions (removed from the visualization)

- **Surveyed springs (WFS) removed.** The geoportail.lu WFS spring points near the qanat
  could not be corroborated to survey accuracy against the primary source, so showing them
  as fact was misleading. The "Springs (surveyed)" toggle and the schematic "Haedchen
  source" marker were removed. If re-added, label the positions as *approximate* — the WFS
  spring coordinates may be inaccurate.
- **Boreholes (WFS) removed.** The `GE.Borehole` WFS features carry no depth / log data and
  rendered as bare surface markers that conveyed nothing; the "Boreholes (surveyed)" toggle
  was removed.
- **Shaft surface state (mesh vs. solid cap).** Researched the present-day shaft heads: the
  **10 excavated shafts carry a physical surface cover** — modern **metal lids** (P5 windowed,
  P-4 windowed), plus **P4**'s documented **concrete slab cap** (Brochure 2018 p.18). Any such
  cover renders as a **SOLID** surface cap: P1, P4, P5, P6, P7, P8, P9, P-1, P-4, P-5. The
  shafts with **no** present-day cover render as a **mesh**: the unexcavated / backfilled ones
  (P0 surface-panel only, P2 & P3 still backfilled, P-5A & P-7A restored/sand-filled) and the
  postulated ghosts (P-2 / P-3 / P-6A). Recorded per shaft as `surfaceState` +
  `surfaceCase` in `data/shafts.json` (source `site-surface-state`).

## Open — UI / interaction

- ~~**Timeline slider — hidden for now**~~ — DONE: re-exposed with animated playback
  (Play/Pause sweeps the era-weighted axis; rebuilds only on state change), clickable
  event bands (snap-to-event), axis tick labels (131 AD / 350 / 1913 / present), a
  playhead, and a "Present" jump. Follow-up: a small per-era legend/caption could make
  the six event kinds legible without hovering.

- ~~**Measure tool — hidden for now**~~ — DONE: re-exposed and verified (markers +
  two-point readout work).

- **Rework the guided tour.** Developer mode only. It now plays on the title-screen player
  (`tourFromShafts`: one stop per `geo`-placed shaft, its notes, depth and floor as the
  caption; the player's dots, keyboard and take-over). Still to do before showing it to
  visitors: narration written for them, and whether it should stop at the end instead of
  looping.

- **Detailed qanat / gallery modelling (recommended approach).** Currently the conduit is a
  single tube through the shaft bases. Add an *optional* higher-fidelity layer, LOD-gated
  and cited, built from the SSOT — not free-modelled from the photos:
  1. **Cross-section-driven gallery.** Sweep the documented profile per section
     (`gallery.sections`: rectangular → trapezoidal → wide → triangular → backfilled) along
     the georeferenced centreline, with the channel (`channelHeightCm`/`channelWidthRangeCm`),
     cover slabs and ballast as sub-parts. Drive dimensions from bare SSOT scalars so it stays
     validate-gated.
  2. **Shaft mouths + true depths** as real cylinders at surveyed diameters, funnelling into
     the gallery, with the two documented steps (P4 1.0 m, P6 1.2 m) as real geometry.
  3. **Overflow / lateral (deviation) channel** at P‑4 (`gallery.overflowChannel`) as a short
     branch off the weir — separate toggle.
  4. Keep it a **toggle / zoom-LOD** so the honest schematic stays the default; label the
     detailed view "reconstructed profile (Brochure 2018), not surveyed geometry" as paradata.
  Rationale: faithful to the primary source and inspectable, avoids inventing geometry the
  brochure doesn't document.

## Open — expert-review backlog (2026-07-02)

Deferred items from the four independent expert reviews (archaeology / hydrogeology
/ geodesy / geophysics). Items #1 (honesty note → modal), #5 (multi-anchor floor)
and #7 (CRS registry + spacing invariant) are being actioned separately.

### Hydrogeology / subsurface
- **Water table = perched pre-construction surface + drawdown.** The current single
  flat groundwater line is the *drained* state; add the perched pre-construction
  water table (arcs mounding into the sandstone between shafts, fig 4‑2 / 5‑3) and
  show the vertical gap the qanat lowered as *drawdown*. *(geophysicist + hydrogeologist — highest-value geology fix)*
- **Render the Pëtschend horst + bounding N/S faults** (fig 4‑3): the fault structure
  is in `geology.json.structure` but not drawn, so the Dauvebur / Op‑der‑Rëll springs
  have no visible cause. Even an annotation/inset would help. *(hydrogeologist + geophysicist)*
- **Fix the Keuper stacking / li1–ko labelling** in `addGeology()` so the fig‑4‑3
  order (li1 marl → thin ko mudstone → thick km3) is honest, not conflated. *(hydrogeologist)*
- **Show the ~2 % SE dip on the internal contacts** (or state on-screen that they are
  drawn parallel and the true dip is suppressed). *(hydrogeologist)*
- **Distinguish the perched saturated-zone lens** within the sandstone from bulk dry
  sandstone (fig 4‑3 cyan wedge). *(hydrogeologist)*
- **Thicken the weathered cover eastward** (cited 2→10 m into Haedchen) instead of a
  flat 2 m. *(geophysicist)*

### Archaeology
- **Render the auxiliary channel (P‑5A/P‑7A) as detached** — higher, dry, "no
  relationship discovered" (fig 5‑14) — not continuous with the main tube; surface the
  caveat on-model. *(archaeologist — highest-value archaeology fix)*
- **P1 stacked sounding gallery** (~20 m, channel-less) + the two construction theories. *(archaeologist)*
- **Construction-history caveat / alignment markers**: the drawn conduit is idealized;
  note the documented deviations (up to 3 m P4–P5) and the P7–P8 counter-excavation
  meeting point. *(archaeologist)*
- **Ghost-mark the postulated shafts P‑2/P‑3/P‑6A** as faint surface pins ("inferred
  from spacing") so the hypothesized downhill line is visible, not absent. *(archaeologist)*

### Geodesy / geophysics / data
- **Densify the corridor mesh** — *done for now*: the grid was doubled to 80×44
  (3520 nodes, `sample-2026-07-01` run, 4411 total points on file). Further densification
  toward native 0.5 m along the qanat axis + resolving the shaft-mouth funnels remains
  open. *(surveyor + geophysicist)*
- **LiDAR hillshade / local-relief layer** off the native 0.5 m DTM to hunt the funnel
  depressions of the unlocated shafts (cheapest non-invasive test of the spacing inference). *(geophysicist)*
- **Document geophysical-validation avenues** (microgravity for the void gallery; ERT for
  the sandstone/marl interface + backfilled shafts) as a "how to test this model" note. *(geophysicist)*
- **Note the flat-water-table simplification** in `pd-strata-render` until the perched
  table is modelled. *(geophysicist)*
- **Reconcile the LiDAR vertical datum** (NG95/EVRF) with the brochure's "m a.s.l." in one
  line of provenance. *(surveyor)*

## Kiosk — lenses & storytelling (2026-09-26)

For the physical display in front of Maison Dufaing (title-screen tour, `attract` in index.html).

- **Lens buttons A–E (physical + on-screen).** Coloured buttons on the outside of the
  showcase vitrine, mirrored as a matching row of coloured buttons along the bottom of the
  screen. Each one starts a *lens*: one Raschpëtzer, seen through a different expertise,
  e.g. A Geology & water · B Roman builders (how it was built and used) · C Rediscovery
  (1986 → today) · D Kids · E The site today (visit, opening hours, walk).
  - Hardware: arcade buttons on the vitrine wired to a USB keyboard encoder inside it (they
    arrive as keys A–E, no drivers). One colour and one letter per lens, identical on the
    vitrine and on screen.
  - **Kids lens** (its own button, placed low enough for children to reach): follow a water
    drop through the qanat — soaking through the sandstone, dripping into the gallery,
    flowing downhill to the spring — told by a friendly guide character in short sentences.
    Big, playful visuals (the x-ray cut, a "how deep is P5? — as tall as 12 houses" scale
    comparison), a couple of "press the button when you see the shaft!" moments, and a
    closing prompt to go and find the real P5 cover with its light button. Shorter (~60 s)
    than the adult lenses, with simple vocabulary checked in all four languages.
  - Audience level is a property of each lens (not a global switch), so a kid can press
    one button and get something made for them.
  - A lens = the tour-shot format (camera pose, reveal, POI, caption) plus a per-lens
    layer preset (geology, x-ray, timeline year, …) defined as data (`data/lenses.json`), so
    domain experts can write lenses without touching code. ~60–120 s each, then back to the
    title loop; ← / → step through its stations; the idle timeout returns to the loop.
  - Keep the on-screen row visible during the attract loop ("press a colour"), label it in
    FR/DE/LB/EN (multilingual captions per lens).
  - **Chapters inside a lens.** Each lens is split into named chapters (e.g. Rediscovery:
    1986 the first shaft · 1990s the gallery · 2000 the visitor's gallery · Today). Along the
    top of the screen, a segmented status bar: one segment per chapter, filling as it plays,
    with the current chapter's title — so viewers always know where they are and how
    long is left.
  - **Buttons are soft keys.** The same five physical buttons change meaning with context,
    and the on-screen row directly above them always shows what each does right now (like
    an ATM). On the menu: A–E = choose a lens. Inside a lens, a fixed mapping for every
    lens, e.g. **A ◀ previous chapter · B ⏸ pause / resume · C ▶ next chapter ·
    D ⌂ back to the menu · E language** (or E = "tell me more" on chapters that have a
    deeper layer). Keep "back to menu" on the same button in every lens, and hold any
    button for 2 s as a universal "back to the menu".
  - Lenses without content yet show a "coming soon" card, never a dead button.
  - Keep it to five buttons at most; consider folding "Visit today" into a closing panel
    shown at the end of every lens ("go and see it": the P5 cover and its light button,
    the car park, the opening hours) and freeing that button.
  - Decide early whether the kiosk has sound: a kids lens wants voice/sound effects, but a
    kiosk on a public square may need to work silently with captions only.
  - Have the kids' texts reviewed by a teacher (e.g. the Walferdange school) in all four
    languages; simple language is harder than it looks.
- **Title-screen wording: understandable, about water, a little mysterious.** The name
  RASCHPËTZER stays as the title (it's what the signs up the hill say); the line under it
  is the hook. Now (2026-09-28): subtitle *"Ancient Roman waterway"*, and under it a
  gold line of short facts taking turns every 9 s — "Still carrying water after nearly
  1,900 years" · "Shafts dug by hand up to 36 m into the hill" · "Rediscovered in 1986 —
  open to visitors" (each backed by the SSOT). Wanted but NOT yet used: *"best preserved
  (Roman qanat) north of the Alps"* — add it once a citable source is in
  `data/sources.json` (brochure page / publication); "almost 2,000 years" was softened to
  "nearly 1,900" (built c. AD 130–140). Earlier: *"The Romans' hidden water"*.
  Alternatives to try on passers-by:
  *"Where Roman water still flows"* (true: diverted qanat water still runs out at the
  spring) · *"A Roman secret under the forest"* · *"1,800 years of hidden water"* ·
  *"The Romans' hidden treasure: water"*. A rotating teaser question can replace the
  kicker line ("Who dug 36 m into the hill — and why?"), and each lens can have its own
  hook. Translate with the same tone, not literally: FR *« L'eau cachée des Romains »* ·
  DE *„Das verborgene Wasser der Römer“* · LB *„D'verstoppt Waasser vun de Réimer“*
  (LB to be checked by a native speaker).
- **Use the terrain's edge (the clip-off margin) instead of the trench, sometimes.** Today the
  context terrain just stops in a hard line against the dark background. Two cheap ways to
  make that edge mean something:
  - *Diorama block:* give the whole context block geological side walls (the same strata
    maths as `strataColumn` / the trench walls, sampled every ~20 m along the four edges:
    ~4 × 150 columns, one mesh, built once). The landscape then reads as a cut-out museum
    model, and the edge teaches the layer cake (sandstone over marl) everywhere.
  - *Slice reveal:* for some shots, move the block's front edge itself to the qanat line with
    ONE clipping plane across the whole landscape (the south half disappears) and show the
    strata wall along that line, with the gallery and shafts exposed in it. Cheaper than the
    4-plane trench and more dramatic in wide shots; the trench stays for close-ups, where
    removing half the world would feel like too much. Could alternate per loop with the
    trench / split reveal (`attractReveal: 'slice'`).
  - Alternative for the far edges: fade the terrain into the background (edge vignette or
    distance fog tinted to the background colour) so the border never shows as a line.
- **Title tour — done 2026-09-26 (for reference) and open follow-ups.**
  - Done: slice reveal (Settings → "Reveal the qanat by": *Slice (wide) + trench
    (close-ups)* is the default; *Trench*, *Slice*, *Split screen* selectable) · soft fade of
    the town context into the background at its border (Settings, on) · blur behind the
    title & captions (plain backdrop blur, Settings, **off** by default) · far view: small
    model labels hide and the gallery shows as a bold glowing x-ray line · see-through
    buildings with ONE rule, per building: a building turns into a translucent GHOST (since
    2026-11-24 an x-ray-glass silhouette, no wireframe lines) when, on screen, it covers a
    visible marker's orb or the foot of its stalk and stands in front of it, or when it is
    within ~25 m of the camera; hysteresis + a ~0.35 s crossfade per building stop the
    popping (the earlier circular fade looked wrong) · ghost town (2026-09-29, Settings, on): every town
    building is a faint outline except the landmarks — buildings within `buildingRadius` of
    the town hall, sports complex, castle and station (data/poi.json) stay solid and
    textured; the church and other significant buildings can be added the same way (a
    landmark entry with its position and radius) · 2026-09-29: church added (OSM 'Trinité'),
    the castle landmark now covers the whole IFEN campus (buildings B01–B12, `buildingBox`),
    ghosts are GREY translucent silhouettes (2026-11-24: no wireframes; a building that is only
    ghosted because it is in front of a marker is lighter and fainter) · the town-flight keys moved ~120 m
    further back from the site and 20 m higher; path timing "same time per stretch" so the
    long climb doesn't rush the town part · marker orbs never float lower than 24 m above their ground,
    so they stay above the roofs up close · the tour opens with ONE continuous flight that
    always looks at the Raschpëtzer up the hill: from "You are here" it drifts back over the
    town hall and sideways over the sports complex Prince Henri — low enough that each one's
    orb and roof pass through the lower part of the frame, no stops and no extra captions —
    and takes off toward the plateau · the overview moved to the end of the loop · the POI
    fly-bys run P5 → visitor's gallery → spring → P-4 → Dauvebur → car park (the car park
    last, as "how to get there", 2026-09-28) · a station photo
    card (lower right) per tour stop.
  - **Photos wanted** (stand-ins marked `tourPhotoPlaceholder: true` in data/poi.json):
    the kiosk square / Maison Dufaing, town hall, sports hall, Dauvebur spring; optionally
    castle and station if they become tour stops, and a better view of the visitor's
    gallery entrance. Landscape 16:10, ≥ 1600 px wide, with author + licence.
  - Check the kiosk marker's exact spot on site: it stands in the open ~4 m from the
    nearest building (ACT 2023), but from the tour's camera a house in front hides its
    foot — the see-through handles that, a site check would confirm the position.
  - Town flight: check on the real screen that the pace (~33 s) feels right and that the
    kiosk marker reads in the first seconds; the path heights/distances are in
    `buildAttractShots` (`behind(point, metres back, metres up)`).
  - Placeholder photo cards are large; hide them instead (show no photo) if they look
    unfinished on the kiosk before the real photos arrive.
  - Tour length is ~2 min; consider trimming the POI fly-bys to the four with photos, or a
    shorter loop for the attract mode and the full version as a lens.
  - Station photos could get a slow Ken Burns zoom, and a second photo per stop could
    alternate on long stops.
  - Diorama side walls for the whole context block (see the terrain-edge entry) remain an
    option on top of the soft edge.
- **Stepping through the POIs while exploring — DONE 2026-09-28.** Select any point of
  interest (tap its orb): the inspector now has "◀ Previous · n / N · Next ▶" buttons;
  ← / → do the same on a keyboard. Order = "You are here", then the tour order (P5 →
  visitor's gallery → spring → P-4 → Dauvebur → car park), then the town landmarks and
  the rest. Idea: a "Stations" entry in Views that starts at the first one.
- **"You are here" moved (2026-09-28)** ~18 m north-west to the old BIL bank
  (22 Route de Diekirch, OSM node) at the project's request; set the exact spot once the
  display is installed.
- **Everything local? (assessed 2026-09-28)**
  - *Runtime — yes, already.* three.js is vendored (`vendor/`); terrain grids, aerials,
    maps, overlays, 3D buildings + texture atlases, POI photos and the SSOT are all baked
    into `assets/` (~48 MB) and `data/`. Nothing is fetched from the internet while it
    runs; the only outside links are the OpenStreetMap / Wikimedia links in the inspector
    text, and an OpenTopoData elevation fallback that only runs if the baked terrain file
    were missing. So the kiosk works offline.
  - Gaps to close: (1) the title font is a font *name* (Trajan / Cinzel / Optima) that
    falls back to the system serif — bundle a font file (e.g. Cinzel, OFL) in `assets/`
    so the kiosk looks the same everywhere; (2) add a service worker (the PWA
    `manifest.json` is already there) that pre-caches all assets, so a kiosk that reboots
    during a network outage still starts; (3) an automated "offline" test (headless
    browser with the network blocked) to keep it that way.
  - *Raw source data — no, and it shouldn't go into git as is.* The ACT 3D-building
    download is ~440 MB (2023 CityGML + textures; the 2020 one ~300 MB) — above GitHub's
    100 MB per-file limit and far above a healthy repo size. LiDAR samples
    (`data/lidar/samples.ndjson`, 3.6 MB) are already in the repo; the WMS rasters are
    baked outputs. Options, best first: (a) `sources/manifest.json` with each raw file's
    official URL (data.public.lu, CC0), size and SHA-256 plus `scripts/fetch-sources.mjs`
    to download and verify — reproducible without storing it; (b) attach the raw zips to a
    GitHub Release (2 GB per file) as a frozen copy in case the portal changes; (c) Git LFS
    (free quota ~1 GB storage / 1 GB bandwidth per month — tight for 440 MB).
  - *Repo growth:* `.git` is ~74 MB; each re-bake of the building atlases / HQ aerial adds
    ~20–35 MB of history. If re-bakes become frequent, move `assets/buildings3d/*.webp`
    and `assets/ortho-context-hq.jpg` to Git LFS or to release assets.
- **Tour editor — DONE 2026-12-07** (Tools → 🎥 Tour editor; replaces the camera path editor
  below). A left sidebar next to the 3D view; the right panel stays the normal panel and,
  while editing, is the selected spot's scene (a bar on top names the spot; options changed
  at that spot get a blue dot; "Reset to previous spot", "Copy to following…").
  - *Several tours* saved in this browser (localStorage `rasch-tours-v1`; added photos in
    IndexedDB, scaled to 1600 px). New / Copy / Rename / Delete (undoable). The built-in tour
    is read-only and can be copied (its slow orbits become still lingers).
  - *Spots:* "Tour stop" (dot, small heading, title, text, photo + credit, highlighted point,
    directions/QR, how the qanat is revealed during the stop) or "Fly-over only". Each has a
    camera ("Set to current view"), a linger time and a flight time from the previous spot.
    "+ Spot after this" adds one at the current view; "+" between two spots inserts a
    fly-over half-way. A spot's scene is stored as its changes; everything else carries over,
    so new and inserted spots start with the previous spot's scene.
  - *Safety:* undo / redo (Ctrl+Z / Ctrl+Shift+Z, ↶ ↷), a toast with Undo after deletes etc.;
    a bar over the 3D view when the camera moved ("Use this view for the spot" / "Back to
    saved view"); confirm dialogs for deleting a tour and copying a scene to following spots.
  - *Play* runs the tour as the title screen does, from the selected spot; Esc returns to
    the editor. ★ makes a tour the one this browser's title screen plays.
  - *Files:* Export (one / all) as `.json` with photos packed in; Import takes those, a bare
    tour, an old camera path (`{keys}`) or `data/tour.json` (its `paths.town`).
  - *Kiosk order:* starred tour in this browser > `data/tour.json` `defaultTour` (same format
    as one exported tour; not set yet) > the built-in tour.
  - New right-panel options (also outside the editor, also in `?ui=`): Visitor routes
    (foot path from the town centre, walk from the car park), "Show the qanat", and the
    Raschpëtzer name label moved to Views; other buildings read hidden / see-through / solid.
  - *Added 2026-12-07 (second round):* drag spots in the list to reorder (Alt+↑/↓ too) —
    moves and deletes keep every spot's scene as it was; drag a spot's dot in the 3D view to
    move where its camera is (height and view direction stay; a click on a dot selects it); a
    preview scrubber under the list flies the camera along the tour (nothing is changed);
    "Height" ⤒ / ⤓ buttons beside the camera pad (hold), the pad sits mid-right while editing.
  - Data, same day: the "You are here" marker moved off the corner building's roof (the
    foot path starts there); the town hall is no longer a tour stop.
  - *Third round, same day:* "Keep the caption until the next stop" per stop (default on):
    the text stays through the fly-overs after it (e.g. describing the foot path while it is
    drawn after the sports hall); the editor's preview shows it on those fly-overs too. The
    camera route in the 3D view is an option (default off). Clicking a spot flies there;
    ✈ / ⚡ beside the spot count (or Shift+click) jumps instead; "✈ Fly to" / "⚡ Jump" in the
    spot's Camera section. Title screen: the "You are here" marker now shows in the opening
    view (all other markers stay hidden there); it stands on the sidewalk in front of the
    arcades (north facade of the corner building).
  - *Fourth round, same day:* layout — the selected spot's details on top (grouped: Caption,
    At this stop, Camera, Timing), the spot list below, the toggles and files at the bottom; the
    timeline moved into the 3D view as in the sketch (Play from here, time, a dot per spot,
    linger bars, a playhead: drag to fly along the tour, click a dot to select, ← / → keys).
    The editor builds the surroundings as the title screen does (`tourLook()`: one continuous,
    opaque sheet) — fixes a hole in front of the model's cut face and washed-out terrain.
    The explore view keeps its translucent, cut-out surroundings (by design, so the cut face
    and geology stay clear) — they look paler than the buildings there; open question.
  - *Fifth round, same day:* fixed "only blue sky after switching tabs mid-tour" (Firefox):
    Firefox can run the first frame after a tab switch BEFORE `visibilitychange`, so the shot
    advanced and its clock was then shifted into the future (negative tour time, camera ~25 km
    off). The pause is now measured between frames (`shiftClocks`, any gap > 1 s), tour time is
    clamped at 0, and a non-finite camera falls back to the last good pose; zero-size layouts no
    longer produce a NaN aspect. Reproduced and verified in Firefox 155 (Playwright, Xvfb).
    The town hall marker is gone (data/poi.json). The foot path has a description
    (data/tour.json `walkway.caption`), shown while it is drawn after the sports hall / station
    stops; copies of the built-in tour carry it as a tour stop with no linger.
    A/B shown for the explore view's surroundings (translucent vs opaque, both cut out).
  - *Open:* per-spot caption position; a shared server-side library (today: files);
    `defaultTour` for the public site.
  - *2026-12-08:* the explore view's surroundings are opaque too (translucent look dropped; the
    part in front of the cut face is still left out). Stops without a real photo show no photo
    card (`tourPhotoPlaceholder` stand-ins are skipped; not copied into editor tours).
  - *Title tour ← / →:* now step dot to dot exactly like clicking a dot (`attractGotoDot`; one
    list, `attract.dotMap`). Before, arrows stepped whole shots (skipping the stations inside the
    town flight; a saved tour, which is one shot, restarted) and glided from the paused tour
    pose instead of the visitor's camera.
  - *Info-board look DONE 2026-12-08:* new options after the block diagram on the site's info panel.
    - **Detailed geology** (Qanat tab): pastel bands with drawn patterns (`boardMat`, procedural). Dry ground is
      beige. The water-bearing sandstone is light blue with white speckles, its top drawn at
      `BOARD_WT_FRAC` (illustrative). The marl is teal with dashes. Applies to the front face, the qanat cutaway
      and the tour's trench / slice walls.
    - **Detailed qanat:** grey stippled shafts and explored gallery with dark outlines; inferred shafts and ends
      are light. The water is a blue line on the gallery floor. The visitor gallery is pink and the overflow
      is in the water blue.
    - **Height indication** (Map tab): contours every 2 m, an index line every 10 m with its height lettered
      into the ground.
    - **Labels group:** shaft names, shaft depths (under the gallery in the board look, staggered where
      crowded), place names (lettered into the ground in the board look, plus "to the Roman villa"), contour
      heights.
    - **Quick view "Info-board look":** sets all of these, plus vertical exaggeration 2.5× and diameters 3×.
    - **Tour:** the title tour's plateau cut (trench / slice) now always uses the detailed look.
    - Not drawn: the red winch frame over P1 on the board (not in our data).
  - *Villa detailed look DONE 2026-12-08:* at the villa the buildings cross-fade from the ghost to a
    detailed look (option B of the proposals): solid walls with canvas textures for plaster, tile and stone,
    doors and windows, and a gravel court. `updateVillaLook()` does the fade when the camera looks at the
    house from within ~900 m (the tour stop, a saved-tour spot or free navigation) or the villa's panel is
    open. Further away it stays the light ghost.
  - *Villa, fades, blur DONE 2026-12-08:*
    - **Villa:** the villa is now drawn as a hypothetical reconstruction at Faber's find area
      (`data/site.json` villa.reconstruction):
      - a ghosted portico house with corner towers, its long side N–S and its front facing west;
      - two barns and the dashed conjectural enclosure;
      - the found rooms h, g and the mosaic i, drawn solid.
      Its source (`faber1988` in `data/sources.json`) shows in the info panel and under the tour caption
      (new caption field `source`). The tour has a new stop for it, before the parking and bus stops.
    - **Station:** `tourName` / `tourExpand` in `data/poi.json`: the station is "Walfer train station" in the
      tour and is not enlarged there.
    - **Sports hall:** it has a runner icon.
    - **Fades:** map layers fade instead of popping. `rebuildFaded()` keeps the old model briefly;
      new parts fade in and removed parts fade out. It covers 21 panel toggles, scene changes at
      tour spots, the 3D buildings and the qanat. The x-ray switch dips the qanat out and back in, and
      the tour's reveal fades the qanat out too.
    - **Blur:** the "Frosted glass panels" setting (off by default) now governs every backdrop blur.
  - *three.js r128 → r187 DONE 2026-12-08:* `vendor/three.min.js` is now built by
    `npm run vendor:three` (esbuild IIFE of `scripts/three-entry.js`, global THREE with
    OrbitControls, because r160+ ships no global build). r128's look is kept: ColorManagement off,
    LinearSRGB output, light intensities × π (THREE_LEGACY_LIGHT). Verified in Chromium and Firefox: no errors in the
    tour, editor, all 50 panel checkboxes, selects or reveal modes, and screenshots match r128.
    NOTE: r163+ needs WebGL 2 (every current browser has it; iOS ≥ 15).
    This also unblocks Spark for the P-4 3D scan (.ply / .spz).
  - *Villa research 2026-12-08:* see `docs/villa/README.md` (Faber 1988/2015: location,
    finds, what a reconstruction may show) and the procedural prototype there.
  - *Caption rule DONE 2026-12-08:* the caption that came on last stays until the next one;
    the tour never falls back to the shot's opening caption (the town flight showed "town
    centre" again while resting at the site after the foot-path text). Only a saved tour's
    stop with "keep the caption" off ends early. Tour texts say "Walfer", not "Walferdange".
  - *Qanat fade DONE 2026-12-08:* "Show the qanat" (panel, or a saved tour spot) fades the
    subsurface in/out over ~0.6 s (`updateQanatFade`, opacity × k) instead of popping; the
    built-in reveal still hides it at once when the trench closes (x-ray would show through).
  - *Idea — 3D scan of the overflow (P-4):* the user's ".plz" capture. Identify the format
    first (`file`, first bytes). If it is a Gaussian splat: crop and compress it to SOG or SPZ with
    `@playcanvas/splat-transform`. Render it with Spark (needs three ≥ 0.180, so in a second
    overlay canvas synced to the r128 camera), or use the PlayCanvas viewer in an iframe. Add an
    optional `scan` per spot / POI (src + lat/lon/agl + rotation + scale), loaded lazily
    near the stop.
  - *Unifications DONE 2026-12-08* (from the audit): every camera move goes through
    `flyTo` (`'auto'` = time by distance) / `camSet` (a cut, damping bypass once) / `camBlend`
    (one easing for fly-tos and the tour's glides; "reduce motion" makes all of them cuts);
    `attractCaptionAt(shot, secs)` is THE caption rule (playback, dot jumps — no stale
    caption — and the built-in tour's "Copy" take their captions from it; overlapping stations:
    the newest wins, as its dot); `attractRevealMode(shot)` the reveal rule; one `TOUR_QR`;
    `userTourSpotStart` = where a spot's dot starts = where "Play from here" starts (no rAF
    wait; it glides on from the editor's view); `viewSnapshot` / `viewRestore` for both the
    title screen and the editor; title-screen Esc no longer also runs the modals' Esc.
    Not done: replacing the built-in tour's engine (orbit spins, timed reveals) by the saved
    tours' spot engine — it would change how the built-in tour looks; the copy now derives
    from the same caption rule instead of repeating its literals.
- **Camera path editor — first version DONE 2026-09-28** (Tools → 🎥 Camera path): opens
  the title screen paused with the visitor controls; "+ Keyframe" / "+ Via point" capture
  the current camera; keys can be reordered, re-set, toggled key↔via, deleted and flown to;
  "Always look at the Raschpëtzer" or per-key look targets; smooth / straight route;
  duration; a scrubber and "Play tour"; route preview in the scene; safe-area overlay; draft
  saved in the browser, JSON export/import for `data/tour.json` (the kiosk reads
  `paths.town` from there; the built-in flight is the fallback). Playback runs at constant
  speed along the path, eased, never below 20 m above the ground.
  Holds + stations (2026-11-24): a key can `hold` N seconds (the camera eases to a stop,
  lingers, eases away; the path's `duration` is the travel time, holds come on top), and
  `station` / `poiId` give that stop its own dot on the title screen and make that POI's
  orb the active one meanwhile — used for the sports complex (5 s) in the town flight; the
  caption keeps the previous text. Set in the editor on the selected key.
  Still open from the plan below: per-segment tension, captions per keyframe (a station
  could carry its own text), more paths than the town flight (all tour shots, lens
  chapters), draggable handles, arrow keys stepping through stations (today ← / → jump
  between shots, the dots reach the in-shot stations).
  - Title screen, also 2026-09-28: touching / dragging no longer exits — the visitor takes
    the camera, the tour pauses and "▶ Resume tour" / "✕ Explore the model" appear (it
    resumes by itself after 45 s without input; Esc exits). A "▶ Title screen" button now
    sits on the 3D view (bottom left) as well as in Tools.
- **Camera path editor (suggested 2026-09-27).** Tuning tour shots in code is slow; the
  people who know the town should place them. In steps:
  1. *Capture keyframes:* in developer mode, fly the camera by hand and press "Add
     keyframe" — it stores camera position + look-at (or "look at the site", locked).
     Playback reuses the tour's spline code.
  2. *Keyframe list + timeline:* reorder / delete / retime keys, a caption per key, a
     scrubber with "play from here", and a **safe-area overlay** (title corner, caption and
     photo boxes, button row) so shots are composed around the text.
  3. *The path in between, also by hand:* insert "via" keys to bend the route (fly there,
     press "Add via point"), a per-segment curve tension / straight-line toggle, and a
     live preview of the route as a line in the scene; draggable handles in the 3D view
     (three.js TransformControls) only if that isn't enough.
  - Principle (agreed 2026-09-27): camera positions AND the moves between them are set by
    the user with the normal camera controls, not hard-coded in `buildAttractShots`; the
    code keeps only the guards below and sensible defaults for new paths.
  - Store paths as data (`data/tour.json`, validated like the rest of the SSOT) in
    lat / lon / metres-above-ground, not scene units, so they survive changes of the
    window, vertical exaggeration or flip. Export/import JSON; the kiosk just loads it.
  - Built-in guards: constant speed along the path (arc length, not per segment), eased
    starts/stops, minimum height above terrain and roofs, no roll.
  - The same editor would author the lens chapters (each chapter = a camera path + caption
    + layer preset), so it doubles as the content tool for the A–E lenses.
  - Off-the-shelf alternative: Theatre.js (timeline/keyframe studio for three.js) in
    developer mode only — faster to get a polished timeline, but a sizeable dependency.
- **Sixth round (2026-11-24).** The ground cut-through (trench / slice) now plays only once per visit
  — the first reveal shot; later loops and the other reveal shots skip it (`attract.revealDone`).
  The descent toward the station starts at the sports complex (46 m there, 34 m after it).
  Idea: make it a setting (once / every loop).
- **Independent review round (2026-12-06).** A separate reviewer walked the live build as a visitor
  (12-point checklist; no console errors; QR codes decode to the right Google Maps links; controls after
  stopping fine; HQ aerial auto-loads at 2000 px; hidden tab does not advance the tour). Fixed from its
  findings: dots for passing spots land when the spot is in view (`lead` per key in `paths.town`) and
  each gets its own caption; non-active markers dim to 72 % instead of 50 %; route cards in a fixed
  gutter top-left (no overlap with routes); a **P pin** at the car park end of the green route; the
  red site label hides while it would sit on the big title. **Still open:** POI-shot labels can collide
  with the title letters at 1000 px and 'Visitor's gallery' clips at the top edge; the 'Photo coming
  soon' card shows for the whole town flight (placeholder until real photos arrive); hard terrain edge
  in the overview (fade it into the sky); dots are small touch targets and Resume/Explore cover the
  first dots at 1000 px; beta banner + drawer in Explore after exiting; dither look of dissolving
  buildings; sharp zigzag corners of the routes (smooth them); bus-stop pin ~150 px from the road;
  station icon resembles the bus icon.
- **Research: existing libraries for map tours (2026-12-06, three parallel searches; only registry/doc
  pages checked).** Nothing off the shelf replaces the hand-written tour (r128, single file, no bundler);
  borrow ideas. *Engines:* CesiumJS (KmlTour/gx:Tour; engine swap), deck.gl (FlyToInterpolator, van Wijk
  smooth-flight maths, TripsLayer trail idea), MapLibre/Mapbox GL, iTowns, 3d-tiles-renderer,
  three-geospatial (need newer three) — skip. Theatre.js (stale 2024, studio AGPL: maybe a one-off
  authoring tool), camera-controls (MIT, r128-compatible on paper), GSAP (free 'no charge' licence, CDN)
  — optional. *Storytelling:* Mapbox storytelling (chapters-as-JSON), three-story-controls (NYT 2022,
  CameraRig/StoryPoints), ArcGIS Slides (viewpoint per slide), Scrollama/Shepherd/Intro/Driver (not
  suited). Kiosk patterns to copy: idle warning ('still here?') then reset, visible pause control,
  `prefers-reduced-motion` → cut-based jumps, large touch targets. *Routes/geo:* nothing to adopt for line
  drawing (Line2 cannot setDrawRange; our draped ribbon is better); idea: per-vertex progress attribute +
  reveal uniform for a smooth head. Best accuracy win: **Tobler's hiking function over the smoothed LiDAR
  profile** for minutes and ascent/descent (instead of flat 5 km/h + net climb). Keep baked OSRM routes
  (public endpoint ≤ 1 req/s, never live). QR: pre-baked SVG (now) or qrcode-generator if dynamic.
  *Ranked next steps:* (1) Tobler time + ascent; (2) declarative gx:Tour-style station JSON + idle warning
  + reduced-motion path; (3) smooth progress shader on routes; (4) arc-length CatmullRom with smooth/bounce legs.
- **City-centre dots, closer start, jumps show the action (2026-12-06).** Progress dots for the spots
  the town flight passes (Town hall, Sports hall, Station & château: keys with `station` in `paths.town`
  need no hold now; the marker of the spot is enlarged while the camera passes). The start is ~150 m
  from 'You are here' at 40 m height, aiming at the kiosk (`openLook`), turning toward the hill by key
  1.1. Jumping to any dot (or Next/Prev) re-arms the one-time cut-through, so a skipped-to qanat shot
  plays it; the route drawing is time-driven, so jumping into the town flight or to the overview shows
  the routes growing. Idea: a 'replay this spot' tap on the current dot.
- **Opaque icons (2026-12-06).** POI icons are now drawn by construction without cut-outs: details that used to be punched out (train/bus windscreens, lamps, wheels) are painted in the disc colour (`drawPoiIcon(…, bg)`), so the marker never shows what is behind it. Sports hall icon is now a basketball (ring, cross, two seams) instead of the football.
- **Bigger route cards (2026-12-06).** The overview route labels are larger and airier: title line, then three big figures (km / min on foot / m height) with small captions, font scaling with the screen width; they sit beside their route (town card above-left, car park card left) so they cover neither the lines nor the site label. Idea: connector lines from card to route.
- **Tidy-up round (2026-12-06).** Parking (east) dropped from the tour (`TOUR_OMIT`); route ends are
  round (half-disc caps in `buildWalkGeometry`); own icons for the station (train) and the sports hall
  (ball) in `data/poi.json` + `paintPoiIcon`; the melt-away/fog colour is bluer, less grey
  (`ATTRACT_BG`). Bug fixed: the 3D scale bar was drawn without depth test, so it showed through the
  terrain; it is now depth-tested and hidden on the title screen.
- **Route facts, bus stop, hidden tab (2026-12-06).** (1) The final overview labels both routes
  (colour-matched cards): length, minutes on foot (5 km/h) and net climb from the terrain model
  (`walkStats` in `index.html`; labels from `walkway.label` / `walkwayParking.label`). Ideas: use the
  routing service's own duration, show total ascent as well as net, an "accessible / steep" hint.
  (2) After the car park the tour stops at the bus stop (enlarged marker like the other stops:
  `TOUR_POI_ORDER`). (3) A hidden browser tab no longer runs the tour on: the tour clock is shifted
  by the hidden time on return (`visibilitychange`), so it resumes exactly where it left off.
- **First station = the start, no far-view shafts, no Dauvebur (2026-12-06).** The tour's first frame
  is the starting pose itself (no swoop in from the explore view when it starts after loading) with
  its overlay (caption, photo card, dots) already up when the loading screen lifts; a restart after an
  idle spell still glides in. While the red site label shows (far view, `siteFar` > 0.15) the shafts,
  their collars/stalks and their labels are hidden. Dauvebur spring is dropped from the title tour
  (`TOUR_POI_ORDER` / `TOUR_OMIT`; still a normal marker in Explore).
- **HQ aerial automatic on big screens (2026-12-06).** `params.hqAssets` now defaults on when the longer
  screen side × devicePixelRatio ≥ 1900 px (same rule as the HQ building atlases; `?hq=0` / `?hq=1`
  override, the menu checkbox still toggles). The 8192 px aerial is only used if the GPU's max texture
  size is ≥ 8192, otherwise the 2048 px photo stays. Cost: ~11 MB more on first load (the loading
  screen waits for it). Idea: finer 0.2 m/px tiles for the town centre only.
- **Start pose, climb, no far outline (2026-12-06).** The tour starts from the pasted camera
  (`191.57,13.07,89.33,-3.25,1.73,41.91`; its x was mirrored — it came from a W↔E-flipped model —
  so, mirrored, it is 49.6569 N / 6.1120 E, 163 m up, looking at the site). The camera now climbs
  on the way to the site (keys 4–5: 150 m → 240 m) and the route starts drawing from key 2, so
  the whole line is in view while it is drawn; the town stays solid until then. From afar the
  qanat outline (gallery line, shafts, stalks) is no longer shown — only the red site label; the
  outline appears with the cut-through reveals. Asked: are there high-res town images? Yes — see
  `assets/ortho-context-hq.jpg` (8192 px, ~0.4 m/px, loaded with *High-quality textures*; only the
  building atlases switch on automatically on big screens). Idea: auto-load the HQ aerial too on big
  screens, or bake a finer (0.2 m/px, tiled) set for the town centre.
- **Opening view, buildings until the route (2026-12-06).** Start camera moved closer to the reference
  photo (south-west across the river, 95 m up, looking at the stadium/castle: `openLook` in
  `paths.town` aims the first leg at its own point, then turns toward the site by key 1.3). The
  whole town now stays solid until the walkway starts to draw (the flight leaves `walkway.fromKey`),
  then the *Other buildings* setting applies, so the route is drawn over bare ground. The route is
  also drawn on top of buildings (no depth test), so it would stay readable with houses on.
  Ideas: keep houses as ghosts under the route; ribbons that wrap over roofs.
- **No pause at the sports complex (2026-12-05).** The 5 s hold (and its station dot) at the sports
  complex is gone from `paths.town`; the flight passes it without stopping. Idea: bring it back as
  a setting if a longer tour is wanted.
- **Eighth round (2026-12-05).** The tour now opens like an aerial photo of the town: camera south-west
  of the stadium, ~105 m up, looking across the sports hall, castle and church to the hill (first
  key of `paths.town` in `data/tour.json`). During this opening leg (until the camera reaches the
  second key) **all buildings are shown solid** whatever the *Other buildings* setting, and the
  marker UI is hidden; both ease back to the normal look as the flight moves on
  (`tourOpening()` in `index.html`). Idea: a setting to keep the markers off for the whole tour.
- **Seventh round (2026-11-29).** (1) Menu *Other buildings: none / ghosts / full* (default **none**)
  replaces the "only landmarks solid" checkbox; landmarks stay solid. (2) *Site name label (far view)*
  (default on): "Raschpëtzer" as a projected UI label on a dark-red pill over the site (a first
  attempt painted the letters onto the hillside texture — dropped: hard to read at the low
  tour angles); it replaces the floating far-away marker and fades out when the camera is close. (3) The opening flight draws the foot
  route to the site (Rue Jean Mercatoris) as it climbs toward the plateau — data in
  `data/tour.json` → `walkway` (OSM foot route, simplified to 3 m; `fromKey`/`toKey` time the
  drawing). The final overview (steeper, framed on the plateau) shows **both** routes in their own
  colours — town route amber, car park → visitor gallery green (`walkwayParking`) — and two **QR
  cards** (site, car park; `assets/poi/qr-*.svg`, Google Maps directions links, made with `segno`;
  to change a target, regenerate the SVG). Idea: label the street on the line; also draw it in the Explore view on request.
  (4) Bug: stopping the tour part-way could leave zoom/orbit restricted — not reproduced in
  automated runs, so the stop now hard-resets the controls (zoom/rotate/pan enabled, navigation
  mode and zoom limits re-applied) and any user grab cancels the fly-back animation that used to
  fight the drag. If it still happens: note the device (touch / trackpad / mouse) and the shot.
  (4b) The thick blue aqueduct line in the far view is off (`FAR_LINE` in `index.html`).
  (5) The 5 m / 25 m map lines on the melting terrain edge zig-zagged on the coarse context
  terrain and looked like glitches: off (`EDGE_CONTOURS` in `index.html` brings them back).
- **Loading screen, lower station fly-over, clearer dots — done 2026-11-24 (fifth round).**
  - `#loading` overlay covers the page until terrain, aerial photos and building atlases (HQ set
    too, when wanted) are in; the tour is built and frozen at t = 0 behind it, then starts when it
    lifts (45 s cap for slow connections). Ideas: real byte-level progress, a retry on failure.
  - Town flight: after the sports complex it now passes low (~38 m / 62 m above ground) across
    the railway station, then climbs to the overview; duration 36 → 52 s (travel time).
  - Station dots sit on a dark blurred pill with a corner wash, larger/brighter dots.
  - POI markers hidden by the overlap rule now cross-fade (~0.25 s) with a 14 px hysteresis
    instead of popping (the station marker flickered behind other markers).
- **Tour polish — done 2026-11-24 (fourth round).**
  - Tour fog is no longer tied to the camera–target distance (it fogged the far station away at
    the low start and revealed it later: it "popped in"); it now starts no closer than 500 m.
  - The edge of the data keeps the photo's colours (no grey/black-and-white step), melting only
    into the haze + contour lines.
  - HQ building textures (768/160 px on 4096² atlases, ~14 MB) load by default on big screens
    (≥ 1900 device px) or with `?hq=1`; `?hq=0` forces the light set. Note: ~0.6 GB of GPU memory.
  - Landmark buildings: the town hall (radius 45 m) is solid; the château is a 108 m radius
    instead of the box that also caught neighbouring houses.
  - Visitor's gallery tour photo: the project's own entrance photo (`assets/poi/gallery-entrance.webp`).
- **Tour polish — done 2026-11-24 (second round).**
  - Edge of the data (2026-11-24, third round): the main terrain window now gets the same
    dissolving edge as the context apron (its north edge coincides with the context's and
    ended in a hard line); the edge is no longer a flat fog blend — the aerial drains of
    colour, melts into the horizon colour, and elevation contour lines (5 m, 25 m heavier)
    fade in and out on the haze. Ideas: crossfade into the topographic map instead of grey,
    let the terrain sink slightly toward the edge, a hatching / dithered dissolve.
  - Nothing is drawn within 25 m of the camera (solid or ghost; hysteresis to 31 m).
  - Landmark buildings (solid) are exempt from the "covers a marker" rule, so the station,
    castle / IFEN etc. no longer flicker as the camera moves; every fade is eased over
    ~0.6 s.
  - The far-view glowing gallery line has a constant ~3.5 px thickness on screen (0.5–6 m
    real) instead of a fixed 6 m radius, which looked huge from the low start.
  - Open: the ghost-or-solid decision for landmark buildings that really do block a
    marker (e.g. a castle wing in front of another POI's orb) — today they stay solid.
- **Tour sky, start view and station dots — done 2026-11-24.**
  - Sky dome in tour mode (deep blue overhead, pale haze at the horizon; the fog and the
    context terrain's soft edge fade into the horizon colour; hidden in the split view's
    blueprint pass). Ideas: a day / dusk / night variant that follows the clock (the kiosk
    runs all day; a dusk sky in the evening, the burn-in "night" mode at night), a few
    slow clouds, a sun glow.
  - The town flight now starts LOW and CLOSE (55 m behind the kiosk, 12 m up) and rises
    and pulls back; keys live in `data/tour.json` (edit with Tools → Camera path).
  - Clickable station dots (one per shot, progress shown inside the current dot, tooltip
    with the station name). Ideas: show a short label under the dots on touch screens
    (no hover), group the six POI stops visually, tie the dots to the A–E lens
    chapters (see "chapters inside a lens").
- **Burn-in safeguard for an always-on screen.** The title card, the button row and the
  chapter bar are static and would stay on screen all day.
  - Alternate the title's corner (upper right ↔ upper left) per loop or per shot. The shot
    framing already keeps the POI clear of the title (target shifted to the camera's right in
    `buildAttractShots`), so that offset has to mirror with the corner.
  - A slow pixel drift (a few px over minutes) for the button row and the chapter bar; fade
    static UI out after a few seconds without input and back in on a press.
  - A nightly schedule (screen off or a dim black mode outside opening hours) — also saves
    power. LCD panels suffer image retention rather than true burn-in, but the same
    measures apply; OLED needs them more.
- **Kiosk polish (from the 2026-09-26 review).**
  - Try the "High-quality textures (big screen)" mode on the real kiosk PC and screen
    early; if it stutters, the standard textures already look good at 1080p.
  - Opening-hours badge on the visitor's gallery marker: "Today: open 14:30–17:30" /
    "closed today" (Sundays April–October, per Leaflet 2017).
  - The far-view site marker's caption could give distance and walk time ("1.4 km · ~15 min
    from the car park"), and the overview could briefly draw the line from "You are here"
    to the site.
- **"Back in time": the qanat under construction.** A lens (or a special shot in
  lens B) that switches to the construction period (c. AD 140): open shafts with
  windlasses and spoil heaps, a partly driven gallery, workers' paths, no modern buildings
  or roads, period vegetation. The **split view** is the transition: a vertical wipe with
  "today" on the left and "c. AD 140" on the right, then the wipe slides across until the
  past fills the screen. It reuses the existing `attractReveal: 'split'` scissor renderer
  with a "past" pass instead of the blueprint pass.
  - Needs: low-poly construction props (windlass, bucket, spoil cones, timber frames),
    reconstruction sources (Brochure 2018; qanat construction literature) and an
    "illustrative reconstruction" label in the same spirit as the data-honesty rules above.
    The 3D-buildings and aerial layers simply switch off in the past pass.
- **Splat → look through the shaft-cover window.** A Gaussian-splat capture of one of the
  steel shaft covers with a glass window (P5 or P-4). The camera orbits the splat, then
  pushes into the window. **Transition at the glass:** as the camera nears the window, fade
  the splat out and fade in a real photo taken looking down through that window (the lit
  shaft, as a visitor sees it). Optionally continue into the 3D shaft + gallery in x-ray.
  - Keep the motion going through the fade: the camera's push-in continues as a slow zoom
    into the photo (Ken Burns), so the move never stops dead at the cut.
  - Frame the photo to match: shoot it from the same spot the camera ends at, with the
    window frame as a mask/vignette on the photo, so the edge lines up across the fade.
  - Photo capture: shaft light on, phone lens pressed against the glass (kills reflections),
    ideally in shade or at dusk; a short video clip down the shaft works the same way.
  - P-4 already has a real interior photo (`assets/poi/p-4-interior.webp`, GilPe, CC BY-SA
    4.0) that can prototype the transition before the P5 photo exists.
  - Capture: ~150–300 photos or a slow 4K video circling the cover, in overcast light (reflections
    on the glass are the risk: capture with the shaft light on; mask or retouch the glass).
    Train with Polycam / Luma / nerfstudio → `.splat` / `.ksplat`, trimmed to ~3–10 MB.
  - Render with a three.js splat viewer (e.g. GaussianSplats3D) in its own scene/pass,
    shown full-screen for this sequence only (not inside the small POI circle), and
    lazy-loaded so it doesn't cost anything outside that sequence.
  - Fallback / first step: a still of the cover and a still down the shaft with a
    zoom-and-crossfade gives ~80 % of the effect without a capture session.
- **Stylised landmark buildings (idea, 2026-09-29).** Replace the photo-textured ACT
  meshes of the landmarks (town hall, sports complex, IFEN / castle, station, church) with
  hand-made stylised models — clean shapes, a shared palette, recognisable signature
  details (the church tower, the castle front, the sports hall roof) — so they read as
  icons against the grey ghost town, like a museum model.
  - How: model in Blender from the ACT LOD2 geometry (already correct in size and
    position) + photos; export glTF (`.glb`, Draco-compressed, ~100–500 KB each) into
    `assets/landmarks/`; the app swaps the ACT mesh of a building for the model when a
    landmark entry names one (`model: "assets/landmarks/church.glb"`), positioned by its
    lat / lon / heading. Needs three.js GLTFLoader (+ DRACOLoader) vendored.
  - Cheaper intermediate: the ACT geometry with flat colours per surface (walls / roofs)
    and soft ambient occlusion instead of the photo textures — "stylised" without new
    modelling.

## Done
- **Georeferenced LiDAR model**: ACT LiDAR 2019 (0.5 m) terrain; shafts placed by OSM
  coords (elevation-validated); near-level gallery reconstructed from the brochure
- **Credibility gate**: `DATA_CREDIBILITY.md` + machine-checked invariants in `validate.mjs`
  (near-level gallery, floor band, LiDAR≈floor+depth, positive depth, extent, grade/steps)
- **OSM→P-label reconciliation**: fig 3‑1 digitisation + similarity fit; per-shaft confidence
- **Geology digitised** from fig 4‑3 (ko ≈ 5 m, Liassic ≈ 50 m, km3 ≥ 44 m)
- **Append-only LiDAR sampling workflow** (`data/lidar/`, `sample-lidar.mjs`, `bake-lidar.mjs`)
- **Static build + GitHub Pages** (`scripts/build.mjs`, `.github/workflows/deploy.yml`)
- **Gallery longitudinal-profile** toggle (true-elevation chart)
- **Guided tour**, SSOT + build/validate pipeline, contour geometry, geology cross-section,
  annotations, animated flow, measurement tool, 3D scale bar / compass / exaggeration readout
- Single true-scale vertical-exaggeration control; procedural + heightmap terrain removed
