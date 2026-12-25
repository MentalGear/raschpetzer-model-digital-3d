        import { params, frameDt, tourEd } from './params.js';
        import { SSOT } from './data.js';
        import { worldPerPxAt, showToast } from './selection.js';
        import { geodata, CONTEXT_BBOX, geodataContext, contextTextures, geoView, geoToScene, getTerrainHeight,
            metersPerYUnit, metersToYDepth } from './geodata.js';
        import { sceneXToLon } from './theme-board.js';
        import { modelGroup, renderer, scene, camera, controls } from './init.js';
        import { lastTerrainSeg, subsurfaceGroup, buildParametricModel } from './model.js';
        import { poiGroups, metersPerUnitH } from './poi.js';
        import { createTextSprite } from './labels.js';
        import { surfaceOnly, blueprintOnly, BLUEPRINT, attract } from './attract.js';
        // Surrounding-context apron: the whole CONTEXT_BBOX (town, valley, plateau) as a coarse
        // terrain sheet draped with the context topographic map (or the 2019 aerial when a
        // satellite base layer is active). Sits just below the modelled window, which draws
        // over it. Always opaque; in the explore view the part in front of the model's cut face
        // is left out (see below), so the cut face and the geology section stay clear.
        function addContextApron(halfD) {
            const C = CONTEXT_BBOX;
            const nw = geoToScene(C.north, C.west), se = geoToScene(C.south, C.east);
            const x0 = Math.min(nw.x, se.x), x1 = Math.max(nw.x, se.x), z0 = nw.z, z1 = se.z;
            const geo = new THREE.PlaneGeometry(x1 - x0, z1 - z0, 176, 116);
            geo.rotateX(-Math.PI / 2);
            const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
            const pos = geo.attributes.position, uv = geo.attributes.uv;
            for (let k = 0; k < pos.count; k++) {
                const x = pos.getX(k) + cx, z = pos.getZ(k) + cz;
                pos.setY(k, getTerrainHeight(x, z) - 0.12);
                const lon = sceneXToLon(x);
                const lat = geoView.north - ((z + halfD) / params.depth) * (geoView.north - geoView.south);
                uv.setXY(k, (lon - C.west) / (C.east - C.west), (lat - C.south) / (C.north - C.south));
            }
            geo.computeVertexNormals();
            // Explore view: leave out the modelled window AND the ground in front of its cut
            // face, so the context never covers the terrain or the geology section
            // (the town and valley around it stay). The tour shows the full, opaque sheet.
            if (!tourLook()) {
                const idx = geo.index.array, keep = [];
                const W2 = params.width / 2;
                for (let t = 0; t < idx.length; t += 3) {
                    let mx = 0, mz = 0;
                    for (let q = 0; q < 3; q++) { mx += pos.getX(idx[t + q]); mz += pos.getZ(idx[t + q]); }
                    mx = mx / 3 + cx; mz = mz / 3 + cz;
                    if (Math.abs(mx) <= W2 && mz >= -halfD) continue;
                    keep.push(idx[t], idx[t + 1], idx[t + 2]);
                }
                geo.setIndex(keep);
            }
            const aerial = ['satellite', 'winter', 'ortho1967'].includes(params.baseLayer);
            const t = contextTextures[aerial ? 'ortho' : 'topo'];
            const full = tourLook();
            const mat = edgeFadeMaterial(new THREE.MeshBasicMaterial({   // opaque everywhere (the translucent explore look was dropped)
                color: (t && t.ready) ? 0xffffff : 0xe4dccb, map: (t && t.ready) ? t.tex : null,
                side: THREE.DoubleSide }));
            const apron = new THREE.Mesh(geo, mat);
            apron.position.set(cx, 0, cz); apron.renderOrder = -1;
            apron.raycast = () => {};   // backdrop only: never a pick / zoom target
            apron.userData.tourClip = true;
            modelGroup.add(apron);
            if (full && attract.on) {   // its blueprint twin: only the title screen's split view uses it
                surfaceOnly.push(apron);
                const bp = new THREE.Mesh(geo, edgeFadeMaterial(new THREE.MeshBasicMaterial({ color: BLUEPRINT.ground, side: THREE.DoubleSide })));
                bp.position.copy(apron.position); bp.renderOrder = -1; bp.raycast = () => {}; bp.userData.tourClip = true;
                modelGroup.add(bp); blueprintOnly.push(bp);
            }
        }
        // --- 3D buildings on the context terrain ------------------------------------------
        // Primary: the ACT national 3D buildings 2023 (LOD 2.2 roofs + oblique-photo textures,
        // CC0; assets/buildings3d-context.js, see scripts/bake-buildings3d.py) for the commune
        // of Walferdange. Fallback: OpenStreetMap footprints extruded to (mostly estimated)
        // heights (assets/buildings-context.js) where ACT has no building — the neighbouring
        // communes inside the context window. Textures: the standard set (256 px near the
        // camera's key spots, 64 px elsewhere) or, with "High-quality textures" on, the HQ set
        // (768 / 160 px on 4096² atlases, loaded on demand). One mesh per atlas + one
        // vertex-coloured mesh, in their own scene group, rebuilt only when the placement
        // (window / vertical scale / flip / tour-vs-explore / texture set) changes.
        // Buildings between the camera and what it looks at dissolve (dithered) so they never
        // hide the view — see bldFade / updateBuildingFade().
        let buildingsGroup = null, buildingsKey = '', buildingsBuild = 0;   // buildingsBuild: bumps on every rebuild
        let B3 = null;   // decoded ACT buildings
        const b64buf = str => { const bin = atob(str), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u.buffer; };
        function act3dSet(S) {
            const t = new Uint8Array(b64buf(S.t)), uv = new Uint16Array(b64buf(S.uv));
            // Per-ring start into the uv stream (only textured rings have uvs).
            const start = new Int32Array(t.length);
            for (let i = 0, acc = 0; i < t.length; i++) { start[i] = t[i] ? acc : -1; if (t[i]) acc += B3.r[i] & 0x3fff; }
            return { atlases: S.atlases, t, uv, start, tex: [] };
        }
        const wantHqBuildings = () => !!params.hqAssets;
        function act3d() {
            if (B3 || !window.RASCH_BUILDINGS3D) return B3;
            const D = window.RASCH_BUILDINGS3D;
            B3 = { D, v: new Int16Array(b64buf(D.v)), r: new Uint16Array(b64buf(D.r)), b: new Uint16Array(b64buf(D.b)),
                   c: new Uint8Array(b64buf(D.c)), sets: {} };
            B3.sets.std = act3dSet(D.std);
            return B3;
        }
        let bldTexPending = 0;   // building atlases still downloading (the loading screen waits for them)
        function act3dTextures(set) {
            if (!set.tex.length) {
                const L = new THREE.TextureLoader(), aniso = renderer.capabilities.getMaxAnisotropy();
                set.tex = set.atlases.map(f => {
                    bldTexPending++;
                    const tx = L.load(f, () => { bldTexPending--; }, undefined, () => { bldTexPending--; });
                    tx.anisotropy = aniso;
                    return tx;
                });
            }
            return set.tex;
        }
        // HQ set: its uv/atlas index script is loaded only when first asked for.
        let hqLoading = false;
        function ensureHqBuildings() {
            if (window.RASCH_BUILDINGS3D_HQ || hqLoading) return;
            hqLoading = true;
            const sc = document.createElement('script');
            sc.src = 'assets/buildings3d-hq.js';
            sc.onload = () => { hqLoading = false; buildingsKey = ''; buildParametricModel(); };
            sc.onerror = () => { hqLoading = false; showToast('High-quality building textures could not be loaded'); };
            document.head.appendChild(sc);
        }
        // See-through buildings — ONE rule, evaluated per building on the CPU every frame:
        //   a building turns to OUTLINE when, on screen, it covers a visible marker (a POI orb
        //   or the foot of its stalk) and stands in front of it, or when it is so close to the
        //   camera that it would fill the view (< ~40 m).
        // Hysteresis (it must clear the marker by a wider margin to turn solid again) and a
        // ~0.35 s crossfade per building stop the popping. The per-building fade (0..1) lives
        // in a small texture indexed by the vertex attribute `bid`.
        const BLD_TEX_W = 1024;
        const bldFade = { uBldTex: { value: null }, uBldTexH: { value: 1 } };
        let bldRecs = [];                       // per building: { x, y, z, r } bounding sphere (scene units)
        let bldFadeVal = new Float32Array(0), bldIn = new Uint8Array(0), bldTexData = null;
        let bldHiVal = new Float32Array(0), bldHideVal = new Float32Array(0), bldNear = new Uint8Array(0);
        // Shared shader plumbing: a world-position varying (vWPos) for the effects below.
        function withWorldPos(sh) {
            if (sh.vertexShader.includes('vWPos')) return;
            sh.vertexShader = 'varying vec3 vWPos;\n' + sh.vertexShader.replace('#include <project_vertex>',
                '#include <project_vertex>\n vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
            sh.fragmentShader = 'varying vec3 vWPos;\n' + sh.fragmentShader;
        }
        // Edge of the town context (where the data ends). Within uEdgeW of the context block's
        // border the picture stops being a photograph and turns into a MAP that dissolves:
        //   1. the aerial drains of colour and cools (data -> only a drawing of the ground),
        //   2. it melts into the horizon colour,
        //   3. (terrain only) elevation contour lines — every 5 m, every 25 m heavier — appear on the
        //      haze and fade out toward the very edge, so the ground reads as "more terrain, no data".
        // Applied to the context apron AND, in the title tour, to the main terrain window (whose
        // north edge coincides with the context's), and — without the contours — to the buildings.
        const edgeFadeU = { uEdgeBox: { value: new THREE.Vector4() }, uEdgeW: { value: 0 }, uEdgeBg: { value: new THREE.Color() },
                            uEdgeH: { value: new THREE.Vector2(0, 1) } };
        // The 5 m / 25 m map lines on the melting edge zig-zagged on the coarse (50 m) context terrain and read as
        // glitches, so they are off; flip to true to get them back.
        const EDGE_CONTOURS = false;
        function edgeFadeShader(sh, contours) {
            withWorldPos(sh);
            Object.assign(sh.uniforms, edgeFadeU);
            sh.fragmentShader = 'uniform vec4 uEdgeBox;\nuniform float uEdgeW;\nuniform vec3 uEdgeBg;\nuniform vec2 uEdgeH;\n' +
                sh.fragmentShader.replace('#include <fog_fragment>', `#include <fog_fragment>
                if (uEdgeW > 0.0) {
                    float eD = min(min(vWPos.x - uEdgeBox.x, uEdgeBox.y - vWPos.x), min(vWPos.z - uEdgeBox.z, uEdgeBox.w - vWPos.z));
                    float eT = 1.0 - smoothstep(0.0, uEdgeW, eD);   // 0 inside .. 1 at the edge
                    if (eT > 0.0) {
                        vec3 eC = gl_FragColor.rgb;
                        eC = mix(eC, eC * 0.92 + 0.03, smoothstep(0.0, 0.55, eT));   // keeps its colours (no grey)
                        eC = mix(eC, uEdgeBg, smoothstep(0.30, 0.97, eT));
                        ${contours && EDGE_CONTOURS ? `
                        float eH = uEdgeH.x + vWPos.y / uEdgeH.y;                       // metres above sea level
                        float eMin = abs(fract(eH / 5.0 - 0.5) - 0.5) / max(fwidth(eH / 5.0), 1e-4);
                        float eMaj = abs(fract(eH / 25.0 - 0.5) - 0.5) / max(fwidth(eH / 25.0), 1e-4);
                        float eLine = clamp(1.0 - eMin, 0.0, 1.0) * 0.55 + clamp(1.0 - eMaj * 0.8, 0.0, 1.0) * 0.45;
                        float eVis = smoothstep(0.12, 0.45, eT) * (1.0 - smoothstep(0.80, 1.0, eT));
                        vec3 eLc = mix(uEdgeBg, vec3(0.97, 0.98, 1.0), 0.6);   // pale, glowing map lines
                        eC = mix(eC, eLc, eLine * eVis);` : ''}
                        gl_FragColor.rgb = eC;
                    }
                }`);
        }
        function edgeFadeMaterial(m) {
            m.onBeforeCompile = sh => edgeFadeShader(sh, true);
            m.extensions = { derivatives: true };
            m.customProgramCacheKey = () => 'edgefade';
            return m;
        }
        // Per frame: the context box (scene coords), fade width and the CURRENT background (by
        // reference: the tour's blueprint pass recolours scene.background in place).
        function updateEdgeFade() {
            const B = CONTEXT_BBOX, a = geoToScene(B.north, B.west), b = geoToScene(B.south, B.east);
            edgeFadeU.uEdgeBox.value.set(Math.min(a.x, b.x), Math.max(a.x, b.x), Math.min(a.z, b.z), Math.max(a.z, b.z));
            edgeFadeU.uEdgeW.value = params.contextEdgeFade ? 300 / metersPerUnitH() : 0;
            if (geodata.ready) edgeFadeU.uEdgeH.value.set(geodata.minM, metersToYDepth(1));
            if (scene.background && scene.background.isColor) edgeFadeU.uEdgeBg.value = scene.background;
        }
        // Two passes share each building mesh: 'solid' (draws a building in proportion to
        // 1 - fade, dissolving through an ordered dither only while it crossfades, and writes no
        // depth where it's gone, so markers behind show) and 'ghost' (the building as a
        // translucent silhouette, scaled by fade). The ghost look is "x-ray glass": a faint
        // grey fill whose opacity rises toward grazing angles, so the edges and the outline of
        // the building read without any wireframe lines. Ghost-town buildings are grey; a
        // building that is only ghosted because it's in front of a marker is lighter and fainter.
        function fadeMaterial(m, mode) {
            if (mode !== 'solid') { m.transparent = true; m.depthWrite = false; m.extensions = { derivatives: true }; }
            m.onBeforeCompile = sh => {
                Object.assign(sh.uniforms, bldFade);
                sh.vertexShader = 'attribute float bid;\nvarying float vBid;\n' +
                    sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vBid = bid;');
                sh.fragmentShader = 'varying float vBid;\nuniform sampler2D uBldTex;\nuniform float uBldTexH;\n' +
                    'float bldB2(vec2 a) { a = floor(a); return fract(dot(a, vec2(0.5, a.y * 0.75))); }\n' +
                    sh.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
                    float bi = floor(vBid + 0.5);
                    vec4 bldT = texture2D(uBldTex, vec2((mod(bi, ${BLD_TEX_W}.0) + 0.5) / ${BLD_TEX_W}.0, (floor(bi / ${BLD_TEX_W}.0) + 0.5) / uBldTexH));
                    float bldA = bldT.r, bldHi = bldT.g, bldHide = bldT.b;
                    ${mode === 'solid'
                        ? 'if (bldA > 0.99 || (bldA > 0.01 && bldA > bldB2(gl_FragCoord.xy * 0.5) * 0.25 + bldB2(gl_FragCoord.xy) + 0.03)) discard;'
                        : 'if (bldA < 0.01 || bldHide > 0.99) discard;'}`)
                    .replace('#include <fog_fragment>', mode !== 'ghost' ? '#include <fog_fragment>' : `
                    {
                        float gLum = dot(gl_FragColor.rgb, vec3(0.3333));
                        vec3 gFn = normalize(cross(dFdx(vWPos), dFdy(vWPos)));
                        float gRim = 1.0 - abs(dot(gFn, normalize(cameraPosition - vWPos)));
                        vec3 gGrey = vec3(0.34 + 0.60 * gLum);
                        vec3 gLite = mix(gl_FragColor.rgb, vec3(0.93, 0.95, 0.99), 0.55);
                        gl_FragColor.rgb = mix(gGrey, gLite, bldHi);
                        gl_FragColor.a *= bldA * (1.0 - bldHide) * mix(0.15 + 0.55 * gRim * gRim, 0.07 + 0.45 * gRim * gRim, bldHi);
                    }
                    #include <fog_fragment>`);
                edgeFadeShader(sh);   // last: it prepends the vWPos varying the code above uses
            };
            m.customProgramCacheKey = () => 'bldfade-' + mode;
            return m;
        }
        function resetBuildingFade(n) {
            const H = Math.max(1, Math.ceil(n / BLD_TEX_W));
            bldFadeVal = new Float32Array(n); bldIn = new Uint8Array(n);
            bldHiVal = new Float32Array(n); bldHideVal = new Float32Array(n); bldNear = new Uint8Array(n);
            bldTexData = new Uint8Array(BLD_TEX_W * H * 4);
            const t = new THREE.DataTexture(bldTexData, BLD_TEX_W, H, THREE.RGBAFormat);
            t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true;
            if (bldFade.uBldTex.value) bldFade.uBldTex.value.dispose();
            bldFade.uBldTex.value = t; bldFade.uBldTexH.value = H;
        }
        // Per frame: apply the rule to every building, ease each fade, upload if anything moved.
        const _bv = new THREE.Vector3(), _bw = new THREE.Vector3();
        function updateBuildingFade() {
            if (!buildingsGroup || !buildingsGroup.visible || !bldRecs.length || !bldTexData) return;
            const dt = frameDt(updateBuildingFade);
            const el = renderer.domElement, W = el.clientWidth, H = el.clientHeight;
            const on = params.buildingsSeeThrough;
            // Markers to keep visible, as screen segments (orb ↔ stalk foot) with their depth.
            const marks = [];
            if (on) for (const pg of poiGroups) {
                if (!pg.group.visible || (pg.fade != null && pg.fade < 0.3)) continue;
                const a = pg.disc.getWorldPosition(_bv).project(camera), ad = pg.disc.getWorldPosition(_bw).distanceTo(camera.position);
                const g = pg.group.getWorldPosition(_bw).project(camera);
                if (a.z > 1 && g.z > 1) continue;
                const orbPx = pg.disc.getWorldScale(_bv).x / 2 / worldPerPxAt(pg.disc.getWorldPosition(_bv));
                // two points to keep clear: the orb (its radius) and the foot of the stalk
                marks.push({ x: (a.x + 1) / 2 * W, y: (1 - a.y) / 2 * H, depth: ad, pad: orbPx });
                if (g.z < 1) marks.push({ x: (g.x + 1) / 2 * W, y: (1 - g.y) / 2 * H, depth: pg.group.getWorldPosition(_bw).distanceTo(camera.position), pad: 6 });
            }
            const nearM = 25 / metersPerUnitH(), camPos = camera.position;
            const opening = tourOpening('buildings');   // the town stays solid until the walkway starts to draw
            const ghostTown = params.otherBuildings !== 'full' && !opening, noOthers = params.otherBuildings === 'none' && !opening;
            const tanH = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) / camera.zoom;
            let dirty = false;
            const k = 1 - Math.exp(-dt / 0.2);   // ~0.6 s to settle: nothing pops
            // Per building, three smoothly eased values (texture channels R, G, B):
            //   R  ghosted: the solid building dissolves, the translucent ghost takes over
            //   G  "in the way": the ghost is the lighter, fainter kind
            //   B  hidden: within 25 m of the camera NOTHING is drawn (neither solid nor ghost)
            // Rules: within 25 m (hysteresis to 31 m) -> hidden. Otherwise, with ghost town on, every
            // non-landmark building is a ghost, while LANDMARK buildings stay solid and are exempt from
            // the marker rule, so they never flicker. Otherwise (ghost town off, or any non-landmark)
            // a building that covers a visible marker on screen (and stands in front of it) is ghosted.
            const ease = (arr, i, goal, ch) => {
                const f = arr[i];
                if (f === goal) return;
                let nf = f + (goal - f) * k;
                if (Math.abs(nf - goal) < 0.01) nf = goal;
                arr[i] = nf;
                const byte = Math.round(nf * 255);
                if (bldTexData[4 * i + ch] !== byte) { bldTexData[4 * i + ch] = byte; dirty = true; }
            };
            for (let i = 0; i < bldRecs.length; i++) {
                const b = bldRecs[i];
                let near = false, inWay = false;
                if (on) {
                    const dCam = Math.hypot(b.x - camPos.x, b.y - camPos.y, b.z - camPos.z);
                    near = dCam - b.r < nearM * (bldNear[i] ? 1.25 : 1);
                    if (!near && marks.length && !(ghostTown && b.sig)) {
                        const p = _bv.set(b.x, b.y, b.z).project(camera);
                        if (p.z < 1) {
                            const sx = (p.x + 1) / 2 * W, sy = (1 - p.y) / 2 * H;
                            const rPx = b.r / (2 * dCam * tanH / H);   // sphere radius in px (approx.)
                            for (const m of marks) {
                                if (dCam > m.depth) continue;   // the building is behind the marker
                                // the marker lies inside the building's (tight) screen disc
                                const d = Math.hypot(sx - m.x, sy - m.y);
                                if (d < rPx * 0.55 + m.pad * 0.5 + (bldIn[i] ? 16 : 0)) { inWay = true; break; }
                            }
                        }
                    }
                }
                bldNear[i] = near ? 1 : 0; bldIn[i] = inWay ? 1 : 0;
                ease(bldFadeVal, i, near || inWay || (ghostTown && !b.sig) ? 1 : 0, 0);
                ease(bldHiVal, i, inWay ? 1 : 0, 1);
                ease(bldHideVal, i, near || (noOthers && !b.sig) ? 1 : 0, 2);
            }
            if (dirty) bldFade.uBldTex.value.needsUpdate = true;
        }
        // True during the tour's opening leg (from the start until the camera reaches the second key),
        // i.e. while the aerial establishing view of the town is on.
        // 'markers' (default): until the camera reaches the second key; 'buildings': until the walkway starts
        // to draw (the flight leaves `walkway.fromKey`), so the whole town stays solid until the route appears.
        // The title screen's look of the surroundings (one continuous, opaque sheet, buildings in front
        // of the cut kept): on the title screen and in the tour editor, so a spot looks as it will play.
        function tourLook() { return attract.on || tourEd.open; }
        function tourOpening(kind) {
            if (!attract.on || attract.idx !== 0 || !attract.shots) return false;
            const sh = attract.shots[0], kt = sh && sh.keyTimes;
            if (!kt || !kt[1] || sh.userTour) return false;
            const t = ((attract.manual ? attract.pausedAt : performance.now()) - attract.shotStart) / 1000;
            if (kind === 'buildings') {
                const W = SSOT.tour && SSOT.tour.walkway, k = W && kt[W.fromKey];
                return t < (k ? k.leave : kt[1].arrive);
            }
            return t < kt[1].arrive;
        }
        function updateBuildings(halfW, halfD) {
            const OSM = window.RASCH_BUILDINGS, A = act3d();
            if (!buildingsGroup) { buildingsGroup = new THREE.Group(); scene.add(buildingsGroup); }
            const show = params.showBuildings && params.showGhostApron && (A || OSM) && geodataContext.ready &&
                geodata.ready;
            if (!buildingsGroup.userData.fadingOut) buildingsGroup.visible = !!show;
            if (!show) return;
            const wantHq = wantHqBuildings();
            if (wantHq) ensureHqBuildings();
            if (A && wantHq && window.RASCH_BUILDINGS3D_HQ && !A.sets.hq) A.sets.hq = act3dSet(window.RASCH_BUILDINGS3D_HQ);
            const set = A ? ((wantHq && A.sets.hq) || A.sets.std) : null;
            const key = [geoView.west, geoView.east, geoView.south, geoView.north, params.width, params.depth,
                params.vExag, params.flipWE, tourLook(), set === (A && A.sets.hq)].join('|');
            if (key === buildingsKey) return;
            buildingsKey = key;
            buildingsGroup.children.forEach(c => { c.geometry.dispose(); c.material.dispose(); });
            buildingsGroup.clear();
            buildingsBuild++;
            // Drop the other texture set from the GPU (the HQ atlases are big).
            if (A) for (const k in A.sets) if (A.sets[k] !== set && A.sets[k].tex.length) { A.sets[k].tex.forEach(t => t.dispose()); A.sets[k].tex = []; }
            const W2 = params.width / 2;
            const hidden = (cx, cz) => !tourLook() && Math.abs(cx) <= W2 && cz >= -halfD;   // explore: keep the modelled window clear
            const SIZE = { uv: 2, bid: 1 };
            const addMesh = (pos, attrs, mat) => {
                if (!pos.length) return;
                const g = new THREE.BufferGeometry();
                g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
                for (const k in attrs) g.setAttribute(k, new THREE.Float32BufferAttribute(attrs[k], SIZE[k] || 3));
                g.computeVertexNormals();
                const mesh = new THREE.Mesh(g, fadeMaterial(mat, 'solid'));
                mesh.raycast = () => {};
                const ghost = new THREE.Mesh(g, fadeMaterial(mat.clone(), 'ghost'));   // shares the geometry
                ghost.raycast = () => {};
                buildingsGroup.add(mesh, ghost);
            };
            bldRecs = [];
            // Landmark buildings (stay solid when the town is ghosted): within data/render/poi.json
            // `buildingRadius` metres of a landmark POI.
            const mU = metersPerUnitH();
            const lmk = ((SSOT.poi && SSOT.poi.pois) || []).filter(p => p.landmark && p.geo);
            const sigAt = lmk.filter(p => p.buildingRadius).map(p => {
                const sc = geoToScene(p.geo.lat, p.geo.lon); return { x: sc.x, z: sc.z, r: p.buildingRadius / mU };
            });
            const sigBox = lmk.filter(p => Array.isArray(p.buildingBox)).map(p => {
                const [s, w, n, e] = p.buildingBox, a = geoToScene(n, w), b = geoToScene(s, e);
                return { x0: Math.min(a.x, b.x), x1: Math.max(a.x, b.x), z0: Math.min(a.z, b.z), z1: Math.max(a.z, b.z) };
            });
            const isSig = (x, z) => sigAt.some(q => Math.hypot(x - q.x, z - q.z) < q.r) ||
                sigBox.some(q => x >= q.x0 && x <= q.x1 && z >= q.z0 && z <= q.z1);
            // Linear lon/lat → scene mapping (geoToScene is affine) and vertical metres → Y.
            const D = A ? A.D : null;
            const lon0 = D ? D.lon0 : 6.14, lat0 = D ? D.lat0 : 49.66;
            const s0 = geoToScene(lat0, lon0), s1 = geoToScene(lat0 + 0.01, lon0 + 0.01);
            const ax = (s1.x - s0.x) / 0.01, az = (s1.z - s0.z) / 0.01, ym = metersToYDepth(1);
            const occupied = new Set();   // ~20 m cells covered by ACT buildings (OSM fallback skips them)
            const cellOf = (lon, lat) => Math.floor((lon - 6) / 0.00025) + ':' + Math.floor((lat - 49) / 0.00018);
            if (A) {
                const { v, r, b, c } = A;
                const tex = act3dTextures(set);
                const tb = tex.map(() => ({ pos: [], uv: [], bid: [] }));
                const cb = { pos: [], color: [], bid: [] };
                const kx = 111320 * Math.cos(lat0 * Math.PI / 180) * 1e-6, ky = 111320 * 1e-6;
                let ri = 0, vi = 0;
                for (let bi = 0; bi < b.length; bi++) {
                    const nR = b[bi], r0 = ri, v0 = vi;
                    let nv = 0;
                    for (let k = 0; k < nR; k++) nv += r[r0 + k] & 0x3fff;
                    ri += nR; vi += nv;
                    // Footprint extent, lowest point, centroid.
                    let zmin = Infinity, zmax = -Infinity, lo0 = Infinity, lo1 = -Infinity, la0 = Infinity, la1 = -Infinity;
                    for (let q = v0; q < v0 + nv; q++) {
                        const lo = v[3 * q], la = v[3 * q + 1];
                        zmin = Math.min(zmin, v[3 * q + 2]); zmax = Math.max(zmax, v[3 * q + 2]);
                        lo0 = Math.min(lo0, lo); lo1 = Math.max(lo1, lo); la0 = Math.min(la0, la); la1 = Math.max(la1, la);
                    }
                    for (let x = Math.floor((lon0 + lo0 * 1e-6 - 6) / 0.00025); x <= Math.floor((lon0 + lo1 * 1e-6 - 6) / 0.00025); x++)
                        for (let y = Math.floor((lat0 + la0 * 1e-6 - 49) / 0.00018); y <= Math.floor((lat0 + la1 * 1e-6 - 49) / 0.00018); y++)
                            occupied.add(x + ':' + y);
                    const cx = s0.x + ax * (lo0 + lo1) / 2e6, cz = s0.z + az * (la0 + la1) / 2e6;
                    if (hidden(cx, cz)) continue;
                    // Seat the building on the (coarse) context terrain: its lowest ground-level
                    // corner at the terrain height there; heights keep the terrain's vertical scale.
                    let base = Infinity;
                    for (let q = v0; q < v0 + nv; q++) if (v[3 * q + 2] <= zmin + 15)
                        base = Math.min(base, getTerrainHeight(s0.x + ax * v[3 * q] * 1e-6, s0.z + az * v[3 * q + 1] * 1e-6));
                    base -= 0.05;
                    // Bounding sphere (scene units) for the per-building see-through test.
                    const hy = (zmax - zmin) * 0.05 * ym;
                    const bid = bldRecs.push({ x: cx, y: base + hy, z: cz, r: Math.hypot(Math.abs(ax) * (lo1 - lo0) * 5e-7, Math.abs(az) * (la1 - la0) * 5e-7, hy), sig: isSig(cx, cz) }) - 1;
                    // Polygons: an exterior ring followed by its holes.
                    let q0 = v0;
                    for (let k = 0; k < nR;) {
                        const ext = r0 + k, rings = [ext];
                        let n = r[ext] & 0x3fff;
                        const starts = [q0];
                        let qn = q0 + n;
                        k++;
                        while (k < nR && (r[r0 + k] & 0x8000)) { rings.push(r0 + k); starts.push(qn); qn += r[r0 + k] & 0x3fff; k++; }
                        q0 = qn;
                        // Newell normal (metres) → drop its dominant axis → 2D triangulation.
                        let nx = 0, ny = 0, nz = 0;
                        for (let i = 0; i < n; i++) {
                            const a = starts[0] + i, bq = starts[0] + (i + 1) % n;
                            const ax1 = v[3 * a] * kx, ay1 = v[3 * a + 1] * ky, az1 = v[3 * a + 2] * 0.1;
                            const bx1 = v[3 * bq] * kx, by1 = v[3 * bq + 1] * ky, bz1 = v[3 * bq + 2] * 0.1;
                            nx += (ay1 - by1) * (az1 + bz1); ny += (az1 - bz1) * (ax1 + bx1); nz += (ax1 - bx1) * (ay1 + by1);
                        }
                        const anx = Math.abs(nx), any = Math.abs(ny), anz = Math.abs(nz);
                        if (anx + any + anz < 1e-9) continue;
                        const p2 = q => anz >= anx && anz >= any ? new THREE.Vector2(v[3 * q] * kx, v[3 * q + 1] * ky)
                            : anx >= any ? new THREE.Vector2(v[3 * q + 1] * ky, v[3 * q + 2] * 0.1)
                            : new THREE.Vector2(v[3 * q] * kx, v[3 * q + 2] * 0.1);
                        const loops = rings.map((rr, j) => { const L = []; for (let i = 0; i < (r[rr] & 0x3fff); i++) L.push(starts[j] + i); return L; });
                        let tris;
                        try { tris = THREE.ShapeUtils.triangulateShape(loops[0].map(p2), loops.slice(1).map(L => L.map(p2))); }
                        catch (e) { continue; }
                        const flat = loops.flat();
                        const ti = set.t[ext];
                        const uvOf = [];
                        if (ti) loops.forEach((L, j) => {
                            const st = set.start[rings[j]] >= 0 ? set.start[rings[j]] : set.start[ext];
                            const own = set.start[rings[j]] >= 0;
                            L.forEach((_, i) => { const u = st + (own ? i : 0); uvOf.push(set.uv[2 * u] / 65535, set.uv[2 * u + 1] / 65535); });
                        });
                        const out = ti ? tb[ti - 1] : cb;
                        if (!out) continue;
                        const col = [c[3 * ext] / 255, c[3 * ext + 1] / 255, c[3 * ext + 2] / 255];
                        for (const tr of tris) for (const idx of tr) {
                            const q = flat[idx];
                            out.pos.push(s0.x + ax * v[3 * q] * 1e-6, base + (v[3 * q + 2] - zmin) * 0.1 * ym, s0.z + az * v[3 * q + 1] * 1e-6);
                            out.bid.push(bid);
                            if (ti) out.uv.push(uvOf[2 * idx], uvOf[2 * idx + 1]);
                            else out.color.push(col[0], col[1], col[2]);
                        }
                    }
                }
                tb.forEach((o, i) => addMesh(o.pos, { uv: o.uv, bid: o.bid }, new THREE.MeshLambertMaterial({ map: tex[i], side: THREE.DoubleSide })));
                addMesh(cb.pos, { color: cb.color, bid: cb.bid }, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
            }
            if (OSM) {
                const pos = [], col = [], obid = [];
                const wall = new THREE.Color(0xe9e2d6), wallEst = new THREE.Color(0xdcd6cc), roof = new THREE.Color(0x6e6763);   // slate grey: most roofs here are slate
                for (const bd of OSM.buildings) {
                    const rr = bd.r, n = rr.length / 2;
                    let lo = 0, la = 0;
                    for (let i = 0; i < n; i++) { lo += rr[2 * i]; la += rr[2 * i + 1]; }
                    lo /= n; la /= n;
                    if (occupied.has(cellOf(lo, la))) continue;   // ACT has this one (textured, real roof)
                    const pts = [];
                    for (let i = 0; i < n; i++) { const sc = geoToScene(rr[2 * i + 1], rr[2 * i]); pts.push(new THREE.Vector2(sc.x, sc.z)); }
                    const cc = geoToScene(la, lo);
                    if (hidden(cc.x, cc.z)) continue;
                    let base = Infinity;
                    for (const pt of pts) base = Math.min(base, getTerrainHeight(pt.x, pt.y));
                    base -= 0.05;
                    const top = base + metersToYDepth(bd.h);
                    const wc = bd.est ? wallEst : wall;
                    let rad = 0;
                    for (const pt of pts) rad = Math.max(rad, Math.hypot(pt.x - cc.x, pt.y - cc.z));
                    const bid = bldRecs.push({ x: cc.x, y: (base + top) / 2, z: cc.z, r: Math.hypot(rad, (top - base) / 2), sig: isSig(cc.x, cc.z) }) - 1;
                    const nb = pos.length;
                    for (let i = 0; i < n; i++) {
                        const a = pts[i], e = pts[(i + 1) % n];
                        pos.push(a.x, base, a.y, e.x, base, e.y, e.x, top, e.y,  a.x, base, a.y, e.x, top, e.y, a.x, top, a.y);
                        for (let q = 0; q < 6; q++) col.push(wc.r, wc.g, wc.b);
                    }
                    const tris = THREE.ShapeUtils.triangulateShape(pts, []);
                    for (const t of tris) for (const k of t) { pos.push(pts[k].x, top, pts[k].y); col.push(roof.r, roof.g, roof.b); }
                    for (let q = nb; q < pos.length; q += 3) obid.push(bid);
                }
                addMesh(pos, { color: col, bid: obid }, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
            }
            resetBuildingFade(bldRecs.length);
        }
        // Is a scene point covered by the context apron (so "off-map" markers still stand on ground)?
        function inContextApron(lat, lon) {
            return params.showGhostApron && geodataContext.ready &&
                lon >= CONTEXT_BBOX.west && lon <= CONTEXT_BBOX.east && lat >= CONTEXT_BBOX.south && lat <= CONTEXT_BBOX.north;
        }

        // Dev density readout: shows the terrain tessellation the last build actually used
        // (it varies with the Surrounding-area window) plus an approximate triangle count.
        function updateDensityReadout() {
            const el = document.getElementById('density-readout');
            if (!el) return;
            const sx = lastTerrainSeg.x, sz = lastTerrainSeg.z;
            const tris = sx * sz * 2;
            const triTxt = tris >= 1000 ? Math.round(tris / 1000) + 'k' : String(tris);
            el.innerText = 'grid ' + sx + '×' + sz + ' · ~' + triTxt + ' tris (surface)';
        }

        // Real ground metres per model X-unit (GeoData uses the bbox; else nominal ~1 km block).
        function metersPerXUnit() {
            if (geodata.ready) {
                const mPerDegLon = 111320 * Math.cos(geoView.south * Math.PI / 180);
                return ((geoView.east - geoView.west) * mPerDegLon) / params.width;
            }
            return 1000 / params.width; // nominal: treat the block as ~1 km wide
        }

        function addScaleBarAndCompass(halfW, halfD, isGeo) {
            const mpx = metersPerXUnit();
            const barLenUnits = 100 / mpx;        // a 100 m bar
            const y = params.baseY + 0.4, z = halfD + 0.6, x0 = -halfW + 1.5;
            const mk = (a, b) => {
                const ln = new THREE.Line(
                    new THREE.BufferGeometry().setFromPoints([a, b]),
                    new THREE.LineBasicMaterial({ color: 0x333333 }));   // depth-tested: it must not show through the terrain
                ln.userData.vecMode = 'line'; ln.userData.vecLayer = 'dimension'; ln.userData.scaleBar = true;
                modelGroup.add(ln);
            };
            const yb = y;
            mk(new THREE.Vector3(x0, yb, z), new THREE.Vector3(x0 + barLenUnits, yb, z));
            mk(new THREE.Vector3(x0, yb - 0.35, z), new THREE.Vector3(x0, yb + 0.35, z));
            mk(new THREE.Vector3(x0 + barLenUnits, yb - 0.35, z), new THREE.Vector3(x0 + barLenUnits, yb + 0.35, z));
            const barLbl = createTextSprite(isGeo ? '100 m' : '100 m (approx.)', '#333333', 22);
            barLbl.scale.set(isGeo ? 3.2 : 5.0, 0.9, 1);
            barLbl.position.set(x0 + barLenUnits / 2, yb - 1.0, z);
            barLbl.material.depthTest = true; barLbl.userData.scaleBar = true;
            modelGroup.add(barLbl);
            // (North arrow removed; W/E corner labels convey orientation.)
        }

        function updateCompass() {
            const w = document.getElementById('label-west'), e = document.getElementById('label-east');
            if (!w || !e) return;
            // The two corner labels are fixed on screen (left / right); their TEXT must reflect
            // which world direction is currently on the left, so they stay correct as the camera
            // orbits. Scene +x = East (−x = West), mirrored by flipWE. Project a point either side
            // of the orbit target and compare screen x to find which lands on the left.
            // Pick whichever horizontal world axis is most spread out on screen and label the
            // corners with it: the E–W axis (±x) when the qanat is viewed broadside, but the
            // N–S axis (∓z: +z = South, −z = North) once the camera orbits to look ALONG the
            // qanat. That's why the labels can now read North/South, not only West/East.
            if (!camera || !controls) { w.innerHTML = '<em>West</em>'; e.innerHTML = '<em>East</em>'; return; }
            const flip = params.flipWE;
            const t = controls.target, eastX = flip ? -1 : 1;
            const proj = (dx, dz) => new THREE.Vector3(t.x + dx, t.y, t.z + dz).project(camera);
            const pEast = proj(eastX, 0), pWest = proj(-eastX, 0);
            const pSouth = proj(0, 1), pNorth = proj(0, -1);
            let aL, bL, aP, bP;
            if (Math.abs(pEast.x - pWest.x) >= Math.abs(pSouth.x - pNorth.x)) {
                aL = 'West'; bL = 'East'; aP = pWest; bP = pEast;
            } else {
                aL = 'North'; bL = 'South'; aP = pNorth; bP = pSouth;
            }
            const leftA = aP.x <= bP.x;               // which of the pair projects to screen-left
            w.innerHTML = '<em>' + (leftA ? aL : bL) + '</em>';
            e.innerHTML = '<em>' + (leftA ? bL : aL) + '</em>';
        }

        function updateExagReadout() {
            const el = document.getElementById('exag-readout');
            if (!el) return;
            const vEx = metersPerXUnit() / metersPerYUnit(); // vertical:horizontal scale ratio
            // "(true scale)" only when it really is 1.0× (consistent with the shown value)
            el.textContent = 'Vertical exaggeration ≈ ' + vEx.toFixed(1) + '×' +
                             (vEx.toFixed(1) === '1.0' ? '  (true scale)' : '');
        }

        // Small flow-direction arrow (cone) along +x (east, dir>0) or -x (west, dir<0).
        function flowArrow(x, y, z, dir, color, size) {
            size = size || 0.9;
            const cone = new THREE.Mesh(
                new THREE.ConeGeometry(0.36 * size, 1.1 * size, 8),
                new THREE.MeshBasicMaterial({ color, depthTest: false }));
            cone.rotation.z = dir > 0 ? -Math.PI / 2 : Math.PI / 2;
            cone.position.set(x, y, z);
            cone.renderOrder = 7;
            (subsurfaceGroup || modelGroup).add(cone);   // gallery flow arrows are subsurface
        }
        export { addContextApron, buildingsGroup, buildingsBuild, B3, wantHqBuildings, bldTexPending, edgeFadeShader,
            updateEdgeFade, updateBuildingFade, tourLook, tourOpening, updateBuildings, inContextApron,
            updateDensityReadout, metersPerXUnit, addScaleBarAndCompass, updateCompass, updateExagReadout, flowArrow };
