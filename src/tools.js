        import { params } from './params.js';
        import { SSOT, COL, SHAFTS, shaftById } from './data.js';
        import { selectionMarker, selectAt, resetInspectorToEmpty, setSelectionURL, parseSelectionFromURL } from './selection.js';
        import { shaftMeshes, spotMeshes, xsecMeshes } from './fades.js';
        import { geodata, GEO_BBOX, geoView, QSCALE, pillarDefs, geoToScene, getTerrainHeight, metersPerYUnit,
            surfaceMeters, floorMaslAtLon } from './geodata.js';
        import { prefersDark } from './theme-board.js';
        import { scene, modelGroup, camera, renderer, controls } from './init.js';
        import { terrainFillMatRef, lastQanatPts } from './model.js';
        import { metersPerXUnit } from './context.js';
        import { lastGwPts } from './geology.js';
        import { createTextSprite } from './labels.js';
        import { flyTo } from './camera.js';
        import { TAP_SAMPLE_RADIUS_PX, renderInfoPanel } from './inspector.js';
        import { setPanelMode, isModalOpen, setModalOpen, closeOtherModals } from './panels.js';
        // --- Guided tour (fly P-7A → P9, showing each shaft's SSOT record) ---
        const tour = { active: false, idx: 0, playing: false, timer: null };
        let tourShafts = [];
        const TOUR_DWELL_MS = 5000;
        function tourFlyTo(rec) {
            const p = rec.geo
                ? geoToScene(rec.geo.lat, rec.geo.lon)
                : { x: rec.modelPos.x * QSCALE, z: rec.modelPos.z * QSCALE };
            const sy = getTerrainHeight(p.x, p.z);
            flyTo(new THREE.Vector3(p.x - 6, sy + 10, p.z + 26), new THREE.Vector3(p.x, sy - 1, p.z), 900);
        }
        function tourGoto(i) {
            tour.idx = Math.max(0, Math.min(tourShafts.length - 1, i));
            const rec = tourShafts[tour.idx];
            tourFlyTo(rec);
            renderInfoPanel(rec);
            document.getElementById('tour-label').textContent =
                `${rec.id}  (${tour.idx + 1}/${tourShafts.length})`;
        }
        function tourSchedule() {
            clearTimeout(tour.timer);
            if (!tour.playing) return;
            tour.timer = setTimeout(() => {
                if (tour.idx < tourShafts.length - 1) { tourGoto(tour.idx + 1); tourSchedule(); }
                else { tour.playing = false; updateTourPlayBtn(); }
            }, TOUR_DWELL_MS);
        }
        function updateTourPlayBtn() {
            document.getElementById('tour-play').textContent = tour.playing ? '⏸' : '▶';
        }
        function startTour() {
            if (annotateMode) document.getElementById('btn-annotate').click();
            if (measureMode) setMeasureMode(false);
            tour.active = true; tour.playing = true;
            document.body.classList.add('tour-mode');
            updateTourPlayBtn();
            tourGoto(0); tourSchedule();
        }
        function stopTour() {
            tour.active = false; tour.playing = false; clearTimeout(tour.timer);
            document.body.classList.remove('tour-mode');
        }
        function initTour() {
            tourShafts = SHAFTS.filter(s => s.modelPos).slice()
                .sort((a, b) => (a.order || 0) - (b.order || 0));
            document.getElementById('btn-tour').addEventListener('click', startTour);
            document.getElementById('tour-stop').addEventListener('click', stopTour);
            document.getElementById('tour-next').addEventListener('click', () => { tourGoto(tour.idx + 1); tourSchedule(); });
            document.getElementById('tour-prev').addEventListener('click', () => { tourGoto(tour.idx - 1); tourSchedule(); });
            document.getElementById('tour-play').addEventListener('click', () => {
                tour.playing = !tour.playing; updateTourPlayBtn(); tourSchedule();
            });
        }

        // --- Annotations / notes system ---------------------------------------
        let annotations = [];      // {id, x, z, title, note, feature}
        let annotSeq = 0, selectedAnnotId = null, annotateMode = false, annotationGroup = null;
        const ANNOT_KEY = 'raschpetzer_annotations_v1';

        function saveAnnotations() {
            try { localStorage.setItem(ANNOT_KEY, JSON.stringify(
                annotations.map(a => ({ x: a.x, z: a.z, title: a.title, note: a.note, feature: a.feature })))); }
            catch (e) { /* storage disabled — ignore */ }
        }
        function loadAnnotations() {
            try {
                const raw = localStorage.getItem(ANNOT_KEY);
                if (!raw) return;
                const arr = JSON.parse(raw);
                if (Array.isArray(arr)) annotations = arr.map(a =>
                    ({ id: ++annotSeq, x: +a.x, z: +a.z, title: a.title || '', note: a.note || '', feature: a.feature || null }));
            } catch (e) { /* ignore corrupt storage */ }
        }

        // Nearest documented shaft to a clicked point (for anchoring), within `maxD` units.
        function nearestShaft(x, z, maxD) {
            let best = null, bd = Infinity;
            pillarDefs.forEach(p => {
                const d = Math.hypot(p.x - x, p.z - z);
                if (d < bd) { bd = d; best = p; }
            });
            return (best && bd <= (maxD || 3)) ? best : null;
        }

        function initAnnotations() {
            annotationGroup = new THREE.Group();
            scene.add(annotationGroup);
            const btn = document.getElementById('btn-annotate');
            btn.addEventListener('click', () => {
                annotateMode = !annotateMode;
                if (annotateMode) setMeasureMode(false);
                document.body.classList.toggle('annotate-mode', annotateMode);
                btn.classList.toggle('active', annotateMode);
            });
            document.getElementById('annot-title').addEventListener('input', e => {
                const a = annotations.find(x => x.id === selectedAnnotId);
                if (a) { a.title = e.target.value; refreshAnnotList(); saveAnnotations(); }
            });
            document.getElementById('annot-note').addEventListener('input', e => {
                const a = annotations.find(x => x.id === selectedAnnotId);
                if (a) { a.note = e.target.value; saveAnnotations(); }
            });
            document.getElementById('annot-delete').addEventListener('click', deleteSelectedAnnot);
            document.getElementById('annot-export').addEventListener('click', exportAnnotations);
            document.getElementById('annot-import-btn').addEventListener('click',
                () => document.getElementById('annot-import').click());
            document.getElementById('annot-import').addEventListener('change', importAnnotations);

            loadAnnotations();
            renderAnnotationMarkers();
            refreshAnnotList();
        }

        function addAnnotation(x, z) {
            const shaft = nearestShaft(x, z, 3);   // snap & anchor to a shaft if close
            const a = shaft
                ? { id: ++annotSeq, x: shaft.x, z: shaft.z, title: '', note: '', feature: shaft.id }
                : { id: ++annotSeq, x, z, title: '', note: '', feature: null };
            annotations.push(a);
            selectedAnnotId = a.id;
            renderAnnotationMarkers(); refreshAnnotList(); openAnnotEditor(); saveAnnotations();
            document.getElementById('annot-title').focus();
        }
        function selectAnnotation(id) {
            selectedAnnotId = id;
            renderAnnotationMarkers(); refreshAnnotList(); openAnnotEditor();
        }
        function openAnnotEditor() {
            const a = annotations.find(x => x.id === selectedAnnotId);
            const ed = document.getElementById('annot-editor');
            if (!a) { ed.style.display = 'none'; return; }
            ed.style.display = 'block';
            document.getElementById('annot-title').value = a.title;
            document.getElementById('annot-note').value = a.note;
            const anc = document.getElementById('annot-anchor');
            anc.textContent = a.feature ? ('⚓ anchored to shaft ' + a.feature) : '';
        }
        function deleteSelectedAnnot() {
            annotations = annotations.filter(a => a.id !== selectedAnnotId);
            selectedAnnotId = null;
            renderAnnotationMarkers(); refreshAnnotList(); saveAnnotations();
            document.getElementById('annot-editor').style.display = 'none';
        }
        function refreshAnnotList() {
            const list = document.getElementById('annot-list');
            list.innerHTML = '';
            annotations.forEach((a, i) => {
                const row = document.createElement('div');
                row.className = 'annot-row' + (a.id === selectedAnnotId ? ' sel' : '');
                let t = (a.title || 'Untitled').replace(/</g, '&lt;');
                if (a.feature) t += ' <span style="opacity:.7">⚓' + a.feature + '</span>';
                row.innerHTML = '<span class="an-num">' + (i + 1) + '</span><span class="an-t">' + t + '</span>';
                row.addEventListener('click', () => selectAnnotation(a.id));
                list.appendChild(row);
            });
        }
        function renderAnnotationMarkers() {
            if (!annotationGroup) return;
            while (annotationGroup.children.length) annotationGroup.remove(annotationGroup.children[0]);
            annotations.forEach((a, i) => {
                const y = getTerrainHeight(a.x, a.z) + 0.4;
                const sel = a.id === selectedAnnotId;
                const sph = new THREE.Mesh(new THREE.SphereGeometry(sel ? 0.55 : 0.42, 16, 12),
                    new THREE.MeshBasicMaterial({ color: sel ? COL.annotationSel : COL.annotation, depthTest: false }));
                sph.position.set(a.x, y, a.z); sph.renderOrder = 20;
                annotationGroup.add(sph);
                const num = createTextSprite(String(i + 1), '#ffffff', 26);
                num.scale.set(1.1, 1.1, 1); num.position.set(a.x, y + 0.9, a.z);
                num.renderOrder = 21;
                annotationGroup.add(num);
            });
        }
        // --- Vector (SVG) export --------------------------------------------------------
        // Exports exactly what the current camera view shows, but ONLY the elements whose
        // true shape is known geometry (not shading/texture/imagery): shafts, tunnel/gallery
        // tubes, geology strata bands, dimension/scale-bar lines, cross-section & step
        // markers, procedural contour lines, and the terrain block's boundary curve.
        // Deliberately excluded: satellite/OSM/official-contour raster drapes, any shaded
        // fill lifted from lighting/texture, and ALL floating text/caption sprites (labels
        // are UI/legend, not geometry).
        // Objects opt in by carrying userData.vecLayer (grouping) + userData.vecMode:
        //   'silhouette' — a filled Mesh; its boundary/silhouette edges are extracted (true
        //                  for solids like cylinders/tubes/box markers and for thin
        //                  near-planar sheets like the strata bands), then chained into closed
        //                  loops (see chainSegments) and emitted as a filled, smoothly-curved
        //                  <path> using the mesh's own material colour/opacity — matching the
        //                  flat/translucent fill those objects actually have in the live 3D
        //                  view. Chaining a curved solid's silhouette (a cylinder's rim + side
        //                  seam) can produce a topologically ambiguous loop where a flat
        //                  sheet's cannot, so layers where that risk isn't worth it fall back
        //                  to a stroke-only outline (see FILL_LAYERS below).
        //   'line'       — a Line/LineSegments already vector-native; projected directly and
        //                  always stroke-only (it has no fill in 3D either). Layers that opt
        //                  into userData.vecChain (currently just contour lines) are first
        //                  walked into ordered polylines/loops (chainSegments) and drawn as
        //                  smooth curves through the real sampled points; everything else
        //                  keeps the old straight per-segment stroke.
        // The terrain's undulating fill surface has no clean silhouette in an arbitrary
        // oblique view (a heightfield has no back-facing triangles to test against — that
        // needs real hidden-surface removal), so instead of a fake skyline we export its
        // true 3D footprint boundary (the four edges of the current width×depth window).
        function meshSilhouetteSegments(mesh, camPos) {
            const geo = mesh.geometry, posAttr = geo.attributes.position, idx = geo.index;
            mesh.updateMatrixWorld();
            const mat = mesh.matrixWorld;
            const triCount = idx ? idx.count / 3 : posAttr.count / 3;
            const vA = new THREE.Vector3(), vB = new THREE.Vector3(), vC = new THREE.Vector3();
            const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), normal = new THREE.Vector3();
            const centroid = new THREE.Vector3(), toCam = new THREE.Vector3();
            const getVert = (i, out) => out.set(posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i)).applyMatrix4(mat);
            const round = v => v.x.toFixed(4) + ',' + v.y.toFixed(4) + ',' + v.z.toFixed(4);
            const keyFor = (p1, p2) => { const k1 = round(p1), k2 = round(p2); return k1 < k2 ? k1 + '|' + k2 : k2 + '|' + k1; };
            const edgeMap = new Map();
            for (let t = 0; t < triCount; t++) {
                const i0 = idx ? idx.getX(t * 3) : t * 3, i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1, i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
                getVert(i0, vA); getVert(i1, vB); getVert(i2, vC);
                e1.subVectors(vB, vA); e2.subVectors(vC, vA);
                normal.crossVectors(e1, e2).normalize();
                centroid.set((vA.x + vB.x + vC.x) / 3, (vA.y + vB.y + vC.y) / 3, (vA.z + vB.z + vC.z) / 3);
                toCam.subVectors(camPos, centroid);
                const facing = normal.dot(toCam) > 0 ? 1 : -1;
                [[vA, vB], [vB, vC], [vC, vA]].forEach(([p1, p2]) => {
                    const key = keyFor(p1, p2);
                    const rec = edgeMap.get(key);
                    if (!rec) edgeMap.set(key, { a: p1.clone(), b: p2.clone(), facings: [facing] });
                    else rec.facings.push(facing);
                });
            }
            const segments = [];
            edgeMap.forEach(rec => {
                if (rec.facings.length === 1 || rec.facings.some(f => f !== rec.facings[0])) segments.push([rec.a, rec.b]);
            });
            return segments;
        }
        // Chains a flat, disconnected segment list (as meshSilhouetteSegments — or the
        // marching-squares contour builder — returns) into ordered point sequences by walking
        // shared endpoints. Returns BOTH kinds it can find: closed loops (e.g. a strata band's
        // boundary edges, after internal shared edges between adjacent quads cancel out, or a
        // contour ring entirely inside the grid) and open chains (a contour line that runs off
        // the terrain's boundary edge, so it dead-ends instead of closing). Endpoint matching
        // reuses the same 4-decimal rounding as meshSilhouetteSegments so points that are the
        // same vertex (shared by construction) key-match despite any float noise from the
        // matrix transform. Geometry-agnostic: it only looks at shared points, so it works
        // equally on a flat quad strip, a contour grid, or a cylinder's silhouette.
        function chainSegments(segments) {
            const round = v => v.x.toFixed(4) + ',' + v.y.toFixed(4) + ',' + v.z.toFixed(4);
            const pointOf = new Map();
            const adj = new Map();
            const keyOf = p => { const k = round(p); if (!pointOf.has(k)) pointOf.set(k, p); return k; };
            const addAdj = (k, entry) => { if (!adj.has(k)) adj.set(k, []); adj.get(k).push(entry); };
            segments.forEach((seg, i) => {
                const ka = keyOf(seg[0]), kb = keyOf(seg[1]);
                addAdj(ka, { to: kb, idx: i });
                addAdj(kb, { to: ka, idx: i });
            });
            const used = new Array(segments.length).fill(false);
            const loops = [], chains = [];
            const walkFrom = startKey => {
                const chain = [pointOf.get(startKey)];
                let curKey = startKey;
                for (;;) {
                    const opts = (adj.get(curKey) || []).filter(o => !used[o.idx]);
                    if (!opts.length) break;
                    used[opts[0].idx] = true;
                    curKey = opts[0].to;
                    chain.push(pointOf.get(curKey));
                }
                return chain;
            };
            // Dead-ends (degree-1 nodes) first, so every open chain is walked end-to-end from
            // one of its two tips rather than getting split by whichever loop-scan reaches it.
            [...adj.entries()].filter(([, list]) => list.length === 1).forEach(([k]) => {
                const opts = (adj.get(k) || []).filter(o => !used[o.idx]);
                if (opts.length) chains.push(walkFrom(k));
            });
            // Whatever's left (no dead ends among its nodes) can only be closed loops.
            for (let i = 0; i < segments.length; i++) {
                if (used[i]) continue;
                used[i] = true;
                const startKey = keyOf(segments[i][0]);
                const loop = [pointOf.get(startKey)];
                let curKey = keyOf(segments[i][1]);
                let guard = segments.length * 2 + 4;
                while (curKey !== startKey && guard-- > 0) {
                    loop.push(pointOf.get(curKey));
                    const opts = (adj.get(curKey) || []).filter(o => !used[o.idx]);
                    if (!opts.length) { curKey = null; break; }
                    used[opts[0].idx] = true;
                    curKey = opts[0].to;
                }
                if (curKey === startKey && loop.length >= 3) loops.push(loop);
                else if (loop.length >= 2) chains.push(loop);   // dead-ended after all — keep as an open chain
            }
            return { loops, chains };
        }
        // Layers whose silhouette gets chained (chainSegments) into closed loops and
        // filled with the material's own colour/opacity, instead of a bare stroke outline.
        // Strata bands are flat quad strips — their silhouette is provably a single clean
        // perimeter loop (or a few, where a near-zero-thickness gap splits the strip), so
        // chaining is reliable. Shafts (cylinders) and the tunnel (a tube) were tried too, but
        // their silhouette mixes a rim ellipse with a side seam at the visible/hidden boundary,
        // which the generic (purely endpoint-matching) chainer can walk into a self-intersecting
        // loop — a wrong fill is worse than the old stroke-only outline, so they stay off this
        // list until a topology-aware chainer replaces the generic one.
        const FILL_LAYERS = new Set(['strata']);
        // For the vector export's optional "include map imagery" toggle: isolates just the
        // map-layer-textured terrain surface (the fill mesh + hi-res inset patch, tagged
        // userData.isMapLayer at creation) by hiding every other scene object for one frame,
        // capturing that frame as a raster image, then restoring everything exactly as it was
        // and re-rendering — the live 3D view is never left in the hidden state. This is the
        // ONLY raster content the export ever includes, and only when explicitly opted into;
        // every other layer (strata, contours, shafts, dimensions, …) stays pure vector.
        function captureMapLayerRaster() {
            if (!modelGroup || !scene || !camera || !renderer) return null;
            const hidden = [];
            const hideUnlessMapLayer = obj => {
                if (obj.userData && obj.userData.isMapLayer) return;
                if (obj.visible) { hidden.push(obj); obj.visible = false; }
            };
            modelGroup.children.forEach(hideUnlessMapLayer);
            [selectionMarker, annotationGroup, flowGroup].forEach(o => { if (o) hideUnlessMapLayer(o); });
            renderer.render(scene, camera);
            const dataURL = renderer.domElement.toDataURL('image/png');
            hidden.forEach(o => { o.visible = true; });
            renderer.render(scene, camera);   // restore the live view immediately
            return dataURL;
        }
        function buildVectorSVGString(opts) {
            if (!modelGroup || !camera || !renderer) return '';
            const includeMapRaster = !!(opts && opts.includeMapRaster);
            const mapRasterDataURL = includeMapRaster ? captureMapLayerRaster() : null;
            const w = renderer.domElement.clientWidth, h = renderer.domElement.clientHeight;
            const camPos = camera.position.clone();
            const groups = {};
            const push = (layer, entry) => { if (entry.segs.length) (groups[layer] = groups[layer] || []).push(entry); };
            // Respect any active cutaway (Look inside / See inside / Qanat cutaway): those set
            // material.clippingPlanes on the affected meshes, GPU-clipping half of them away on
            // screen. Without this, the export would include geometry the camera can't see.
            const clipOk = (mat, p) => !mat || !mat.clippingPlanes || !mat.clippingPlanes.length ||
                mat.clippingPlanes.every(pl => pl.distanceToPoint(p) >= 0);
            modelGroup.traverse(obj => {
                const layer = obj.userData && obj.userData.vecLayer;
                if (!layer || obj.visible === false) return;
                const mat = obj.material;
                if (mat && mat.visible === false) return;
                if (mat && mat.transparent && mat.opacity < 0.02) return;
                const color = (mat && mat.color) ? '#' + mat.color.getHexString() : '#333333';
                if (obj.userData.vecMode === 'line') {
                    obj.updateMatrixWorld();
                    const posAttr = obj.geometry.attributes.position;
                    const pts = [];
                    for (let i = 0; i < posAttr.count; i++)
                        pts.push(new THREE.Vector3(posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i)).applyMatrix4(obj.matrixWorld));
                    const segs = [];
                    const step = obj.isLineSegments ? 2 : 1;
                    for (let i = 0; i + 1 < pts.length; i += step) segs.push([pts[i], pts[i + 1]]);
                    const clipped = segs.filter(([a, b]) => clipOk(mat, a) && clipOk(mat, b));
                    // Contour lines opt in (vecChain) to being walked into ordered polylines/loops
                    // first (see chainSegments) so they can be drawn as smooth curves through the
                    // real sampled points, instead of one disconnected straight segment per grid
                    // cell. Everything else here ('line'-mode dimension/scale lines) is already
                    // meant to read as straight, so it keeps the old per-segment stroke.
                    const smoothChain = obj.userData.vecChain ? chainSegments(clipped) : null;
                    push(layer, { segs: clipped, color, fill: false, smoothChain });
                } else if (obj.userData.vecMode === 'silhouette') {
                    const segs = meshSilhouetteSegments(obj, camPos).filter(([a, b]) => clipOk(mat, a) && clipOk(mat, b));
                    const loops = FILL_LAYERS.has(layer) ? chainSegments(segs).loops : [];
                    const opacity = (mat && mat.transparent) ? mat.opacity : 1;
                    push(layer, { segs, color, fill: loops.length > 0, loops, opacity });
                }
            });
            // Terrain footprint boundary — the current width×depth window's four edges,
            // height-sampled (not a full self-occlusion skyline; see note above). The four
            // edges are built end-to-end back to the start, so it's already one ordered closed
            // loop — smoothed the same way as any other closed outline, no chaining needed.
            const halfW = params.width / 2, halfD = params.depth / 2, N = 120, boundary = [];
            const addEdge = (x1, z1, x2, z2) => { for (let i = 0; i <= N; i++) { const t = i / N, x = x1 + (x2 - x1) * t, z = z1 + (z2 - z1) * t; boundary.push(new THREE.Vector3(x, getTerrainHeight(x, z), z)); } };
            addEdge(-halfW, -halfD, halfW, -halfD); addEdge(halfW, -halfD, halfW, halfD);
            addEdge(halfW, halfD, -halfW, halfD); addEdge(-halfW, halfD, -halfW, -halfD);
            // Fill colour: the live fill surface's own flat colour when it's untextured (no
            // raster drape) — matching what the plain/contour-map base actually looks like.
            // A satellite/LiDAR-relief drape is real imagery, not geometry, so per the
            // "geometry only" export rule above it's never rasterised into the fill; the flat
            // scheme colour stands in for it instead, so the terrain silhouette in the export
            // isn't left hollow. Skipped when the raster map image IS being embedded (below) —
            // that draws afterward in the SVG's painter order, so this flat fill would otherwise
            // paint right over it, opaque, hiding the photo entirely.
            const terrainFillColor = mapRasterDataURL ? null : (terrainFillMatRef && !terrainFillMatRef.map)
                ? '#' + terrainFillMatRef.color.getHexString()
                : (prefersDark() ? '#33363f' : '#f0e8d6');
            (groups['terrain'] = groups['terrain'] || []).push({ color: '#555555', fillColor: terrainFillColor, smoothLoop: boundary });

            const project = v3 => { const p = v3.clone().project(camera); return { x: (p.x + 1) / 2 * w, y: (1 - p.y) / 2 * h, behind: !isFinite(p.z) || Math.abs(p.z) > 1 }; };
            const pathFor = segs => segs.map(([a, b]) => {
                const pa = project(a), pb = project(b);
                if (pa.behind || pb.behind) return '';
                return `M${pa.x.toFixed(2)} ${pa.y.toFixed(2)} L${pb.x.toFixed(2)} ${pb.y.toFixed(2)}`;
            }).filter(Boolean).join(' ');
            // Catmull-Rom, converted to cubic Beziers (uniform, tension 1/6): the curve passes
            // exactly through every point given — it only smooths the facets left by the
            // underlying mesh/grid resolution, never invents or shifts real geometry. `closed`
            // wraps neighbour look-ups around the ends; an open chain clamps them (the end
            // point stands in for its own missing outer neighbour).
            const catmullRomPath = (pts, closed) => {
                const n = pts.length;
                if (n < 2) return '';
                if (n === 2) return `M${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)} L${pts[1].x.toFixed(2)} ${pts[1].y.toFixed(2)}`;
                const at = i => closed ? pts[((i % n) + n) % n] : pts[Math.max(0, Math.min(n - 1, i))];
                let d = `M${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)}`;
                const segCount = closed ? n : n - 1;
                for (let i = 0; i < segCount; i++) {
                    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
                    const c1x = p1.x + (p2.x - p0.x) / 6, c1y = p1.y + (p2.y - p0.y) / 6;
                    const c2x = p2.x - (p3.x - p1.x) / 6, c2y = p2.y - (p3.y - p1.y) / 6;
                    d += ` C${c1x.toFixed(2)} ${c1y.toFixed(2)} ${c2x.toFixed(2)} ${c2y.toFixed(2)} ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
                }
                if (closed) d += ' Z';
                return d;
            };
            // Splits an ordered 3-D point chain into screen-space runs of consecutive on-screen
            // points — matches the old pathFor's habit of silently dropping anything that
            // crosses behind the camera, but keeps each surviving run joined into one curve
            // instead of breaking every single link between points.
            const projectRuns = pts3d => {
                const proj = pts3d.map(project);
                const wholeValid = proj.every(p => !p.behind);
                const runs = []; let cur = [];
                proj.forEach(p => { if (p.behind) { if (cur.length > 1) runs.push(cur); cur = []; } else cur.push(p); });
                if (cur.length > 1) runs.push(cur);
                return { runs, wholeValid };
            };
            const smoothStrokePath = (pts3d, closedIfWhole) => {
                const { runs, wholeValid } = projectRuns(pts3d);
                return runs.map(run => catmullRomPath(run, closedIfWhole && wholeValid)).filter(Boolean).join(' ');
            };
            // Filled loops bail entirely if any point is off-screen (like the old loopPathFor) —
            // an open outline rendered as a fill would look broken, not just incomplete.
            const smoothFillPath = loop => {
                const pts = loop.map(project);
                if (pts.some(p => p.behind)) return '';
                return catmullRomPath(pts, true);
            };
            // The optional map-imagery raster, clipped to the terrain footprint and placed
            // beneath absolutely everything else (including the flat vector terrain fill,
            // which stays as a fallback backdrop in case the clip doesn't reach every edge
            // pixel). Bails like any other filled shape if the boundary loop isn't fully
            // on-screen — a raster clipped to a broken/partial outline would look worse than
            // just omitting it.
            let body = '';
            if (mapRasterDataURL) {
                const clipD = smoothFillPath(boundary);
                if (clipD) {
                    body += `<defs><clipPath id="map-raster-clip"><path d="${clipD}"/></clipPath></defs>`;
                    body += `<image href="${mapRasterDataURL}" xlink:href="${mapRasterDataURL}" x="0" y="0" width="${w}" height="${h}" clip-path="url(#map-raster-clip)"/>`;
                }
            }
            const LAYER_ORDER = ['terrain', 'strata', 'contour', 'shaft', 'tunnel', 'marker', 'dimension'];
            LAYER_ORDER.forEach(layer => {
                const arr = groups[layer]; if (!arr || !arr.length) return;
                body += `<g id="${layer}">`;
                arr.forEach(({ segs, color, fill, loops, opacity, smoothLoop, smoothChain, fillColor }) => {
                    if (smoothLoop) {
                        // Fill first (so it sits under the crisp outline stroke drawn next), and
                        // only when the whole loop is on-screen — same all-or-nothing rule as
                        // the strata fills below, since a partial filled outline would look
                        // broken rather than merely incomplete. The stroke itself still tolerates
                        // partial off-screen runs (smoothStrokePath), matching the old behaviour.
                        if (fillColor) {
                            const fd = smoothFillPath(smoothLoop);
                            if (fd) body += `<path d="${fd}" fill="${fillColor}" stroke="none"/>`;
                        }
                        const d = smoothStrokePath(smoothLoop, true);
                        if (d) body += `<path d="${d}" fill="none" stroke="${color}" stroke-width="1"/>`;
                    } else if (fill) {
                        loops.forEach(loop => {
                            const d = smoothFillPath(loop);
                            if (d) body += `<path d="${d}" fill="${color}" fill-opacity="${opacity}" stroke="none"/>`;
                        });
                    } else if (smoothChain) {
                        smoothChain.loops.forEach(loop => {
                            const d = smoothStrokePath(loop, true);
                            if (d) body += `<path d="${d}" fill="none" stroke="${color}" stroke-width="1"/>`;
                        });
                        smoothChain.chains.forEach(chain => {
                            const d = smoothStrokePath(chain, false);
                            if (d) body += `<path d="${d}" fill="none" stroke="${color}" stroke-width="1"/>`;
                        });
                    } else {
                        const d = pathFor(segs);
                        if (d) body += `<path d="${d}" fill="none" stroke="${color}" stroke-width="1"/>`;
                    }
                });
                body += `</g>`;
            });
            return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;
        }
        function exportVectorSVG() {
            const rasterToggle = document.getElementById('export-map-raster');
            const svg = buildVectorSVGString({ includeMapRaster: !!(rasterToggle && rasterToggle.checked) });
            if (!svg) return;
            const blob = new Blob([svg], { type: 'image/svg+xml' });
            const url = URL.createObjectURL(blob);
            const el = document.createElement('a');
            el.href = url; el.download = 'raschpetzer-vector-export.svg'; el.click();
            URL.revokeObjectURL(url);
        }
        function exportAnnotations() {
            const data = { site: 'Raschpëtzer Qanat', terrainSource: 'geodata',
                annotations: annotations.map(a => ({ x: +a.x.toFixed(3), z: +a.z.toFixed(3),
                    title: a.title, note: a.note, feature: a.feature })) };
            const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const el = document.createElement('a');
            el.href = url; el.download = 'raschpetzer-annotations.json'; el.click();
            URL.revokeObjectURL(url);
        }
        function importAnnotations(e) {
            const file = e.target.files[0]; if (!file) return;
            const reader = new FileReader();
            reader.onload = () => {
                try {
                    const data = JSON.parse(reader.result);
                    const arr = Array.isArray(data) ? data : data.annotations;
                    if (!Array.isArray(arr)) throw new Error('no annotations array');
                    annotations = arr.map(a => ({ id: ++annotSeq, x: +a.x, z: +a.z,
                        title: a.title || '', note: a.note || '', feature: a.feature || null }));
                    selectedAnnotId = null;
                    renderAnnotationMarkers(); refreshAnnotList(); saveAnnotations();
                    document.getElementById('annot-editor').style.display = 'none';
                    if (!annotateMode) document.getElementById('btn-annotate').click();
                } catch (err) { alert('Could not import annotations: ' + err.message); }
            };
            reader.readAsText(file);
            e.target.value = '';
        }

        // --- Measurement tool -------------------------------------------------
        let measureMode = false, measureGroup = null, measurePts = [];
        function metersPerZUnit() {
            if (geodata.ready) {
                const mPerDegLat = 111320;
                return ((geoView.north - geoView.south) * mPerDegLat) / params.depth;
            }
            return metersPerXUnit(); // nominal: same as X
        }
        function setMeasureMode(on) {
            measureMode = on;
            document.body.classList.toggle('measure-mode', on);
            document.getElementById('btn-measure').classList.toggle('active', on);
            if (!on) { measurePts = []; clearMeasure(); document.getElementById('measure-readout').style.display = 'none'; }
        }
        function clearMeasure() {
            const svg = document.getElementById('measure-svg');
            if (svg) svg.innerHTML = '';
        }
        const MEASURE_SVGNS = 'http://www.w3.org/2000/svg';
        const MEASURE_COL = '#ff2d55';   // vivid crimson — pops against the beige terrain
        // Project a world point to canvas pixels (null if behind the camera).
        function projectToScreen(p) {
            const c = document.getElementById('canvas-container');
            const v = p.clone().project(camera);
            if (v.z > 1) return null;                          // behind the near plane
            return { x: (v.x * 0.5 + 0.5) * c.clientWidth, y: (-v.y * 0.5 + 0.5) * c.clientHeight };
        }
        // Redraw the measure overlay (dots + connector) as SVG projected from the world points —
        // constant screen size, always visible in any camera orientation. Called each frame.
        function updateMeasureOverlay() {
            const svg = document.getElementById('measure-svg');
            if (!svg || !measurePts.length) { if (svg) svg.innerHTML = ''; return; }
            const pts = measurePts.map(projectToScreen);
            let s = '';
            if (pts.length === 2 && pts[0] && pts[1])
                s += `<line x1="${pts[0].x}" y1="${pts[0].y}" x2="${pts[1].x}" y2="${pts[1].y}" stroke="${MEASURE_COL}" stroke-width="3" stroke-linecap="round"/>`;
            for (const sp of pts) {
                if (!sp) continue;
                s += `<circle cx="${sp.x}" cy="${sp.y}" r="7" fill="${MEASURE_COL}" stroke="#1a1a1a" stroke-width="2.5"/>`;
            }
            svg.innerHTML = s;
        }
        // Dev overlay: draw the actual pickInMeshes() tap-tolerance box over each pickable
        // marker, so the effective clickable area can be judged visually instead of by feel.
        // qanatMeshes/strataMeshes are large continuous surfaces, not point-like markers, so a
        // box centred on one of their meshes wouldn't represent the hit area meaningfully —
        // they're deliberately skipped here.
        let _hitboxShown = false;
        function updateHitboxOverlay() {
            if (!params.showHitboxes && !_hitboxShown) return;   // off and already empty: nothing to do
            const svg = document.getElementById('hitbox-svg');
            if (!svg) return;
            _hitboxShown = params.showHitboxes;
            if (!params.showHitboxes) { svg.innerHTML = ''; return; }
            const half = TAP_SAMPLE_RADIUS_PX;
            const side = half * 2;
            let s = '';
            const box = p => {
                const sp = projectToScreen(p);
                if (!sp) return;
                s += `<rect x="${(sp.x - half).toFixed(1)}" y="${(sp.y - half).toFixed(1)}" width="${side}" height="${side}" fill="none" stroke="#a855f7" stroke-width="1.5"/>`;
            };
            // shaftMeshes has multiple mesh pieces per shaft (cap/body/cage/label sprite)
            // sharing the same userData.name — dedupe by name so each shaft gets one box, not
            // several overlapping ones. getWorldPosition, not .position, which is parent-local.
            const seen = new Set();
            const wp = new THREE.Vector3();
            for (const m of shaftMeshes) {
                const name = m.userData && m.userData.name;
                if (!name || seen.has(name)) continue;
                seen.add(name);
                m.getWorldPosition(wp);
                box(wp);
            }
            for (const m of xsecMeshes) { m.getWorldPosition(wp); box(wp); }
            for (const m of spotMeshes) { m.getWorldPosition(wp); box(wp); }
            svg.innerHTML = s;
        }
        function addMeasurePoint(p) {
            if (measurePts.length === 2) measurePts = [];
            measurePts.push(p.clone());
            if (measurePts.length === 2) {
                const a = measurePts[0], b = measurePts[1];
                const mpx = metersPerXUnit(), mpz = metersPerZUnit(), mpy = metersPerYUnit();
                const dxm = (b.x - a.x) * mpx, dzm = (b.z - a.z) * mpz, dym = (b.y - a.y) * mpy;
                const horiz = Math.hypot(dxm, dzm);
                const slope = Math.hypot(horiz, dym);
                const ro = document.getElementById('measure-readout');
                ro.innerHTML = 'Horizontal <b>' + horiz.toFixed(1) + ' m</b> · ' +
                    'Δ elevation <b>' + (dym >= 0 ? '+' : '') + dym.toFixed(1) + ' m</b> · ' +
                    'straight-line <b>' + slope.toFixed(1) + ' m</b>';
                ro.style.display = 'block';
            } else {
                document.getElementById('measure-readout').innerHTML = 'Click a second point…';
                document.getElementById('measure-readout').style.display = 'block';
            }
            updateMeasureOverlay();
        }
        function initMeasure() {
            document.getElementById('btn-measure').addEventListener('click', () => {
                setMeasureMode(!measureMode);
                if (measureMode && annotateMode) document.getElementById('btn-annotate').click();
            });
        }

        // --- Gallery longitudinal-profile chart (toggle) ---------------------
        // Open/closed state lives ONLY in the DOM (isModalOpen('profile-modal-backdrop')) — no
        // separate JS boolean to keep in sync with it.
        let profileImgOn = false;   // show the Brochure geological cross-section (fig 4-2) in the modal
        let profileXMode = 'geo';   // 'geo' = georeferenced (LiDAR/OSM) | 'schematic' = Brochure fig 3-1 layout
        // Which shaft's tick is highlighted in the profile chart — kept in sync with the 3D
        // canvas's own shaft selection (see setupShaftInteraction's pointerup handler) as well
        // as clicks inside the chart itself, so either path highlights the same shaft.
        let currentSelectedShaftId = null;
        function rebuildProfilePanel() {
            const el = document.getElementById('profile-panel');
            if (el && isModalOpen('profile-modal-backdrop')) el.innerHTML = buildProfileSVG();
        }
        // A world point counts as "on screen" if its NDC projection falls inside [-1,1] on both
        // axes and isn't behind the near plane — same convention projectToScreen() uses (v.z > 1
        // means behind the camera).
        function isPointOnScreen(p) {
            const v = p.clone().project(camera);
            return v.z <= 1 && v.x >= -1 && v.x <= 1 && v.y >= -1 && v.y <= 1;
        }
        // Clicking a shaft's tick/label in the profile chart does exactly what clicking that
        // same shaft on the 3D canvas does (see setupShaftInteraction's pointerup handler) —
        // plus, since the chart can be read with the shaft currently off-screen, flies the
        // camera to it first if it isn't already visible (translating the whole camera rig by
        // the target's displacement, so distance/azimuth/elevation are preserved rather than
        // reset to a preset angle).
        function selectShaftFromProfile(shaftId) {
            const rec = shaftById[shaftId];
            if (!rec) return;
            // Same "click the already-selected item again to deselect" toggle as the 3D canvas.
            const cur = parseSelectionFromURL();
            if (cur && cur.type === 'shaft' && cur.id === shaftId) {
                resetInspectorToEmpty(); setPanelMode('views');
                currentSelectedShaftId = null; rebuildProfilePanel();
                return;
            }
            const mesh = shaftMeshes.find(m => m.userData.name === shaftId);
            const pos = mesh ? mesh.getWorldPosition(new THREE.Vector3()) : null;
            if (pos) {
                selectAt(pos);
                if (!isPointOnScreen(pos)) {
                    const delta = pos.clone().sub(controls.target);
                    flyTo(camera.position.clone().add(delta), pos, 700);
                }
            }
            renderInfoPanel(rec);
            setSelectionURL('shaft', shaftId);
            markProfileShaft(shaftId);
        }
        // Highlight this shaft's tick in the Qanat Profile chart (when it is open).
        function markProfileShaft(id) {
            currentSelectedShaftId = id;
            rebuildProfilePanel();
        }
        // The geological-section image toggle is SHARED between the profile modal and the
        // side-nav "Geological section" checkbox; keep the single state (profileImgOn) and both
        // controls in sync. Toggling it also re-selects the profile shaft set → rebuild the panel.
        function setGeoSection(on) {
            profileImgOn = on;
            const nav = document.getElementById('param-geosection');
            if (nav) nav.checked = on;
            rebuildProfilePanel();
        }
        function toggleProfileImg(cb) { setGeoSection(cb.checked); }
        // X-axis basis is PROFILE-ONLY; it never moves the georeferenced 3D shafts.
        function setProfileXMode(sel) { setProfileXModeTo(sel.value); }
        function setProfileXModeTo(mode) { profileXMode = mode; rebuildProfilePanel(); }
        function buildProfileSVG() {
            const anchored = profileXMode === 'schematic-anchored';
            const schematic = profileXMode === 'schematic' || anchored;
            // Main-line shafts. The computed profile always covers the same set (P-5…P9) so
            // toggling the reference section image never changes its span/width — the image is
            // added purely as a comparison, not a filter on the derived profile.
            let shs = SHAFTS.filter(s => s.geo && s.role !== 'auxiliary');
            shs = shs.slice().sort((a, b) => schematic
                ? ((a.modelPos?.x ?? 0) - (b.modelPos?.x ?? 0)) : (a.geo.lon - b.geo.lon));
            if (shs.length < 2) return '<div class="pp-sub">Profile needs georeferenced shafts.</div>';
            const mPerDegLon = 111320 * Math.cos(GEO_BBOX.south * Math.PI / 180);
            const lons = shs.map(s => s.geo.lon), lonMin = Math.min(...lons);
            const geoSpan = (Math.max(...lons) - lonMin) * mPerDegLon || 1;
            const mxs = shs.map(s => s.modelPos?.x ?? 0), mxMin = Math.min(...mxs);
            const mxSpan = (Math.max(...mxs) - mxMin) || 1;
            // Schematic scale: NORMALISED spreads the fig 3-1 modelPos spacing across the same
            // total as the georeferenced span. ANCHORED (dev) instead scales it so the one hard
            // documented gap (P2→P3) comes out exactly, leaving every other gap diagram-proportional.
            let mxToM = geoSpan / mxSpan;   // normalised default
            if (anchored) {
                const byId = Object.fromEntries(shs.map(s => [s.id, s]));
                const dd = ((SSOT.gallery.gallery.documentedDistances || {}).items || [])
                    .find(d => byId[d.from] && byId[d.to] && typeof d.distanceM === 'number');
                if (dd) {
                    const span = Math.abs((byId[dd.to].modelPos?.x ?? 0) - (byId[dd.from].modelPos?.x ?? 0));
                    if (span > 1e-6) mxToM = dd.distanceM / span;
                }
            }
            const pts = shs.map(s => {
                const sc = geoToScene(s.geo.lat, s.geo.lon);
                const surf = surfaceMeters(getTerrainHeight(sc.x, sc.z));
                const floor = (s.floorElevM != null) ? s.floorElevM : floorMaslAtLon(s.geo.lon);
                const dist = schematic ? ((s.modelPos?.x ?? 0) - mxMin) * mxToM
                                       : (s.geo.lon - lonMin) * mPerDegLon;
                return { id: s.id, dist, surf, floor };
            });
            const W = 540, H = 200, mL = 40, mR = 12, mT = 26, mB = 26;
            const maxD = pts[pts.length - 1].dist || 1;   // guard: avoids NaN if the span collapses
            const ys = pts.flatMap(p => [p.surf, p.floor]);
            let yMin = Math.floor(Math.min(...ys) - 3), yMax = Math.ceil(Math.max(...ys) + 3);
            const X = d => mL + d / maxD * (W - mL - mR);
            const Y = e => mT + (yMax - e) / (yMax - yMin) * (H - mT - mB);
            const line = (key, col, w) => 'M' + pts.map(p => `${X(p.dist).toFixed(1)},${Y(p[key]).toFixed(1)}`).join(' L');
            let svg = `<svg viewBox="0 0 ${W} ${H}" width="100%" style="max-width:${W}px;height:auto;display:block">`;
            // y gridlines (masl)
            for (let e = Math.ceil(yMin / 10) * 10; e <= yMax; e += 10) {
                svg += `<line x1="${mL}" y1="${Y(e)}" x2="${W - mR}" y2="${Y(e)}" stroke="#e3ddd2"/>` +
                       `<text x="4" y="${Y(e) + 3}" fill="#8a7a63" font-size="9">${e}</text>`;
            }
            // shaft ticks + depth (surf->floor) + labels — each wrapped in a clickable <g> that
            // mirrors the 3D canvas's own shaft click (see selectShaftFromProfile); the
            // transparent <rect> pads the hit area well beyond the thin line/small text.
            for (const p of pts) {
                const sel = p.id === currentSelectedShaftId ? ' selected' : '';
                svg += `<g class="pp-shaft-hot${sel}" data-shaft="${p.id}" style="cursor:pointer" onclick="selectShaftFromProfile('${p.id}')">` +
                    `<line x1="${X(p.dist)}" y1="${Y(p.surf)}" x2="${X(p.dist)}" y2="${Y(p.floor)}" stroke="#e0a23b" stroke-width="2"/>` +
                    `<text x="${X(p.dist)}" y="${Y(p.surf) - 3}" fill="#5a4a33" font-size="8" text-anchor="middle">${p.id}</text>` +
                    `<rect x="${X(p.dist) - 9}" y="${Y(p.surf) - 9}" width="18" height="${Y(p.floor) - Y(p.surf) + 18}" fill="transparent"/>` +
                `</g>`;
            }
            svg += `<path d="${line('surf')}" fill="none" stroke="#9c8567" stroke-width="1.8"/>`;
            svg += `<path d="${line('floor')}" fill="none" stroke="#1d6fd6" stroke-width="2.2"/>`;
            // step markers
            for (const st of SSOT.gallery.gallery.steps) {
                const p = pts.find(q => q.id === st.underShaft);
                if (p) svg += `<text x="${X(p.dist)}" y="${Y(p.floor) + 11}" fill="#1d6fd6" font-size="8" text-anchor="middle">▾${st.dropM}m</text>`;
            }
            // distance axis
            svg += `<text x="${mL}" y="${H - 8}" fill="#8a7a63" font-size="9">0 m</text>` +
                   `<text x="${W - mR}" y="${H - 8}" fill="#8a7a63" font-size="9" text-anchor="end">${Math.round(maxD)} m</text>`;
            svg += `</svg>`;
            const fall = (pts[pts.length - 1].floor - pts[0].floor);
            // Separate toggle + the original geological cross-section (Brochure fig 4-2), for
            // side-by-side comparison with our derived profile. Both run W→E through P-1..P9.
            const controls =
                `<label class="pp-toggle"><input type="checkbox" onchange="toggleProfileImg(this)"` +
                    `${profileImgOn ? ' checked' : ''}> Geological section (Brochure fig&nbsp;4‑2)</label>` +
                `<label class="pp-toggle">Spacing:&nbsp;<select onchange="setProfileXMode(this)">` +
                    `<option value="geo"${!schematic ? ' selected' : ''}>Surveyed positions (SIT + OSM)</option>` +
                    `<option value="schematic"${profileXMode === 'schematic' ? ' selected' : ''}>Brochure schematic (fig&nbsp;3‑1)</option>` +
                    (params.devMode
                        ? `<option value="schematic-anchored"${anchored ? ' selected' : ''}>Brochure schematic · P2‑P3 anchored (dev)</option>`
                        : ``) +
                `</select></label>` +
                `<div class="pp-geoimg" id="pp-geoimg" style="display:${profileImgOn ? 'block' : 'none'}">` +
                    `<img class="lb-img" src="assets/geo-section-brochure.webp" width="1200" height="617" alt="Simplified geological cross-section through the Raschpëtzer catchment (Brochure 2018, fig 4-2)" title="Click to enlarge">` +
                    `<div class="pp-credit">© R. Maquil / S. Faber / H. Werner / R. Colbach · Brochure 2018, fig 4‑2 · used with permission</div>` +
                `</div>`;
            const basis = anchored
                ? `Spacing = Brochure fig 3‑1 diagram, scaled so the one documented gap (P2→P3 = 28 m) is exact; every other gap is diagram-proportional, not surveyed. The 3D shafts stay georeferenced.`
                : schematic
                    ? `Spacing = Brochure fig 3‑1 diagram (schematic, not to scale), stretched to the real total length — shows the brochure's shaft order/proportions for comparison with the section image. The 3D shafts stay georeferenced.`
                    : `Spacing = W→E distance from the shaft positions: a direct SIT survey (Henri Werner) for the main line P‑1 to P9, provisional OSM coordinates for the western/auxiliary shafts (P‑4/P‑5/P‑5A/P‑7A). The 3D shafts stay in these positions.`;
            return `<button type="button" class="modal-close" onclick="toggleProfile()" aria-label="Close profile">×</button>` +
                   `<div id="profile-title" class="pp-title modal-title">Qanat Profile — longitudinal, true elevation (m a.s.l.)</div>` +
                   controls +
                   `<div class="pp-sub">Computed by this project from the documented 0.1% grade + surveyed floors over the LiDAR surface. ` +
                   `Blue = near-level gallery floor · brown = LiDAR surface · gap = shaft depth. ` +
                   `Floor rises ${fall.toFixed(1)} m W→E over ${Math.round(maxD)} m (0.1% grade + P4/P6 steps; Brochure 2018 p.26–27). ${basis}.</div>` + svg;
        }
        function toggleProfile() {
            const opening = !isModalOpen('profile-modal-backdrop');
            if (opening) closeOtherModals('profile-modal-backdrop');
            setModalOpen('profile-modal-backdrop', opening);
            if (opening) document.getElementById('profile-panel').innerHTML = buildProfileSVG();
        }

        // --- Animated water flow ---------------------------------------------
        let flowAnim = false, flowGroup = null, lastFlowTime = null;
        const flowState = [];                 // {curve, mesh, phase, dir, speed}
        function initFlow() {
            flowGroup = new THREE.Group(); scene.add(flowGroup);
            document.getElementById('param-flowanim').addEventListener('change', e => {
                flowAnim = e.target.checked; rebuildFlow();
            });
        }
        function rebuildFlow() {
            if (!flowGroup) return;
            while (flowGroup.children.length) flowGroup.remove(flowGroup.children[0]);
            flowState.length = 0;
            if (!flowAnim) return;
            const add = (pts, color, dir) => {
                if (!pts || pts.length < 2) return;
                const curve = new THREE.CatmullRomCurve3(pts.map(p => p.clone()));
                const N = 14;
                for (let i = 0; i < N; i++) {
                    const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6),
                        new THREE.MeshBasicMaterial({ color, depthTest: false }));
                    mesh.renderOrder = 8; flowGroup.add(mesh);
                    flowState.push({ curve, mesh, phase: i / N, dir, speed: 0.05 });
                }
            };
            add(lastQanatPts, COL.flowQanat, -1);                        // qanat gallery: West
            if (params.showGeology) add(lastGwPts, COL.flowGroundwater, +1);  // groundwater: East
        }
        function updateFlow(now) {
            if (!flowState.length) { lastFlowTime = now; return; }
            const dt = lastFlowTime ? Math.min(0.1, (now - lastFlowTime) / 1000) : 0;
            lastFlowTime = now;
            for (const s of flowState) {
                s.phase = (s.phase + dt * s.speed) % 1;
                let t = s.dir < 0 ? 1 - s.phase : s.phase;
                const p = s.curve.getPointAt(t);
                s.mesh.position.set(p.x, p.y + 0.05, p.z);
            }
        }
        export { tour, stopTour, initTour, annotateMode, initAnnotations, addAnnotation, renderAnnotationMarkers,
            exportVectorSVG, measureMode, setMeasureMode, projectToScreen, updateMeasureOverlay, updateHitboxOverlay,
            addMeasurePoint, initMeasure, profileXMode, rebuildProfilePanel, markProfileShaft, setProfileXModeTo,
            toggleProfile, flowAnim, initFlow, rebuildFlow, updateFlow };
