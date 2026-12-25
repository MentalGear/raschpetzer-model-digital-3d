        import { params } from './params.js';
        import { COL, STRATA, AUX_SHAFTS } from './data.js';
        import { strataMeshes } from './fades.js';
        import { geodata, pillarDefs, getTerrainHeight, metersToYDepth, SHAFT_RADIUS_M } from './geodata.js';
        import { sceneRadius, GEO, COVER_M, strataColumnYs, BOARD_BANDS, boardBands, boardMat, geologyDetailedNow } from './theme-board.js';
        import { modelGroup } from './init.js';
        import { xsecClipMats } from './model.js';
        import { createTextSprite } from './labels.js';
        let lastGwPts = null;   // the groundwater line's path, for the animated flow
        // Geological cross-section on the camera-facing cut plane: real strata bands
        // (weathered rock / Luxembourg sandstone / marl+limestone / keuper) plus the
        // groundwater band that flows East toward the mother shaft. Semi-transparent so
        // the shafts & gallery still read in front of it.
        function addGeology(halfW, halfD) {
            if (!params.showGeology) return;
            const zF = halfD - 0.03;
            const N = geologyDetailedNow() ? 480 : 96;   // the board's scalloped cap needs finer columns
            const base = params.baseY;
            const geoMode = geodata.ready;
            // GeoData: the strata at REAL elevation, all from data/geology.json (strataColumnYs):
            // weathered cover, the Luxembourg sandstone down to its sourced base (geology.li2Base,
            // ~20-25 m below the plateau, well above the gallery), the marly sandstone / marl /
            // limestone beds the gallery runs in, then the Keuper. The water line is the drained
            // table at the gallery floor. Non-geo: keep the schematic scene-unit bands.
            const wThk = 0.45, marlThk = 2.6, koThk = 0.30;   // schematic fallback (scene units)
            const gwYschem = x => 2.7 - x * 0.02;

            // One geometry PER BAND (not one vertex-coloured sheet) so each stratum is its own
            // pickable object — clicking a band opens its inspector info (name/thickness/source
            // from data/geology.json), the same way shafts/springs/xsec hotspots already do.
            const BD = geologyDetailedNow();
            const bandPos = { weath: [], sandDry: [], sand: [], marl: [], ko: [], km: [], hill: [] };
            const secEdge = [];   // board profile: [x, top edge, bottom edge] of the drawn section, for its ink outline
            const gwPts = [];
            const depthPos = [];   // full-height (surface→base) opaque depth-only backdrop, see below
            const push = (band, x1, x2, t1, b1, t2, b2) => {
                if (t1 - b1 < 0.01 && t2 - b2 < 0.01) return;
                bandPos[band].push(x1, t1, zF, x1, b1, zF, x2, t2, zF,  x2, t2, zF, x1, b1, zF, x2, b2, zF);
            };
            const xs = [];
            for (let i = 0; i <= N; i++) xs.push(-halfW + i / N * params.width);
            for (let i = 0; i < N; i++) {
                const xa = xs[i], xb = xs[i + 1];
                // Sample the surface AT the front cut plane (zF), not the centreline,
                // so the strata top matches the front terrain silhouette (no overflow).
                const sA = getTerrainHeight(xa, zF), sB = getTerrainHeight(xb, zF);
                let wA, wB, gA, gB, lA, lB, mA, mB, kA, kB;
                if (geoMode) {
                    const A = strataColumnYs(xa, sA, base), B = strataColumnYs(xb, sB, base);
                    ({ w: wA, g: gA, wl: lA, m: mA, k: kA } = A); ({ w: wB, g: gB, wl: lB, m: mB, k: kB } = B);
                } else {
                    wA = sA - wThk; wB = sB - wThk;
                    gA = Math.min(gwYschem(xa), wA - 0.05); gB = Math.min(gwYschem(xb), wB - 0.05);
                    lA = gA; lB = gB;
                    mA = Math.max(gA - marlThk, base + 0.6); mB = Math.max(gB - marlThk, base + 0.6);
                    kA = Math.max(mA - koThk, base + 0.3); kB = Math.max(mB - koThk, base + 0.3);
                }
                if (BD) {   // the board's bands: the sandstone split into dry / water-bearing (down to the water line)
                    const A = boardBands([sA, wA, lA, mA, kA, base], xa), B = boardBands([sB, wB, lB, mB, kB, base], xb);
                    A.forEach((a, j) => { if (!BOARD_BANDS[a[2]].skip) push(a[2], xa, xb, a[0], a[1], B[j][0], B[j][1]); });
                    if (A[0][2] === 'hill') { secEdge.push([xa, A[0][1], A[3][1]]); if (i === N - 1) secEdge.push([xb, B[0][1], B[3][1]]); }
                } else {
                push('weath', xa, xb, sA, wA, sB, wB);   // weathered
                push('sand', xa, xb, wA, gA, wB, gB);    // sandstone
                push('marl', xa, xb, gA, mA, gB, mB);    // marl & limestone
                push('ko', xa, xb, mA, kA, mB, kB);      // red mudstone
                push('km', xa, xb, kA, base, kB, base);  // dolomitic marl
                }
                depthPos.push(xa, sA, zF, xa, base, zF, xb, sB, zF,  xb, sB, zF, xa, base, zF, xb, base, zF);
                gwPts.push(new THREE.Vector3(xa, lA, zF));   // the water line: the drained table, not the sandstone base
                if (i === N - 1) gwPts.push(new THREE.Vector3(xb, lB, zF));
            }
            // band key -> data/geology.json `code`, so a click can look up its SSOT record.
            const BAND_CODE = { weath: 'cover', sandDry: 'li2', sand: 'li2', marl: 'li1', ko: 'ko', km: 'km3', hill: 'cover' };
            Object.entries(bandPos).forEach(([band, posArr]) => {
                if (!posArr.length) return;
                const g = new THREE.BufferGeometry();
                g.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
                // Back-face cull the strata sheet, like the terrain side walls: the cross-section
                // lives on the front cut plane (zF, +Z normal) and is meant to be read from the
                // south/front. FrontSide drops its rear face so it no longer bleeds through the
                // terrain when the camera orbits round to the north/back.
                const mesh = new THREE.Mesh(g, BD
                    ? boardMat({ color: BOARD_BANDS[band].c, side: THREE.FrontSide }, BOARD_BANDS[band].pat)
                    : new THREE.MeshBasicMaterial({ color: STRATA[BAND_CODE[band]], transparent: true, opacity: 0.5, side: THREE.FrontSide, depthWrite: false }));
                mesh.renderOrder = 2;
                mesh.userData = { kind: 'strata', code: BAND_CODE[band], vecMode: 'silhouette', vecLayer: 'strata' };
                modelGroup.add(mesh);
                xsecClipMats.push(mesh.material);   // qanat cross-section cutaway also slices this sheet
                strataMeshes.push(mesh);
            });

            // Board look: the panel outlines its section — a thin dark line along its top edge and its
            // bottom edge, wherever the section is drawn (a strip in the face plane, world-unit width).
            if (BD && secEdge.length > 1) {
                const lw = sceneRadius(SHAFT_RADIUS_M) * 2.1 * 0.12, ep = [];
                const strip = (k) => {
                    for (let i = 0; i < secEdge.length - 1; i++) {
                        const a = secEdge[i], b = secEdge[i + 1];
                        if (a[1] - a[2] < 0.01 || b[1] - b[2] < 0.01) continue;
                        const ya = a[k], yb = b[k], o = k === 1 ? -lw : lw;   // inside the section
                        ep.push(a[0], ya, zF, a[0], ya + o, zF, b[0], yb, zF,  b[0], yb, zF, a[0], ya + o, zF, b[0], yb + o, zF);
                    }
                };
                strip(1); strip(2);
                const eg = new THREE.BufferGeometry();
                eg.setAttribute('position', new THREE.Float32BufferAttribute(ep, 3));
                const em = new THREE.Mesh(eg, new THREE.MeshBasicMaterial({ color: 0x262626, side: THREE.DoubleSide, depthWrite: false, transparent: true }));
                em.position.z = 0.005; em.renderOrder = 3; em.raycast = () => {};
                modelGroup.add(em); xsecClipMats.push(em.material);
            }
            // Opaque depth-only backdrop, spanning the full surface→base height at the front
            // cut face. The strata bands above are deliberately depthWrite:false (so shafts and
            // gallery read in front of them) — but that also means nothing stops a background
            // contour line or wall-edge line, further up the slope behind this cut face, from
            // depth-testing as if nothing were in front of it and rendering right on top of the
            // exposed strata. This invisible twin (colorWrite:false, opaque so it draws — and
            // writes depth — in the normal pass, before contour lines' transparent pass) blocks
            // that sightline while staying invisible itself. Set fractionally behind the visible
            // strata bands (zF - 0.01) so it never wins a depth-test against them.
            if (depthPos.length) {
                const dGeo = new THREE.BufferGeometry();
                dGeo.setAttribute('position', new THREE.Float32BufferAttribute(depthPos, 3));
                const dMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: true, side: THREE.FrontSide });
                const dMesh = new THREE.Mesh(dGeo, dMat);
                dMesh.position.z = -0.01;
                dMesh.renderOrder = 1;   // before the transparent strata/contour passes
                modelGroup.add(dMesh);
                xsecClipMats.push(dMat);   // qanat cross-section cutaway must remove this backdrop too
            }

            // Bright groundwater line at the drained table (the gallery floor). (The static eastward
            // groundwater flow-direction arrows were removed at the user's request.)
            // Nudged +0.03 toward the camera (not into gwPts itself, which anchors the flow
            // animation/drawdown/perched-table calcs below) so it depth-tests normally against
            // the coplanar strata sheet instead of z-fighting — depthTest:false previously made
            // it show through the terrain from any angle instead of correctly occluding.
            const gwLinePts = gwPts.map(p => new THREE.Vector3(p.x, p.y, p.z + 0.03));
            if (!BD) modelGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(gwLinePts),
                new THREE.LineBasicMaterial({ color: COL.groundwater })));
            lastGwPts = gwPts;   // path for animated groundwater flow

            // Bedding-dip overlay (optional, "Bedding dip" toggle). The beds actually dip ~2% SE
            // (fig 5-03) — but the section draws contacts near-level (the floor follows a local
            // marly-sandstone/marl contact, fig.5-24). When on, parallel bedding lines are tilted W-high→E-low,
            // EXAGGERATED for visibility, with an explicit "schematic · exaggerated" label so the
            // dip is legible without implying a surveyed section.
            if (params.showDip && gwPts.length > 1) {
                const step = metersToYDepth(3.5), dip = metersToYDepth(16), dz = zF + 0.04, W = params.width;
                // Drawn as thin TUBES, not THREE.Line — WebGL ignores CSS-style linewidth on
                // hairline Line segments, so at 1px they read as barely-there hairlines; a
                // tube gives real, controllable thickness (same fix as the forest-path lines).
                const mat = new THREE.MeshBasicMaterial({ color: 0x3f3222, transparent: true, opacity: 0.9 });
                for (let k = 1; k <= 6; k++) {
                    const pts = gwPts.map(p => {
                        const frac = (p.x + halfW) / W;
                        return new THREE.Vector3(p.x, p.y - k * step - dip * (frac - 0.5), dz);
                    });
                    const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), Math.max(8, pts.length * 3), 0.09, 5, false);
                    const mm = new THREE.Mesh(g, mat);
                    mm.renderOrder = 3; modelGroup.add(mm);
                }
                const midp = gwPts[Math.floor(gwPts.length / 2)];
                const s = createTextSprite('bedding dip ≈2% SE\n(schematic · exaggerated)', '#6f6450', 15);
                s.scale.set(9, 2.1, 1); s.position.set(midp.x, midp.y - 2.4, midp.z + 0.1);
                modelGroup.add(s);
            }

            // --- Detailed strata overlay (optional, dev) ---------------------------------
            // Lays extra geological detail OVER the simplified bands for comparison: bedding
            // lines through the marl & limestone banks, the mounded groundwater recharge domes
            // between shafts, and unit labels. The facts (layer order, the sandstone base
            // geology.li2Base, the water perched on marl beds at the gallery) come from the SSOT geology;
            // this is our own linework, NOT a copy of the brochure figure.
            if (params.strataDetailed && geoMode) {
                const dz = zF + 0.05;                                   // just in front of the band sheet
                const col = x => strataColumnYs(x, getTerrainHeight(x, zF), base);
                const iY = x => col(x).g;                               // base of the Luxembourg sandstone (scene Y)
                const wlY = x => col(x).wl;                             // the drained water table (gallery floor)
                const marlBotY = x => col(x).m;
                // 1) Bedding lines across the marl & limestone band ("Kalkbänke"), dipping with it
                const beddingMat = new THREE.LineBasicMaterial({ color: 0x63728d, transparent: true, opacity: 0.5 });
                for (const f of [0.18, 0.36, 0.54, 0.72, 0.9]) {
                    const pts = [];
                    for (let i = 0; i <= N; i++) { const x = xs[i]; pts.push(new THREE.Vector3(x, iY(x) - (iY(x) - marlBotY(x)) * f, dz)); }
                    const ln = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), beddingMat);
                    ln.renderOrder = 3; modelGroup.add(ln);
                }
                // 2) Mounded groundwater table: dashed recharge domes between adjacent main shafts
                const mainXs = [...new Set(pillarDefs.filter(p => !AUX_SHAFTS[p.id]).map(p => p.x))].sort((a, b) => a - b);
                const domeMat = new THREE.LineDashedMaterial({ color: COL.groundwater, dashSize: 1.2, gapSize: 0.8, transparent: true, opacity: 0.9 });
                const moundH = metersToYDepth(4);                       // illustrative recharge-dome height
                for (let k = 0; k < mainXs.length - 1; k++) {
                    const x1 = mainXs[k], x2 = mainXs[k + 1]; if (x2 - x1 < 0.3) continue;
                    const y1 = wlY(x1), y2 = wlY(x2), pts = [], M = 16;
                    for (let j = 0; j <= M; j++) { const t = j / M, x = x1 + (x2 - x1) * t; pts.push(new THREE.Vector3(x, y1 + (y2 - y1) * t + Math.sin(Math.PI * t) * moundH, dz)); }
                    const arc = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), domeMat);
                    arc.computeLineDistances(); arc.renderOrder = 4; modelGroup.add(arc);
                }
                // 3) Unit labels on the section (west side, over the bands)
                const lx = -halfW * 0.6, sTop = getTerrainHeight(lx, zF), cover = metersToYDepth(COVER_M);
                const label = (txt, y, col) => { const s = createTextSprite(txt, col, 16); s.scale.set(8, 1.0, 1); s.position.set(lx, y, dz); s.renderOrder = 6; modelGroup.add(s); };
                label('weathered rock', sTop - cover * 0.4, '#6f5f47');
                label('Luxembourg sandstone', (sTop - cover + iY(lx)) / 2, '#3f6fb0');
                label('marly sandstone, marl & limestone beds', (iY(lx) + marlBotY(lx)) / 2, '#2f5c56');
            }

            // --- Perched pre-construction water table + drawdown (optional) ---------------
            // The bright line above is the DRAINED (post-qanat) table ≈ gallery floor. Before
            // the qanat, the table mounded higher in the sandstone between the natural
            // drainage boundaries (fig 4-2 / 5-3); the qanat lowered it — that vertical gap is
            // the DRAWDOWN. The mound magnitude here is illustrative (not surveyed), so it's
            // labelled as such. Only meaningful with the strata shown (this runs inside addGeology).
            // Auto-shows itself for any pre-construction year on the timeline (there's no qanat
            // yet to have drawn the table down) regardless of the manual checkbox, which stays
            // available as a manual override for years after that.
            if ((params.showPerched || params.year < 131) && geoMode && gwPts.length >= 2) {
                const MOUND_MAX_M = GEO.section.perchedMoundMaxM;   // illustrative peak mounding (data/geology.json)
                const perchedPts = [];
                for (let k = 0; k < gwPts.length; k++) {
                    const gp = gwPts[k];
                    const t = k / (gwPts.length - 1);        // 0..1 across the section
                    const hump = Math.sin(Math.PI * t);      // 0 at the drainage edges, 1 mid
                    const ceil = getTerrainHeight(gp.x, zF) - metersToYDepth(COVER_M) - 0.02;
                    const yTop = Math.min(gp.y + metersToYDepth(MOUND_MAX_M * hump), ceil);
                    perchedPts.push(new THREE.Vector3(gp.x, Math.max(yTop, gp.y), zF));
                }
                // Drawdown band: translucent fill between perched (top) and drained (bottom).
                const fillPos = [];
                for (let k = 0; k < gwPts.length - 1; k++) {
                    const a = gwPts[k], b = gwPts[k + 1], pa = perchedPts[k], pb = perchedPts[k + 1];
                    fillPos.push(a.x, pa.y, zF,  a.x, a.y, zF,  b.x, pb.y, zF,
                                 b.x, pb.y, zF,  a.x, a.y, zF,  b.x, b.y, zF);
                }
                const fg = new THREE.BufferGeometry();
                fg.setAttribute('position', new THREE.Float32BufferAttribute(fillPos, 3));
                const fm = new THREE.Mesh(fg, new THREE.MeshBasicMaterial({
                    color: COL.groundwater, transparent: true, opacity: 0.20,
                    side: THREE.DoubleSide, depthWrite: false }));
                fm.renderOrder = 3; modelGroup.add(fm);
                // Perched table line (dashed, above the drained line). Nudged +0.03 toward the
                // camera (not into perchedPts itself, which anchors the drawdown fill/labels
                // above) so it depth-tests normally instead of showing through the terrain.
                const perchedLinePts = perchedPts.map(p => new THREE.Vector3(p.x, p.y, p.z + 0.03));
                const pl = new THREE.Line(new THREE.BufferGeometry().setFromPoints(perchedLinePts),
                    new THREE.LineDashedMaterial({ color: COL.groundwater,
                        dashSize: 1.6, gapSize: 1.0 }));
                pl.computeLineDistances(); pl.renderOrder = 4; modelGroup.add(pl);
                // Labels: the perched table + a drawdown callout.
                const mid = perchedPts[Math.floor(perchedPts.length / 2)];
                const lab = createTextSprite('pre-construction water table (perched, illustrative)', '#0a6ebd', 17);
                lab.scale.set(12, 1.1, 1); lab.position.set(mid.x, mid.y + 0.9, zF); modelGroup.add(lab);
                const di = Math.floor(gwPts.length * 0.32);
                const dd = createTextSprite('↕ drawdown (lowered by the qanat)', '#0a6ebd', 15);
                dd.scale.set(8, 0.95, 1);
                dd.position.set(gwPts[di].x, (gwPts[di].y + perchedPts[di].y) / 2, zF);
                modelGroup.add(dd);
            }
        }
        export { lastGwPts, addGeology };
