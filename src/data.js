        // Real Raschpëtzer figures (faithful, georeferenced layout / depth read-outs)
        const QANAT = { maxDepthM: 36, deepestShaft: 'P5', exploredFrac: 0.62 };

        // --- Single Source of Truth (data.bundle.js -> window.SSOT) ---
        const SSOT = window.SSOT;
        const MODEL_CONFIG = SSOT['model-config'] || {};

        // Visualization colours (single source: data/render/model-config.json), with safe fallbacks.
        const COL = Object.assign({
            contour: '#9c6233', contourIndex: '#5e3414', shaft: '#f2a93b', qanat: '#1d6fd6',
            groundwater: '#2bb0f0', auxChannel: '#8aa0b4', flowQanat: '#2fa8ff',
            flowGroundwater: '#67d0ff', wall: '#cdb595', base: '#9c8567',
            annotation: '#e11d8f', annotationSel: '#ffd23f', measure: '#ffd23f',
            overflow: '#35c4e8', qanatDry: '#9a8f76'   // silted / dry gallery (out of service)
        }, MODEL_CONFIG.colors || {});
        // Colour-matched to the actual cited source figure (Brochure 2018 fig 4-2 —
        // assets/geo-section-brochure.webp), sampled directly from its own legend swatches
        // rather than invented independently: weathered ≈ #d9c1b5 (kept as-is, already close),
        // sandstone ≈ #7fa7d7, marl/limestone ≈ #9dc7d9. Both blues were pushed further apart
        // in saturation/hue than the raw samples (sandstone more saturated navy, marl shifted
        // toward teal rather than the cyan-leaning sample) since the source figure separates
        // them with a second channel we don't have — a dot pattern vs. hatching — so relying on
        // hue/lightness alone needs more contrast than a literal colour-pick would give. Keuper
        // (ko) and km3 sit below the reach of that figure (no digitised source to match), so
        // they continue the same warm/cool logic rather than matching anything: ko as a
        // brownish-red (continental redbed facies is the real-world Keuper convention) and km3
        // as a paler buff/ochre, keeping the whole sequence visually ordered front-to-back.
        const STRATA = Object.assign({
            cover: '#d8c0a8', li2: '#5a86c2', li1: '#7ab0a8', ko: '#a56a5c', km3: '#d9bd7a'
        }, MODEL_CONFIG.strataColors || {});
        // Same hue, muted toward grey — NOT a different hue — for inferred/unexplored elements
        // (ghost shafts, dashed gallery ends). Keeps the domain-identity colour (orange=shaft,
        // blue=qanat) reading as "the same kind of thing", while a lower saturation/lightness
        // does the "less certain" signalling, reinforcing the existing wireframe/dashed shape
        // language instead of competing with it on a second, unrelated hue.
        function mutedColor(hex, amount = 0.55) {
            return new THREE.Color(hex).lerp(new THREE.Color(0x8a8a8a), amount).getHex();
        }
        const COL_SHAFT_INFERRED = mutedColor(COL.shaft);
        const COL_QANAT_INFERRED = mutedColor(COL.qanat);

        // Scene-scale slider defaults come from model-config.sceneScale (single source).
        for (const k of ['plateauHeight', 'contourSpacing', 'width', 'depth', 'baseY'])
            if (MODEL_CONFIG.sceneScale && MODEL_CONFIG.sceneScale[k] != null)
                params[k] = MODEL_CONFIG.sceneScale[k];

        // Base (unscaled) scene dimensions from model-config.sceneScale; item (2) below
        // scales params.width/depth by `surround` so the core stays constant scale while
        // the terrain grows outward.
        const BASE_WIDTH = params.width;

        const SHAFTS = SSOT.shafts.shafts;
        const shaftById = Object.fromEntries(SHAFTS.map(s => [s.id, s]));

        // --- Timeline (SSOT site.timeline + shafts[].dates) --------------------
        // Piecewise-linear year axis so each era gets fair slider room (the ~1500-yr
        // dormancy would otherwise swallow the whole track). Slider t∈[0,1] ⇄ year AD.
        const TIMELINE = SSOT.site.timeline || { spanAD: [100, 2025], events: [] };
        const TL_STOPS = [[100, 0.00], [350, 0.36], [1913, 0.56], [2025, 1.00]];
        function sliderToYear(t) {
            t = Math.max(0, Math.min(1, t));
            for (let i = 0; i < TL_STOPS.length - 1; i++) {
                const [y0, t0] = TL_STOPS[i], [y1, t1] = TL_STOPS[i + 1];
                if (t <= t1) return Math.round(y0 + (y1 - y0) * (t - t0) / (t1 - t0));
            }
            return TL_STOPS[TL_STOPS.length - 1][0];
        }
        function yearToSlider(y) {
            for (let i = 0; i < TL_STOPS.length - 1; i++) {
                const [y0, t0] = TL_STOPS[i], [y1, t1] = TL_STOPS[i + 1];
                if (y <= y1) return t0 + (t1 - t0) * (y - y0) / (y1 - y0);
            }
            return 1;
        }
        // Per-shaft render state at a given year: hidden (not yet built), faded
        // (dormant / not-yet-rediscovered / postulated / unexcavated), or solid.
        function shaftTimeState(rec, year) {
            const d = rec.dates || {};
            const built = d.builtAD;                          // null ⇒ postulated (unconfirmed)
            if (rec.role === 'postulated' || built == null)   // hypothesised: never assert solidly
                return { show: year >= 100, solid: false };
            if (year < built) return { show: false, solid: false };   // not yet built
            if (year < 350)  return { show: true,  solid: true };     // Roman construction + service
            if (year < 1913) return { show: true,  solid: false };    // dormant / silted / lost
            const disc = d.excavatedAD;                       // modern rediscovery
            if (disc == null) return { show: true, solid: false };    // known to exist, never dug (P0)
            return { show: true, solid: year >= disc };
        }
        // Which timeline event/period contains this year (for the readout).
        function timelineEventAt(year) {
            const evs = (TIMELINE.events || []).filter(e => year >= e.fromAD && year <= e.toAD);
            return evs.length ? evs[evs.length - 1] : null;   // last-declared wins on overlap
        }
        // Derived model constants (facts now come from the SSOT, not hardcoded here):
        // Base (unscaled) schematic shaft positions; pillarDefs is the QSCALE-scaled view
        // that geometry actually uses (see recomputeGeoView / applyQanatScale).
        const SHAFT_BASE = SHAFTS.filter(s => s.modelPos)
            .map(s => ({ id: s.id, x: s.modelPos.x, z: s.modelPos.z }));
        // Southernmost georeferenced shaft latitude — the qanat's front (+Z/south) edge, used
        // by the "Qanat at front edge" debug mode to pin the cross-section right at the qanat.
        const _shaftLats = SHAFTS.filter(s => s.geo).map(s => s.geo.lat);
        const QANAT_LAT_S = _shaftLats.length ? Math.min(..._shaftLats) : 49.6659;
        // The qanat is NOT one straight line: shaft notes document a real bend at P1 ("at the
        // bend in the route") — P-7A/P-5A/P-5/P-4 sit on a separate west leg, 40-80 m off the
        // P-1..P9 run (confirmed by fitting both). QANAT_LAT_S/N above span BOTH legs, so their
        // midpoint/half-extent made a poor "centre" for the Symmetric clip-off: even a small
        // margin looked huge, because the baseline itself already spanned the full bend.
        // Two lines through the documented straight leg instead — offered as a UI choice
        // (param-clip-centerline) since neither is definitively "more correct":
        //  - p3p9: the exact line through P3 and P9 alone. Tightest fit to P4-P8 (<3 m
        //    residual) since P3/P9 anchor it exactly; P-1/P0/P1/P2 (nearer the bend) drift
        //    further off it. Default — simplest to reason about, and P3-P9 line up almost
        //    exactly in latitude already (near-perfect east-west).
        //  - fit: least-squares through the whole documented run P-1..P9. Slightly looser on
        //    P4-P8 (better on average across all 11 points) but spreads the bend's influence
        //    into the line's slope rather than concentrating it in the P-1/P0/P1/P2 residuals.
        function fitLine(ids) {
            const pts = ids.map(id => shaftById[id]).filter(s => s && s.geo).map(s => [s.geo.lon, s.geo.lat]);
            const n = pts.length;
            const sumX = pts.reduce((a, p) => a + p[0], 0), sumY = pts.reduce((a, p) => a + p[1], 0);
            const sumXY = pts.reduce((a, p) => a + p[0] * p[1], 0), sumXX = pts.reduce((a, p) => a + p[0] * p[0], 0);
            const slope = (n * sumXY - sumX * sumY) / (n * sumXX - sumX * sumX);
            return { slope, intercept: (sumY - slope * sumX) / n };
        }
        function lineThrough(idA, idB) {
            const a = shaftById[idA].geo, b = shaftById[idB].geo;
            const slope = (b.lat - a.lat) / (b.lon - a.lon);
            return { slope, intercept: a.lat - slope * a.lon };
        }
        const QANAT_STRAIGHT_RUN = ['P-1', 'P0', 'P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'P7', 'P8', 'P9'];
        const QANAT_LINE_P3P9 = lineThrough('P3', 'P9');
        const QANAT_LINE_FIT = fitLine(QANAT_STRAIGHT_RUN);
        function qanatCenterlineAt(lon) {
            const line = params.clipCenterline === 'fit' ? QANAT_LINE_FIT : QANAT_LINE_P3P9;
            return line.slope * lon + line.intercept;
        }
        let pillarDefs = SHAFT_BASE.map(p => ({ id: p.id, x: p.x, z: p.z }));
        // Map a real WGS84 coordinate into the current scene window (georeferenced placement).
        function geoToScene(lat, lon) {
            let u = (lon - geoView.west) / (geoView.east - geoView.west);
            if (params.flipWE) u = 1 - u;
            const v = (geoView.north - lat) / (geoView.north - geoView.south);
            return { x: u * params.width - params.width / 2, z: v * params.depth - params.depth / 2 };
        }
        // In GeoData mode shafts sit at their real geo coords on the LiDAR terrain; otherwise
        // they fall back to the schematic modelPos (scaled by QSCALE).
        function applyQanatScale() {
            pillarDefs = SHAFT_BASE.map(p => {
                const rec = shaftById[p.id];
                if (rec && rec.geo) {
                    const s = geoToScene(rec.geo.lat, rec.geo.lon);
                    return { id: p.id, x: s.x, z: s.z };
                }
                return { id: p.id, x: p.x * QSCALE, z: p.z * QSCALE };
            });
        }
        const REAL_DEPTH = Object.fromEntries(
            SHAFTS.filter(s => s.depthM != null).map(s => [s.id, s.depthM]));
        const REAL_FLOOR = Object.fromEntries(
            SHAFTS.filter(s => s.floorElevM != null).map(s => [s.id, s.floorElevM]));
        const AUX_SHAFTS = Object.fromEntries(
            SHAFTS.filter(s => s.role === 'auxiliary').map(s => [s.id, true]));

        // Fact accessors: keep provenance out of geometry math.
        const _isFact = x => x && typeof x === 'object' && 'value' in x;
        const val = x => (_isFact(x) ? x.value : x);
        const provOf = (rec, field) => {
            const p = (rec._prov || {})[field] || {};
            return { source: p.source || rec.source, loc: p.loc,
                     status: p.status || rec.status || 'documented', note: p.note };
        };

