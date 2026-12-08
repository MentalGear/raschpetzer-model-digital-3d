# The Roman villa (Stengbeer / Steinenstücker) — research notes

Source: Faber, G. († ), "Die Römervilla zwischen Heisdorf und Helmsingen in den Flurbereichen
Stengbeer und Steinenstücker", manuscript 1988, printed 2015, pp. 105–146 (drawings by
Henri Werner). The title of the volume, its editor and publisher are not in the excerpt and still need to be filled in.
Extracted 2026-12-08. Coordinates are our own estimates from his figures, matched to OSM.

## Location
- Field names Stengbeer / Steinenstücker, area "Hougericht" between Heisdorf and Helmsange
  (pp. 106–110). The south edge is the Rue Jean Mercatoris (Gappwee). The west part was ceded to Cegedel (Creos) in 1986.
- **Centre of the villa area: ≈ 49.66694 N, 6.14015 E (±50 m).** That is ~21 m from the current
  inferred point in `data/site.json`, so the current marker is in the right place.
- Area ≈ 190 m E–W × 135 m N–S. Corners (estimated, ±40 m): E edge 49.66750/6.14154 (N) and
  49.66627/6.14140 (S); W edge 49.66758/6.13895 (N) and 49.66641/6.13871 (S). Faber himself
  calls his enclosure a "willkürliche Annahme" (arbitrary assumption, p. 131).
- About 250 m a.s.l. Faber gives "500 m NW" of the Raschpëtzer (p. 145). The qanat's P-1 is ~640 m away at a bearing of ~98° from the
  centre. The Dauvebur spring (k, about 320 m a.s.l.) is 420 m E. Its spring-collecting arms point to the villa (p. 121).

## Evidence (finds by chance, never excavated)
- Roof tiles (tegulae and imbrices) everywhere, and walls with lime mortar and plaster. Wall d is 20 cm thick (pp. 112–113).
- Room h (4 × 5 m, Field 13, ≈ 49.6672 N 6.1417 E): reached by a 2 m wide stair from the W. It held amphorae and
  soot-blackened column parts (a conical Muschelkalk stump, Ø 37/35 cm), so the villa was destroyed by fire (p. 115).
- Room g (3 × 3 m, 1–2 m deep), with coins of Valentinian I and Gratian found there (p. 113). There is a black-and-white mosaic in Field 10, ~40 m W of h
  (p. 115), and iron slag at c (p. 113).
- Dating (Faber's narrative): the villa was in use c. 300 AD or earlier and probably destroyed around 405 (pp. 137–141).
- **No evidence** of a bath, a hypocaust or a water line from the qanat.

## What a model may show
- Supported: stone buildings with tiled roofs, with walls following the contours (≈ N–S long axis), front facing
  W / downslope, room h at the E end.
- Hypothetical only (Faber's E10, after Echternach, Nennig etc.): a portico with corner towers,
  a steward's house, outbuildings and an enclosure wall. Draw these ghosted or dashed.
- Caption: "Hypothetical Roman villa (Stengbeer-Steinenstücker), after find spots and Faber's
  conjectural layout; position ±50 m; plan and outbuildings not evidenced."
- `villa-prototype.js` is a procedural low-poly portico villa (`buildVillaModel`, ~935 triangles,
  ghost look), written for r128 but still valid on r187. `villa-prototype.png` is its render. Its bath wing is not evidenced, so drop it.
