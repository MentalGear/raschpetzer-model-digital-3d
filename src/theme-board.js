        import { params } from './params.js';
        import { SSOT, MODEL_CONFIG, STRATA, shaftById, REAL_FLOOR } from './data.js';
        import { geodata, geoView, pillarDefs, geoVMul, getTerrainHeight, surfaceMeters, floorMaslAtLon,
            metersToYDepth } from './geodata.js';
        import { scene, modelGroup } from './init.js';
        import { buildParametricModel } from './model.js';
        import { tourLook, metersPerXUnit } from './context.js';
        // Dark-mode preference. Defaults to following the OS/browser, but the panel-bottom
        // "Theme" toggle can pin it to light/dark regardless (persisted across visits).
        let themeOverride = (() => {
            try { return localStorage.getItem('rasch-theme') || 'auto'; } catch (e) { return 'auto'; }
        })();
        function prefersDark() {
            if (themeOverride === 'dark') return true;
            if (themeOverride === 'light') return false;
            return window.matchMedia('(prefers-color-scheme: dark)').matches;
        }
        // Applies the theme choice: persists it, stamps <html data-theme> (the modal-card CSS
        // keys off this, matching the artifact-style pattern of media-query default + explicit
        // override), and re-tints the scene background + terrain fill for the new state.
        function applyTheme(mode) {
            themeOverride = mode;
            try { localStorage.setItem('rasch-theme', mode); } catch (e) {}
            document.documentElement.dataset.theme = (mode === 'auto') ? '' : mode;
            if (scene) scene.background = new THREE.Color(sceneBackgroundColor());
            if (typeof buildParametricModel === 'function' && modelGroup) buildParametricModel();
            document.querySelectorAll('#theme-toggle .segmented button').forEach(b =>
                b.classList.toggle('active', b.dataset.theme === mode));
            // The two <meta name="theme-color" media="..."> tags only cover the "auto" (OS-
            // matched) case; an explicit Light/Dark override needs its OWN unconditional tag
            // (no media attribute) to actually win over the OS preference in the browser chrome.
            let metaEl = document.querySelector('meta[name="theme-color"]:not([media])');
            if (mode === 'auto') { if (metaEl) metaEl.remove(); }
            else {
                if (!metaEl) { metaEl = document.createElement('meta'); metaEl.name = 'theme-color'; document.head.appendChild(metaEl); }
                metaEl.content = sceneBackgroundColor();
            }
        }
        // Darkens the configured (light, paper-toned) scene background to match the OS/browser
        // dark-mode preference, since the sidebar chrome is always-dark but the 3D view background
        // otherwise stays a fixed light cream regardless of the user's theme.
        function sceneBackgroundColor() {
            const light = MODEL_CONFIG.background || '#f5f0ea';
            const dark = MODEL_CONFIG.backgroundDark || '#20242c';
            return prefersDark() ? dark : light;
        }
        function sceneRadius(realRadiusM) {
            return (realRadiusM / metersPerXUnit()) * params.diameterRealism;
        }
        // The standard look's strata, all read from data/geology.json (no geology numbers here).
        // Shared by the longitudinal geology cross-section (addGeology), the qanat cross-section
        // cutaway's strata cut and the title tour's trench walls, so all agree on the boundaries.
        const GEO = SSOT.geology.geology;
        const geoStratum = code => GEO.strata.find(s => s.code === code);
        const COVER_M = geoStratum('cover').thicknessRangeM[0];   // weathered cover on the plateau
        const KO_M = geoStratum('ko').thicknessM;                 // Keuper mudstone
        // Base of the Luxembourg sandstone (m a.s.l.): geology.li2Base per shaft, interpolated by
        // longitude, held at the end values beyond the first / last shaft.
        const LI2_BASE = Object.entries(GEO.li2Base.masl)
            .map(([id, masl]) => ({ lon: shaftById[id].geo.lon, masl })).sort((a, b) => a.lon - b.lon);
        function li2BaseMaslAtLon(lon) {
            const P = LI2_BASE;
            if (lon <= P[0].lon) return P[0].masl;
            for (let i = 1; i < P.length; i++)
                if (lon <= P[i].lon) return P[i - 1].masl + (P[i].masl - P[i - 1].masl) * (lon - P[i - 1].lon) / (P[i].lon - P[i - 1].lon);
            return P[P.length - 1].masl;
        }
        // One column of the standard section at scene x under the surface y s (scene units):
        //   w  base of the weathered cover
        //   g  base of the Luxembourg sandstone (clipped under the cover: none where the hillside drops below it)
        //   wl the water line: the drained table at the gallery floor (geology.section display offset)
        //   m  base of the marly sandstone / marl / limestone beds, anchored to the floor (so the Keuper
        //      keeps its digitised depth), k base of the Keuper mudstone
        function strataColumnYs(x, s, base) {
            const S = GEO.section, floorM = floorMaslAtLon(sceneXToLon(x)), w = s - metersToYDepth(COVER_M);
            const wl = Math.min(maslToY(floorM - S.waterLineBelowFloorM), w - 0.02);
            const g = Math.min(maslToY(li2BaseMaslAtLon(sceneXToLon(x))), w - 0.02);
            const m = Math.max(wl - metersToYDepth(S.li1BaseBelowFloorM - S.waterLineBelowFloorM), base + 0.6);
            const k = Math.max(m - metersToYDepth(KO_M), base + 0.3);
            return { w, g, wl, m, k };
        }
        // --- Info-board look ("Detailed qanat" / "Detailed geology"), after the Raschpëtzer site
        // panel's block diagram: pastel strata with drawn patterns (dry ground plain beige, the
        // water-bearing sandstone light blue with white speckles, the marl teal with dashes), grey
        // stippled shafts and gallery with dark outlines, and the water as a strong blue line.
        // The patterns are procedural (world position → cells), so they need no textures.
        const BOARD = { dry: 0xf6e4c8, wet: 0xbfdcf2, marl: 0xc0e5da, ko: 0xecd5cd, km: 0xf2e7cb,
            shaft: 0x6b6b6b, open: 0xf8f5ee, edge: 0x262626, water: 0x1a73e0, waterInf: 0x5a9be0, aux: 0x8d8d8d, visitor: 0xe2569f };
        // pattern ids: 0 plain · 1 speckle (white dots) · 2 dashes (darker) · 3 stipple (fine dark dots) · 4 sparse dots · 5 white dashes
        const BOARD_BANDS = {
            weath:   { c: BOARD.dry,  pat: 0, code: 'cover' },
            sandDry: { c: BOARD.dry,  pat: 0, code: 'li2' },
            sand:    { c: BOARD.wet,  pat: 1, code: 'li2' },
            marl:    { c: BOARD.marl, pat: 5, code: 'li1' },   // white dashes, as on the panel
            ko:      { c: BOARD.ko,   pat: 2, code: 'ko' },
            km:      { c: BOARD.km,   pat: 4, code: 'km3' },
            hill:    { c: 0xf4ede0,   pat: 0, code: 'cover' },   // the hillside above the panel's section edge
            void:    { c: 0xffffff,   pat: 0, code: 'cover', skip: true }   // below the section's bottom edge: not drawn
        };
        // Where the drawn water table sits between the top of the sandstone (w) and its base (g):
        // illustrative, like the info board's (the sandstone is saturated well above the gallery).
        const BOARD_WT_FRAC = 0.78;
        // A strata column [surface, w, g, m, k, base] → the board's bands, top down (callers pass the
        // water line as g: the board draws the water-bearing sandstone down to it):
        // [[top, bottom, bandKey], …] (the sandstone split into a dry and a water-bearing part).
        // The board look's strata at scene x, as the site's information panel draws them (an
        // ILLUSTRATIVE trace, data/render/geology.json boardProfile), registered to the shafts: each
        // sample sits t of the way between two shafts and gives its boundaries as fractions of the
        // local shaft frame (0 = gallery floor, 1 = shaft heads). → {ground, cap, teal, base} in
        // scene y (cap null = no sandstone). null when it can't be placed (no real terrain).
        function boardShaftFrame(id) {   // a shaft's x, head y and floor y, as the shaft code places it
            const p = pillarDefs.find(d => d.id === id), rec = shaftById[id];
            if (!p || !rec || !rec.geo) return null;
            const head = getTerrainHeight(p.x, p.z), sM = surfaceMeters(head);
            let floorM = (REAL_FLOOR[id] != null) ? REAL_FLOOR[id] : floorMaslAtLon(rec.geo.lon);
            if (floorM > sM - 1) floorM = sM - 1;
            return { x: p.x, head, foot: head - Math.max(0.05, metersToYDepth(sM - floorM)) };
        }
        let _boardGeoPts = null, _boardGeoKey = '';
        function boardGeoAt(x) {
            const T = SSOT.geology && SSOT.geology.boardProfile;
            if (!T || !T.samples || x == null || !geodata.ready) return null;
            const key = pillarDefs.length + ':' + (pillarDefs[0] && pillarDefs[0].x) + ':' + metersToYDepth(1) + ':' + getTerrainHeight(0, 0);
            if (key !== _boardGeoKey) {
                _boardGeoKey = key; const F = {};
                _boardGeoPts = T.samples.map(([fr, to, t, g, c, tl, bs]) => {
                    const A = F[fr] || (F[fr] = boardShaftFrame(fr)), B = F[to] || (F[to] = boardShaftFrame(to));
                    if (!A || !B) return null;
                    const head = A.head + (B.head - A.head) * t, foot = A.foot + (B.foot - A.foot) * t, H = head - foot;
                    return { x: A.x + (B.x - A.x) * t, H, ground: foot + g * H, cap: c == null ? null : foot + c * H, teal: foot + tl * H, base: foot + bs * H };
                }).filter(Boolean).sort((a, b) => a.x - b.x);
            }
            const P = _boardGeoPts;
            if (!P.length) return null;
            let i = 0;
            while (i < P.length - 2 && x > P[i + 1].x) i++;
            const A = P[i], B = P[Math.min(i + 1, P.length - 1)];
            // west of the trace the panel's section edge keeps falling until it meets the bottom edge
            // (extrapolated linearly; the face ends there); east of it the last values hold
            const t = B === A ? 0 : Math.min(1, (x - A.x) / ((B.x - A.x) || 1));
            const L = (a, b) => a + (b - a) * t;
            const capA = A.cap == null ? A.teal : A.cap, capB = B.cap == null ? B.teal : B.cap;
            return { ground: L(A.ground, B.ground), cap: L(capA, capB), teal: L(A.teal, B.teal), base: L(A.base, B.base),
                     H: Math.max(0.01, L(A.H, B.H)), dripsM: T.dripsM || 45, dripFrac: T.dripFrac || 0 };
        }
        function boardBands(col, x) {
            const Q = boardGeoAt(x);
            if (Q) {   // as on the panel: hillside above the section edge, beige cap (scalloped drips), light-blue sandstone, teal marl
                const s = col[0], b = col[5];
                const u = ((x * metersPerXUnit()) / Q.dripsM) % 1, drip = Q.H * Q.dripFrac * Math.pow(1 - Math.sin(Math.PI * (u < 0 ? u + 1 : u)), 2);
                // the section edge may stand a little proud of the front terrain line (the panel's edge
                // runs higher than this cut plane's on the western slope)
                const ground = Math.max(b, Math.min(s + Q.H * 0.6, Q.ground)), top = Math.max(s, ground);
                const base = Math.min(ground, Math.max(b, Q.base)), teal = Math.max(base, Math.min(ground, Q.teal));
                const cap = Math.max(teal, Math.min(ground, Q.cap - (Q.cap > teal + 1e-4 ? drip : 0)));
                return [[top, ground, 'hill'], [ground, cap, 'weath'], [cap, teal, 'sand'], [teal, base, 'marl'], [base, b, 'void']];
            }
            const [s, w, g, m, k, b] = col, wt = g + (w - g) * BOARD_WT_FRAC;
            return [[s, w, 'weath'], [w, wt, 'sandDry'], [wt, g, 'sand'], [g, m, 'marl'], [m, k, 'ko'], [k, b, 'km']];
        }
        // MeshBasicMaterial + a drawn pattern. pat: a number, or 'attr' to read a per-vertex `pat`
        // attribute (one mesh with several bands). scale: pattern cells per scene unit.
        function boardMat(opts, pat, scale = 5) {
            const m = new THREE.MeshBasicMaterial(opts), attr = pat === 'attr';
            m.onBeforeCompile = sh => {
                sh.uniforms.uPat = { value: attr ? 0 : pat };
                sh.uniforms.uPatScale = { value: scale };
                sh.vertexShader = sh.vertexShader
                    .replace('#include <common>', '#include <common>\nvarying vec3 vBP;\n' + (attr ? 'attribute float pat;\nvarying float vPatA;\n' : ''))
                    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBP = (modelMatrix * vec4(transformed, 1.0)).xyz;\n' + (attr ? 'vPatA = pat;\n' : ''));
                sh.fragmentShader = sh.fragmentShader
                    .replace('#include <common>', `#include <common>
varying vec3 vBP;
uniform float uPat; uniform float uPatScale;
${attr ? 'varying float vPatA;' : ''}
float bH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float bDots(vec2 q, float r0, float jit) {
    vec2 c = floor(q), f = fract(q) - 0.5, o = (vec2(bH(c), bH(c + 7.31)) - 0.5) * jit;
    float r = r0 * (0.75 + 0.5 * bH(c + 3.17)), fw = max(fwidth(q.x), 1e-4);
    return 1.0 - smoothstep(r - fw, r + fw, length(f - o));
}`)
                    .replace('#include <color_fragment>', `#include <color_fragment>
{
    float pt = ${attr ? 'floor(vPatA + 0.5)' : 'uPat'};
    if (pt > 0.5) {
        vec2 q = vec2(vBP.x + vBP.z, vBP.y) * uPatScale;
        float vis = clamp(1.8 - length(fwidth(q)) * 3.0, 0.0, 1.0);   // fade out where the cells get sub-pixel
        float ink = 0.0; vec3 ic = diffuseColor.rgb;
        if (pt < 1.5) { ink = bDots(q * 1.3, 0.16, 0.6); ic = mix(diffuseColor.rgb, vec3(1.0), 0.9); }
        else if (pt < 2.5) {
            vec2 g = vec2(q.x * 0.55 + bH(vec2(floor(q.y), 1.0)) * 9.0, q.y);
            float fw = max(fwidth(g.y), 1e-4), row = abs(fract(g.y) - 0.5);
            ink = (1.0 - smoothstep(0.07 - fw, 0.07 + fw, row)) * step(fract(g.x), 0.5);
            ic = diffuseColor.rgb * 0.72;
        }
        else if (pt < 3.5) { ink = bDots(q * 2.4, 0.2, 0.7); ic = diffuseColor.rgb * 0.45; }
        else if (pt > 4.5) {   // 5: short white dashes (the panel's marl)
            vec2 g = vec2(q.x * 0.8 + bH(vec2(floor(q.y * 1.6), 2.0)) * 9.0, q.y * 1.6);
            float fw = max(fwidth(g.y), 1e-4), row = abs(fract(g.y) - 0.5);
            ink = (1.0 - smoothstep(0.1 - fw, 0.1 + fw, row)) * step(fract(g.x), 0.45);
            ic = mix(diffuseColor.rgb, vec3(1.0), 0.75);
        }
        else { ink = bDots(q * 0.9, 0.09, 0.8); ic = diffuseColor.rgb * 0.78; }
        diffuseColor.rgb = mix(diffuseColor.rgb, ic, ink * vis);
    }
}`);
            };
            m.customProgramCacheKey = () => 'board' + (attr ? 'A' : 'U') + (opts && opts.vertexColors ? 'v' : '') + pat;
            return m;
        }
        // Whether the board look is on: the options, or the title tour's terrain cut (not its
        // blueprint split screen) — the tour shows the qanat beneath in the detailed look.
        function geologyDetailedNow() { return params.geologyDetailed || (tourLook() && params.attractReveal !== 'split'); }
        function qanatDetailedNow() { return params.qanatDetailed || (tourLook() && params.attractReveal !== 'split'); }
        function strataColors() {
            return {
                weath: new THREE.Color(STRATA.cover).toArray(),
                sand:  new THREE.Color(STRATA.li2).toArray(),
                marl:  new THREE.Color(STRATA.li1).toArray(),
                ko:    new THREE.Color(STRATA.ko).toArray(),
                km:    new THREE.Color(STRATA.km3).toArray()
            };
        }
        // Real elevation (masl) -> scene Y, and scene x -> real longitude (GeoData only).
        function maslToY(masl) {
            const span = (geodata.maxM - geodata.minM) || 1;
            return (masl - geodata.minM) / span * geoVMul();
        }
        function sceneZToLat(z) {
            const v = (z + params.depth / 2) / params.depth;
            return geoView.north - v * (geoView.north - geoView.south);
        }
        function sceneXToLon(x) {
            let u = (x + params.width / 2) / params.width;
            if (params.flipWE) u = 1 - u;
            return geoView.west + u * (geoView.east - geoView.west);
        }
        export { themeOverride, prefersDark, applyTheme, sceneBackgroundColor, sceneRadius, GEO, COVER_M,
            strataColumnYs, BOARD, BOARD_BANDS, boardBands, boardMat, geologyDetailedNow, qanatDetailedNow,
            strataColors, maslToY, sceneZToLat, sceneXToLon };
