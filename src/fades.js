        import { params, REDUCE_MOTION, frameDt, easeTo } from './params.js';
        import { geodata, getTerrainHeight, metersToYDepth } from './geodata.js';
        import { strataColumnYs, BOARD_BANDS, boardBands, boardMat, geologyDetailedNow, strataColors } from './theme-board.js';
        import { camera, renderer, controls, modelGroup, scene } from './init.js';
        import { subsurfaceGroup, terrainFadeMats, xsecClipMats, lastBasePts, xsecRouteZ, xsecHollowMinX,
            xsecHollowMaxX, buildParametricModel } from './model.js';
        import { buildingsGroup } from './context.js';
        import { disposeMaterial } from './labels.js';
        import { easeInOut } from './camera.js';
        // Board look: the shaft labels in priority order, and the camera state they were last decluttered for.
        let boardLabelList = [], _boardLabelKey = '';
        // A new build's labels (in priority order): decluttered afresh on the next frame.
        function setBoardLabels(list) { boardLabelList = list; _boardLabelKey = ''; }
        const _blV = new THREE.Vector3();
        // Hide any board-look shaft label whose screen rectangle would overlap a higher-priority one.
        // Runs only when the camera (or viewport) changed since the last check.
        function declutterBoardLabels() {
            if (!boardLabelList.length) return;
            const e = camera.matrixWorld.elements, H = renderer.domElement.clientHeight, W = renderer.domElement.clientWidth;
            const key = e.map(v => v.toFixed(3)).join(',') + W + 'x' + H + camera.fov;
            if (key === _boardLabelKey) return;
            _boardLabelKey = key;
            const kpx = H / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)), kept = [];
            boardLabelList.forEach(l => {
                l.getWorldPosition(_blV);
                const d = _blV.distanceTo(camera.position);
                _blV.project(camera);
                const cx = (_blV.x + 1) * W / 2, cy = (1 - _blV.y) * H / 2;
                const ws = l.getWorldScale(new THREE.Vector3()), hw = ws.x * kpx / d / 2 * 0.9, hh = ws.y * kpx / d / 2 * 0.8;
                const r = [cx - hw, cy - hh, cx + hw, cy + hh];
                const hit = _blV.z > 1 || kept.some(q => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1]);
                l.visible = !hit;
                if (!hit) kept.push(r);
            });
        }
        // --- Realistic PBR textures (loaded once; used only when params.pbr) --------------
        // Sandstone set (CC0, Poly Haven "sandstone_cracks") clads the rock-cut shafts to match
        // the surveyed shaft interiors (Brochure figs 6-7/6-8); a small procedural normal makes
        // the gallery read as flowing water. Baked to 512² WebP (~240 KB total). See docs.
        const TEX = {};
        function loadPBRTextures() {
            const L = new THREE.TextureLoader();
            const wrap = (t, srgb) => { t.wrapS = t.wrapT = THREE.RepeatWrapping;
                if (srgb && 'colorSpace' in t) t.colorSpace = THREE.SRGBColorSpace; return t; };
            TEX.color  = wrap(L.load('assets/textures/sandstone_color.webp'), true);
            TEX.normal = wrap(L.load('assets/textures/sandstone_normal.webp'), false);
            TEX.rough  = wrap(L.load('assets/textures/sandstone_rough.webp'), false);
            TEX.water  = wrap(L.load('assets/textures/water_normal.webp'), false);
            [TEX.color, TEX.normal, TEX.rough].forEach(t => t.repeat.set(1.5, 2));   // shaft cylinders
            TEX.water.repeat.set(3, 6);
            // Separate instances for the terrain "stone walls": UVs are in scene units, so a
            // small repeat tiles the sandstone at ~2-unit (~25 m) blocks across the cut faces.
            TEX.wallColor  = wrap(L.load('assets/textures/sandstone_color.webp'), true);
            TEX.wallNormal = wrap(L.load('assets/textures/sandstone_normal.webp'), false);
            TEX.wallRough  = wrap(L.load('assets/textures/sandstone_rough.webp'), false);
            [TEX.wallColor, TEX.wallNormal, TEX.wallRough].forEach(t => t.repeat.set(0.5, 0.5));
        }
        const shaftMeshes = [];   // shaft cylinders, for hover/click raycasting
        const spotMeshes = [];    // springs / boreholes / resurgence pins, for click raycasting
        // Selection id for a spot: its kind, or 'poi-<id>' so each POI selects/deselects on its own.
        const spotSelId = d => d.kind === 'poi' ? 'poi-' + d.id : d.kind;
        const xsecMeshes = [];    // gallery cross-section hotspots (click → lightbox image)
        const strataMeshes = [];  // geology cross-section strata bands, for click → inspector info
        const qanatMeshes = [];   // gallery/tunnel tube meshes (main + aux + overflow), for click → inspector info
        // Gallery cross-sections (Brochure 2018, fig 5-15): each is taken at a POINT ALONG the
        // qanat (frac: west 0 = P-5 mother shaft → east 1 = P9), not at a shaft. Clicking the
        // hotspot opens the drawing. Fractions traced from the figure's connector lines.
        // w/h are the source images' real pixel dimensions (not display size) — passed through
        // to <img width height> so the browser reserves the correct box before the image has
        // loaded/decoded, instead of collapsing to 0 height and jumping once it arrives.
        const GALLERY_SECTIONS = [
            { frac: 0.000, img: 'assets/gallery-sections/xsec-0.webp', w: 560, h: 1225, label: 'Gallery cross-section — near the P-5 mother shaft; spring rising at the base (spoil-filled). Brochure 2018, fig 5-15' },
            { frac: 0.214, img: 'assets/gallery-sections/xsec-1.webp', w: 560, h: 1181, label: 'Gallery cross-section — spoil-filled shaft, limestone roof. Brochure 2018, fig 5-15' },
            { frac: 0.273, img: 'assets/gallery-sections/xsec-2.webp', w: 560, h: 1166, label: 'Gallery cross-section — open vault, rubble floor, limestone crown. Brochure 2018, fig 5-15' },
            { frac: 0.583, img: 'assets/gallery-sections/xsec-3.webp', w: 560, h: 1162, label: 'Gallery cross-section — collapsed vault with wall/ceiling breakout + rubble. Brochure 2018, fig 5-15' },
            { frac: 0.672, img: 'assets/gallery-sections/xsec-4.webp', w: 560, h: 1183, label: 'Gallery cross-section — broken vault, rubble floor. Brochure 2018, fig 5-15' },
            { frac: 0.737, img: 'assets/gallery-sections/xsec-5.webp', w: 560, h: 1183, label: 'Gallery cross-section — rounded vault in marl. Brochure 2018, fig 5-15' },
            { frac: 0.803, img: 'assets/gallery-sections/xsec-6.webp', w: 560, h: 1176, label: 'Gallery cross-section — rounded vault in marl. Brochure 2018, fig 5-15' },
            { frac: 0.870, img: 'assets/gallery-sections/xsec-7.webp', w: 560, h: 1166, label: 'Gallery cross-section — limestone base. Brochure 2018, fig 5-15' },
            { frac: 0.928, img: 'assets/gallery-sections/xsec-8.webp', w: 560, h: 1227, label: 'Gallery cross-section — wide dry-masonry channel in limestone. Brochure 2018, fig 5-15' }
        ];

        // Terrain opacity drives the fill surface AND the contour lines together, live
        // (no full rebuild). Fill keeps depthWrite only when fully opaque so the subsurface
        // shows through when faded.
        // Each faded material keeps its own baseOpacity (fill/contours/side-walls = 1.0;
        // the front wall is designed see-through at 0.18) and is scaled by the slider.
        // The geological strata are deliberately NOT registered here, so they stay put.
        function applyTerrainOpacity(v) {
            params.terrainOpacity = v;
            terrainFadeMats.forEach(m => {
                const base = m.userData.baseOpacity != null ? m.userData.baseOpacity : 1;
                const o = base * v;
                m.opacity = o;
                // Keep materials permanently in the transparent pass — flipping to opaque at
                // v=1 caused a visible colour pop between 1.00 and 0.95 (opaque↔transparent).
                m.transparent = true;
                // Only the fill surface writes depth, and it does so at ALL opacities: terrain
                // opacity is now purely a visual fade and must NOT change how the subsurface is
                // drawn (that is controlled solely by the "Underground x-ray" toggle). Walls /
                // lines never write depth.
                if (m.isMeshStandardMaterial || m.isMeshBasicMaterial) m.depthWrite = !!m.userData.isFill;
                m.needsUpdate = true;
            });
        }

        // "Underground x-ray" applied to the whole subsurface group as ONE unit:
        //   ON  → structures render depthTest-off ABOVE the terrain (x-ray) at any opacity.
        //   OFF → structures render BEHIND the terrain fill (negative renderOrder), so they are
        //         hidden at full opacity and revealed smoothly, alpha-composited under the fading
        //         terrain, as the opacity slider drops — no on-top "step change".
        // Called live by the toggle (no rebuild) and once at the end of every build.
        function applyXrayMode() {
            if (!subsurfaceGroup) return;
            const onTop = params.xrayUnderground;
            subsurfaceGroup.traverse(o => {
                if (o === subsurfaceGroup) return;
                if (o.userData && o.userData._baseRO == null) o.userData._baseRO = o.renderOrder || 5;
                const baseRO = (o.userData && o.userData._baseRO) || 5;
                if (o.material) {
                    const mats = Array.isArray(o.material) ? o.material : [o.material];
                    mats.forEach(m => { m.depthTest = false; m.depthWrite = false; m.transparent = true; m.needsUpdate = true; });
                }
                o.renderOrder = onTop ? baseRO : baseRO - 40;   // −40 → behind the terrain fill (renderOrder 0)
            });
        }

        // "Look inside" cutaway: give EACH subsurface mesh its own clipping plane through its
        // OWN centre, oriented toward the camera, so every structure loses just its camera-facing
        // half (a cylinder becomes a half-cylinder) — applied to the whole subsurface group.
        // Materials are cloned so shared materials can carry per-object planes; planes are
        // refreshed every frame in animate() as the camera orbits.
        // Cutaway: a SINGLE shared clipping plane over the whole subsurface group, so every
        // underground object is cut by the SAME plane and the result reads as one clean
        // cross-section. Two independent toggles drive it (never modify each other):
        //   • shaftCutaway (dev "Look inside")  — cut passes through the fixed subsurface centre.
        //   • seeInside   ("See inside / follow view") — cut passes through the current view
        //       target (controls.target) and tracks it, so whatever you orbit around is always
        //       opened on its camera-facing side, from any angle.
        // Both point the plane normal away from the camera, so the near half is removed and the
        // far half kept; the plane is refreshed every frame in updateCutawayPlane().
        // The plane is a persistent singleton; its array is reused so we never allocate per
        // toggle. We attach it DIRECTLY to the subsurface materials (which are not shared with
        // any surface object), toggling `clippingPlanes` in place — NO material cloning, so there
        // is nothing to leak or restore. `needsUpdate` fires only on the 0↔1 clip-count transition.
        let cutawayPlane = null, cutawayPlanes = null;
        const _cutN = new THREE.Vector3(), _cutCenter = new THREE.Vector3();
        function cutawayActive() { return params.shaftCutaway || params.seeInside; }
        function applyCutaway() {
            if (!subsurfaceGroup) return;
            const active = cutawayActive();
            if (active) {
                if (!cutawayPlane) { cutawayPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0); cutawayPlanes = [cutawayPlane]; }
                new THREE.Box3().setFromObject(subsurfaceGroup).getCenter(_cutCenter);   // fixed centre for dev "Look inside"
            }
            const planes = active ? cutawayPlanes : null;
            subsurfaceGroup.traverse(o => {
                if (!o.material) return;
                (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => {
                    const had = !!(m.clippingPlanes && m.clippingPlanes.length);
                    m.clippingPlanes = planes;
                    if (had !== active) m.needsUpdate = true;   // recompile only when clipping turns on/off
                });
            });
            if (active) updateCutawayPlane();
        }
        function updateCutawayPlane() {
            if (!cutawayActive() || !camera || !cutawayPlane) return;
            // "See inside" follows what you're looking at; dev "Look inside" uses the fixed centre.
            const center = (params.seeInside && controls) ? controls.target : _cutCenter;
            _cutN.copy(center).sub(camera.position).normalize();
            cutawayPlane.setFromNormalAndCoplanarPoint(_cutN, center);
        }
        // A raycast hit is hidden if the hit object is actually clipped (a subsurface material
        // carrying the cutaway plane) AND the hit point sits on the removed (camera-facing) side.
        // Surface markers (caps, springs, hotspots) are never clipped, so they always pick.
        function clipHidesHit(hit) {
            if (!hit) return false;
            const m = Array.isArray(hit.object.material) ? hit.object.material[0] : hit.object.material;
            if (!(m && m.clippingPlanes && m.clippingPlanes.length)) return false;
            if (cutawayActive() && cutawayPlane && cutawayPlane.distanceToPoint(hit.point) < 0) return true;
            if (params.xsecCutaway && xsecCutPlane && xsecCutPlane.distanceToPoint(hit.point) < 0) return true;
            return false;
        }

        // --- Qanat cutaway (lengthwise, along the route centreline) ----------------------
        // Unlike the two cutaways above (which clip along an arbitrary camera-facing angle),
        // this one is LOCKED to a single plane running the length of the route at its
        // characteristic Z (xsecRouteZ) — a plane through the qanat's centreline, splitting
        // north/south, so orbiting never produces an oblique slice and the WHOLE tunnel run
        // is opened in one continuous reveal (not just one cross-section point). It clips the
        // terrain + strata (xsecClipMats) as well as the shaft/gallery (subsurfaceGroup), and
        // draws a real lengthwise strata-cut face (rebuildXsecStrataCut) with a slot carved
        // out wherever the hollow gallery bore runs, so the reveal is an actual walk-through
        // opening along the tunnel, not a solid clipped stub. Which side (north/south) is
        // removed follows the camera, live, every frame.
        let xsecCutPlane = null, xsecCutPlanes = null, xsecStrataMesh = null;
        function applyXsecCutaway() {
            const active = params.xsecCutaway;
            if (active && !xsecCutPlane) {
                xsecCutPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
                xsecCutPlanes = [xsecCutPlane];
            }
            const planes = active ? xsecCutPlanes : null;
            const apply = m => {
                const had = !!(m.clippingPlanes && m.clippingPlanes.length);
                m.clippingPlanes = planes;
                if (had !== active) m.needsUpdate = true;
            };
            if (subsurfaceGroup) subsurfaceGroup.traverse(o => {
                if (!o.material) return;
                (Array.isArray(o.material) ? o.material : [o.material]).forEach(apply);
            });
            xsecClipMats.forEach(apply);
            if (active) { updateXsecCutawayPlane(); rebuildXsecStrataCut(); }
            else if (xsecStrataMesh) {
                modelGroup.remove(xsecStrataMesh);
                xsecStrataMesh.geometry.dispose(); xsecStrataMesh.material.dispose();
                xsecStrataMesh = null;
            }
        }
        // Only the clip side needs a per-frame update (cheap) — the cut's position/geometry
        // are fixed once built, so no per-frame geometry rebuild is needed here.
        function updateXsecCutawayPlane() {
            if (!params.xsecCutaway || !camera || !xsecCutPlane) return;
            const nz = camera.position.z >= xsecRouteZ ? -1 : 1;   // point away from the camera, ±Z only
            xsecCutPlane.setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 0, nz), new THREE.Vector3(0, 0, xsecRouteZ));
        }
        // Interpolate the route polyline (main-gallery shaft bases, in route order) to find
        // the gallery's Y (floor) at an arbitrary X — the cut runs the whole length, so every
        // x-step along it needs its own floor height, not just one point.
        function pointOnRouteAtX(pts, x) {
            if (!pts.length) return new THREE.Vector3(x, 0, 0);
            if (pts.length === 1) return pts[0].clone();
            for (let i = 0; i < pts.length - 1; i++) {
                const a = pts[i], b = pts[i + 1];
                const lo = Math.min(a.x, b.x), hi = Math.max(a.x, b.x);
                if (x >= lo - 1e-6 && x <= hi + 1e-6) {
                    const t = Math.abs(b.x - a.x) > 1e-6 ? (x - a.x) / (b.x - a.x) : 0;
                    return new THREE.Vector3(x, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t);
                }
            }
            const first = pts[0], last = pts[pts.length - 1];
            return (Math.abs(x - first.x) < Math.abs(x - last.x)) ? first.clone() : last.clone();
        }
        // The lengthwise strata-cut face: real documented strata bands, using the SAME
        // per-x formulas as addGeology (so the two cross-sections agree), but positioned at
        // the qanat's own centreline (xsecRouteZ) instead of the terrain's front edge, and
        // with a long slot carved out wherever the hollow gallery bore runs — the payoff that
        // makes the cutaway read as "look inside the tunnel" along its whole length, rather
        // than "a wall with the qanat's colour painted on it". SIMPLIFICATION (disclosed): one
        // fixed Z for the whole cut — the route's actual, slightly wiggling Z is averaged, the
        // same "schematic" honesty already used elsewhere for shaft/gallery scale. The slot's
        // cross-section is a rectangle bounding the hollow bore's vaulted profile
        // (buildDetailedGallery), not the exact vault silhouette, and only exists over
        // xsecHollowMinX..MaxX (wherever the bore actually is hollow this build).
        function rebuildXsecStrataCut() {
            if (xsecStrataMesh) {
                modelGroup.remove(xsecStrataMesh);
                xsecStrataMesh.geometry.dispose(); xsecStrataMesh.material.dispose();
                xsecStrataMesh = null;
            }
            if (!params.xsecCutaway || !modelGroup || !lastBasePts.length) return;
            const halfW = params.width / 2, base = params.baseY;
            const geoMode = geodata.ready;
            const C = strataColors();
            const cutZ = xsecRouteZ;
            const HOLE_H = metersToYDepth(1.9);   // matches buildDetailedGallery's fixed profile

            const pos = [], col = [], pats = [], BDx = geologyDetailedNow();
            let curPat = 0;
            const quad = (x1, x2, y1a, y1b, y2a, y2b, c) => {
                if ((y1a - y1b < 0.005) && (y2a - y2b < 0.005)) return;
                pos.push(x1, y1a, cutZ,  x1, y1b, cutZ,  x2, y2a, cutZ,
                         x2, y2a, cutZ,  x1, y1b, cutZ,  x2, y2b, cutZ);
                for (let k = 0; k < 6; k++) { col.push(c[0], c[1], c[2]); pats.push(curPat); }
            };
            // A band segment, minus the slot: split into an above-hole and a below-hole piece
            // (per-corner clamped — a fair approximation at this segment resolution) wherever
            // the hollow bore runs under this x-range; drawn whole elsewhere.
            const pushSeg = (x1, x2, t1, b1, t2, b2, c, xmid) => {
                if (t1 - b1 < 0.01 && t2 - b2 < 0.01) return;
                if (xmid < xsecHollowMinX || xmid > xsecHollowMaxX) { quad(x1, x2, t1, b1, t2, b2, c); return; }
                const gp = pointOnRouteAtX(lastBasePts, xmid);
                const hY0 = gp.y, hY1 = gp.y + HOLE_H;
                if (Math.max(t1, t2) <= hY0 || Math.min(b1, b2) >= hY1) { quad(x1, x2, t1, b1, t2, b2, c); return; }
                quad(x1, x2, t1, Math.max(b1, hY1), t2, Math.max(b2, hY1), c);   // above the slot
                quad(x1, x2, Math.min(t1, hY0), b1, Math.min(t2, hY0), b2, c);   // below the slot
            };

            const N = BDx ? 480 : 96;
            const xs = [];
            for (let i = 0; i <= N; i++) xs.push(-halfW + i / N * params.width);
            for (let i = 0; i < N; i++) {
                const xa = xs[i], xb = xs[i + 1], xmid = (xa + xb) / 2;
                const sA = getTerrainHeight(xa, cutZ), sB = getTerrainHeight(xb, cutZ);
                let wA, wB, gA, gB, lA, lB, mA, mB, kA, kB;
                if (geoMode) {   // the standard strata, from data/geology.json (see strataColumnYs)
                    const A = strataColumnYs(xa, sA, base), B = strataColumnYs(xb, sB, base);
                    ({ w: wA, g: gA, wl: lA, m: mA, k: kA } = A); ({ w: wB, g: gB, wl: lB, m: mB, k: kB } = B);
                } else {
                    wA = sA - 0.45; wB = sB - 0.45;
                    gA = Math.min(2.7 - xa * 0.02, wA - 0.05); gB = Math.min(2.7 - xb * 0.02, wB - 0.05);
                    lA = gA; lB = gB;
                    mA = Math.max(gA - 2.6, base + 0.6); mB = Math.max(gB - 2.6, base + 0.6);
                    kA = Math.max(mA - 0.30, base + 0.3); kB = Math.max(mB - 0.30, base + 0.3);
                }
                if (BDx) {   // the board draws the water-bearing sandstone down to the water line
                    const A = boardBands([sA, wA, lA, mA, kA, base], xa), B = boardBands([sB, wB, lB, mB, kB, base], xb);
                    A.forEach((a, j) => { if (BOARD_BANDS[a[2]].skip) return; curPat = BOARD_BANDS[a[2]].pat; pushSeg(xa, xb, a[0], a[1], B[j][0], B[j][1], new THREE.Color(BOARD_BANDS[a[2]].c).toArray(), xmid); });
                    continue;
                }
                pushSeg(xa, xb, sA, wA, sB, wB, C.weath, xmid);
                pushSeg(xa, xb, wA, gA, wB, gB, C.sand, xmid);
                pushSeg(xa, xb, gA, mA, gB, mB, C.marl, xmid);
                pushSeg(xa, xb, mA, kA, mB, kB, C.ko, xmid);
                pushSeg(xa, xb, kA, base, kB, base, C.km, xmid);
            }

            const g = new THREE.BufferGeometry();
            g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
            g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
            g.setAttribute('pat', new THREE.Float32BufferAttribute(pats, 1));
            const mesh = new THREE.Mesh(g, BDx ? boardMat({ vertexColors: true, side: THREE.DoubleSide }, 'attr')
                : new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
            mesh.renderOrder = 8;   // the cut face itself, drawn atop the clipped terrain/subsurface
            modelGroup.add(mesh);
            xsecStrataMesh = mesh;
        }

        // Underground/X-ray opacity: a global multiplier over the subsurface group's own
        // opacities. TWO independent values (params.undergroundOpacity, params.xrayOpacity) —
        // whichever is currently "live" depends on the x-ray toggle: while x-ray is on, the
        // structures float on top of everything and can read as cluttered at full opacity, so
        // that view gets its own (lower-default) slider, separate from the opacity you'd want
        // for the occluded (x-ray off) view.
        // The qanat (shafts, gallery, water) fades in and out instead of popping: k eases towards
        // "shown" (0..1) every frame, and multiplies every subsurface material's opacity.
        const qanatFade = { k: 1, last: 0 };
        const boardCollars = [];   // the board look's shaft-head collars: surface meshes that fade with the qanat
        // --- Map layers fade instead of popping -------------------------------------------------------
        // A panel toggle that rebuilds the model goes through rebuildFaded(): the old model is kept for a
        // moment; what is new fades in, what is gone fades out, what is unchanged swaps at once. The
        // fade multiplies each material's opacity just for the render (fadeApply / fadeRestore), so it
        // composes with everything else that sets opacities per frame.
        const LAYER_FADE_MS = 450;
        const layerFades = [];   // { mats: Set, dir: 1 in / -1 out, t0, end() }
        function fadeSig(o) {
            const g = o.geometry, m = Array.isArray(o.material) ? o.material[0] : o.material, map = m && m.map, pa = g && g.attributes && g.attributes.position;
            return [o.type, g ? g.type : '', pa ? pa.count : 0, o.position.x.toFixed(2), o.position.y.toFixed(2), o.position.z.toFixed(2),
                m ? m.type : '', m && m.color ? m.color.getHexString() : '', map && map.image ? map.image.width + 'x' + map.image.height : ''].join('|');
        }
        function fadeLeaves(root) {
            const out = [];
            root.traverse(o => { if (o.material && (o.isMesh || o.isLine || o.isPoints || o.isSprite)) out.push(o); });
            return out;
        }
        function fadeStart(objs, dir, end) {
            const mats = new Set();
            objs.forEach(o => (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m && mats.add(m)));
            if (!mats.size) { if (end) end(); return; }
            mats.forEach(m => { if (m.userData._fadeTr == null) { m.userData._fadeTr = m.transparent; if (!m.transparent) { m.transparent = true; m.needsUpdate = true; } } });
            layerFades.push({ mats, dir, t: 0, last: 0, end });
        }
        function fadeEnd(f) {
            f.mats.forEach(m => { if (m.userData._fadeTr != null) { if (m.transparent !== m.userData._fadeTr) { m.transparent = m.userData._fadeTr; m.needsUpdate = true; } m.userData._fadeTr = null; } });
            if (f.end) f.end();
        }
        function fadeFinishAll() { while (layerFades.length) fadeEnd(layerFades.shift()); }
        let _fadeTouched = [];
        function fadeApply(now) {
            for (let i = layerFades.length - 1; i >= 0; i--) {
                const f = layerFades[i];
                // the clock runs per rendered frame (≤ 50 ms each): a slow first frame (new shaders) cannot skip the fade
                f.t += f.last ? Math.min(50, now - f.last) : 0; f.last = now;
                const k = Math.min(1, f.t / LAYER_FADE_MS);
                if (k >= 1) { layerFades.splice(i, 1); fadeEnd(f); continue; }
                const e = easeInOut(k), v = f.dir > 0 ? e : 1 - e;
                f.mats.forEach(m => { _fadeTouched.push(m, m.opacity); m.opacity *= v; });
            }
        }
        function fadeRestore() {
            for (let i = _fadeTouched.length - 2; i >= 0; i -= 2) _fadeTouched[i].opacity = _fadeTouched[i + 1];
            _fadeTouched.length = 0;
        }
        function disposeTree(root) {
            root.traverse(o => {
                if (o.geometry) o.geometry.dispose();
                if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(disposeMaterial);
            });
        }
        function rebuildFaded() {
            fadeFinishAll();
            if (REDUCE_MOTION || !modelGroup || !modelGroup.children.length) { buildParametricModel(); return; }
            const old = [...modelGroup.children], oldLeaves = old.flatMap(fadeLeaves), oldSig = new Map();
            oldLeaves.forEach(o => { const k = fadeSig(o); oldSig.set(k, (oldSig.get(k) || 0) + 1); });
            const hold = new THREE.Group();
            old.forEach(o => { modelGroup.remove(o); hold.add(o); });   // so the build does not dispose them
            scene.add(hold);
            const bldWas = !!(buildingsGroup && buildingsGroup.visible);
            buildParametricModel();
            const fadeIn = [], fadeOut = [], newSig = new Map();
            fadeLeaves(modelGroup).forEach(o => {
                const k = fadeSig(o); newSig.set(k, (newSig.get(k) || 0) + 1);
                if (oldSig.get(k) > 0) oldSig.set(k, oldSig.get(k) - 1); else fadeIn.push(o);
            });
            oldLeaves.forEach(o => {
                const k = fadeSig(o);
                if (newSig.get(k) > 0) { newSig.set(k, newSig.get(k) - 1); o.visible = false; } else fadeOut.push(o);
            });
            fadeStart(fadeIn, 1);
            fadeStart(fadeOut, -1, () => { scene.remove(hold); disposeTree(hold); });
            // The town's 3D buildings are their own group (shown / hidden, not rebuilt)
            const bldNow = !!(buildingsGroup && buildingsGroup.visible);
            if (buildingsGroup && bldNow && !bldWas) fadeStart(fadeLeaves(buildingsGroup), 1);
            if (buildingsGroup && !bldNow && bldWas) { buildingsGroup.visible = true; buildingsGroup.userData.fadingOut = true;
                fadeStart(fadeLeaves(buildingsGroup), -1, () => { buildingsGroup.userData.fadingOut = false; if (!params.showBuildings || !params.showGhostApron) buildingsGroup.visible = false; }); }
        }

        function updateQanatFade(now, want) {
            const dt = frameDt(qanatFade, now);
            if (qanatFade.dip && (qanatFade.k <= 0.001 || REDUCE_MOTION)) { const fn = qanatFade.dip; qanatFade.dip = null; fn(); }
            const target = want && !qanatFade.dip ? 1 : 0;
            if (qanatFade.k !== target) {
                qanatFade.k = REDUCE_MOTION ? target : easeTo(qanatFade.k, target, 6, dt);
                if (Math.abs(target - qanatFade.k) < 0.01) qanatFade.k = target;
                applyEffectiveSubsurfaceOpacity();
            }
            if (subsurfaceGroup) subsurfaceGroup.visible = qanatFade.k > 0.001;
        }
        function applyEffectiveSubsurfaceOpacity() {
            if (!subsurfaceGroup) return;
            const v = (params.xrayUnderground ? params.xrayOpacity : params.undergroundOpacity) * qanatFade.k;
            subsurfaceGroup.traverse(o => {
                if (!o.material) return;
                const mats = Array.isArray(o.material) ? o.material : [o.material];
                mats.forEach(m => {
                    if (m.userData._baseOp == null) m.userData._baseOp = (m.opacity != null ? m.opacity : 1);
                    // labels stay legible: only the fade applies. The board look's section drawing
                    // (m.userData.boardInk) is a flat drawing: opaque at the default x-ray opacity,
                    // fading only below it.
                    m.opacity = m.userData._baseOp * (o.isSprite ? qanatFade.k
                        : m.userData.boardInk ? Math.min(1, v * 2) * qanatFade.k : v);
                    if (!m.transparent) { m.transparent = true; m.needsUpdate = true; }
                });
            });
            // the board look's collars sit on the surface, outside the group: the same fade, so they never pop
            boardCollars.forEach(o => {
                const m = o.material;
                if (m.userData._collarOp == null) m.userData._collarOp = m.opacity;
                m.opacity = m.userData._collarOp * Math.min(1, v * 2) * qanatFade.k;
                o.visible = qanatFade.k > 0.001;
            });
        }
        function applyUndergroundOpacity(v) {
            params.undergroundOpacity = v;
            applyEffectiveSubsurfaceOpacity();
        }
        function applyXrayOpacity(v) {
            params.xrayOpacity = v;
            applyEffectiveSubsurfaceOpacity();
        }
        export { setBoardLabels, declutterBoardLabels, TEX, loadPBRTextures, shaftMeshes, spotMeshes, spotSelId,
            xsecMeshes, strataMeshes, qanatMeshes, GALLERY_SECTIONS, applyTerrainOpacity, applyXrayMode,
            applyCutaway, updateCutawayPlane, clipHidesHit, applyXsecCutaway, updateXsecCutawayPlane,
            pointOnRouteAtX, rebuildXsecStrataCut, qanatFade, boardCollars, LAYER_FADE_MS, layerFades, fadeApply,
            fadeRestore, disposeTree, rebuildFaded, updateQanatFade, applyEffectiveSubsurfaceOpacity,
            applyUndergroundOpacity, applyXrayOpacity };
