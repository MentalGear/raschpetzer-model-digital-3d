        import { params, REDUCE_MOTION, frameDt, easeTo } from './params.js';
        import { SSOT } from './data.js';
        import { worldPerPxAt } from './selection.js';
        import { shaftMeshes } from './fades.js';
        import { geodata, geoToScene, getTerrainHeight, metersToYDepth } from './geodata.js';
        import { modelGroup, camera, renderer, controls } from './init.js';
        import { villaAnchor } from './model.js';
        import { tourLook, tourOpening } from './context.js';
        import { siteFar, metersPerUnitH } from './poi.js';
        import { attract } from './attract.js';
        // --- The Roman villa as a hypothetical reconstruction (data/site.json villa.reconstruction) ---
        // Built in METRES (the caller scales it): ground at y = 0, long axis along X, front (+Z)
        // downslope. Two looks of the same buildings: from afar a ghost (see-through, outlined: nothing
        // of it is excavated); at the villa a detailed one (solid, plaster / tile / stone, doors and
        // windows). updateVillaLook() cross-fades them as the camera arrives at / leaves the villa.
        // A dashed ribbon draped on the ground from scene point a to b (dashes, gaps and width in metres):
        // the assumed water line's real-width dashes (a 1-px dashed line vanished over the aerial photo).
        // extendM lengthens each dash at both ends (an outline under the dashes).
        function dashedGroundRibbon(a, b, { widthM, dashM, gapM, extendM = 0, liftM = 1, stepM = 2 }) {
            const mH = metersPerUnitH(), yU = metersToYDepth(1), dx = b.x - a.x, dz = b.z - a.z, Lu = Math.hypot(dx, dz) || 1, L = Lu * mH;
            const tx = dx / Lu, tz = dz / Lu, nx = -tz, nz = tx, half = widthM / 2 / mH, pos = [], idx = [];
            for (let s0 = 0; s0 < L; s0 += dashM + gapM) {
                const a0 = Math.max(0, s0 - extendM), a1 = Math.min(L, s0 + dashM + extendM), n = Math.max(1, Math.ceil((a1 - a0) / stepM)), base = pos.length / 3;
                for (let i = 0; i <= n; i++) {
                    const u = (a0 + (a1 - a0) * i / n) / mH, cx = a.x + tx * u, cz = a.z + tz * u;
                    for (const sd of [-1, 1]) { const x = cx + nx * half * sd, z = cz + nz * half * sd; pos.push(x, Math.max(getTerrainHeight(x, z), getTerrainHeight(cx, cz)) + liftM * yU, z); }
                    if (i) { const q = base + 2 * (i - 1); idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
                }
            }
            const g = new THREE.BufferGeometry();
            g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
            return g;
        }
        // --- Shaft-top covers: what you see on the plateau today ---------------------------------
        // Every shaft with a present-day surface case (data/shafts.json surfaceCase: the excavated ones)
        // gets its real head: a concrete ring ~1.45 m across standing ~0.35 m out of the ground, closed by a
        // dark green metal lid. True size (vertical exaggeration respected), so they only read up close:
        // they fade in by the view's metres per pixel at the nearest cover, and the schematic x-ray stub
        // caps of those shafts give way to them. Normal look only (the board look has its flat collars).
        const shaftCovers = { k: 0, last: 0, list: [], stubMat: null, mats: null };
        function addShaftCover(x, z) {
            const mH = metersPerUnitH(), yU = metersToYDepth(1), R = 0.72 / mH, r = 0.6 / mH;
            if (!shaftCovers.mats) shaftCovers.mats = [
                new THREE.MeshLambertMaterial({ color: 0xa29d92, transparent: true, opacity: 0 }),   // concrete ring
                new THREE.MeshLambertMaterial({ color: 0x3f5240, transparent: true, opacity: 0 }),   // painted steel lid
            ];
            const hs = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => getTerrainHeight(x + a * R, z + b * R));
            const lo = Math.min(...hs), hi = Math.max(...hs), top = hi + 0.35 * yU, bot = lo - 0.4 * yU;
            const g = new THREE.Group();
            const ring = new THREE.Mesh(new THREE.CylinderGeometry(R, R * 1.04, top - bot, 24), shaftCovers.mats[0]);
            ring.position.set(x, (top + bot) / 2, z);
            const lid = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.06 * yU, 24), shaftCovers.mats[1]);
            lid.position.set(x, top + 0.03 * yU, z);
            g.add(ring, lid); g.renderOrder = 3; g.visible = shaftCovers.k > 0.01;
            g.traverse(o => { o.raycast = () => {}; o.renderOrder = 3; });
            g.userData.shaftCover = true; g.userData.at = new THREE.Vector3(x, top, z);
            modelGroup.add(g); shaftCovers.list.push(g);
        }
        function updateShaftCovers(now) {
            const C = shaftCovers;
            const dt = frameDt(C, now);
            let goal = 0;
            if (C.list.length && camera && renderer) {
                const mH = metersPerUnitH();
                let mpp = Infinity;
                for (const g of C.list) { const d = worldPerPxAt(g.userData.at) * mH; if (d > 0 && d < mpp) mpp = d; }
                goal = Math.max(0, Math.min(1, (0.5 - mpp) / 0.2));   // full at ≤ 0.3 m/px (the lid ≥ ~5 px), gone at ≥ 0.5 m/px
                goal = goal * goal * (3 - 2 * goal);
            }
            C.k = REDUCE_MOTION || !C.last ? goal : easeTo(C.k, goal, 5, dt);
            if (Math.abs(goal - C.k) < 0.005) C.k = goal;
            const k = C.k, vis = k > 0.01;
            C.list.forEach(g => { g.visible = vis; });
            if (C.mats) C.mats.forEach(m => { m.opacity = k; const tr = k < 0.999; if (m.transparent !== tr && m.userData._fadeTr == null) { m.transparent = tr; m.needsUpdate = true; } });
            if (C.stubMat) {   // the x-ray stub caps of the covered shafts give way
                const m = C.stubMat;
                if (m.userData._stubOp == null) m.userData._stubOp = m.opacity;
                m.opacity = m.userData._stubOp * (1 - k); m.visible = k < 0.99;
            }
        }
        // --- Shaft markers: where the shafts are, at the site ----------------------------------------
        // At tour-stop distances the real covers are a few px and the x-ray stubs are small, so each shaft
        // head gets a marker that reads over the aerial photo: a slim pin rising from the head with a dot on
        // top, and a ring on the ground around it, each with a dark rim for contrast. Screen-sized (built in
        // px, scaled by the world size of a px at the head), the ring never smaller than ~1.3 m so it rings
        // the real cover up close. Coloured like the shaft (documented orange / inferred muted). Depth-tested:
        // they are things on the surface, so a hill or a building in front hides them like it hides the
        // ground (the x-ray stubs already show the shafts through everything). Shown when the view is at the
        // site (by metres per px at the nearest head, as the covers), gone in the far view, at the villa, in
        // the panel's board look and while the tour's cut shows the section drawing.
        const shaftMarkers = { k: 0, last: 0, list: [], mats: {} };
        const SM_PX = { pin: 40, pinR: 1.3, rim: 1.2, head: 4.6, ringIn: 7.5, ringOut: 10.5, fill: 7.5, ringM: 1.3 };
        let _smGeo = null;
        // A rebuild starts the markers afresh (the old build's are disposed with the model).
        function resetShaftMarkers() { shaftMarkers.list = []; shaftMarkers.mats = {}; _smGeo = null; }
        function shaftMarkerGeo() {
            if (_smGeo) return _smGeo;
            const P = SM_PX, flat = g => g.rotateX(-Math.PI / 2);
            _smGeo = {
                pin: new THREE.CylinderGeometry(P.pinR, P.pinR, P.pin, 8, 1, true).translate(0, P.pin / 2, 0),
                pinRim: new THREE.CylinderGeometry(P.pinR + P.rim, P.pinR + P.rim, P.pin, 8, 1, true).translate(0, P.pin / 2, 0),
                head: new THREE.SphereGeometry(P.head, 16, 10).translate(0, P.pin, 0),
                headRim: new THREE.SphereGeometry(P.head + P.rim, 16, 10).translate(0, P.pin, 0),
                ring: flat(new THREE.RingGeometry(P.ringIn, P.ringOut, 40)),
                ringRim: flat(new THREE.RingGeometry(P.ringIn - P.rim, P.ringOut + P.rim, 40)),
                fill: flat(new THREE.CircleGeometry(P.fill, 40)),
                hit: new THREE.CylinderGeometry(P.ringOut, P.ringOut, P.pin + P.head, 8).translate(0, (P.pin + P.head) / 2, 0),
            };
            return _smGeo;
        }
        function shaftMarkerMat(key, color, op) {
            const M = shaftMarkers.mats, k = key + color;
            if (!M[k]) {
                M[k] = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthTest: true, depthWrite: false,
                    side: THREE.DoubleSide, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
                M[k].userData._smOp = op;
            }
            return M[k];
        }
        function addShaftMarker(x, z, groundY, color, ud) {
            const G = shaftMarkerGeo(), dark = 0x1b1208;
            const g = new THREE.Group(), stand = new THREE.Group(), ring = new THREE.Group();
            const mesh = (geo, mat, ro) => { const m = new THREE.Mesh(geo, mat); m.renderOrder = ro; m.raycast = () => {}; return m; };
            stand.add(mesh(G.pinRim, shaftMarkerMat('rim', dark, 0.45), 14), mesh(G.headRim, shaftMarkerMat('rim', dark, 0.45), 14),
                mesh(G.pin, shaftMarkerMat('pin', color, 0.95), 15), mesh(G.head, shaftMarkerMat('pin', color, 0.95), 15));
            ring.add(mesh(G.fill, shaftMarkerMat('fill', color, 0.22), 13), mesh(G.ringRim, shaftMarkerMat('rim', dark, 0.45), 14),
                mesh(G.ring, shaftMarkerMat('pin', color, 0.95), 15));
            // Click-through to the shaft: an invisible hit volume around pin and ring, live only while shown;
            // the hit point becomes the shaft head, so the selection ring lands on the ground, not on the pin.
            const hit = new THREE.Mesh(G.hit, shaftMarkerMat('hit', 0, 0)); hit.visible = false; hit.userData = ud;
            const head = new THREE.Vector3(x, groundY, z);
            hit.raycast = function (rc, out) {
                if (!g.visible || shaftMarkers.k < 0.3) return;
                const n = out.length; THREE.Mesh.prototype.raycast.call(this, rc, out);
                for (let i = n; i < out.length; i++) { out[i].point.copy(head); out[i].distance = rc.ray.origin.distanceTo(head); }
            };
            stand.add(hit); shaftMeshes.push(hit);
            g.add(stand, ring); g.position.copy(head); g.visible = false;
            g.userData = { shaftMarker: true, stand, ring, head, yU: metersToYDepth(1) };
            modelGroup.add(g); shaftMarkers.list.push(g);
            return g;
        }
        function shaftMarkersWanted() {
            if (!params.showShaftMarkers || !shaftMarkers.list.length) return false;
            if (!tourLook() && (params.qanatDetailed || params.geologyDetailed)) return false;   // the board look: the section drawing shows them
            if (attract.on) { const sh = attract.shots[attract.idx]; if (!sh || sh.villa || sh.overview || tourOpening()) return false; }
            return true;
        }
        function updateShaftMarkers(now) {
            const S = shaftMarkers;
            const dt = frameDt(S, now);
            let goal = 0;
            if (camera && renderer && shaftMarkersWanted()) {
                const mH = metersPerUnitH();
                let mpp = Infinity;
                for (const g of S.list) { const d = worldPerPxAt(g.userData.head) * mH; if (d > 0 && d < mpp) mpp = d; }
                goal = Math.max(0, Math.min(1, (1.2 - mpp) / 0.4));   // full at ≤ 0.8 m/px (at the site), gone at ≥ 1.2 m/px (the far view)
                goal = goal * goal * (3 - 2 * goal);
                goal *= (1 - siteFar) * (1 - villaLook.k);   // never with the whole-site marker, nor at the villa
                if (attract.on) goal *= 1 - Math.min(1, (attract.lastReveal || 0) * 2);   // the tour's cut shows the section drawing
            }
            S.k = REDUCE_MOTION || !S.k && !goal ? goal : easeTo(S.k, goal, 5, dt);
            if (Math.abs(goal - S.k) < 0.005) S.k = goal;
            layoutShaftMarkers();
        }
        // Size and place the markers (and lift the shaft names) for this view at the current fade S.k. Also
        // run right after a model build, so the new pieces match the old ones (a rebuild's cross-fade then
        // leaves them be instead of fading them out and back in).
        function layoutShaftMarkers() {
            const S = shaftMarkers, k = S.k, vis = k > 0.01 && !!camera && !!renderer;
            Object.values(S.mats).forEach(m => { m.opacity = m.userData._smOp * k; });
            if (!vis) { S.list.forEach(g => { g.visible = false; if (g.userData.lbl) g.userData.lbl.position.y = g.userData.lblY; }); return; }
            const mH = metersPerUnitH();
            for (const g of S.list) {
                const u = g.userData, w = worldPerPxAt(u.head);
                if (!(w > 0)) { g.visible = false; continue; }
                g.visible = true;
                u.stand.scale.setScalar(w);
                // the ring: never smaller than ~1.3 m across its middle (it rings the real cover up close),
                // laid flat just above the highest ground under it, so the terrain does not cut through it
                const rs = Math.max(w, SM_PX.ringM / mH / ((SM_PX.ringIn + SM_PX.ringOut) / 2)), R = SM_PX.ringOut * rs, h = u.head;
                if (u.rs == null || Math.abs(rs / u.rs - 1) > 0.05) {
                    u.rs = rs; let top = h.y;
                    for (let a = 0; a < 8; a++) top = Math.max(top, getTerrainHeight(h.x + R * Math.cos(a * Math.PI / 4), h.z + R * Math.sin(a * Math.PI / 4)));
                    u.ringTop = top - h.y;
                }
                u.ring.scale.setScalar(rs);
                u.ring.position.y = u.ringTop + Math.max(0.15 * u.yU, 1.5 * w);
                if (u.lbl) {   // the shaft's name label: its foot above the pin's dot
                    const clear = h.y + (SM_PX.pin + SM_PX.head + 3) * w + u.lbl.scale.y * 0.4;
                    u.lbl.position.y = u.lblY + Math.max(0, clear - u.lblY) * k;
                }
            }
        }
        // Where an assumed water line to the villa would start: the qanat's outflow (data/poi.json "spring").
        function villaWaterFrom() {
            const sp = ((SSOT.poi && SSOT.poi.pois) || []).find(p => p.id === 'spring');
            return sp && sp.geo && geodata.ready ? geoToScene(sp.geo.lat, sp.geo.lon) : null;
        }
        const VILLA_COL = { wall: 0xe6dccb, roof: 0xb5502f, stone: 0xa89f91, wood: 0x8a6a45, edge: 0x5a4328, find: 0x7a2e1a };
        // Small canvas textures, drawn once (seeded, so they are the same every load); tiled per 6 m.
        let _villaTex = null;
        function villaTextures() {
            if (_villaTex) return _villaTex;
            let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
            const tex = (w, h, draw) => {
                const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
                const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
            };
            _villaTex = {
                [VILLA_COL.wall]: tex(256, 256, (g, w, h) => {   // lime plaster, a darker splash zone at the foot
                    g.fillStyle = '#e9dcc3'; g.fillRect(0, 0, w, h);
                    for (let i = 0; i < 2600; i++) { const v = 200 + rnd() * 40 | 0; g.fillStyle = `rgba(${v},${v - 12},${v - 30},0.25)`; g.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 3, 2 + rnd() * 3); }
                    g.fillStyle = 'rgba(120,90,60,0.18)'; g.fillRect(0, h - 26, w, 26); }),
                [VILLA_COL.roof]: tex(256, 256, (g, w, h) => {   // tegulae and imbrices
                    g.fillStyle = '#b4532f'; g.fillRect(0, 0, w, h);
                    for (let x = 0; x < w; x += 16) { g.fillStyle = 'rgba(70,25,10,0.45)'; g.fillRect(x, 0, 3, h); g.fillStyle = 'rgba(255,190,150,0.25)'; g.fillRect(x + 4, 0, 3, h); }
                    for (let y = 0; y < h; y += 32) { g.fillStyle = 'rgba(60,20,8,0.35)'; g.fillRect(0, y, w, 2); }
                    for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(${120 + rnd() * 80 | 0},${50 + rnd() * 30 | 0},30,0.25)`; g.fillRect(rnd() * w, rnd() * h, 6, 10); } }),
                [VILLA_COL.stone]: tex(256, 128, (g, w, h) => {   // dressed stone courses
                    g.fillStyle = '#a99f8f'; g.fillRect(0, 0, w, h);
                    for (let y = 0; y < h; y += 32) for (let x = (y / 32 % 2) * 24 - 24; x < w; x += 48) { const v = 150 + rnd() * 40 | 0; g.fillStyle = `rgb(${v},${v - 6},${v - 18})`; g.fillRect(x + 2, y + 2, 44, 28); } }),
                gravel: tex(256, 256, (g, w, h) => {
                    g.fillStyle = '#c9bb9c'; g.fillRect(0, 0, w, h);
                    for (let i = 0; i < 3000; i++) { const v = 150 + rnd() * 80 | 0; g.fillStyle = `rgb(${v},${v - 8},${v - 25})`; g.fillRect(rnd() * w, rnd() * h, 2, 2); } }),
            };
            Object.values(_villaTex).forEach(t => { t.userData.shared = true; });
            return _villaTex;
        }
        function villaKit(g, opacity, detail) {
            const mats = {}, T = detail ? villaTextures() : null;
            const mat = c => mats[c] || (mats[c] = detail
                ? new THREE.MeshLambertMaterial({ color: T[c] ? 0xd9d4cc : c, map: T[c] || null, side: THREE.DoubleSide })
                : new THREE.MeshLambertMaterial({ color: c, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide }));
            const edgeMat = detail ? null : new THREE.LineBasicMaterial({ color: VILLA_COL.edge, transparent: true, opacity: Math.min(1, opacity + 0.3) });
            const add = (geo, c, x, y, z) => {
                const m = new THREE.Mesh(geo, mat(c)); m.position.set(x, y, z); g.add(m);
                if (edgeMat) { const e = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 25), edgeMat); e.position.copy(m.position); g.add(e); }
                return m;
            };
            const boxGeo = (w, h, d) => {   // UVs in units of 6 m, so the textures tile at a real size
                const geo = new THREE.BoxGeometry(w, h, d), uv = geo.attributes.uv, n = geo.attributes.normal;
                for (let i = 0; i < uv.count; i++) {
                    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), [a, b] = ax > 0.5 ? [d, h] : ay > 0.5 ? [w, d] : [w, h];
                    uv.setXY(i, uv.getX(i) * a / 6, uv.getY(i) * b / 6);
                }
                return geo;
            };
            const box = (w, h, d, x, z, c, y0) => add(boxGeo(w, h, d), c, x, (y0 || 0) + h / 2, z);
            const tri = p => {
                const geo = new THREE.BufferGeometry(), u = [];
                geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
                for (let i = 0; i < p.length; i += 3) u.push(p[i] / 4 + p[i + 2] / 4, p[i + 1] / 2 + p[i + 2] / 6);
                geo.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
                geo.computeVertexNormals(); return geo;
            };
            const hip = (w, d, rise, over = 0.6) => {   // hipped roof
                w += 2 * over; d += 2 * over;
                const hw = w / 2, hd = d / 2, r = Math.min(hw, hd), rl = hw - r, rd = hd - r;
                const A = [-hw, 0, -hd], B = [hw, 0, -hd], C = [hw, 0, hd], D = [-hw, 0, hd];
                const R1 = [-rl, rise, -rd], R2 = [rl, rise, -rd], R3 = [rl, rise, rd], R4 = [-rl, rise, rd];
                const p = []; [[A, B, R2], [A, R2, R1], [B, C, R3], [B, R3, R2], [C, D, R4], [C, R4, R3], [D, A, R1], [D, R1, R4]].forEach(t => t.forEach(v => p.push(...v)));
                return tri(p);
            };
            const gable = (w, d, rise, over = 0.5) => {   // gabled roof, ridge along X
                w += 2 * over; d += 2 * over; const hw = w / 2, hd = d / 2;
                return tri([-hw, 0, -hd, hw, 0, -hd, hw, rise, 0, -hw, 0, -hd, hw, rise, 0, -hw, rise, 0,
                    hw, 0, hd, -hw, 0, hd, -hw, rise, 0, hw, 0, hd, -hw, rise, 0, hw, rise, 0,
                    -hw, 0, hd, -hw, 0, -hd, -hw, rise, 0, hw, 0, -hd, hw, 0, hd, hw, rise, 0]);
            };
            // doors / windows (detailed look only): dark insets just in front of a facade
            const dark = detail ? new THREE.MeshLambertMaterial({ color: 0x2b2420, side: THREE.DoubleSide }) : null;
            const hole = (w, h, x, y, z, ry) => { if (!dark) return; const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), dark); m.position.set(x, y, z); m.rotation.y = ry || 0; g.add(m); };
            return { add, box, hip, gable, mat, hole };
        }
        // The main house: a portico villa with corner towers (Faber's conjectural plan, after Echternach /
        // Nennig). plinth: metres of stone base under it (the ground slopes); no bath wing (none found).
        function buildVillaHouse(L, D, plinth, detail) {
            const g = new THREE.Group(), K = villaKit(g, 0.5, detail), C = VILLA_COL, H = 6, y0 = plinth;
            K.box(L + 1, plinth, D + 9, 0, 3.5, C.stone);                                 // terrace under house and portico
            K.box(L, H, D, 0, 0, C.wall, y0); K.add(K.hip(L, D, 3.4, 0.7), C.roof, 0, y0 + H, 0);
            const RW = 8, RP = 5, RH = 7.5;                                               // corner towers
            [-1, 1].forEach(sg => {
                const x = sg * (L / 2 - RW / 2), z = D / 2 + RP / 2 - 0.5;
                K.box(RW, RH, RP + 1, x, z, C.wall, y0); K.add(K.hip(RW, RP + 1, 3.0, 0.6), C.roof, x, y0 + RH, z);
            });
            const x0 = -(L / 2 - RW), x1 = L / 2 - RW, pz = D / 2 + RP - 0.8, n = 12;   // portico: columns + lean-to roof
            for (let i = 0; i <= n; i++) K.add(new THREE.CylinderGeometry(0.28, 0.32, 4.6, detail ? 10 : 8), C.stone, x0 + (x1 - x0) * i / n, y0 + 2.3, pz);
            K.box(x1 - x0, 0.4, 3.8, 0, D / 2 + 1.6, C.wood, y0 + 4.6);
            const lean = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0 + 0.8, 0.25, 4.4), K.mat(C.roof));
            lean.position.set(0, y0 + 5.6, D / 2 + 1.6); lean.rotation.x = Math.atan2(1.0, 4.4); g.add(lean);
            const stair = K.box(6, plinth, 2.5, 0, D / 2 + 9.2, C.stone);                // steps down to the court
            stair.scale.y = 0.6; stair.position.y = plinth * 0.3;
            for (let i = -3; i <= 3; i++) K.hole(1.6, 2.6, i * 4.4, y0 + 1.3, D / 2 + 0.03);                 // doors behind the portico
            for (let i = -5; i <= 5; i++) K.hole(0.9, 1.1, i * 4.0, y0 + 4.4, -D / 2 - 0.03, Math.PI);       // high windows at the back
            [-1, 1].forEach(sg => { const x = sg * (L / 2 - 4); [4.8, 2.2].forEach(y => K.hole(1.0, 1.3, x, y0 + y, D / 2 + RP + 0.53)); });   // tower fronts
            return g;
        }
        // The cross-fade between the two looks: k = 0 ghost, 1 detailed. "At the villa": the camera looks
        // at the house from close by (the tour's villa stop, a saved tour's spot there, or flying there
        // yourself), or the villa's panel is open.
        // `p` is the villa's presence (0..1): in the title tour the villa and its assumed water line are only
        // there around the villa stop (they fade in as the tour arrives and out as it leaves); elsewhere 1.
        const villaLook = { k: 0, p: 1, last: 0, ghost: [], detail: [], extra: [] };
        function villaPresenceWanted() {
            if (!attract.on || !villaAnchor) return true;
            const shot = attract.shots && attract.shots[attract.idx];
            if (shot && shot.villa && !attract.manual) return true;
            // a saved tour's spot (or looking around by hand) close to the villa
            const t = attract.manual ? controls.target : (attract.pose ? attract.pose.target : controls.target);
            return Math.hypot(t.x - villaAnchor.pos.x, t.z - villaAnchor.pos.z) * metersPerUnitH() < 260;
        }
        function villaLookWanted() {
            if (!villaAnchor || !villaLook.detail.length) return false;
            const pane = document.getElementById('inspector-pane'), body = document.getElementById('info-body');
            if (!attract.on && pane && pane.classList.contains('has-selection') && body && body.firstElementChild && body.firstElementChild.classList.contains('villa-panel')) return true;
            const mH = metersPerUnitH(), a = villaAnchor.pos, t = controls.target;
            const near = Math.hypot(t.x - a.x, t.z - a.z) * mH < 90 + villaAnchor.lengthM / 2;
            return near && camera.position.distanceTo(a) * mH < 900;
        }
        function updateVillaLook(now) {
            if (!villaLook.detail.length) return;
            const dt = frameDt(villaLook, now);
            const target = villaLookWanted() ? 1 : 0;
            if (villaLook.k !== target) {
                villaLook.k = REDUCE_MOTION ? target : easeTo(villaLook.k, target, 3.5, dt);
                if (Math.abs(target - villaLook.k) < 0.01) villaLook.k = target;
            }
            const pt = villaPresenceWanted() ? 1 : 0;
            if (villaLook.p !== pt) {
                villaLook.p = REDUCE_MOTION || attract.loading ? pt : easeTo(villaLook.p, pt, 1.3, dt);
                if (Math.abs(pt - villaLook.p) < 0.01) villaLook.p = pt;
            }
            const k = villaLook.k, P = villaLook.p, apply = (objs, v, solid) => objs.forEach(o => {
                o.visible = v > 0.001;
                if (!o.visible) return;
                o.traverse(c => {
                    if (!c.material) return;
                    const m = c.material;
                    if (m.userData._baseOp == null) m.userData._baseOp = m.opacity;
                    m.opacity = m.userData._baseOp * v;
                    // the detailed look is opaque once it is fully in (unless a map-layer fade owns the flag right now)
                    const tr = !(solid || o.userData.villaSolid) || v < 0.999;
                    if (m.userData._fadeTr == null && m.transparent !== tr) { m.transparent = tr; m.needsUpdate = true; }
                });
            });
            apply(villaLook.ghost, (1 - k) * P, false);
            apply(villaLook.detail, k * P, true);
            apply(villaLook.extra, P, false);
        }
        export { dashedGroundRibbon, shaftCovers, addShaftCover, updateShaftCovers, shaftMarkers, resetShaftMarkers,
            addShaftMarker, updateShaftMarkers, layoutShaftMarkers, villaWaterFrom, VILLA_COL, villaTextures,
            buildVillaHouse, villaLook, updateVillaLook };
