        import { params } from './params.js';
        import { QANAT, SSOT, MODEL_CONFIG, BASE_WIDTH, shaftById, SHAFT_BASE, QANAT_LAT_S, qanatCenterlineAt } from './data.js';
        import { renderer, modelGroup } from './init.js';
        import { maxShaftLenUnits, buildParametricModel } from './model.js';
        import { metersPerXUnit } from './context.js';
        // --- GeoData source: real DEM elevations around the Raschpëtzer qanat
        //     (Walferdange / Helmsange, Luxembourg). Fetched client-side at runtime;
        //     falls back to a baked morphological grid if the network is unavailable. ---
        // grid: normalized 0..1 elevation, `cols` west->east, `rows` north->south.
        const geodata = { ready: false, source: '', data: null,
                          cols: 0, rows: 0, minM: 0, maxM: 0 };

        // --- Optional hi-res inset: a small, denser LiDAR patch over just the immediate
        //     qanat-shaft area (see scripts/sample-lidar.mjs / bake-lidar.mjs --out/--var).
        //     Stores RAW metres (not normalised) plus its own small bbox; heights are mapped
        //     into the main geodata's min/max span (see buildHiresInsetMesh) so it sits at the
        //     exact same vertical scale as the surrounding coarse terrain, not its own. ---
        const geodataInset = { ready: false, cols: 0, rows: 0, west: 0, east: 0, south: 0, north: 0, meters: null };
        function loadInsetGeoData() {
            const g = window.BAKED_GEODATA_INSET;
            if (!g || !g.meters) return;
            geodataInset.cols = g.cols; geodataInset.rows = g.rows;
            geodataInset.west = g.west; geodataInset.east = g.east;
            geodataInset.south = g.south; geodataInset.north = g.north;
            geodataInset.meters = g.meters;
            geodataInset.ready = true;
        }
        // Bilinear sample of the inset grid at a real (lon,lat), returning raw metres (masl).
        // Clamps to the inset's own small bbox — this patch is never used outside it.
        function sampleGeoInsetMasl(lon, lat) { return sampleGridMasl(geodataInset, lon, lat); }

        // --- Coarse "town context" grid (~50 m ACT LiDAR 2019 samples over CONTEXT_BBOX, see
        //     scripts/bake-context.mjs): Walferdange centre, the Alzette valley and the plateau.
        //     Only consulted OUTSIDE the main LiDAR grid (GEO_BBOX) — see sampleGeo — so the
        //     modelled qanat window is untouched; it gives the surrounding-context apron, the
        //     title-screen tour and the "You are here" kiosk marker real ground to stand on. ---
        const CONTEXT_BBOX = { west: 6.118, east: 6.162, south: 49.652, north: 49.6708 };
        const geodataContext = { ready: false, cols: 0, rows: 0, west: 0, east: 0, south: 0, north: 0, meters: null };
        function loadContextGeoData() {
            const g = window.BAKED_GEODATA_CONTEXT;
            if (!g || !g.meters) return;
            Object.assign(geodataContext, { cols: g.cols, rows: g.rows, west: g.west, east: g.east,
                south: g.south, north: g.north, meters: g.meters, ready: true });
        }
        const contextTextures = {};   // 'topo' | 'ortho' -> { tex, ready }
        // (Re)called when "High-quality textures" toggles: the 2019 aerial swaps between its
        // 2048 px and 8192 px (~0.4 m/px, mipmapped) versions; the old texture is freed once
        // the new one has arrived.
        function loadContextTextures() {
            const hq = !!params.hqAssets && renderer.capabilities.maxTextureSize >= 8192;   // small GPUs keep the 2048 px photo
            [['topo', 'assets/topomap-context.jpg', false],
             ['ortho', hq ? 'assets/ortho-context-hq.jpg' : 'assets/ortho-context.jpg', hq]].forEach(([key, file, mip]) => {
                const cur = contextTextures[key];
                if (cur && cur.file === file) return;
                if (!cur) contextTextures[key] = { tex: null, ready: false };
                contextTextures[key].file = file;
                new THREE.TextureLoader().load(file, tex => {
                    if (contextTextures[key].file !== file) { tex.dispose(); return; }   // toggled again meanwhile
                    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
                    if (mip) { tex.anisotropy = renderer.capabilities.getMaxAnisotropy(); }
                    else { tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false; }
                    const old = contextTextures[key].tex;
                    contextTextures[key].tex = tex; contextTextures[key].ready = true;
                    if (params.showGhostApron && modelGroup) buildParametricModel();
                    if (old) old.dispose();
                }, undefined, () => console.warn('context texture failed: ' + file));
            });
        }
        function sampleGridMasl(g, lon, lat) {
            const C = g.cols, R = g.rows, d = g.meters;
            const gu = (lon - g.west) / (g.east - g.west);
            const gv = (g.north - lat) / (g.north - g.south);
            const ix = Math.min(Math.max(gu, 0), 1) * (C - 1);
            const iy = Math.min(Math.max(gv, 0), 1) * (R - 1);
            const x0 = Math.floor(ix), y0 = Math.floor(iy);
            const x1 = Math.min(x0 + 1, C - 1), y1 = Math.min(y0 + 1, R - 1);
            const fx = ix - x0, fy = iy - y0;
            const g00 = d[y0 * C + x0], g10 = d[y0 * C + x1];
            const g01 = d[y1 * C + x0], g11 = d[y1 * C + x1];
            const gx0 = g00 + (g10 - g00) * fx, gx1 = g01 + (g11 - g01) * fx;
            return gx0 + (gx1 - gx0) * fy;
        }

        // --- Base-map drape textures (optional): georeferenced rasters baked for GEO_BBOX,
        //     draped on the terrain via per-vertex lon/lat UVs. Each maps a `baseLayer` value
        //     to a texture; loaded once, and a rebuild is triggered on arrival if that layer
        //     is already selected. See scripts/bake-ortho.mjs / bake-hillshade.mjs. ---
        const baseTextures = {};   // baseLayer value -> { tex, ready }
        function loadBaseTexture(key, file) {
            baseTextures[key] = { tex: null, ready: false };
            new THREE.TextureLoader().load(file, tex => {
                tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
                tex.minFilter = THREE.LinearFilter;
                tex.generateMipmaps = false;
                baseTextures[key].tex = tex; baseTextures[key].ready = true;
                if (params.baseLayer === key) buildParametricModel();
            }, undefined, () => console.warn('base-map texture failed to load: ' + file));
        }
        function loadBaseTextures() {
            loadBaseTexture('satellite', 'assets/ortho-walferdange.jpg');
            loadBaseTexture('hillshade', 'assets/hillshade-walferdange.jpg');
            loadBaseTexture('topo', 'assets/topomap-walferdange.jpg');
            loadBaseTexture('winter', 'assets/ortho-winter-walferdange.jpg');
            loadBaseTexture('ortho1967', 'assets/ortho-1967-walferdange.jpg');
        }
        // Thematic overlays draped over the base (transparent PNGs; see bake-overlays.mjs).
        const overlayTextures = {};
        function loadOverlayTexture(key, file) {
            overlayTextures[key] = { tex: null, ready: false };
            new THREE.TextureLoader().load(file, tex => {
                tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
                tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false;
                overlayTextures[key].tex = tex; overlayTextures[key].ready = true;
                if (params.overlay[key]) buildParametricModel();
            }, undefined, () => console.warn('overlay texture failed: ' + file));
        }
        function loadOverlayTextures() {
            loadOverlayTexture('aquifer', 'assets/ov-aquifer-walferdange.png');
            loadOverlayTexture('contours', 'assets/ov-contours-walferdange.png');
            loadOverlayTexture('spot', 'assets/ov-spot-walferdange.png');
            loadOverlayTexture('break', 'assets/ov-break-walferdange.png');
        }

        // Bilinear sample of the geodata grid, mapped THROUGH the current view window.
        //   u: west->east in [0,1] across the rendered slice
        //   v: north(0)->south(1) across the rendered slice
        // The slice (geoView) is a sub-rectangle of the full grid (GEO_BBOX); we convert
        // slice (u,v) -> WGS84 -> full-grid fractional coords, then bilinear sample.
        function sampleGeo(u, v) {
            const C = geodata.cols, R = geodata.rows, d = geodata.data;
            const lon = geoView.west + u * (geoView.east - geoView.west);
            const lat = geoView.north - v * (geoView.north - geoView.south);
            // Beyond the main LiDAR grid: the coarse town-context grid (same metres → same
            // normalisation, so heights stay continuous across the seam).
            if (geodataContext.ready && (lon < GEO_BBOX.west || lon > GEO_BBOX.east || lat < GEO_BBOX.south || lat > GEO_BBOX.north))
                return (sampleGridMasl(geodataContext, lon, lat) - geodata.minM) / ((geodata.maxM - geodata.minM) || 1);
            const gu = (lon - GEO_BBOX.west) / (GEO_BBOX.east - GEO_BBOX.west);
            const gv = (GEO_BBOX.north - lat) / (GEO_BBOX.north - GEO_BBOX.south);
            const ix = Math.min(Math.max(gu, 0), 1) * (C - 1);
            const iy = Math.min(Math.max(gv, 0), 1) * (R - 1);
            const x0 = Math.floor(ix), y0 = Math.floor(iy);
            const x1 = Math.min(x0 + 1, C - 1), y1 = Math.min(y0 + 1, R - 1);
            const fx = ix - x0, fy = iy - y0;
            const g00 = d[y0 * C + x0], g10 = d[y0 * C + x1];
            const g01 = d[y1 * C + x0], g11 = d[y1 * C + x1];
            const gx0 = g00 + (g10 - g00) * fx, gx1 = g01 + (g11 - g01) * fx;
            return gx0 + (gx1 - gx0) * fy;
        }

        // FULL sampled bounding box: a 4x-area (2x each dimension) EU-DEM grid around
        // the Raschpëtzer, centered on 49.668N 6.146E. The scene renders a movable
        // "slice" (sub-window) of this; the Slice controls pan/zoom that window.
        // West edge sits in the Alzette valley (~226 m), east on the Pëtschend
        // plateau (~440 m). Matches geodata-walferdange.js.
        // LiDAR corridor grid (ACT 2019 0.5 m DTM, re-baked). Full sampled extent:
        // Single-sourced in data/render/model-config.json (geoBBox), with the bake-*.mjs scripts.
        const GEO_BBOX = MODEL_CONFIG.geoBBox;

        // Default rendered window = a 1000 m SQUARE patch of ground centred on the grid at
        // "Surrounding area" = 1x, framing the ~300 m qanat. `lon` sets the E–W span; the N–S
        // span is derived to match in metres (see recomputeGeoView), so the surrounding area
        // is always square. `lat` is retained only for the offline procedural fallback (kept
        // in step with `lon` here so the two stay dimensionally consistent).
        const GEO_VIEW_SPAN = { lon: 0.013879, lat: 0.008983 };
        // Cached view window (WGS84 bbox); recomputed whenever "Surrounding area" moves.
        // The window is always CENTERED on the full grid; `surround` grows it out to the full
        // sampled extent. In GeoData mode shafts are placed by their real geo coordinates
        // (geoToScene), so they stay locked to the LiDAR terrain as the window changes.
        // QSCALE only scales the schematic modelPos fallback (procedural mode).
        let geoView = { west: 6.144, east: 6.156, south: 49.662413, north: 49.670188 };  // ~866 m square
        let QSCALE = 1;   // schematic-modelPos scale (procedural fallback only)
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
        function recomputeGeoView() {
            const fullLon = GEO_BBOX.east - GEO_BBOX.west, fullLat = GEO_BBOX.north - GEO_BBOX.south;
            const cLon = (GEO_BBOX.west + GEO_BBOX.east) / 2, cLat = (GEO_BBOX.south + GEO_BBOX.north) / 2;
            const cosLat = Math.cos(cLat * Math.PI / 180);
            // SQUARE surrounding area: the window is always a square patch of GROUND (equal
            // metres E–W and N–S), centred on the grid. E–W (lon) drives the size — that keeps
            // the qanat framing — and N–S (lat) is derived so lat-metres == lon-metres. A degree
            // of latitude is longer than a degree of longitude here, so spanLat = spanLon·cosLat.
            // Capped by the smaller sampled dimension (N–S) so the square never runs past data.
            let spanLon = Math.min(GEO_VIEW_SPAN.lon * params.surround, fullLon);
            let spanLat = spanLon * cosLat;
            if (spanLat > fullLat) { spanLat = fullLat; spanLon = spanLat / cosLat; }
            let south, north;
            if (params.qanatFront) {
                // Debug: pin the qanat to the FRONT (+Z/south) cut face so the strata
                // cross-section sits right in front of it; the square then extends north.
                // Only ~540 m of data lies north of the qanat, so shrink the square to fit
                // (cheap — no extra sampling); the qanat stays pinned at the front.
                const frontMarginLat = params.frontMarginM / 111320;   // clip-off margin (dev slider)
                if (params.frontMarginSymmetric) {
                    // "Qanat clip-off margin", mirrored to both ends: a THICK STRIP running the
                    // full current E–W extent (spanLon — whatever "Surrounding area" set, left
                    // untouched here), clipped tight in the N–S direction to a straight
                    // reference line through the qanat (qanatCenterlineAt — the "Qanat
                    // centreline" select, P3–P9 by default) plus a uniform margin on each side.
                    // At the slider's low end the strip is barely thicker than the margin
                    // itself; larger margins widen the strip and reveal more ground to the
                    // north and south. An earlier version centred on the MIDPOINT of
                    // QANAT_LAT_S/N (the naive north/southmost shaft latitudes) with a base
                    // half-thickness from their spread — but the qanat genuinely bends at P1
                    // (see QANAT_LINE_P3P9/_FIT above), so that span already covered ~80 m of
                    // real bend before the margin added anything, making even a 1 m margin look
                    // huge. Anchoring to a line through the straight run instead means the
                    // margin alone sets the strip's half-thickness — no hidden base amount.
                    // NOT a square: an earlier version recomputed spanLon = spanLat / cosLat
                    // afterward, forcing a square patch that grew/shrank in BOTH directions —
                    // so the slider looked like it was resizing a square window centred on the
                    // qanat, not thickening a full-length strip across it. spanLon (and
                    // therefore params.width) is deliberately left alone below; only spanLat
                    // (and params.depth) come from the centreline + margin.
                    const routeMid = qanatCenterlineAt(cLon);
                    const half = Math.min(frontMarginLat, fullLat / 2);
                    south = routeMid - half; north = routeMid + half;
                    spanLat = north - south;
                } else {
                    // Same "not a square" fix as the Symmetric branch above: capping spanLat
                    // here used to also recompute spanLon = spanLat / cosLat, so moving the
                    // clip-off margin (which shifts availLat) silently resized the E–W width
                    // too — the margin looked like it was squaring the window instead of only
                    // adjusting the front (south) edge. spanLon (and params.width) now stays
                    // exactly whatever "Surrounding area" set; only spanLat/depth change here.
                    const availLat = (GEO_BBOX.north - QANAT_LAT_S) + frontMarginLat;
                    if (spanLat > availLat) spanLat = availLat;
                    south = QANAT_LAT_S - frontMarginLat;
                    north = south + spanLat;
                }
            } else {
                south = cLat - spanLat / 2; north = cLat + spanLat / 2;
            }
            geoView = { west: cLon - spanLon / 2, east: cLon + spanLon / 2, south, north };
            QSCALE = GEO_VIEW_SPAN.lon / spanLon;
            // Mesh grows with the window: width tracks spanLon so metersPerXUnit =
            // (spanLon × mPerDegLon) / width stays CONSTANT (the qanat keeps its on-screen
            // size/position). depth tracks spanLat via the SAME real-world scale (not just set
            // equal to width) so metersPerZUnit stays equal to metersPerXUnit — isotropic even
            // when the window isn't square (the Symmetric clip-off strip: full E–W width, a
            // narrower N–S thickness). In every other branch spanLat == spanLon·cosLat exactly,
            // so this reduces to depth == width, unchanged from before.
            params.width = BASE_WIDTH * (spanLon / GEO_VIEW_SPAN.lon);
            params.depth = params.width * (spanLat / (spanLon * cosLat));
            applyQanatScale();
            return geoView;
        }

        function setGeoStatus(msg) {
            const el = document.getElementById('geo-status');
            if (el) el.textContent = msg || '';
        }

        // Adopt a {cols,rows,minM,maxM,meters[]} grid (meters) as the active geodata,
        // normalizing to 0..1 from its own min/max.
        function adoptMeterGrid(g, source) {
            const n = g.meters.length;
            const d = new Float32Array(n);
            const span = (g.maxM - g.minM) || 1;
            for (let k = 0; k < n; k++) d[k] = (g.meters[k] - g.minM) / span;
            geodata.data = d; geodata.cols = g.cols; geodata.rows = g.rows;
            geodata.minM = g.minM; geodata.maxM = g.maxM; geodata.ready = true; geodata.source = source;
        }

        // The terrain is the baked ACT LiDAR grid shipped with the page
        // (assets/geodata-walferdange.js → window.BAKED_GEODATA): instant, offline, the same for
        // everyone. Without it there is no model to show.
        function loadGeoData(cb) {
            if (geodata.ready) { if (cb) cb(true); return; }
            if (!(window.BAKED_GEODATA && window.BAKED_GEODATA.meters)) {
                console.error('Terrain data (assets/geodata-walferdange.js) did not load.');
                setGeoStatus('The terrain data could not be loaded. Reload the page.');
                return;
            }
            adoptMeterGrid(window.BAKED_GEODATA, 'baked ACT LiDAR 0.5 m');
            setGeoStatus('ACT LiDAR 2019 (0.5 m) · ' +
                         Math.round(geodata.minM) + '–' + Math.round(geodata.maxM) + ' m');
            if (cb) cb(true);
        }

        // GeoData vertical multiplier: scene Y-units spanning the full DEM elevation range,
        // chosen so the TRUE vertical exaggeration equals params.vExag (1.0 = true scale).
        // exag = metersPerXUnit / metersPerYUnit, metersPerYUnit = span / geoVMul,
        // so geoVMul = vExag * span / metersPerXUnit. This makes one slider (vExag) the
        // single, honest vertical control and keeps true scale constant as the window changes.
        function geoVMul() {
            const span = (geodata.maxM - geodata.minM) || 1;
            return params.vExag * span / metersPerXUnit();
        }

        // Terrain height (scene Y) from the LiDAR grid. Returns 0 until the grid is ready.
        function getTerrainHeight(x, z) {
            if (!geodata.ready) return 0;
            // NB: do NOT clamp u/v to the rendered window here. Shafts are georeferenced at
            // fixed scene coords; when "Surrounding area" shrinks the window below the qanat
            // footprint, the end shafts fall outside [0,1]. Clamping pinned their heads to the
            // window-edge elevation, so they appeared to jump/detach as the slider moved.
            // sampleGeo() converts (u,v) back to WGS84 and clamps against the FULL sampled grid
            // (GEO_BBOX, wider than the window), so out-of-window points still read their TRUE
            // elevation — the shafts stay locked to the ground they sit on.
            let u = (x + params.width / 2) / params.width;
            const v = (z + params.depth / 2) / params.depth;
            if (params.flipWE) u = 1 - u;
            return sampleGeo(u, v) * geoVMul();
        }

        // Vertical model-units -> real metres, for honest depth read-outs & exaggeration.
        // GeoData knows real metres; other sources are calibrated so the deepest shaft ~36 m.
        function metersPerYUnit() {
            if (geodata.ready) {
                return metersPerXUnit() / params.vExag;   // exag = mpx/mpy = vExag
            }
            // calibrate so the tallest shaft maps to QANAT.maxDepthM
            return QANAT.maxDepthM / Math.max(0.001, maxShaftLenUnits);
        }

        // REAL_FLOOR / REAL_DEPTH now come from the SSOT (see top of script).
        // Real surface elevation (m) at a model surface height: GeoData is true metres;
        // other sources use a nominal site datum (valley ~340 m, plateau ~390 m).
        const DATUM = MODEL_CONFIG.datum || { nominalValleyMasl: 340, nominalPlateauMasl: 385 };
        const NOMINAL_RANGE_M = DATUM.nominalPlateauMasl - DATUM.nominalValleyMasl;
        function surfaceMeters(surfaceY) {
            if (geodata.ready)
                return geodata.minM + (surfaceY / geoVMul()) * ((geodata.maxM - geodata.minM) || 1);
            return DATUM.nominalValleyMasl + (surfaceY / params.plateauHeight) * NOMINAL_RANGE_M;
        }
        // Gallery (channel) floor elevation (m): the real longitudinal profile is
        // near-level — a constant ~0.1% grade (10 cm / 100 m) rising gently eastward so
        // water runs West to the villa — plus two documented stepped falls: 1 m under P4
        // and 1.2 m under P6 [brochure p.26-27]. Anchored ~354 m at P-7A.
        function galleryFloorMeters(x) {
            const g = SSOT.gallery.gallery;
            // x is a scaled scene coord; the schematic layout uses scaled modelPos too.
            let e = 354.0 + (g.gradientPct / 100) * metersPerXUnit() * (x + 21 * QSCALE);
            for (const step of g.steps) {                 // documented stepped falls
                const sx = shaftById[step.underShaft] && shaftById[step.underShaft].modelPos
                    ? shaftById[step.underShaft].modelPos.x * QSCALE : null;
                if (sx != null && x > sx) e += step.dropM;
            }
            return e;
        }
        // Near-level gallery floor (masl) from REAL longitude, for georeferenced (GeoData)
        // placement. Anchored at a surveyed shaft floor (gallery.floorAnchorShaft: P-4, 355.4 m),
        // constant 0.1% grade rising eastward, plus the two documented stepped falls (1 m under
        // P4, 1.2 m under P6). The database validator (vendor/raschpetzer-database/scripts/validate.mjs) checks the floors against the same line.
        const FLOOR_ANCHOR = (a => ({ lon: a.geo.lon, masl: a.floorElevM }))(shaftById[SSOT.gallery.gallery.floorAnchorShaft]);
        function floorMaslAtLon(lon) {
            const g = SSOT.gallery.gallery;
            const mPerDegLon = 111320 * Math.cos(GEO_BBOX.south * Math.PI / 180);
            let e = FLOOR_ANCHOR.masl + (g.gradientPct / 100) * (lon - FLOOR_ANCHOR.lon) * mPerDegLon;
            for (const step of g.steps) {                 // floor is higher east of each step
                const sr = shaftById[step.underShaft];
                if (sr && sr.geo && lon > sr.geo.lon) e += step.dropM;
            }
            return e;
        }
        // Convert a real depth (m) into model Y-units under the current vertical scale.
        function metersToYDepth(depthM) {
            if (geodata.ready)
                return depthM / metersPerYUnit();     // consistent with the terrain vertical scale
            return depthM * params.plateauHeight / NOMINAL_RANGE_M;
        }
        // Shaft/gallery cross-sections are drawn as a multiple of their true 1:1 scale (the
        // qanat's real ~1 m shaft / ~15-45 cm gallery would be sub-pixel against the 700 m
        // terrain at 1x). The "diameter realism" slider IS that multiplier: 1x = real size,
        // higher values exaggerate every element proportionally for visibility.
        // Hoisted to top level (not rebuilt per model rebuild) since both only depend on the
        // static SSOT ranges / the current params — shared by the shaft/gallery builders AND
        // the qanat cross-section cutaway's hole-carving (so the hole always matches the tube).
        const SHAFT_RADIUS_M = (SSOT.site.site.shaftDiameterRangeM[0] + SSOT.site.site.shaftDiameterRangeM[1]) / 4;
        const GALLERY_RADIUS_M = ((SSOT.site.site.galleryWidthRangeM[0] + SSOT.site.site.galleryWidthRangeM[1]) / 2 +
            (SSOT.site.site.galleryHeightRangeM[0] + SSOT.site.site.galleryHeightRangeM[1]) / 2) / 4;
        export { geodata, geodataInset, loadInsetGeoData, sampleGeoInsetMasl, CONTEXT_BBOX, geodataContext,
            loadContextGeoData, contextTextures, loadContextTextures, baseTextures, loadBaseTextures,
            overlayTextures, loadOverlayTextures, GEO_BBOX, GEO_VIEW_SPAN, geoView, QSCALE, pillarDefs, geoToScene,
            recomputeGeoView, loadGeoData, geoVMul, getTerrainHeight, metersPerYUnit, surfaceMeters,
            galleryFloorMeters, floorMaslAtLon, metersToYDepth, SHAFT_RADIUS_M, GALLERY_RADIUS_M };
