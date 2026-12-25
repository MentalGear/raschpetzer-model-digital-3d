        // #wip-banner is a normal-flow flex item (so #app-row's flex:1 auto-reclaims its space
        // on dismiss), but the drawer + its reopen button are position:fixed — those escape the
        // flex flow entirely and position against the viewport, so they need the banner's real
        // height (it can wrap to 2 lines on narrow screens) fed back in as a CSS var to clear it.
        (function () {
            const banner = document.getElementById('wip-banner');
            const closeBtn = document.getElementById('wip-banner-close');
            const sync = () => {
                const h = (banner && !document.body.classList.contains('wip-dismissed')) ? banner.offsetHeight : 0;
                document.documentElement.style.setProperty('--wip-h', h + 'px');
            };
            if (closeBtn) closeBtn.addEventListener('click', () => { document.body.classList.add('wip-dismissed'); sync(); });
            window.addEventListener('resize', sync);
            sync();
        })();
        const params = {
            plateauHeight: 5.0,           // vertical unit reference (non-GeoData fallback datum)
            contourSpacing: 0.20,
            showContourLines: true,       // independent overlay, like Forest paths (not a base-layer choice)
            width: 70,
            depth: 40,
            baseY: -2,
            vExag: 1.0,                   // TRUE vertical exaggeration (1.0 = true scale)
            surround: 1.0,                // how much surrounding DEM to show — default to max (full window)
            navMode: 'normal',            // camera navigation: 'normal' (map-like, default) | 'power' (free orbit)
            flipWE: false,                // mirror the terrain West<->East
            baseLayer: 'none',            // terrain surface graphic: 'satellite' | 'topo' | ... | 'none' (plain)
            overlay: { aquifer: false, contours: false, spot: false, break: false },  // draped thematic overlays
            showGeology: true,            // real strata + groundwater/qanat flows
            geologyDetailed: false,       // info-board look for the strata (pastel bands with drawn patterns, water-bearing sandstone speckled blue)
            qanatDetailed: false,         // info-board look for the qanat (grey stippled shafts / gallery, outlined; the water a blue line)
            contourHeights: false,        // contour lines at round heights (every 2 m, index line every 10 m) — "height indication"
            labelShafts: true,            // shaft names (P-7A … P9)
            labelDepths: false,           // shaft depths with the names ("↕ 36 m")
            showShaftMarkers: true,       // a pin + ground ring over each shaft head, shown when the view is at the site (updateShaftMarkers)
            labelPlaces: true,            // place names (Alzette hillside, Pëtschend, Heedchen) + the way to the villa
            labelContours: true,          // contour heights (numbers on the index lines)
            strataDetailed: false,        // overlay detailed geology (bedding lines, mounded water table, unit labels)
            showDip: false,               // overlay: parallel bedding lines tilted to show the ~2% SE dip (exaggerated, schematic)
            terrainOpacity: 1.0,          // fill-surface opacity (contour lines stay opaque)
            year: 2025,                   // timeline OFF by default → present day (complete, as-known qanat)
            showOverflow: false,          // P-4 overflow / lateral (deviation) channel (optional)
            showVilla: true,              // inferred recipient villa marker (default on)
            showVillaWater: true,         // an assumed water line from the qanat's outflow to the villa (dashed, labelled)
            showXsec: true,               // gallery cross-section hotspots along the qanat (fig 5-15)
            showGhostApron: true,         // faded low-res terrain apron west toward the inferred villa
            showHiresInset: false,        // higher-resolution LiDAR patch over the immediate qanat-shaft area
            hiresInsetTint: false,        // tint that patch a distinct colour instead of matching the terrain
            hiresInsetNativeRes: false,   // dev-only: tessellate to match the fetched grid instead of a fixed cap (perf risk)
            xrayUnderground: true,        // subsurface structures always atop terrain (x-ray); off = occluded by terrain
            showSides: true,              // terrain block side walls
            showPaths: false,             // forest/hiking paths (OpenStreetMap)
            showPois: true,               // floating visitor points of interest (data/poi.json)
            attractMode: true,            // title screen + ~90 s camera tour on load and after 2 min idle (kiosk)
            showBuildings: true,          // 3D buildings (ACT 2023 LOD2 textured; OSM fallback) on the surrounding-context terrain
            buildingsSeeThrough: true,    // buildings between the camera and its target dissolve (dithered)
            otherBuildings: 'none',        // town buildings that are not landmarks: 'none' | 'ghost' | 'full'
            mountainName: true,           // write the name into the hillside (and drop the floating far-away marker)
            showQanat: true,              // the subsurface (shafts, gallery, water); off = only the ground surface
            showWalkTown: false,          // visitor route: on foot from the town centre (data/render/tour.json walkway)
            showWalkParking: false,       // visitor route: from the car park (data/render/tour.json walkwayParking)
            hqAssets: /[?&]hq=0\b/.test(location.search) ? false : (/[?&]hq=1\b/.test(location.search) || Math.max(innerWidth, innerHeight) * (window.devicePixelRatio || 1) >= 1900),   // high-quality textures: HQ building atlases + finer context aerial; on by itself on big screens (?hq=0 / ?hq=1 override)
            attractReveal: 'mixed',       // how the tour reveals the qanat: 'mixed' (slice for the wide shot, trench for close-ups) | 'cut' (terrain trench) | 'slice' (whole landscape cut along the qanat) | 'split' (split screen)
            attractBlur: false,           // frosted-glass (backdrop blur) panels and captions everywhere — GPU-heavy, so off by default
            contextEdgeFade: true,        // the town context fades into the background at its border
            poiScale: 1.0,                // POI marker size multiplier ("POI size" slider)
            poiScreenSize: true,          // POI markers keep a constant on-screen size (off = scale with the model)
            poiDeclutter: true,           // hide POI markers that would overlap a higher-priority one on screen
            showAux: false,               // auxiliary dry channel (P-7A/P-5A), detached from main
            showSounding: false,          // exploratory sounding gallery at P1 (documented, no channel, schematic extent)
            showSteps: false,             // gallery floor-drop step markers (P4/P6) — off by default
            showResearchStatus: false,    // explored/unexplored + construction-work status (fig 6-4) — off by default
            showPerched: false,           // perched pre-construction water table + drawdown band
            pbr: false,                   // realistic PBR stone materials (textured shafts/walls) — DEV only
            undergroundOpacity: 1.0,      // opacity multiplier over the whole subsurface group (x-ray OFF)
            xrayOpacity: 0.5,             // opacity multiplier over the whole subsurface group (x-ray ON) — separate, defaults lower
            shaftCutaway: false,          // dev "Look inside": clip the camera-facing half through the subsurface centre
            seeInside: false,             // "See inside (follow view)": clip the camera-facing half through the current view target, following the camera as it orbits
            detailedGallery: false,       // reconstructed hollow gallery bore (fig 5-15 profile) over the explored reach, instead of the solid tube
            diameterRealism: 1.25,        // multiplier of true 1:1 scale for shaft/gallery radii: 1x = real size, higher = exaggerated for visibility
            xsecCutaway: false,           // Qanat cutaway: a plane locked along the route's Z-centreline slices the terrain + shaft/gallery open lengthwise (north/south half removed)
            xsecCutawayFullRoute: false,  // extend the hollow reconstructed bore across the whole route (inferred ends included), not just the explored core
            terrainCullBack: true,        // cull the terrain surface back face (FrontSide) so the underside isn't drawn when viewing from below — default on
            sideCullBack: true,           // dev: cull the terrain side-wall back faces (FrontSide) so they're not visible from the far side — default on
            qanatFront: true,             // pin the qanat to the front cut face (strata read behind it) — default on
            frontMarginM: 1,              // qanat clip-off margin (m) beyond the cut edge(s) (qanatFront); slider min 1
            frontMarginSymmetric: false,  // mirror the clip-off margin onto the back/north side too (qanatFront)
            clipCenterline: 'p3p9',       // which line the Symmetric clip-off measures its margin from: 'p3p9' | 'fit'
            terrainDensity: 1.0,          // debug: mesh/contour tessellation multiplier (1 = auto = ~1.5× LiDAR grid)
            presetsCompact: false,        // dev-set persistent preference: smaller "Quick views" preset cards
            showHitboxes: false,          // dev: draw the actual pickInMeshes() tap-tolerance box over each pickable marker
            devMode: false                // developer mode: red border + exposes dev-only toggles (Super/⌘+D)
        };

        // --- Shareable UI-options URL: encode `params` too (?ui=<JSON diff vs defaults>), the
        // same replaceState-only approach as setSelectionURL/setCameraURL elsewhere in this
        // file — only keys that differ from the as-declared defaults are written (keeps the
        // URL short and stable when nothing's been touched), and only once a change has
        // settled (see scheduleParamsURLWrite): never on every keystroke or slider-drag tick,
        // so this never pollutes browser history or spams the History API.
        const DEFAULT_PARAMS = JSON.parse(JSON.stringify(params));   // clone before any mutation
// The panel's controls and the option each one shows: control id → key in `params`
        // ('overlay.aquifer' = params.overlay.aquifer). The one list behind the re-sync of the panel
        // from the options (a shared link, a tour scene), the quick views' reset, and the tour
        // editor's "changed here" marks. A new control goes here once, next to its own listener.
        const PARAM_CONTROLS = {
            'param-baselayer': 'baseLayer', 'param-clip-centerline': 'clipCenterline', 'param-geology': 'showGeology',
            'param-dip': 'showDip', 'param-underground': 'xrayUnderground', 'param-realistic-diameters': 'diameterRealism',
            'param-underground-opacity': 'undergroundOpacity', 'param-villa': 'showVilla', 'param-xsec': 'showXsec',
            'param-aux': 'showAux', 'param-sounding': 'showSounding', 'param-overflow': 'showOverflow',
            'param-steps': 'showSteps', 'param-research-status': 'showResearchStatus', 'param-perched': 'showPerched',
            'param-paths': 'showPaths', 'param-pois': 'showPois', 'param-attract': 'attractMode',
            'param-buildings': 'showBuildings', 'param-buildings-see': 'buildingsSeeThrough',
            'param-other-buildings': 'otherBuildings', 'param-mountain-name': 'mountainName', 'param-show-qanat': 'showQanat',
            'param-walk-town': 'showWalkTown', 'param-walk-parking': 'showWalkParking', 'param-xray-opacity': 'xrayOpacity',
            'param-hq-assets': 'hqAssets', 'param-attract-reveal': 'attractReveal', 'param-attract-blur': 'attractBlur',
            'param-edge-fade': 'contextEdgeFade', 'param-poi-size': 'poiScale', 'param-poi-screen': 'poiScreenSize',
            'param-poi-declutter': 'poiDeclutter', 'ov-aquifer': 'overlay.aquifer', 'ov-contours': 'overlay.contours',
            'ov-spot': 'overlay.spot', 'ov-break': 'overlay.break', 'param-sides': 'showSides',
            'param-ghost-apron': 'showGhostApron', 'param-hires-inset': 'showHiresInset',
            'param-hires-inset-tint': 'hiresInsetTint', 'param-terrain-cullback': 'terrainCullBack',
            'param-terrain-opacity': 'terrainOpacity', 'param-surround': 'surround', 'param-front-margin': 'frontMarginM',
            'param-front-margin-symmetric': 'frontMarginSymmetric', 'param-detailed-gallery': 'detailedGallery',
            'param-villa-water': 'showVillaWater', 'param-geology-detailed': 'geologyDetailed',
            'param-qanat-detailed': 'qanatDetailed', 'param-contour-heights': 'contourHeights',
            'param-label-shafts': 'labelShafts', 'param-label-depths': 'labelDepths', 'param-shaft-markers': 'showShaftMarkers',
            'param-label-places': 'labelPlaces', 'param-label-contours': 'labelContours', 'param-vexag': 'vExag',
            'param-flip': 'flipWE', 'param-density': 'terrainDensity', 'param-pbr': 'pbr',
            'param-strata-detail': 'strataDetailed', 'param-see-inside': 'seeInside', 'param-shaft-cutaway': 'shaftCutaway',
            'param-xsec-cutaway': 'xsecCutaway', 'param-xsec-fullroute': 'xsecCutawayFullRoute',
            'param-side-cullback': 'sideCullBack', 'param-hires-inset-native': 'hiresInsetNativeRes',
            'param-presets-compact': 'presetsCompact', 'param-show-hitboxes': 'showHitboxes',
            'param-contours': 'contourSpacing', 'param-contour-lines': 'showContourLines'
        };
        // Preferences of this device or session, not part of a view: a quick view leaves them alone.
        const PRESET_KEEP = new Set(['attractMode', 'attractReveal', 'attractBlur', 'hqAssets', 'presetsCompact', 'showHitboxes']);
        const getParam = (key, from = params) => key.split('.').reduce((o, k) => o[k], from);
        function setParam(key, v) {
            const path = key.split('.'), last = path.pop();
            path.reduce((o, k) => o[k], params)[last] = v;
        }
        // The visitor's "reduce motion" setting: every camera move becomes a cut.
        const REDUCE_MOTION = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        // --- The frame clock. animate() sets frameNow once per frame; everything that eases over
        // time takes its step from it, so all of a frame's animations agree on the time.
        let frameNow = 0;
        function setFrameNow(now) { frameNow = now; }
        // Seconds since `state` was last stepped (0 the first time, at most 0.1 after a pause).
        function frameDt(state, now = frameNow || performance.now()) {
            const dt = Math.min(0.1, (now - (state.last || now)) / 1000);
            state.last = now;
            return dt;
        }
        // One step of an exponential ease of `cur` towards `goal` (rate per second).
        const easeTo = (cur, goal, rate, dt) => cur + (goal - cur) * (1 - Math.exp(-dt * rate));
        let hydrateControlsHook = null;   // set by setupUI: re-sync every panel control from `params`
        function setHydrateControlsHook(fn) { hydrateControlsHook = fn; }
        // Tour editor state (declared early: the zoom clamp, the idle timer and the render loop read it).
        const tourEd = { open: false, lib: null, tourId: null, sel: 0, past: [], future: [], lastTag: '', saved: null,
            camMoved: false, builtin: null, preview: null, confirm: null, toastTimer: null, resume: null, toastUndo: null };
        // Keys that never round-trip through the URL:
        // - devMode is a dev/debug toggle (⌘/Ctrl+D), not a view worth sharing, and restoring
        //   it wouldn't run setDevMode()'s own UI side effects anyway (see
        //   hydrateControlsFromParams's comment).
        // - width/depth aren't UI options at all — buildParametricModel() recomputes them
        //   from the real geodata extent on every build (see the `params.width = ...` /
        //   `params.depth = ...` lines), so they'd differ from their hardcoded defaults on
        //   every single load regardless of anything the user touched, polluting every ?ui=
        //   with noise. plateauHeight/baseY are never reassigned at all (kept
        //   here only as documentation of the same "not a real option" category).
        const PARAMS_URL_EXCLUDE = new Set(['devMode', 'showHitboxes', 'plateauHeight', 'width', 'depth', 'baseY']);
        function paramsDiff() {
            const diff = {};
            for (const k in DEFAULT_PARAMS) {
                if (PARAMS_URL_EXCLUDE.has(k)) continue;
                const dv = DEFAULT_PARAMS[k], v = params[k];
                if (dv && typeof dv === 'object') {
                    const sub = {};
                    let changed = false;
                    for (const sk in dv) if (v[sk] !== dv[sk]) { sub[sk] = v[sk]; changed = true; }
                    if (changed) diff[k] = sub;
                } else if (v !== dv) {
                    diff[k] = v;
                }
            }
            return diff;
        }
        function setParamsURL() {
            const url = new URL(location.href);
            const diff = paramsDiff();
            if (Object.keys(diff).length) url.searchParams.set('ui', JSON.stringify(diff));
            else url.searchParams.delete('ui');
            history.replaceState(null, '', url);
        }
        function parseParamsFromURL() {
            const raw = new URLSearchParams(location.search).get('ui');
            if (!raw) return null;
            try {
                const obj = JSON.parse(raw);
                return (obj && typeof obj === 'object') ? obj : null;
            } catch { return null; }
        }
        // Applied once, immediately — before setupUI() reads `params` to set each control's
        // initial displayed value, and before init()/buildParametricModel() use `params` to
        // build the first frame.
        (function applyParamsFromURL() {
            const urlParams = parseParamsFromURL();
            if (!urlParams) return;
            for (const k in urlParams) {
                if (!(k in DEFAULT_PARAMS) || PARAMS_URL_EXCLUDE.has(k)) continue;   // ignore unknown/stale/excluded keys
                if (DEFAULT_PARAMS[k] && typeof DEFAULT_PARAMS[k] === 'object') Object.assign(params[k], urlParams[k]);
                else params[k] = urlParams[k];
            }
        })();
        // Debounced write: coalesces a burst of slider-drag 'input' events into one
        // replaceState call ~0.6s after the last change (no inertia/damping to wait out here,
        // unlike the camera, so a much shorter settle window is still safely history-friendly).
        let _paramsURLTimer = null;
        function scheduleParamsURLWrite() {
            clearTimeout(_paramsURLTimer);
            _paramsURLTimer = setTimeout(setParamsURL, 600);
        }
        // Delegated (not one listener per control): every settings input/checkbox/select in
        // this app is already named id="param-*" (see setupUI()), so one pair of listeners
        // here covers all ~40 of them — and any added later — without touching their existing
        // per-control change handlers. navMode and the "Quick views" presets are the two
        // exceptions (button clicks / programmatic el.value assignment, neither of which fires
        // input/change) — those call scheduleParamsURLWrite() explicitly at their call sites.
        function onParamControlEvent(ev) {
            if (ev.target && ev.target.id && ev.target.id.startsWith('param-')) scheduleParamsURLWrite();
        }
        document.addEventListener('input', onParamControlEvent);
        document.addEventListener('change', onParamControlEvent);
        export { params, DEFAULT_PARAMS, PARAM_CONTROLS, PRESET_KEEP, getParam, setParam, REDUCE_MOTION, setFrameNow,
            frameDt, easeTo, hydrateControlsHook, setHydrateControlsHook, tourEd, paramsDiff, scheduleParamsURLWrite };
