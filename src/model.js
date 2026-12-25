        import { params } from './params.js';
        import { QANAT, SSOT, COL, COL_SHAFT_INFERRED, COL_QANAT_INFERRED, shaftById, shaftTimeState, REAL_DEPTH,
            REAL_FLOOR, AUX_SHAFTS } from './data.js';
        import { urlCam } from './selection.js';
        import { setBoardLabels, TEX, shaftMeshes, spotMeshes, xsecMeshes, strataMeshes, qanatMeshes,
            GALLERY_SECTIONS, applyXrayMode, applyCutaway, applyXsecCutaway, pointOnRouteAtX, boardCollars,
            disposeTree, applyEffectiveSubsurfaceOpacity } from './fades.js';
        import { geodata, geodataInset, sampleGeoInsetMasl, geodataContext, baseTextures, GEO_BBOX, geoView,
            pillarDefs, geoToScene, recomputeGeoView, geoVMul, getTerrainHeight, metersPerYUnit, surfaceMeters,
            galleryFloorMeters, floorMaslAtLon, metersToYDepth, SHAFT_RADIUS_M, GALLERY_RADIUS_M } from './geodata.js';
        import { prefersDark, sceneRadius, BOARD, boardMat, geologyDetailedNow, qanatDetailedNow, maslToY, sceneXToLon } from './theme-board.js';
        import { modelGroup, camera, controls } from './init.js';
        import { addContextApron, edgeFadeShader, tourLook, updateBuildings, updateDensityReadout, metersPerXUnit,
            addScaleBarAndCompass, updateCompass, updateExagReadout, flowArrow } from './context.js';
        import { addGeology } from './geology.js';
        import { addPois, metersPerUnitH, addPaths, addOverlays } from './poi.js';
        import { titleCase, createTextSprite } from './labels.js';
        import { DEFAULT_CAM, updateZoomClamp } from './camera.js';
        import { dashedGroundRibbon, shaftCovers, addShaftCover, resetShaftMarkers, addShaftMarker,
            layoutShaftMarkers, villaWaterFrom, VILLA_COL, villaTextures, buildVillaHouse, villaLook } from './site-details.js';
        import { renderAnnotationMarkers, rebuildProfilePanel, rebuildFlow } from './tools.js';
        import { surfaceOnly, blueprintOnly, BLUEPRINT, attract, tourCut } from './attract.js';
        // Rebuild the model once, at the start of the next frame, however many times this is asked
        // for before then (a slider drag fires several `input` events per frame).
        let _rebuildWanted = false;
        // What the last build made, read by the fades, the cutaways, the tours and the exports.
        let terrainFillMatRef = null;   // last-built fill surface material, for the vector export's terrain fill colour
        let lastTerrainSeg = { x: 0, z: 0 };   // last terrain tessellation (dev density readout)
        let subsurfaceGroup;                   // all man-made underground structures (x-ray unit)
        let terrainFadeMats = [];   // fill + contour-line materials driven by the opacity slider
        let xsecClipMats = [];      // terrain/strata materials the qanat cross-section cutaway also slices (besides subsurfaceGroup)
        let lastBasePts = [];       // current build's main-gallery route polyline (qanat cross-section cutaway hole placement)
        let xsecRouteZ = 0;          // route's characteristic Z (qanat cutaway's fixed lengthwise cut position)
        let xsecHollowMinX = 0, xsecHollowMaxX = 0;   // X-range where the hollow reconstructed bore actually exists this build
        let waterMats = [];         // water materials whose normal scrolls in animate()
        let initialViewSet = false; // snap camera to the computed 0°-horizon default on first build
        let maxShaftLenUnits = 5; // updated each rebuild (procedural calibration)
        let villaAnchor = null;   // where the villa's house stands (scene), for the tour's villa stop
        let lastQanatPts = null;  // the gallery's path for the animated flow (in service only)
        let modelBuildCount = 0;   // builds so far (read by the tests through window.__app)
        function requestRebuild() { _rebuildWanted = true; }
        function flushRebuild() {
            if (!_rebuildWanted) return;
            _rebuildWanted = false;
            buildParametricModel();
            updateZoomClamp();   // the block may have changed size
        }
        function buildParametricModel() {
            _rebuildWanted = false;
            modelBuildCount++;
            // Free the previous model's GPU resources before discarding it — three.js does NOT
            // release VBOs/programs on GC. Geometries, materials and the labels' own textures go
            // (disposeTree); shared textures (TEX.*, base/overlay drapes, the POI and villa caches)
            // are only referenced via material.map and survive for reuse.
            disposeTree(modelGroup);
            while (modelGroup.children.length) modelGroup.remove(modelGroup.children[0]);
            spotMeshes.length = 0;   // rebuilt fresh each model build (springs/boreholes/resurgence)
            surfaceOnly.length = 0; blueprintOnly.length = 0;   // title-tour split-view passes (renderAttractFrame)
            { tourCut.mats.forEach(m => { m.__alive = false; }); tourCut.walls = null; }
            xsecMeshes.length = 0;   // gallery cross-section hotspots
            strataMeshes.length = 0;   // geology cross-section strata bands
            qanatMeshes.length = 0;   // gallery/tunnel tube meshes
            waterMats = [];          // PBR water materials (scrolled in animate); rebuilt each build
            // All man-made underground structures (shaft bodies, gallery + aux tunnels, overflow,
            // step markers, gallery flow arrows) go in ONE group so the "Underground x-ray" toggle
            // treats them as a unit — see applyXrayMode(). Surface markers (shaft caps, labels,
            // surveyed spring/villa markers) stay in modelGroup.
            subsurfaceGroup = new THREE.Group();
            modelGroup.add(subsurfaceGroup);
            recomputeGeoView();   // refresh geoView + QSCALE + scaled pillarDefs

            // Terrain tessellation, tied to the native LiDAR density the CURRENT window covers.
            // The fill surface, the contour marching grid and the side walls all use ONE
            // resolution so they approximate the same height field identically (a mismatch is
            // what caused the earlier "cut" contour lines). Default is a flat 200×120 grid,
            // scaled by the dev "Terrain density" knob; raise it there if finer detail is wanted.
            const segX = Math.round(200 * params.terrainDensity);
            const segZ = Math.round(120 * params.terrainDensity);
            lastTerrainSeg = { x: segX, z: segZ };   // for the dev density readout
            const halfW = params.width / 2;
            const halfD = params.depth / 2;
            const ctx = { segX, segZ, halfW, halfD, isGeo: geodata.ready };   // shared by the builders below
            const { isGeo } = ctx;

            buildTerrainSurface(ctx);   // the fill surface (and its map drape)
            buildContourLines(ctx);     // contour lines and their height labels
            buildSkirtWalls(ctx);       // the block's side walls
            const route = buildQanat(ctx);   // shafts, gallery and its extras; the first camera view
            const boardLook = buildRegionLabels(ctx);   // place names
            buildContextApron(ctx);     // buildings and the context terrain around the window
            buildHiresInset(ctx);       // the denser LiDAR patch over the site
            buildVilla(ctx, route, boardLook);   // the inferred villa

            // (Surveyed springs / boreholes and the schematic "Haedchen source" marker were
            // removed from the visualization — the WFS spring positions were not reliable enough
            // to show as fact, and the boreholes carried no usable data. See docs/BACKLOG.md.)
            addPaths(halfW, halfD);   // forest/hiking paths (OSM), draped on the terrain
            addPois(halfW, halfD);    // floating visitor points of interest (data/poi.json)

            // --- Geological cross-section (strata + groundwater) ---
            addGeology(halfW, halfD);
            addOverlays(halfW, halfD);   // draped thematic overlays (aquifer / contours / spot / break)

            // --- 3D scale bar (accurate metres) + north arrow ---
            addScaleBarAndCompass(halfW, halfD, isGeo);

            // X-ray overlays: every depthTest-off object (shafts, tunnel, flow, water,
            // overflow, groundwater, markers) must render in the TRANSPARENT pass, above
            // the (transparent) terrain fill, so the qanat + everything underground always
            // shows through the terrain at any opacity. depthTest-off + renderOrder ≥ 4
            // (fill=0, strata=2) guarantees it.
            modelGroup.traverse(o => {
                const m = o.material;
                if (m && m.depthTest === false) {
                    m.transparent = true;
                    if (o.renderOrder === 0) o.renderOrder = 4;
                }
            });

            applyXrayMode();             // set subsurface depthTest/renderOrder for the current x-ray mode
            applyCutaway();              // (re)attach the look-inside clip plane if enabled
            applyXsecCutaway();          // (re)attach the qanat cross-section cutaway plane if enabled
            applyEffectiveSubsurfaceOpacity();   // subsurface opacity multiplier (whichever of the two sliders is live)
            updateCompass();
            updateExagReadout();
            renderAnnotationMarkers();   // keep note markers on the (possibly new) surface
            rebuildFlow();               // rebuild animated-flow particles for the new paths
            rebuildProfilePanel();       // refresh the profile chart if it's open
            updateDensityReadout();      // refresh the dev density readout (segX/segZ just recomputed)
        }

        // The model's builders, called by buildParametricModel in this order. Each adds its meshes to
        // modelGroup (or subsurfaceGroup) and its bookkeeping lists, as the one long function did.
        // ctx: { segX, segZ (terrain tessellation), halfW, halfD (half the block's size), isGeo }.

        // The fill surface.
        function buildTerrainSurface({ segX, segZ, halfD }) {
            // --- Fill surface mesh (plain light cream; pushed back so contour lines sit on top) ---
            const surfGeo = new THREE.PlaneGeometry(params.width, params.depth, segX, segZ);
            surfGeo.rotateX(-Math.PI / 2);
            const pos = surfGeo.attributes.position;
            for (let i = 0; i < pos.count; i++) {
                pos.setY(i, getTerrainHeight(pos.getX(i), pos.getZ(i)));
            }
            surfGeo.computeVertexNormals();
            terrainFadeMats = [];   // rebuilt fresh each model build
            xsecClipMats = [];      // terrain/strata materials the qanat cross-section cutaway also slices
            // Unlit flat beige: the scene lights (ambient+sun+fill ≈ >1.0) were over-
            // brightening a lit surface toward white at full opacity, so it looked like a
            // different colour once transparency revealed the true tone. MeshBasicMaterial
            // renders the exact base colour at every opacity — one consistent beige.
            // In dark mode (and only for the untextured contour/plain base — a satellite/
            // LiDAR photographic drape below overrides this colour outright and stays as-is)
            // the ground itself switches to a dark slate tone instead of light beige.
            const fillMat = new THREE.MeshBasicMaterial({
                color: prefersDark() ? 0x33363f : 0xf0e8d6,        // dark slate (dark mode) / lighter beige (contour-map base)
                polygonOffset: true, polygonOffsetFactor: 1.0, polygonOffsetUnits: 1.0,
                side: params.terrainCullBack ? THREE.FrontSide : THREE.DoubleSide,   // dev: cull back face
                transparent: true, opacity: params.terrainOpacity,
                depthWrite: true          // always occludes the subsurface (see applyTerrainOpacity)
            });
            fillMat.userData.baseOpacity = 1.0;
            fillMat.userData.isFill = true;   // the one depth-writing terrain surface
            terrainFillMatRef = fillMat;   // vector export reads this for the terrain fill colour
            terrainFadeMats.push(fillMat);
            xsecClipMats.push(fillMat);   // qanat cross-section cutaway also slices the terrain surface
            // Raster base layer (satellite ortho / LiDAR relief): drape the baked texture on
            // the fill surface. Per-vertex UV = lon/lat fraction within the FULL GEO_BBOX, so
            // the current geoView sub-window (Surrounding-area slider) and West↔East flip both
            // map correctly to the image.
            const drape = baseTextures[params.baseLayer];
            if (drape && drape.ready) {
                const uv = surfGeo.attributes.uv;
                const bboxLon = GEO_BBOX.east - GEO_BBOX.west, bboxLat = GEO_BBOX.north - GEO_BBOX.south;
                for (let i = 0; i < pos.count; i++) {
                    const lon = sceneXToLon(pos.getX(i));                 // handles flipWE + geoView
                    const vloc = (pos.getZ(i) + halfD) / params.depth;    // 0 (north) .. 1 (south)
                    const lat = geoView.north - vloc * (geoView.north - geoView.south);
                    uv.setXY(i, (lon - GEO_BBOX.west) / bboxLon, (lat - GEO_BBOX.south) / bboxLat);
                }
                uv.needsUpdate = true;
                fillMat.map = drape.tex;
                fillMat.color.set(0xffffff);   // show the raster's true colour, unmodulated
                fillMat.needsUpdate = true;
            }
            const surfMesh = new THREE.Mesh(surfGeo, fillMat);
            surfMesh.userData.tourClip = true;   // title-tour terrain cut (updateTourCut)
            if (attract.on) {
                // The window's north edge coincides with the context's: give the window terrain the
                // same dissolving edge as the apron (otherwise it ends in a hard line there).
                fillMat.onBeforeCompile = sh => edgeFadeShader(sh, true);
                fillMat.extensions = { derivatives: true };
                fillMat.customProgramCacheKey = () => 'edgefade';
                fillMat.needsUpdate = true;
                // Title tour: the real (aerial) ground is the SURFACE pass; its "blueprint" twin —
                // a dark, abstract sheet that the contour lines and the x-ray qanat read against —
                // is the BENEATH pass of the split view.
                surfaceOnly.push(surfMesh);
                const bp = new THREE.Mesh(surfGeo, new THREE.MeshBasicMaterial({ color: BLUEPRINT.ground,
                    polygonOffset: true, polygonOffsetFactor: 1.0, polygonOffsetUnits: 1.0 }));
                bp.raycast = () => {}; bp.userData.tourClip = true;
                modelGroup.add(bp); blueprintOnly.push(bp);
            }
            surfMesh.userData.isMapLayer = true;   // vector export's raster-map capture isolates this
            modelGroup.add(surfMesh);
            // Cull-back-face is a VISUAL choice (hide the coloured/textured underside), not a
            // depth one: with fillMat.side = FrontSide, viewing from below makes the fill mesh
            // draw nothing there, so nothing occludes the contour lines / labels anchored to the
            // same surface — they then read as "showing through" the terrain. Fix: an invisible,
            // always-solid depth-only twin (DoubleSide, colorWrite:false) that keeps writing depth
            // from underneath regardless of which face is visible, so terrain-anchored decorations
            // are still properly hidden from below. Bypasses the opacity slider on purpose — this
            // occluder represents the terrain's geometric shape, not its see-through opacity fade.
            if (params.terrainCullBack) {
                // Must match fillMat's polygonOffset exactly: both meshes share surfGeo, so
                // without the same offset this occluder's un-shifted depth sits closer than
                // fillMat's offset-pushed depth, and fillMat then fails its own depth test
                // against it — the fill (and whatever base-layer texture it's draped with)
                // silently stops rendering everywhere, leaving only the scene background.
                const depthMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: true, side: THREE.DoubleSide,
                    polygonOffset: true, polygonOffsetFactor: 1.0, polygonOffsetUnits: 1.0 });
                const depthMesh = new THREE.Mesh(surfGeo, depthMat);
                depthMesh.userData.tourClip = true;
                depthMesh.renderOrder = surfMesh.renderOrder - 1;   // write depth before the fill draws
                modelGroup.add(depthMesh);
                xsecClipMats.push(depthMat);   // must clip in lockstep with fillMat (same reasoning as above)
            }
        }

        // Contour lines.
        function buildContourLines({ segX, segZ, halfW, halfD, isGeo }) {
            // --- CONTOUR LINES as real geometry (marching squares over the height field) ---
            // This renders the topography the way the reference does: thin brown
            // iso-elevation curves, not a shaded surface.
            // Same grid as the fill surface (segX×segZ) so the contour polylines and the fill
            // facets agree — otherwise mismatched facets occlude the lines ("cut" contours).
            const gx = segX, gz = segZ;
            const xs = [], zs = [], H = [];
            for (let i = 0; i <= gx; i++) xs.push(-halfW + (i / gx) * params.width);
            for (let j = 0; j <= gz; j++) zs.push(-halfD + (j / gz) * params.depth);
            let minH = Infinity, maxH = -Infinity;
            for (let i = 0; i <= gx; i++) {
                H[i] = [];
                for (let j = 0; j <= gz; j++) {
                    const h = getTerrainHeight(xs[i], zs[j]);
                    H[i][j] = h;
                    if (h < minH) minH = h;
                    if (h > maxH) maxH = h;
                }
            }
            const sp = params.contourSpacing;
            const linePos = [], idxPos = [];           // regular vs bold "index" contours
            const mpu = metersPerYUnit();
            const labelTargetX = -halfW * 0.32;        // column where elevation labels stack
            const idxLabel = {};                       // level -> {x,y,z,dist}
            // "Height indication": levels at round heights (every 2 m, index every 10 m) with the
            // height written on the index lines at a few places, instead of the spacing slider's levels.
            const heightsMode = params.contourHeights && isGeo;
            const levels = [];
            if (heightsMode) {
                const lo = geodata.minM + minH * mpu, hi = geodata.minM + maxH * mpu;
                for (let m = Math.ceil(lo / 2) * 2; m <= hi; m += 2) levels.push({ c: maslToY(m), index: m % 10 === 0, m });
            } else for (let L = Math.ceil(minH / sp); L <= Math.floor(maxH / sp); L++) levels.push({ c: L * sp, index: L % 5 === 0, L });
            const hLabelXs = [-0.62, -0.2, 0.22, 0.62].map(f => f * halfW);   // columns for the height numbers
            const hLabels = {};                                                // m -> [{x,z,dir,dist}] per column
            for (const lev of levels) {
                const c = lev.c, L = heightsMode ? lev.m : lev.L;
                const ey = c + 0.02; // tiny lift to beat z-fighting with the fill mesh
                const isIndex = lev.index;
                const out = isIndex ? idxPos : linePos;
                for (let i = 0; i < gx; i++) {
                    for (let j = 0; j < gz; j++) {
                        const hA = H[i][j],     ax = xs[i],   az = zs[j];
                        const hB = H[i+1][j],   bx = xs[i+1], bz = zs[j];
                        const hC = H[i+1][j+1], cx = xs[i+1], cz = zs[j+1];
                        const hD = H[i][j+1],   dx = xs[i],   dz = zs[j+1];
                        const cr = [];
                        if ((hA - c) * (hB - c) < 0) { const t=(c-hA)/(hB-hA); cr.push(ax+(bx-ax)*t, az+(bz-az)*t); }
                        if ((hB - c) * (hC - c) < 0) { const t=(c-hB)/(hC-hB); cr.push(bx+(cx-bx)*t, bz+(cz-bz)*t); }
                        if ((hC - c) * (hD - c) < 0) { const t=(c-hC)/(hD-hC); cr.push(cx+(dx-cx)*t, cz+(dz-cz)*t); }
                        if ((hD - c) * (hA - c) < 0) { const t=(c-hD)/(hA-hD); cr.push(dx+(ax-dx)*t, dz+(az-dz)*t); }
                        if (cr.length === 4) {
                            out.push(cr[0], ey, cr[1],  cr[2], ey, cr[3]);
                        } else if (cr.length === 8) {
                            out.push(cr[0], ey, cr[1],  cr[2], ey, cr[3]);
                            out.push(cr[4], ey, cr[5],  cr[6], ey, cr[7]);
                        }
                        if (heightsMode && isIndex && cr.length >= 4) {
                            const arr = hLabels[L] || (hLabels[L] = hLabelXs.map(() => null));
                            hLabelXs.forEach((tx, k) => {
                                const d = Math.abs(cr[0] - tx) + Math.abs(cr[1] - (xsecRouteZ || 0)) * 0.15;
                                if (!arr[k] || d < arr[k].dist) arr[k] = { x: (cr[0] + cr[2]) / 2, z: (cr[1] + cr[3]) / 2, dir: Math.atan2(cr[3] - cr[1], cr[2] - cr[0]), dist: d };
                            });
                        }
                        // pick the index-contour point nearest the label column
                        if (isIndex && isGeo && cr.length >= 2) {
                            const dist = Math.abs(cr[0] - labelTargetX);
                            if (!idxLabel[L] || dist < idxLabel[L].dist)
                                idxLabel[L] = { x: cr[0], y: ey, z: cr[1], dist };
                        }
                    }
                }
            }
            // Contour lines: an independent overlay (params.showContourLines), like Forest
            // paths/aquifer — works over any base layer, not tied to picking a specific one.
            const tOp = params.terrainOpacity;
            if (params.showContourLines) {
            const regGeo = new THREE.BufferGeometry();
            regGeo.setAttribute('position', new THREE.Float32BufferAttribute(linePos, 3));
            // Board look: lighter contours (toward #d9a066) at 60 % opacity, so the section reads first
            const boardC = heightsMode && !attract.on && geologyDetailedNow(), cOp = boardC ? 0.6 : 1.0;
            const regMat = new THREE.LineBasicMaterial({ color: attract.on ? BLUEPRINT.contour : boardC ? 0xe6c597 : heightsMode ? 0xd3ab7c : COL.contour, transparent: true, opacity: tOp * cOp });
            const regLS = new THREE.LineSegments(regGeo, regMat);
            regLS.userData.vecMode = 'line'; regLS.userData.vecLayer = 'contour'; regLS.userData.vecChain = true;
            modelGroup.add(regLS);
            const idxGeo = new THREE.BufferGeometry();
            idxGeo.setAttribute('position', new THREE.Float32BufferAttribute(idxPos, 3));
            const idxMat = new THREE.LineBasicMaterial({ color: attract.on ? BLUEPRINT.contourIndex : boardC ? 0xd9a066 : heightsMode ? 0xa8713e : COL.contourIndex, transparent: true, opacity: tOp * cOp });
            const idxLS = new THREE.LineSegments(idxGeo, idxMat);
            idxLS.userData.vecMode = 'line'; idxLS.userData.vecLayer = 'contour'; idxLS.userData.vecChain = true;
            modelGroup.add(idxLS);
            if (attract.on) blueprintOnly.push(regLS, idxLS);
            regMat.userData.baseOpacity = cOp;
            idxMat.userData.baseOpacity = cOp;
            terrainFadeMats.push(regMat, idxMat);
            xsecClipMats.push(regMat, idxMat);   // qanat cross-section cutaway must clip these too, or they float over the exposed strata

            // Height numbers on the index lines (height indication): floating labels just above the line
            if (heightsMode && params.labelContours && !attract.on) {
                Object.keys(hLabels).forEach(m => hLabels[m].forEach(p => {
                    if (!p || p.dist > halfW * 0.25) return;
                    // floating (never draped), cut tight and drawn at high resolution so it stays crisp
                    const t = createTextSprite(m + ' m', boardC ? '#9a6430' : COL.contourIndex, 20, null, { crisp: true, weight: 500, halo: 3 });
                    t.scale.set(0.45 * t.__aspect, 0.45, 1);
                    t.position.set(p.x, getTerrainHeight(p.x, p.z) + 0.4, p.z);
                    t.material.opacity = params.terrainOpacity; t.material.userData.baseOpacity = 1.0;
                    terrainFadeMats.push(t.material); xsecClipMats.push(t.material);
                    modelGroup.add(t);
                }));
            }
            // Elevation labels on index contours (real metres, GeoData only; not in the title tour)
            if (isGeo && !attract.on && params.labelContours && !heightsMode) {
                Object.keys(idxLabel).forEach(L => {
                    const p = idxLabel[L];
                    const metres = Math.round(geodata.minM + p.y * mpu);
                    const s = createTextSprite(metres + ' m', COL.contourIndex, 20);
                    s.scale.set(3.4, 0.85, 1);
                    s.position.set(p.x, p.y + 0.18, p.z);
                    // Contour elevation labels are part of the contour layer → fade with it.
                    s.material.userData.baseOpacity = 1.0;
                    s.material.opacity = params.terrainOpacity;
                    terrainFadeMats.push(s.material);
                    xsecClipMats.push(s.material);   // qanat cross-section cutaway must clip these labels too
                    modelGroup.add(s);
                });
            }
            }   // end base-layer 'contours' gate
        }

        // The block skirt.
        function buildSkirtWalls({ segX, segZ, halfW, halfD }) {
            // --- Thin block skirt. Camera-facing front wall is semi-transparent
            //         so the subsurface horizon shows through (per the brief). ---
            // Walls fade with the terrain-opacity slider too (baseOpacity × slider); the
            // strata cross-section is intentionally excluded so it stays readable.
            // The block sides stay ≥50% transparent (baseOpacity ≤ 0.5) at all times so the
            // subsurface (shafts/gallery) always shows through them; they never write depth.
            const tOpW = params.terrainOpacity;
            const SIDE_MAX = 0.5;
            // FrontSide (back-face culling): only the OUTWARD face of each wall draws, so the
            // far side walls are culled instead of bleeding through the near ones when the block
            // is semi-transparent. Winding is oriented outward per wall (see `flip`). depthWrite
            // stays off so the subsurface (depthTest:false) still reads through the near wall.
            // Realistic mode: clad the cut faces in the sandstone PBR set (the "stone walls
            // with bump texture") — kept translucent so the subsurface still reads through.
            const wallPBR = params.pbr && TEX.wallColor;
            const wallSide = params.sideCullBack ? THREE.FrontSide : THREE.DoubleSide;
            const mkWallMat = op => wallPBR
                ? new THREE.MeshStandardMaterial({ map: TEX.wallColor, normalMap: TEX.wallNormal,
                    roughnessMap: TEX.wallRough, roughness: 1.0, metalness: 0.0, side: wallSide,
                    transparent: true, opacity: op * tOpW, depthWrite: false })
                : new THREE.MeshStandardMaterial({ color: COL.wall, roughness: 0.95, side: wallSide,
                    transparent: true, opacity: op * tOpW, depthWrite: false });
            const sideMat  = mkWallMat(SIDE_MAX);
            const frontMat = mkWallMat(0.18);
            sideMat.userData.baseOpacity = SIDE_MAX;
            frontMat.userData.baseOpacity = 0.18;
            terrainFadeMats.push(sideMat, frontMat);
            xsecClipMats.push(sideMat, frontMat);   // qanat cross-section cutaway also slices the block's skirt walls

            function buildWall(pts, isX, fixed, mat, flip) {
                const geo = new THREE.BufferGeometry();
                const verts = [];
                const uvs = [];        // UVs in scene units (along-wall, height) for PBR tiling
                const edgePts = [];
                const pushV = v => { verts.push(...v); uvs.push(isX ? v[2] : v[0], v[1]); };
                const tri = (a, b, c) => flip ? (pushV(a), pushV(c), pushV(b)) : (pushV(a), pushV(b), pushV(c));
                for (let i = 0; i < pts.length - 1; i++) {
                    const p1 = pts[i], p2 = pts[i + 1];
                    const x1 = isX ? fixed : p1, z1 = isX ? p1 : fixed;
                    const x2 = isX ? fixed : p2, z2 = isX ? p2 : fixed;
                    const y1 = getTerrainHeight(x1, z1);
                    const y2 = getTerrainHeight(x2, z2);
                    tri([x1, y1, z1], [x1, params.baseY, z1], [x2, y2, z2]);
                    tri([x2, y2, z2], [x1, params.baseY, z1], [x2, params.baseY, z2]);
                    edgePts.push(new THREE.Vector3(x1, y1, z1));
                    if (i === pts.length - 2) edgePts.push(new THREE.Vector3(x2, y2, z2));
                }
                geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
                geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
                geo.computeVertexNormals();
                modelGroup.add(new THREE.Mesh(geo, mat));
                // crisp brown silhouette line along the top edge of the wall (fades too)
                const eg = new THREE.BufferGeometry().setFromPoints(edgePts);
                const em = new THREE.LineBasicMaterial({ color: 0x8a4b22,
                    transparent: true, opacity: params.terrainOpacity });
                em.userData.baseOpacity = 1.0;
                terrainFadeMats.push(em);
                xsecClipMats.push(em);   // qanat cross-section cutaway must clip the wall's edge line too, or it floats over the exposed strata
                modelGroup.add(new THREE.Line(eg, em));
            }

            const xSteps = [], zSteps = [];
            for (let i = 0; i <= segX; i++) xSteps.push(-halfW + (i / segX) * params.width);
            for (let i = 0; i <= segZ; i++) zSteps.push(-halfD + (i / segZ) * params.depth);

            if (params.showSides) {
                // `flip` orients each wall's front face outward so back-face culling keeps only
                // the camera-facing side (back/east need the reversed winding; front/west don't).
                buildWall(xSteps, false, -halfD, sideMat,  true);    // back
                buildWall(xSteps, false,  halfD, frontMat, false);   // front (camera-facing)
                buildWall(zSteps, true,  -halfW, sideMat,  false);   // west
                buildWall(zSteps, true,   halfW, sideMat,  true);    // east
            }

            // Base
            // Bottom floor intentionally omitted: the flat base cap read as an unrealistic
            // "floor" at low angles, so the block is left open at the bottom (culled).
        }

        // The qanat: shafts, gallery, extras, and the first camera view. Returns the route
        // { basePts, auxPts, shaftBaseById } (the villa reads it).
        function buildQanat(ctx) {
            // --- Raschpëtzer shafts + qanat tunnel ---
            //  Faithful (georeferenced) layout: the gallery floor follows the SURVEYED
            //  elevations (near-level ~355 m, gentle West-down slope); shaft depth =
            //  ground surface minus gallery floor, so the deepest shafts fall under the
            //  plateau (~36 m). This is now the only layout.
            shaftMeshes.length = 0;
            shaftCovers.list = []; shaftCovers.stubMat = null; boardCollars.length = 0;
            resetShaftMarkers();   // (the old build's are disposed with it)
            const kit = qanatMaterials();
            const route = buildShafts(kit);
            const gallery = buildGallery(kit, route);
            buildGalleryExtras(ctx, kit, route, gallery);
            setInitialModelView(route.basePts);
            return route;
        }

        // The qanat's shared materials and the board look's drawing helpers.
        function qanatMaterials() {
            // Honesty encoding: a shaft whose DEPTH is documented (P5, P3, P1, P-4, P-7A,
            // P-5A) is drawn solid; one whose depth is only inferred from the gallery model
            // is drawn translucent. (Plan POSITIONS are schematic for all — see the caption.)
            // Shafts are an x-ray overlay: depthTest AND depthWrite off so they never test
            // or pollute the depth buffer (the latter caused the intermittent "glitch on
            // top" + faded parts dropping out). High renderOrder keeps them above the
            // terrain/strata/walls in the transparent pass — visible full-length, above and
            // below ground. Inferred shafts differ by opacity only.
            // Documented shafts are SOLID cylinders (bright above-ground cap + fainter
            // below-ground body). Inferred shafts are the SAME-size cylinder but "volume
            // stripped" — a crisp wireframe cage (rim rings + vertical seams) over a faint
            // ghost fill — so they're obviously shafts yet clearly distinct from the solid
            // ones. Their below-ground body is faded relative to the cap (fainter fill +
            // cage), giving inferred shafts the same bright-cap / faint-body gradient.
            // "Underground x-ray" toggle: when ON (default) the subsurface structures render
            // depthTest:false, so they always show ATOP the terrain even at full opacity. When
            // OFF they use depthTest:true and are correctly occluded by the terrain, appearing
            // only as terrain opacity drops (they still occupy their true z). The above-ground
            // shaft CAPS are surface markers and stay x-ray regardless.
            const ugDT = !params.xrayUnderground;   // depthTest value for below-ground structures
            const QD = qanatDetailedNow();          // the info-board look (grey stippled, outlined)
            // Realistic mode: clad the solid shafts in the sandstone PBR set (lit, so the
            // normal/roughness show); otherwise the flat unlit overlay. (The "look inside"
            // cutaway is a clipping plane on the whole subsurface group — see applyCutaway.)
            // col defaults to the vivid documented colour; ghost/cage calls below pass the muted
            // COL_SHAFT_INFERRED instead — same hue, lower saturation, not a different hue.
            // Board look: documented shafts grey with a fine stipple, inferred ones light ("open"), both
            // drawn opaque (still in the transparent pass, so they sort by renderOrder like before).
            const mkShaftMat = (op, dt = false, col = COL.shaft) => QD
                ? boardMat({ color: col === COL.shaft ? BOARD.shaft : col === COL_SHAFT_INFERRED ? BOARD.open : col,
                    depthTest: dt, depthWrite: false, transparent: true, opacity: 1 }, col === COL.shaft ? 3 : 0, 14)
                : params.pbr && TEX.color
                ? new THREE.MeshStandardMaterial({ color: col, map: TEX.color, normalMap: TEX.normal,
                    roughnessMap: TEX.rough, roughness: 1.0, metalness: 0.0,
                    depthTest: dt, depthWrite: false, transparent: op < 0.999, opacity: op })
                : new THREE.MeshBasicMaterial({
                    color: col, depthTest: dt, depthWrite: false, transparent: true, opacity: op });
            const capSolidMat = mkShaftMat(1.0);          // above-ground cap: always x-ray
            if (!QD) shaftCovers.stubMat = capSolidMat;   // gives way to the real covers up close (updateShaftCovers)
            const belowFaintMat = mkShaftMat(0.4, ugDT);  // below-ground body: respects the toggle
            const ghostFillMat = mkShaftMat(0.16, false, COL_SHAFT_INFERRED);        // inferred cap ghost fill (x-ray)
            const ghostFillFaintMat = mkShaftMat(0.08, ugDT, COL_SHAFT_INFERRED);    // inferred below-ground ghost fill
            const mkCageMat = (op, dt = false, col = COL.shaft) => new THREE.LineBasicMaterial({
                color: col, depthTest: dt, depthWrite: false, transparent: true, opacity: op });
            const cageMat = mkCageMat(0.95, false, COL_SHAFT_INFERRED);   // inferred cap cage (crisp, x-ray)
            const cageFaintMat = mkCageMat(0.4, ugDT, COL_SHAFT_INFERRED); // inferred below-ground cage
            // Board look: the shafts and gallery are drawn like the info board's section — flat
            // shapes in the vertical plane of the route (x along, y up, at the route's z), a thin
            // slab so they survive orbiting, with crisp outlines as thin ribbons (world-unit width,
            // so they scale like a drawing and stay visible at any pixel ratio).
            const BS = QD ? (() => {
                const W = sceneRadius(SHAFT_RADIUS_M) * 2.1;   // shaft width
                return { W, HG: W * 0.95, T: W * 0.14, WT: W * 0.28, grey: 0x9a9a9a, LH: 0.34, ink: 0x111111, water: 0x3181e3, waterInf: 0x6ba5e3, D: W * 0.35, fills: {}, lines: {},
                    pickMat: new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false, transparent: true, opacity: 0 }) };
            })() : null;
            // The panel draws the gallery west of P-1 slimmer (boardSediment.westScale): its height there.
            const bsWestOf = id => { const a = shaftById[id], b = shaftById['P-1'];
                return !!(a && b && a.geo && b.geo && a.geo.lon < b.geo.lon - 1e-9); };
            const bsWS = QD ? ((SSOT.gallery.gallery.boardSediment || {}).westScale || 1) : 1;
            const bsFill = (color, pat, dt, op = 1, side = THREE.DoubleSide) => {
                const k = color + '|' + pat + '|' + dt + '|' + op + '|' + side;
                if (!BS.fills[k]) {
                    BS.fills[k] = boardMat({ color, side, depthTest: dt, depthWrite: false, transparent: true, opacity: op }, pat, pat === 3 ? 7 : 14);   // coarser stipple: a visible speckle
                    BS.fills[k].userData.boardInk = true;
                }
                return BS.fills[k];
            };
            // the dark hull behind a round body: its back faces, a line-width larger, show as the silhouette outline
            const bsHullMat = dt => {
                const k = 'hull|' + dt;
                if (!BS.lines[k]) {
                    BS.lines[k] = new THREE.MeshBasicMaterial({ color: BS.ink, side: THREE.BackSide, depthTest: dt, depthWrite: false, transparent: true, opacity: 1 });
                    BS.lines[k].userData.boardInk = true;
                }
                return BS.lines[k];
            };
            const bsLineMat = (color, dt) => {
                const k = color + '|' + dt;
                if (!BS.lines[k]) {
                    BS.lines[k] = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, depthTest: dt, depthWrite: false, transparent: true, opacity: 1 });
                    BS.lines[k].userData.boardInk = true;
                }
                return BS.lines[k];
            };
            // A filled polygon [[x, y], …] as a thin prism about z = zAt(x).
            function bsPrism(poly, zAt, mat) {
                let v2 = poly.map(p => new THREE.Vector2(p[0], p[1]));
                if (THREE.ShapeUtils.isClockWise(v2)) { v2 = v2.reverse(); poly = poly.slice().reverse(); }
                const tris = THREE.ShapeUtils.triangulateShape(v2, []), n = poly.length, pos = [], idx = [];
                [BS.D / 2, -BS.D / 2].forEach(dz => poly.forEach(p => pos.push(p[0], p[1], zAt(p[0]) + dz)));
                tris.forEach(t => idx.push(t[0], t[1], t[2], n + t[0], n + t[2], n + t[1]));
                for (let i = 0; i < n; i++) { const j = (i + 1) % n; idx.push(i, n + i, j, j, n + i, n + j); }
                const g = new THREE.BufferGeometry();
                g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
                return new THREE.Mesh(g, mat);
            }
            // An outline: a polyline [[x, y], …] as a mitred ribbon of width t (optionally dashed),
            // at z = zAt(x) in front of the fill's mid-plane. Not pickable (the fill is).
            function bsLine(pts, zAt, t, mat, closed = false, dash = null) {
                let runs = [pts];
                if (dash) {   // cut into dashes of dash[0], gaps of dash[1] (by arc length)
                    runs = []; let cur = null, s = 0;
                    const P = closed ? pts.concat([pts[0]]) : pts, period = dash[0] + dash[1];
                    for (let i = 0; i < P.length - 1; i++) {
                        const [ax, ay] = P[i], [bx, by] = P[i + 1], L = Math.hypot(bx - ax, by - ay);
                        let u = 0;
                        while (u < L - 1e-9) {
                            const ph = s % period, on = ph < dash[0], room = Math.max(1e-5, (on ? dash[0] : period) - ph);
                            const du = Math.min(room, L - u), p0 = [ax + (bx - ax) * u / L, ay + (by - ay) * u / L],
                                p1 = [ax + (bx - ax) * (u + du) / L, ay + (by - ay) * (u + du) / L];
                            if (on) { if (!cur) { cur = [p0]; runs.push(cur); } cur.push(p1); } else cur = null;
                            u += du; s += du;
                        }
                    }
                    closed = false;
                }
                const pos = [], idx = [];
                runs.forEach(r => {
                    r = r.filter((p, i) => i === 0 || Math.hypot(p[0] - r[i - 1][0], p[1] - r[i - 1][1]) > 1e-6);
                    const n = r.length; if (n < 2) return;
                    const base = pos.length / 3;
                    const nrm = (a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [-dy / l, dx / l]; };
                    for (let i = 0; i < n; i++) {
                        const prev = closed ? r[(i - 1 + n) % n] : r[i - 1], next = closed ? r[(i + 1) % n] : r[i + 1];
                        const n0 = prev ? nrm(prev, r[i]) : null, n1 = next ? nrm(r[i], next) : null;
                        let mx = (n0 ? n0[0] : 0) + (n1 ? n1[0] : 0), my = (n0 ? n0[1] : 0) + (n1 ? n1[1] : 0);
                        const ml = Math.hypot(mx, my) || 1; mx /= ml; my /= ml;
                        const ref = n1 || n0, cosA = Math.max(0.35, mx * ref[0] + my * ref[1]), h = t / 2 / cosA;
                        // open ends are pushed out by t/2 so corners of separate runs close neatly
                        let ex = 0, ey = 0;
                        if (!closed && !next) { ex = n0[1] * t / 2; ey = -n0[0] * t / 2; }
                        else if (!closed && !prev) { ex = -n1[1] * t / 2; ey = n1[0] * t / 2; }
                        const z = zAt(r[i][0]) + BS.D / 2 + 0.002;
                        pos.push(r[i][0] + mx * h + ex, r[i][1] + my * h + ey, z, r[i][0] - mx * h + ex, r[i][1] - my * h + ey, z);
                    }
                    for (let i = 0; i < (closed ? n : n - 1); i++) {
                        const a = base + i * 2, b = base + ((i + 1) % n) * 2;
                        idx.push(a, a + 1, b, b, a + 1, b + 1);
                    }
                });
                const g = new THREE.BufferGeometry();
                g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
                const m = new THREE.Mesh(g, mat); m.raycast = () => {};
                return m;
            }
            return { ugDT, QD, mkShaftMat, capSolidMat, belowFaintMat, ghostFillMat, ghostFillFaintMat, cageMat, cageFaintMat, BS, bsWestOf, bsWS, bsFill, bsHullMat, bsLineMat, bsPrism, bsLine };
        }

        // The shafts (one per pillarDef), their markers and board labels.
        function buildShafts({ ugDT, QD, mkShaftMat, capSolidMat, belowFaintMat, ghostFillMat, ghostFillFaintMat, cageMat, cageFaintMat, BS, bsWestOf, bsWS, bsFill, bsHullMat, bsLineMat, bsPrism, bsLine }) {
            const surf = pillarDefs.map(p => getTerrainHeight(p.x, p.z));
            // Research status (fig 6-4) also colours each SHAFT's own body black/grey —
            // a separate per-shaft fact from the gallery-segment tube colouring above (they
            // don't always agree at the same shaft; see pd-fig-6-4-status). When active this
            // overrides the normal documented/inferred solid-or-cage rendering entirely, since
            // the figure draws every shaft as one uniform solid bar.
            const RS_SHAFTS = params.showResearchStatus && SSOT.gallery && SSOT.gallery.gallery.researchStatus;

            // P-5A & P-7A form a separate, higher "auxiliary" dry channel (from SSOT roles).
            const basePts = [], auxPts = [], shaftBaseById = {}, shaftHeadY = {};
            let localMaxLen = 0;
            const boardLabels = [];   // board look: the labels under the gallery, staggered where they crowd
            pillarDefs.forEach((p, i) => {
                const sy = surf[i];
                let len, floorM = null, depthM = null, documented = false;
                const sM = surfaceMeters(sy);
                const rec = shaftById[p.id];
                // Timeline: skip shafts not yet built at the selected year.
                const st = rec ? shaftTimeState(rec, params.year) : { show: true, solid: true };
                if (!st.show) return;
                if (rec && rec.geo) {
                    // Georeferenced: the gallery floor is the near-level documented profile
                    // (or the surveyed floor); depth = LiDAR surface − floor. This makes the
                    // tunnel near-level by construction and reproduces the documented depths.
                    floorM = (REAL_FLOOR[p.id] != null) ? REAL_FLOOR[p.id] : floorMaslAtLon(rec.geo.lon);
                } else if (REAL_DEPTH[p.id] != null) {
                    floorM = sM - REAL_DEPTH[p.id];        // schematic/procedural fallback
                } else {
                    floorM = galleryFloorMeters(p.x);
                }
                if (floorM > sM - 1) floorM = sM - 1;      // gallery stays below the surface
                const renderedDepth = sM - floorM;
                depthM = (REAL_DEPTH[p.id] != null) ? REAL_DEPTH[p.id] : renderedDepth;
                documented = (REAL_DEPTH[p.id] != null);
                len = metersToYDepth(renderedDepth);
                if (len < 0.05) len = 0.05;
                const ty = sy - len;
                const bp = new THREE.Vector3(p.x, ty, p.z);
                shaftBaseById[p.id] = bp; shaftHeadY[p.id] = sy;
                (AUX_SHAFTS[p.id] ? auxPts : basePts).push(bp);
                if (len > localMaxLen) localMaxLen = len;
                // Every shaft gets a short above-ground stub so its opening is visible
                // over the terrain (inferred shafts included — they were previously hidden
                // as sub-surface translucent pillars that blended into the contours).
                const CAP = 0.35;                             // above-ground stub height (units) — half the previous 0.7
                const ud = { name: p.id, depthUnits: len, topY: sy, x: p.x, z: p.z,
                             floorM: floorM, depthM: depthM, documented: documented,
                             vecMode: 'silhouette', vecLayer: 'shaft' };
                // Surface cap is rendered SOLID for shafts whose present-day head carries a
                // physical cover — a modern metal lid, a windowed viewing cover, or P4's
                // concrete slab (surfaceCase:true in the SSOT: the 10 excavated shafts).
                // Backfilled / unexcavated / postulated shafts have no cover and show as a
                // ghost-fill + wireframe MESH.
                const hasSurfaceCase = !!(rec && rec.surfaceCase);
                const bodySolid = documented && st.solid;      // documented solid pillar vs inferred ghost+cage
                // Research-status shaft colour (fig 6-4): explored=black, unexplored=grey, or
                // the special construction-red body (P-5) — null if the toggle is off or this
                // shaft isn't in the figure.
                let rsColor = null;
                if (RS_SHAFTS) {
                    if (RS_SHAFTS.shaftSpecial && RS_SHAFTS.shaftSpecial[p.id]) rsColor = 0xb3273f;
                    else if (RS_SHAFTS.shaftExplored && p.id in RS_SHAFTS.shaftExplored)
                        rsColor = RS_SHAFTS.shaftExplored[p.id] ? 0x232323 : 0xa3a3a3;
                }
                // Build one shaft segment. Cap: solid iff a real surface case exists, else
                // mesh. Body: solid for documented depths (faded), else the ghost-fill +
                // wireframe-cage MESH, with the below-ground body faded relative to the cap.
                // colorOverride lets a caller force a specific research-status colour for just
                // this segment (the P-1/P4 explored collar at the top of an otherwise-grey body)
                // without touching the shaft's own rsColor.
                const addSeg = (h, cyY, order, colorOverride) => {
                    const shaftR = sceneRadius(SHAFT_RADIUS_M);
                    const cyl = new THREE.CylinderGeometry(shaftR, shaftR, h, 16);
                    const isCap = (order === 'cap');
                    const dest = isCap ? modelGroup : subsurfaceGroup;
                    const rsCol = colorOverride !== undefined ? colorOverride : rsColor;
                    if (rsCol != null) {
                        // The figure draws every shaft as one uniform solid bar — bypass the
                        // documented/inferred ghost-cage distinction entirely while this is on.
                        const m = new THREE.Mesh(cyl, mkShaftMat(isCap ? 1.0 : 0.9, isCap ? false : ugDT, rsCol));
                        m.position.set(p.x, cyY, p.z); m.renderOrder = 12; m.userData = ud;
                        dest.add(m); shaftMeshes.push(m);
                        return;
                    }
                    const solid = isCap ? hasSurfaceCase : bodySolid;
                    // Board look: the shaft as a section rectangle — documented ones grey stippled
                    // with a dark outline and a flared foot into the gallery, inferred ones light
                    // with a grey outline, postulated ones only a dashed outline; a collar on top.
                    if (QD) {
                        const x = p.x, zAt = () => p.z, top = cyY + h / 2, bot = cyY - h / 2, hw = BS.W * (AUX_SHAFTS[p.id] ? 0.45 : 0.62) / 2, T = BS.T;   // the board's shafts are a little narrower than its gallery is tall
                        const dt = isCap ? false : ugDT, postulated = !!(rec && rec.role === 'postulated');
                        const fm = bsFill(solid ? BS.grey : BOARD.open, solid ? 3 : 0, dt, postulated ? 0.55 : 1);
                        const lm = bsLineMat(solid ? BS.ink : 0x5e5e5e, dt), dash = postulated ? [BS.W * 0.7, BS.W * 0.45] : null;
                        const roF = isCap ? 12 : 6, add = (o, ro) => { o.renderOrder = ro; dest.add(o); return o; };
                        let poly, outs;
                        if (isCap) {   // the shaft head: a flat black collar line at ground level, 1.2× the shaft width
                            const cm = add(postulated ? bsPrism([[x - hw * 1.2, bot], [x + hw * 1.2, bot], [x + hw * 1.2, bot + T * 1.6], [x - hw * 1.2, bot + T * 1.6]],
                                zAt, bsFill(BS.ink, 0, false, 0.55)) : new THREE.Mesh(new THREE.CylinderGeometry(hw + T * 0.6, hw + T * 0.6, T * 0.7, 28), bsFill(0x3a3a3a, 0, false, 1)), roF + 3);   // a flat rim, no dark cap
                            if (!postulated) cm.position.set(x, bot + T * 0.35, p.z);   // round, like the shaft
                            cm.userData = ud; shaftMeshes.push(cm);
                            boardCollars.push(cm);   // on the surface (modelGroup), but fades with the qanat (applyEffectiveSubsurfaceOpacity)
                            if ((((SSOT.gallery.gallery.boardShafts || {}).headMark) || {})[p.id] === 'pi') {   // the panel's red Π over the head
                                const W = BS.W, y0 = bot - W * 0.15, y1 = bot + W * 1.0;   // an A-frame headframe straddling the head
                                const pm = new THREE.MeshBasicMaterial({ color: 0xd2232a, side: THREE.DoubleSide, depthTest: false, depthWrite: false, transparent: true });
                                [[[[x - W * 0.47, y1], [x + W * 0.47, y1]], 2], [[[x - W * 0.3, y1], [x - W * 0.58, y0]], 1.4], [[[x + W * 0.3, y1], [x + W * 0.58, y0]], 1.4]].forEach(([l, k]) => {
                                    const m = add(bsLine(l, zAt, T * k, pm), roF + 3); boardCollars.push(m);
                                });
                            }
                            return;
                        }
                        // The info board's fill coding (dark stipple / open, open-topped, flared foot) from the
                        // ILLUSTRATIVE table data/render/gallery.json boardShafts; without it, documented = dark + flared.
                        const BT = SSOT.gallery.gallery.boardShafts;
                        const fk = BT && BT.fill && BT.fill[p.id], dark = fk ? fk !== 'open' : solid;   // 'lined': a dark masonry lining round an open core (P-4)
                        const flare = BT ? ((BT.flare || {})[p.id] || 0) : (solid ? 1 : 0), openTop = BT ? ((BT.openTop || {})[p.id] || 0) : 0;
                        if (!postulated) {   // a round shaft: a turned (lathe) body with a dark silhouette hull behind it
                            const gTop = bot + BS.HG * (AUX_SHAFTS[p.id] ? 0.4 : bsWestOf(p.id) ? bsWS : 1), F = BS.W * 0.85 * flare, fb = bot + T * 0.6, yb = bot + BS.HG * 0.6, fy = bot + T * 0.3;
                            let prof;   // [r, y] from the bottom up
                            if (flare > 0) {
                                prof = [[0, fy], [hw + F, fy]];
                                for (let i = 12; i >= 0; i--) { const th = i / 12 * Math.PI / 2; prof.push([hw + F - F * Math.cos(th), yb - (yb - fb) * Math.sin(th)]); }
                                prof.push([hw, top], [0, top]);
                            } else prof = [[0, gTop], [hw, gTop], [hw, top], [0, top]];
                            const lathe = (pr, mat, ro) => {
                                const m = add(new THREE.Mesh(new THREE.LatheGeometry(pr.map(q => new THREE.Vector2(q[0], q[1])), 28), mat), ro);
                                m.position.set(x, 0, p.z); return m;
                            };
                            const n = prof.length, tH = dark ? T : T * 0.55, hull = prof.map(([r, y], i) => [r > 0 ? r + tH : 0, i === 0 ? y - tH * 0.5 : i === n - 1 ? y + tH * 0.5 : y]);   // open shafts: a finer line
                            lathe(hull, bsHullMat(dt), roF - 0.2).raycast = () => {};
                            const body = lathe(prof, bsFill(dark ? BS.grey : BOARD.open, dark ? 3 : 0, dt, 1, THREE.FrontSide), roF);
                            body.userData = ud; shaftMeshes.push(body);
                            if (fk === 'lined') {   // the open core between the two lining walls
                                const core = lathe(prof.filter(q => q[1] >= gTop - 1e-6).map(([r, y]) => [r > 0 ? hw * 0.38 : 0, y]), bsFill(BOARD.open, 0, dt, 1, THREE.FrontSide), roF + 0.1);
                                core.userData = ud; shaftMeshes.push(core);
                            }
                            if (openTop > 0 && dark) {   // white above, stippled below (as the board draws P-1 and P4)
                                const sy0 = top - openTop * (top - gTop);
                                const up = lathe([[0, sy0], [hw, sy0], [hw, top], [0, top]], bsFill(BOARD.open, 0, dt, 1, THREE.FrontSide), roF + 0.1);
                                up.userData = ud; shaftMeshes.push(up);
                            }
                            return;
                        }
                        // postulated: only a dashed outline, flat in the section plane
                        const gTop = bot + BS.HG;
                        poly = [[x - hw, gTop], [x + hw, gTop], [x + hw, top], [x - hw, top]];
                        outs = [[[x - hw, top], [x - hw, gTop]], [[x + hw, top], [x + hw, gTop]]];
                        const m = add(bsPrism(poly, zAt, fm), roF);
                        m.userData = ud; shaftMeshes.push(m);
                        outs.forEach(o => add(bsLine(o, zAt, T, lm, false, dash), roF + 1));
                        return;
                    }
                    // Caps are surface markers (always modelGroup / on top); below-ground bodies
                    // join the subsurface x-ray group.
                    if (solid) {
                        const m = new THREE.Mesh(cyl, isCap ? capSolidMat : belowFaintMat);
                        m.position.set(p.x, cyY, p.z); m.renderOrder = 12; m.userData = ud;
                        dest.add(m); shaftMeshes.push(m);
                    } else {
                        const g = new THREE.Mesh(cyl, isCap ? ghostFillMat : ghostFillFaintMat);
                        g.position.set(p.x, cyY, p.z); g.renderOrder = 11; g.userData = ud;
                        dest.add(g); shaftMeshes.push(g);   // hover/pick target
                        if (QD) return;   // the outline does the cage's job
                        const cage = new THREE.LineSegments(new THREE.EdgesGeometry(cyl), isCap ? cageMat : cageFaintMat);
                        cage.position.set(p.x, cyY, p.z); cage.renderOrder = 13;
                        dest.add(cage);
                    }
                };
                // Both the above-ground cap (surface marker) and the below-ground body are
                // ALWAYS built now; the "Underground x-ray" toggle only sets whether the body
                // is drawn atop the terrain (x-ray) or occluded by it (see ugDT above).
                // board look: the info board draws some heads lower than the terrain gives (its aux shafts are
                // short stubs) — headDrop = the fraction of the drawn length cut from the top (illustrative table)
                const headDrop = QD ? (((SSOT.gallery.gallery.boardShafts || {}).headDrop || {})[p.id] || 0) : 0;
                const syD = sy - headDrop * len, lenD = len * (1 - headDrop);
                if (headDrop) { ud.topY = syD; ud.depthUnits = lenD; }
                addSeg(CAP, syD + CAP / 2, 'cap');
                // The real shaft head up close: its concrete ring and metal lid, on the ground at true size
                // (surfaceCase shafts only; not in the panel's board look, which keeps its flat collars — the
                // tour's section drawing is underground, so the tour shows the covers on its surface).
                if (hasSurfaceCase && !RS_SHAFTS && (tourLook() || !(params.qanatDetailed || params.geologyDetailed))) addShaftCover(p.x, p.z);
                // The site marker over the head (pin + ground ring, screen-sized; updateShaftMarkers fades it):
                // the documented / inferred colour of the shaft itself (or its research-status colour).
                const marker = addShaftMarker(p.x, p.z, sy, rsColor != null ? rsColor : bodySolid ? COL.shaft : COL_SHAFT_INFERRED, ud);
                // Research status: P-1/P4 carry a real explored (black) depth at the TOP of an
                // otherwise-unexplored (grey) body — see shaftCollarDepthM (an inferred, low/
                // medium-confidence estimate, not a documented measurement; pd-fig-6-4-status).
                const collarInfo = RS_SHAFTS && RS_SHAFTS.shaftCollarDepthM && RS_SHAFTS.shaftCollarDepthM[p.id];
                if (rsColor != null && collarInfo) {
                    const collarLen = Math.min(len * 0.6, metersToYDepth(collarInfo.depthM));
                    const restLen = len - collarLen;
                    addSeg(collarLen, sy - collarLen / 2, 'body', 0x232323);
                    addSeg(restLen, sy - collarLen - restLen / 2, 'body');
                } else {
                    addSeg(lenD, syD - lenD / 2, 'body');
                }
                if (params.labelShafts || params.labelDepths) {
                    const dm = Math.round(depthM * 2) / 2, dTxt = '↕ ' + (documented ? '' : '≈') + dm + ' m';
                    const txt = params.labelShafts ? (params.labelDepths ? p.id + '\n' + dTxt : p.id) : dTxt;
                    const lbl = QD ? createTextSprite(txt, '#1a1a1a', 24, { name: p.id }, { crisp: true, weight: 500, halo: 2.5 })
                        : createTextSprite(txt, '#1a1a1a', 24, { name: p.id });
                    const nl = txt.split('\n').length;
                    if (QD) {   // board look: one row under the shaft feet, on the section (as on the board)
                        const lh = BS.LH * nl;   // label height (world units)
                        lbl.scale.set(lh * lbl.__aspect, lh, 1);
                        // west of P-1 the panel letters the (short) shafts above their heads, elsewhere under their feet
                        if (bsWestOf(p.id) || AUX_SHAFTS[p.id]) lbl.position.set(p.x, syD + BS.LH * 0.5 + lh / 2, p.z);
                        else lbl.position.set(p.x, ty - BS.LH * 0.8 - lh / 2, p.z);
                        lbl.material.depthTest = false;
                        lbl.material.userData.boardInk = true;
                        boardLabels.push({ lbl, pri: (documented ? 0 : 1) + (AUX_SHAFTS[p.id] ? 2 : 0), i: boardLabels.length });
                        subsurfaceGroup.add(lbl);   // underground: shown and faded with the qanat
                    } else {
                        lbl.position.set(p.x, sy + CAP + 0.5 + (nl - 1) * 0.6, p.z);
                        marker.userData.lbl = lbl; marker.userData.lblY = lbl.position.y;   // lifted clear of the pin while it shows
                    }
                    if (!lbl.parent) modelGroup.add(lbl);
                    shaftMeshes.push(lbl);   // the label text is as clickable as the shaft itself
                }
            });
            // Board look: the postulated shafts the info board draws dashed between two documented ones
            // (no surveyed position: placed from the illustrative table data/render/gallery.json boardShafts).
            if (QD) ((SSOT.gallery.gallery.boardShafts || {}).postulated || []).forEach(q => {
                const A = shaftBaseById[q.from], B = shaftBaseById[q.to];
                if (!A || !B || shaftHeadY[q.from] == null || shaftHeadY[q.to] == null) return;
                const x = A.x + (B.x - A.x) * q.t, z = A.z + (B.z - A.z) * q.t, hw = BS.W * 0.62 / 2;
                const top = shaftHeadY[q.from] + (shaftHeadY[q.to] - shaftHeadY[q.from]) * q.t, gTop = A.y + (B.y - A.y) * q.t + BS.HG;
                if (top <= gTop) return;
                const zAt = () => z, dash = [BS.W * 0.7, BS.W * 0.45], lm = bsLineMat(0x333333, ugDT);
                const m = bsPrism([[x - hw, gTop], [x + hw, gTop], [x + hw, top], [x - hw, top]], zAt, BS.pickMat);
                m.renderOrder = 6; m.userData = { name: q.id, depthUnits: top - gTop, topY: top, x, z, documented: false, vecMode: 'none', vecLayer: 'shaft' };
                subsurfaceGroup.add(m); shaftMeshes.push(m);
                [[[x - hw, top], [x - hw, gTop]], [[x + hw, top], [x + hw, gTop]]].forEach(o => { const l = bsLine(o, zAt, BS.T * 0.8, lm, false, dash); l.renderOrder = 7; subsurfaceGroup.add(l); });
            });
            // Board look: labels that would overlap on screen are hidden (documented shafts first),
            // re-checked whenever the camera moves — see declutterBoardLabels().
            layoutShaftMarkers();   // the new markers (and lifted names) where the old ones stood
            setBoardLabels(boardLabels.sort((a, b) => a.pri - b.pri || a.i - b.i).map(b => b.lbl));
            maxShaftLenUnits = localMaxLen || 5;          // calibrates metres for non-geo modes
            // The current build's route polyline + its characteristic Z, for the qanat cutaway
            // (a lengthwise cut through the route's centreline — see xsecRouteZ's use below).
            lastBasePts = basePts;
            if (basePts.length)
                xsecRouteZ = basePts.reduce((s, p) => s + p.z, 0) / basePts.length;
            const mpuNow = metersPerYUnit();
            shaftMeshes.forEach(m => m.userData.depthMeters =
                (m.userData.depthM != null) ? m.userData.depthM : m.userData.depthUnits * mpuNow);
            return { basePts, auxPts, shaftBaseById };
        }

        // The gallery: the tunnel through the shaft bases, in whichever look is chosen.
        function buildGallery({ ugDT, QD, BS, bsWestOf, bsWS, bsFill, bsLineMat, bsPrism, bsLine }, { basePts, auxPts, shaftBaseById }) {
            // Tunnel polyline through the shaft bases: solid explored core +
            // dashed inferred ends.
            function tunnelTube(points, color, pickable = false, allowWaterPBR = true) {
                if (points.length < 2) return;
                const cv = new THREE.CatmullRomCurve3(points);
                const g = new THREE.TubeGeometry(cv, Math.max(24, points.length * 16), sceneRadius(GALLERY_RADIUS_M), 8, false);
                // Realistic mode: render the explored core as flowing water (lit, with a
                // scrolling ripple normal — see animate()); otherwise the flat blue conduit.
                // Callers that reuse this tube for a non-water semantic (e.g. the fig 6-4
                // research-status colouring) pass allowWaterPBR=false so their colour isn't
                // replaced by the fixed water blue.
                let mat;
                if (allowWaterPBR && params.pbr && TEX.water) {
                    mat = new THREE.MeshStandardMaterial({ color: 0x2f6fae, normalMap: TEX.water,
                        roughness: 0.16, metalness: 0.2, transparent: true, opacity: 0.92, depthTest: ugDT });
                    waterMats.push(mat);
                } else {
                    mat = new THREE.MeshBasicMaterial({ color, depthTest: ugDT });
                }
                const mm = new THREE.Mesh(g, mat);
                mm.renderOrder = 5; mm.userData.vecMode = 'silhouette'; mm.userData.vecLayer = 'tunnel';
                subsurfaceGroup.add(mm);
                if (pickable) { mm.userData.kind = 'qanat'; qanatMeshes.push(mm); }
            }
            // Inferred gallery ends: a DASHED tube (short tube segments) instead of a 1px
            // hairline, so the inferred extent reads at the same weight as the solid explored
            // core — just broken to signal "reconstructed, not surveyed".
            function tunnelDashed(points, color, pickable = false) {
                if (points.length < 2) return;
                const cv = new THREE.CatmullRomCurve3(points);
                const SAMPLES = Math.max(60, points.length * 24);
                const pts = cv.getPoints(SAMPLES);
                const DASH = 7, GAP = 5;                      // samples per dash / gap
                const mat = new THREE.MeshBasicMaterial({ color, depthTest: ugDT });
                for (let i = 0; i < pts.length - 1; i += DASH + GAP) {
                    const seg = pts.slice(i, Math.min(pts.length, i + DASH + 1));
                    if (seg.length < 2) continue;
                    const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(seg),
                        Math.max(4, seg.length * 2), sceneRadius(GALLERY_RADIUS_M * 0.8), 8, false);
                    const mm = new THREE.Mesh(g, mat); mm.renderOrder = 5;
                    mm.userData.vecMode = 'silhouette'; mm.userData.vecLayer = 'tunnel';
                    subsurfaceGroup.add(mm);
                    if (pickable) { mm.userData.kind = 'qanat'; qanatMeshes.push(mm); }
                }
            }
            function tunnelFatTube(points, color, radius) {
                if (points.length < 2) return;
                const cv = new THREE.CatmullRomCurve3(points);
                const g = new THREE.TubeGeometry(cv, Math.max(24, points.length * 16), radius, 8, false);
                const mm = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, depthTest: ugDT }));
                mm.renderOrder = 5; mm.userData.vecMode = 'silhouette'; mm.userData.vecLayer = 'tunnel';
                subsurfaceGroup.add(mm);
            }
            // Board look: the gallery as a section band of constant height on its floor line —
            // a flat fill (stippled grey, or plain light) between thin top/bottom outlines (dashed
            // where reconstructed), end walls only where asked.
            function boardBand(points, o) {
                if (points.length < 2) return;
                const H = o.height || BS.HG, T = BS.T, zAt = x => pointOnRouteAtX(points, x).z;
                const bot = points.map(q => [q.x, q.y]), topL = points.map(q => [q.x, q.y + H]);
                // o.open: an open tunnel — only its outline is drawn, the geology shows through; the
                // band stays as an invisible pick target (no colour written)
                const mm = bsPrism(bot.concat(topL.slice().reverse()), zAt, o.open ? BS.pickMat : bsFill(o.color, o.pat, ugDT));
                mm.renderOrder = 4; mm.userData.vecMode = o.open ? 'none' : 'silhouette'; mm.userData.vecLayer = 'tunnel';
                subsurfaceGroup.add(mm);
                if (o.pickable) { mm.userData.kind = 'qanat'; qanatMeshes.push(mm); }
                const lm = bsLineMat(o.edge, ugDT), dash = o.dashed ? [BS.W * 2, BS.W * 0.45] : null;
                const lines = [[bot, dash]];
                // the roof, dashed over o.roofDash x-ranges (as the info board draws some stretches)
                const rd = o.roofDash || [], inRd = x => rd.some(r => x > r[0] && x < r[1]);
                const cuts = rd.flat().filter(x => x > topL[0][0] && x < topL[topL.length - 1][0]);
                const roof = topL.concat(cuts.map(x => [x, pointOnRouteAtX(points, x).y + H])).sort((a, b) => a[0] - b[0]);
                let run = [roof[0]], runD = null;
                for (let i = 1; i < roof.length; i++) {
                    const d = inRd((roof[i - 1][0] + roof[i][0]) / 2);
                    if (runD !== null && d !== runD) { lines.push([run, runD ? [BS.W * 0.35, BS.W * 0.3] : dash]); run = [roof[i - 1]]; }
                    runD = d; run.push(roof[i]);
                }
                lines.push([run, runD ? [BS.W * 0.35, BS.W * 0.3] : dash]);
                if (o.capStart) lines.push([[bot[0], topL[0]], dash]);
                if (o.capEnd) lines.push([[bot[bot.length - 1], topL[topL.length - 1]], dash]);
                lines.forEach(([l, d]) => { const m = bsLine(l, zAt, d && !dash ? T * 0.6 : T, lm, false, d); m.renderOrder = 5; subsurfaceGroup.add(m); });
            }
            // Board look: the floor sediment / spoil in the open tunnel — grey stipple with a dark top
            // edge — from the ILLUSTRATIVE table data/render/gallery.json boardSediment (traced from the site's
            // information panel; no survey of the silt exists). Each segment's profile [[t, h], …] gives
            // the thickness h (fraction of the tunnel height) at t along the stretch between two shafts.
            function boardSediment(points) {
                const segs = (SSOT.gallery.gallery.boardSediment || {}).segments || [];
                const zAt = x => pointOnRouteAtX(points, x).z, xs = points.map(q => q.x);
                const lo = Math.min(...xs), hi = Math.max(...xs);
                const sm = u => u * u * (3 - 2 * u);
                segs.forEach(sg => {
                    const A = shaftBaseById[sg.from], B = shaftBaseById[sg.to], H = BS.HG * (bsWestOf(sg.from) ? bsWS : 1);
                    if (!A || !B || !sg.prof || sg.prof.length < 2) return;
                    const pr = sg.prof, hAt = t => {   // smooth (smoothstep) interpolation between control points
                        if (t <= pr[0][0]) return t < pr[0][0] - 1e-6 ? 0 : pr[0][1];
                        for (let i = 0; i < pr.length - 1; i++)
                            if (t <= pr[i + 1][0]) return pr[i][1] + (pr[i + 1][1] - pr[i][1]) * sm((t - pr[i][0]) / Math.max(1e-6, pr[i + 1][0] - pr[i][0]));
                        return t > pr[pr.length - 1][0] + 1e-6 ? 0 : pr[pr.length - 1][1];
                    };
                    const N = 48, runs = []; let cur = null;
                    for (let i = 0; i <= N; i++) {
                        const t = i / N, x = A.x + (B.x - A.x) * t;
                        if (x < lo - 1e-6 || x > hi + 1e-6) { cur = null; continue; }
                        const fy = pointOnRouteAtX(points, x).y + BS.T * 0.3, h = Math.min(0.95, hAt(t)) * H;
                        if (h > BS.T * 0.4) { if (!cur) runs.push(cur = []); cur.push([x, fy, h]); } else cur = null;
                    }
                    runs.forEach(r => {
                        if (r.length < 2) return;
                        const top = r.map(q => [q[0], q[1] + q[2]]), bot = r.map(q => [q[0], q[1]]);
                        const m = bsPrism(bot.concat(top.slice().reverse()), zAt, bsFill(BS.grey, 3, ugDT));
                        m.renderOrder = 6; m.raycast = () => {}; subsurfaceGroup.add(m);
                        const e = bsLine(top, zAt, BS.T * 0.8, bsLineMat(BS.ink, ugDT));
                        e.renderOrder = 7; subsurfaceGroup.add(e);
                    });
                });
            }
            // …and the water: a thin blue line lying on the gallery floor.
            function boardWater(points, color) {
                if (points.length < 2) return;
                const zAt = x => pointOnRouteAtX(points, x).z, lift = BS.WT * 0.2;   // on the band's bottom edge (over the floor line), as on the panel
                const m = bsLine(points.map(q => [q.x, q.y + lift]), zAt, BS.WT, bsLineMat(color, ugDT));
                m.renderOrder = 9; subsurfaceGroup.add(m);
            }
            // Alternate gallery visualisation (toggle, off by default): replaces the usual
            // solid-explored/dashed-inferred tube with the fig 6-4 reading — per-segment
            // explored (black) vs unexplored (grey), plus a construction-work marker (filled
            // red = done, hollow = not yet) at every main-line shaft head. A DIFFERENT,
            // finer-grained fact than the usual view: fig 6-4 shows P-5→P-4→P-1 as still
            // unexplored even though those shafts are themselves documented, which the default
            // view (solid core between the outer dashed ends) doesn't capture.
            function renderResearchStatus(basePts) {
                const RS = SSOT.gallery && SSOT.gallery.gallery.researchStatus;
                if (!RS) return;
                (RS.exploredSegments || []).forEach(seg => {
                    const a = shaftBaseById[seg.from], b = shaftBaseById[seg.to];
                    if (!a || !b) return;
                    const lo = Math.min(a.x, b.x) - 0.01, hi = Math.max(a.x, b.x) + 0.01;
                    const pts = basePts.filter(p => p.x >= lo && p.x <= hi);
                    tunnelTube(pts, seg.explored ? 0x232323 : 0xa3a3a3, true, false);   // explored=black, unexplored=grey (fig 6-4 coding); never the water PBR tint
                });
                const exceptions = Object.fromEntries((RS.constructionWorkExceptions || []).map(e => [e.shaft, e.done]));
                const noMarker = new Set(RS.constructionWorkNoMarker || []);
                const markerGeo = new THREE.BoxGeometry(0.55, 0.32, 0.14);
                Object.entries(shaftBaseById).forEach(([id, bp]) => {
                    if (noMarker.has(id)) return;   // fig 6-4 draws no construction-work marker at this shaft
                    const done = (id in exceptions) ? exceptions[id] : RS.constructionWorkDefault;
                    const surfY = getTerrainHeight(bp.x, bp.z);
                    const mat = new THREE.MeshBasicMaterial({ color: 0xb3273f, wireframe: !done, depthTest: false });
                    const m = new THREE.Mesh(markerGeo, mat);
                    m.position.set(bp.x, surfY + 0.55, bp.z);
                    m.renderOrder = 20;
                    m.userData.vecMode = 'silhouette'; m.userData.vecLayer = 'marker';
                    modelGroup.add(m);
                });
                const mid = basePts[Math.floor(basePts.length / 2)];
                if (mid) {
                    const s = createTextSprite('Research status — Brochure 2018 fig 6-4 (H. Werner)\n' +
                        'black = explored · grey = unexplored · red square = construction-work marker (hollow = not built)',
                        '#5a5a5a', 14);
                    s.scale.set(17, 2.0, 1);
                    s.position.set(mid.x, mid.y + 5.6, mid.z);   // cleared above the shaft ID labels (see fig64 comparison)
                    modelGroup.add(s);
                }
            }
            // Reconstructed HOLLOW gallery bore over the explored reach: sweep an open vaulted
            // profile (walls + arch + floor, traced from Brochure 2018 fig 5-15) along the
            // centreline as a two-sided shell, so the cutaway ("See inside") reveals a real
            // walk-through tunnel instead of a solid slug. A thin blue ribbon = the water channel.
            // Shapes are faithful; the cross-section is shown enlarged/schematic (like the shafts),
            // labelled reconstructed — the exact per-point bore is in the fig 5-15 hotspots.
            function buildDetailedGallery(points) {
                if (points.length < 2) return;
                const curve = new THREE.CatmullRomCurve3(points);
                const SEG = Math.max(48, points.length * 22);
                const HW = 0.34;                       // half-width (scene units, fixed like shafts)
                const H = metersToYDepth(1.9);         // bore height above floor (vexag-consistent)
                // Open vaulted outline: floor-left → left wall → arch (apex) → right wall → floor.
                // u ∈ [-1,1] (× HW across), v ∈ [0,1] (× H up). Peak height rises in the
                // "limestone-crown" reach (triangular, fig 5-15 P0–P4) and stays a low arch elsewhere.
                const outline = peak => {
                    const o = [{ u: -1, v: 0 }, { u: -1, v: 0.5 }];
                    const AN = 10;
                    for (let a = 0; a <= AN; a++) {
                        const t = a / AN;
                        o.push({ u: -Math.cos(t * Math.PI), v: 0.5 + peak * Math.sin(t * Math.PI) });
                    }
                    o.push({ u: 1, v: 0.5 }, { u: 1, v: 0 });
                    return o;
                };
                const archLow = outline(0.5), archHigh = outline(0.85);
                // Section-crown selection by scene-x: the P0→P4 limestone-crown reach is peaked.
                const xP0 = (shaftBaseById['P0'] || {}).x, xP4 = (shaftBaseById['P4'] || {}).x;
                const lo = (xP0 != null && xP4 != null) ? Math.min(xP0, xP4) : Infinity;
                const hi = (xP0 != null && xP4 != null) ? Math.max(xP0, xP4) : -Infinity;
                const worldUp = new THREE.Vector3(0, 1, 0), tan = new THREE.Vector3(),
                      side = new THREE.Vector3(), up = new THREE.Vector3();
                const pos = [], NP = archLow.length;
                for (let i = 0; i <= SEG; i++) {
                    const t = i / SEG;
                    const c = curve.getPointAt(t);
                    curve.getTangentAt(t, tan);
                    side.crossVectors(worldUp, tan); if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
                    side.normalize(); up.crossVectors(tan, side).normalize();
                    const prof = (c.x >= lo && c.x <= hi) ? archHigh : archLow;
                    for (let j = 0; j < NP; j++) {
                        pos.push(c.x + side.x * prof[j].u * HW + up.x * prof[j].v * H,
                                 c.y + side.y * prof[j].u * HW + up.y * prof[j].v * H,
                                 c.z + side.z * prof[j].u * HW + up.z * prof[j].v * H);
                    }
                }
                const idx = [];
                for (let i = 0; i < SEG; i++) {
                    for (let j = 0; j < NP - 1; j++) {
                        const a = i * NP + j, b = (i + 1) * NP + j;
                        idx.push(a, b, a + 1, a + 1, b, b + 1);
                    }
                }
                const g = new THREE.BufferGeometry();
                g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
                g.setIndex(idx); g.computeVertexNormals();
                const mat = new THREE.MeshStandardMaterial({ color: 0xcdbfa2, roughness: 0.95, metalness: 0.0,
                    side: THREE.DoubleSide, transparent: true, opacity: 0.96, depthTest: ugDT, depthWrite: false });
                const mm = new THREE.Mesh(g, mat); mm.renderOrder = 5;
                mm.userData.vecMode = 'silhouette'; mm.userData.vecLayer = 'tunnel';
                mm.userData.kind = 'qanat'; qanatMeshes.push(mm);
                subsurfaceGroup.add(mm);
                // Water channel: a thin ribbon along the floor centreline.
                const wg = new THREE.TubeGeometry(curve, SEG, 0.06, 6, false);
                const wm = new THREE.MeshBasicMaterial({ color: COL.qanat, depthTest: ugDT, transparent: true, opacity: 0.95 });
                const wmm = new THREE.Mesh(wg, wm); wmm.renderOrder = 6;
                wmm.userData.vecMode = 'silhouette'; wmm.userData.vecLayer = 'tunnel';
                wmm.userData.kind = 'qanat'; qanatMeshes.push(wmm);
                subsurfaceGroup.add(wmm);
            }
            // The gallery + channel exist only once the qanat is built (≥131 AD).
            const galleryBuilt = params.year >= 131;
            const inService = params.year >= 140 && params.year <= 350;
            // The qanat is always drawn blue — water still runs in the gallery today, so its
            // colour does not change with the timeline (only its existence does).
            const galleryColor = attract.on ? BLUEPRINT.gallery : COL.qanat;   // brighter on the tour's dark blueprint
            if (galleryBuilt) {
                const n = basePts.length;
                const exC = Math.max(2, Math.round(n * QANAT.exploredFrac));
                const start = Math.floor((n - exC) / 2), end = start + exC;
                // The hollow reconstructed bore (walkable interior, not a solid slug) is its
                // own dev toggle ("Detailed gallery") — the Qanat cutaway does NOT turn it on
                // by itself; if only the cutaway is active it slices open a solid tube (still
                // shows position/depth), and "Extend hollow along full route" only matters
                // when the detailed gallery is also on.
                const wantHollow = params.detailedGallery;
                const fullRouteHollow = params.detailedGallery && params.xsecCutawayFullRoute;
                if (params.showResearchStatus) {
                    renderResearchStatus(basePts);
                    xsecHollowMinX = xsecHollowMaxX = 0;
                } else if (wantHollow) {
                    const hollowPts = fullRouteHollow ? basePts : basePts.slice(start, end);
                    buildDetailedGallery(hollowPts);
                    xsecHollowMinX = Math.min(...hollowPts.map(p => p.x));
                    xsecHollowMaxX = Math.max(...hollowPts.map(p => p.x));
                    const mid = basePts[Math.floor((fullRouteHollow ? n : (start + end)) / 2)];
                    const label = fullRouteHollow
                        ? 'Reconstructed gallery profile\n(fig 5-15 shape · extended schematically over the inferred ends)'
                        : 'Reconstructed gallery profile\n(Brochure 2018 fig 5-15 · shape schematic)';
                    const s = createTextSprite(label, '#8a7a63', 15);
                    s.scale.set(11, 2.3, 1); s.position.set(mid.x, mid.y + 2.2, mid.z);
                    modelGroup.add(s);
                } else if (QD) {   // board look: explored reach stippled grey, inferred ends light, water line throughout
                    // an open tunnel (outline only; dashed where inferred) with the drawn floor sediment
                    const sedT = SSOT.gallery.gallery.boardSediment || {};
                    const roofDash = (sedT.dashedRoof || []).map(([f, t]) => [shaftBaseById[f], shaftBaseById[t]])
                        .filter(([a, b]) => a && b).map(([a, b]) => [Math.min(a.x, b.x) + BS.W / 2, Math.max(a.x, b.x) - BS.W / 2]);
                    boardBand(basePts.slice(start, end), { open: true, edge: BS.ink, pickable: true, roofDash });
                    // (the panel draws the unexplored ends with the same solid line; west of P-1 slimmer)
                    boardBand(basePts.slice(0, start + 1), { open: true, edge: BS.ink, pickable: true, capStart: true, height: BS.HG * bsWS });
                    boardBand(basePts.slice(end - 1), { open: true, edge: BS.ink, pickable: true, capEnd: true });
                    boardSediment(basePts);
                    // short stretches the panel draws past a shaft (boardSediment.stubs): len in shaft widths
                    // away from shaft `away`, dy/h in gallery heights; open = outline only, round = rounded end
                    (sedT.stubs || []).forEach(st => {
                        const A = shaftBaseById[st.at], B = shaftBaseById[st.away];
                        if (!A || !B) return;
                        const dir = Math.sign(A.x - B.x) || 1, x1 = A.x + dir * BS.W * st.len, y = A.y + (st.dy || 0) * BS.HG, h = (st.h || 1) * BS.HG;
                        const pts = [new THREE.Vector3(Math.min(A.x, x1), y, A.z), new THREE.Vector3(Math.max(A.x, x1), y, A.z)];
                        boardBand(pts, st.open ? { open: true, edge: BS.ink, height: h, capStart: !st.round && dir < 0, capEnd: !st.round && dir > 0 }
                            : { color: BS.grey, pat: 3, edge: BS.ink, height: h, capStart: true, capEnd: true });
                        if (st.round) {
                            const arc = []; for (let i = 0; i <= 12; i++) { const th = i / 12 * Math.PI; arc.push([x1 + dir * Math.sin(th) * h * 0.5, y + h * 0.5 + Math.cos(th) * h * 0.5]); }
                            const l = bsLine(arc, () => A.z, BS.T, bsLineMat(BS.ink, ugDT)); l.renderOrder = 5; subsurfaceGroup.add(l);
                        }
                    });
                    // the panel's short drain curling off the P-5 foot (solid, then dashed): boardSediment.p5Drain
                    const pd = sedT.p5Drain, pA = pd && shaftBaseById[pd.at], pT = pd && shaftBaseById[pd.toward];
                    if (pA && pT) {
                        const dir = Math.sign(pT.x - pA.x) || 1, P = l => l.map(([u, v]) => [pA.x + dir * u * BS.W, pA.y + BS.WT * 0.2 + v * BS.W]);
                        [[pd.solid, null], [pd.dashed, [BS.W * 0.3, BS.W * 0.25]]].forEach(([l, d]) => {
                            if (!l) return;
                            const m = bsLine(P(l), () => pA.z, BS.WT, bsLineMat(BS.water, ugDT), false, d); m.renderOrder = 9; subsurfaceGroup.add(m);
                        });
                    }
                    // the panel's water line stops short of the mother shaft (boardSediment.waterEnd)
                    const we = sedT.waterEnd, wA = we && shaftBaseById[we.from], wB = we && shaftBaseById[we.to];
                    const wx = wA && wB ? wA.x + (wB.x - wA.x) * we.t : null, wDir = wA && wB ? Math.sign(wB.x - wA.x) : 0;
                    const wClip = pts => {
                        if (wx == null) return pts;
                        const out = [];
                        for (let i = 0; i < pts.length; i++) {
                            if ((pts[i].x - wx) * wDir <= 0) { out.push(pts[i]); continue; }
                            if (i > 0 && (pts[i - 1].x - wx) * wDir < 0) out.push(pointOnRouteAtX(pts, wx));
                            break;
                        }
                        return out;
                    };
                    boardWater(wClip(basePts.slice(start, end)), BS.water);
                    boardWater(wClip(basePts.slice(0, start + 1)), BS.water);   // one water line, as on the panel
                    boardWater(wClip(basePts.slice(end - 1)), BS.water);
                    xsecHollowMinX = xsecHollowMaxX = 0;
                } else {
                    tunnelTube(basePts.slice(start, end), galleryColor, true);   // explored (solid)
                    xsecHollowMinX = xsecHollowMaxX = 0;   // no hollow reach this build — no slot to carve
                }
                if (!fullRouteHollow && !params.showResearchStatus && !(QD && !wantHollow)) {
                    // Muted (same hue, lower saturation) rather than the vivid explored blue —
                    // reinforces "inferred" alongside the dashing instead of only the dashing.
                    tunnelDashed(basePts.slice(0, start + 1), COL_QANAT_INFERRED, true);   // inferred west (dashed)
                    tunnelDashed(basePts.slice(end - 1), COL_QANAT_INFERRED, true);       // inferred east (dashed)
                }

                // Auxiliary dry channel (P-7A → P-5A): a separate, higher, DRY conduit with
                // "no relationship discovered" to the main gallery (fig 5-14). Drawn detached
                // (its own thick grey tube through the shallower aux shafts, never joined to
                // the main tube) with a two-line on-model caveat. Optional (params.showAux).
                if (params.showAux && auxPts.length >= 2) {
                    if (QD) {   // as on the panel: a slim stippled channel running on a little past P-5A
                        const A = auxPts[auxPts.length - 2], B = auxPts[auxPts.length - 1], L = Math.hypot(B.x - A.x, B.y - A.y) || 1;
                        const ext = BS.W * ((SSOT.gallery.gallery.boardSediment || {}).auxExtendW || 0);
                        // level at P-5A's foot (P-7A reaches on below it, as drawn)
                        const pts = auxPts.map(q => new THREE.Vector3(q.x, B.y, q.z)).concat(ext > 0 ? [new THREE.Vector3(B.x + Math.sign(B.x - A.x) * ext, B.y, B.z)] : []);
                        boardBand(pts, { color: BOARD.aux, pat: 3, edge: BS.ink, height: BS.HG * 0.4, capStart: true, capEnd: true });
                    }
                    else tunnelFatTube(auxPts, COL.auxChannel, sceneRadius(GALLERY_RADIUS_M * 1.1));
                    const mid = auxPts[Math.floor(auxPts.length / 2)];
                    const s = createTextSprite('Auxiliary dry channel\n(no relationship to main · fig 5-14)', '#5d7387', 16);
                    s.scale.set(9, 1.9, 1);
                    s.position.set(mid.x, mid.y + 1.6, mid.z);
                    if (!QD) modelGroup.add(s);   // the board look keeps the section clean (the panel explains it)
                }

                // Exploratory "sounding" gallery at P1: a documented intermediate gallery
                // ~10 m above the main floor (at 20 m of P1's 30 m total depth), oriented
                // E-W like the main gallery but with NO channel — abandoned, never carried
                // water. Its horizontal extent was never surveyed (fig 5-3 marks it "?" on
                // both sides), so it's drawn as a short schematic stub, not a measured
                // tunnel. Two competing theories for its purpose (spring capture vs.
                // exploratory sounding) are open — see pd-p1-sounding-gallery.
                const p1SG = shaftById['P1'] && shaftById['P1'].soundingGallery;
                if (params.showSounding && p1SG && shaftBaseById['P1']) {
                    const p1 = shaftBaseById['P1'];
                    const y = p1.y + metersToYDepth(p1SG.heightAboveMainFloorM);
                    let halfLen = (p1SG.schematicExtentM / 2) / metersPerXUnit();
                    if (QD) halfLen = Math.max(halfLen, BS.W * 3.2);   // the board's schematic cross-arm (extent never surveyed)
                    const a = new THREE.Vector3(p1.x - halfLen, y, p1.z);
                    const b = new THREE.Vector3(p1.x + halfLen, y, p1.z);
                    if (QD) {
                        const ah = BS.HG * 0.5;
                        boardBand([a, b], { color: BOARD.open, pat: 0, edge: BS.ink, height: ah, capStart: true, capEnd: true });
                        // as on the panel: grey stippled spoil in both arms, filling them at the far ends and
                        // thinning (concave) toward the shaft — on the floor in the west arm, under the roof in the east
                        [-1, 1].forEach(sg => {
                            const xe = p1.x + sg * halfLen, xs = p1.x + sg * BS.W * 0.45, flip = sg > 0 ? (sg === (params.flipWE ? -1 : 1)) : (params.flipWE);
                            const y0 = flip ? y + ah - BS.T * 0.4 : y + BS.T * 0.4, dir = flip ? -1 : 1, edge = [];
                            for (let k = 0; k <= 10; k++) { const u = k / 10; edge.push([xs + (xe - xs) * u, y0 + dir * ah * (0.1 + 0.8 * (1 - (1 - u) * (1 - u)))]); }
                            const poly = [[xe, y0], [xs, y0], ...edge];
                            const w = bsPrism(poly, () => p1.z, bsFill(BS.grey, 3, ugDT)); w.renderOrder = 6; w.raycast = () => {}; subsurfaceGroup.add(w);
                            const e = bsLine(edge, () => p1.z, BS.T * 0.6, bsLineMat(BS.ink, ugDT)); e.renderOrder = 7; subsurfaceGroup.add(e);
                        });
                    } else tunnelDashed([a, b], COL.qanatDry);
                    const s = createTextSprite('Sounding gallery (P1) — no channel', '#8a7a5d', 13);
                    s.scale.set(6.5, 1.1, 1);
                    s.position.set(p1.x, y + 1.1, p1.z);
                    if (!QD) modelGroup.add(s);
                }

                // Stepped-fall markers from SSOT (steps are ~1 m — sub-visible — so annotate).
                // Coloured to match the shaft's own documented-status orange (COL.shaft), not
                // the gallery's water blue: a floor step is a structural/construction fact, not
                // a hydrological one, and reusing the water colour read as "water pools here"
                // even though the real reason the gallery is blue (water still runs through it
                // today, ~180 m³/day per Brochure 2018 p.4/29) has nothing to do with this marker.
                // Off by default (params.showSteps) — a sub-visible ~1 m annotation that clutters
                // the default view more than it informs.
                if (params.showSteps) SSOT.gallery.gallery.steps.forEach(step => {
                    const id = step.underShaft, txt = step.dropM + ' m step';
                    const bp = shaftBaseById[id];
                    if (!bp) return;
                    const tick = new THREE.Mesh(
                        new THREE.CylinderGeometry(0.07, 0.07, 0.9, 8),
                        new THREE.MeshBasicMaterial({ color: COL.shaft, depthTest: false }));
                    tick.position.set(bp.x, bp.y + 0.45, bp.z); tick.renderOrder = 5;
                    tick.userData.vecMode = 'silhouette'; tick.userData.vecLayer = 'marker';
                    subsurfaceGroup.add(tick);
                    const s = createTextSprite(txt, COL.shaft, 20);
                    s.scale.set(3.0, 0.8, 1);
                    s.position.set(bp.x, bp.y + 1.35, bp.z);
                    modelGroup.add(s);
                });
            }
            return { galleryBuilt, inService };
        }

        // Flow arrows, cross-section hotspots, the visitor gallery and the overflow channel.
        function buildGalleryExtras({ isGeo }, { ugDT, QD, BS, bsFill, bsLineMat, bsPrism, bsLine }, { basePts, shaftBaseById }, { galleryBuilt, inService }) {
            // Gallery flow arrows only while the qanat is carrying water (Roman service,
            // 140–350); once dormant/dry the gallery is silted so no flow is shown.
            if (inService && params.showGeology) {
                for (let i = basePts.length - 2; i >= 1; i -= 2) {
                    flowArrow(basePts[i].x, basePts[i].y + 0.05, basePts[i].z, -1, COL.qanat, 0.9);
                }
            }
            lastQanatPts = inService ? basePts : [];   // animated flow: in-service only

            // Gallery cross-section hotspots (fig 5-15): clickable markers at points ALONG the
            // gallery (west→east frac), each opening its drawing. Placed by interpolating the
            // gallery polyline by scene-x, so they track the tunnel as the window scales.
            if (params.showXsec && galleryBuilt && basePts.length >= 2) {
                const sorted = basePts.slice().sort((A, B) => A.x - B.x);
                const minX = sorted[0].x, maxX = sorted[sorted.length - 1].x;
                const galleryPointAtFrac = f => {
                    // frac 0 = west (P-5), 1 = east (P9); west is min-x unless flipped.
                    const tx = params.flipWE ? (maxX - f * (maxX - minX)) : (minX + f * (maxX - minX));
                    let a = sorted[0], b = sorted[sorted.length - 1];
                    for (let i = 0; i < sorted.length - 1; i++) {
                        if (tx >= sorted[i].x && tx <= sorted[i + 1].x) { a = sorted[i]; b = sorted[i + 1]; break; }
                    }
                    const t = b.x === a.x ? 0 : (tx - a.x) / (b.x - a.x);
                    return new THREE.Vector3(tx, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t);
                };
                GALLERY_SECTIONS.forEach((s, i) => {
                    const p = galleryPointAtFrac(s.frac);
                    const m = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 10),
                        new THREE.MeshBasicMaterial({ color: 0x14b8c4, depthTest: false, transparent: true, opacity: 0.95 }));
                    m.position.set(p.x, p.y + 0.16, p.z); m.renderOrder = 15;   // sits on the gallery tube
                    m.userData = { kind: 'xsec', img: s.img, label: s.label, frac: s.frac, w: s.w, h: s.h,
                                    vecMode: 'silhouette', vecLayer: 'marker' };
                    // Added to subsurfaceGroup (not modelGroup directly) so "Underground x-ray"
                    // actually reaches these markers: applyXrayMode() only traverses
                    // subsurfaceGroup, flipping renderOrder so x-ray-off content draws behind the
                    // opaque terrain. These used to be siblings of subsurfaceGroup instead of
                    // members of it, so turning x-ray off never touched them — they stayed
                    // pinned on top regardless of the toggle.
                    subsurfaceGroup.add(m); xsecMeshes.push(m);
                });
            }

            // Board look: the visitor gallery, a short pink tunnel from its entrance on the hillside
            // (data/poi.json visitor-gallery) to the qanat, as on the info board.
            const vgPoi = QD && galleryBuilt && ((SSOT.poi && SSOT.poi.pois) || []).find(q => q.id === 'visitor-gallery');
            if (vgPoi && vgPoi.geo && basePts.length > 1 && isGeo) {
                const e = geoToScene(vgPoi.geo.lat, vgPoi.geo.lon), q = shaftBaseById['P-5'] || pointOnRouteAtX(basePts, e.x);
                // as on the panel: a pink outlined box at the foot of P-5 and a short, steep corridor from it,
                // drawn in the section plane (boardSediment.visitorSketch, shaft widths toward P-4 / up) — the
                // panel's foreshortened sketch of the 17 m gallery, not its real length
                const vs = (SSOT.gallery.gallery.boardSediment || {}).visitorSketch || { to: [-1.25, -1.3], w: 0.6 };
                const vT = shaftBaseById['P-4'], dir = vT ? (Math.sign(vT.x - q.x) || 1) : 1;
                const a = new THREE.Vector3(q.x, q.y, q.z), b = new THREE.Vector3(q.x + dir * vs.to[0] * BS.W, q.y + vs.to[1] * BS.W, q.z);
                {
                    const vm = bsLineMat(BOARD.visitor, ugDT), hw5 = BS.W * 0.4;
                    const box = bsLine([[q.x - hw5, q.y], [q.x + hw5, q.y], [q.x + hw5, q.y + BS.HG * 0.6], [q.x - hw5, q.y + BS.HG * 0.6]], () => q.z, BS.T * 0.7, vm, true);
                    box.renderOrder = 6; subsurfaceGroup.add(box);
                    const dx = b.x - a.x, dy = b.y - a.y, dl = Math.hypot(dx, dy) || 1, hh = BS.W * vs.w / 2, nx = -dy / dl * hh, ny = dx / dl * hh;
                    const ol = bsLine([[a.x + nx, a.y + ny], [b.x + nx, b.y + ny], [b.x - nx, b.y - ny], [a.x - nx, a.y - ny]],
                        () => q.z, BS.T * 0.7, vm, true);
                    ol.renderOrder = 6; subsurfaceGroup.add(ol);
                    if (params.labelPlaces) {
                        const vl = createTextSprite('visitor gallery', '#c2307e', 18);
                        vl.scale.set(3.8, 0.72, 1); vl.position.set(b.x - dir * 1.2, b.y + 0.1, b.z); vl.material.depthTest = false;   // beside it, as on the panel
                        subsurfaceGroup.add(vl);   // underground: shown and faded with the qanat
                    }
                }
            }
            // Overflow / lateral (deviation) channel at the P-4 weir (optional; SSOT-driven).
            // Ø80 cm branch that carries surplus (~80 m³/d) away when the main channel dams
            // above ~12 cm. The brochure gives no surveyed plan geometry (fig 5-11/5-14), so
            // the route here is a SCHEMATIC short lateral drain — labelled as reconstructed.
            if (params.showOverflow && galleryBuilt) {
                const oc = SSOT.gallery.gallery.overflowChannel;
                const bp = oc && shaftBaseById[oc.atShaft];
                if (bp) {
                    const start = new THREE.Vector3(bp.x, bp.y + 0.02, bp.z);
                    // The lateral drain daylights at the SURVEYED resurgence GPS (downslope /
                    // west of the weir), if present; else fall back to the old schematic point.
                    const out = oc.surfaceOutlet && oc.surfaceOutlet.gps;
                    let end, outY = null, outSc = null;
                    if (out && out.lon != null) {
                        outSc = geoToScene(out.lat, out.lon);
                        const outYReal = getTerrainHeight(outSc.x, outSc.z);
                        if (QD) outSc.z = bp.z;   // board look: pinned to the section plane
                        outY = QD ? outYReal : getTerrainHeight(outSc.x, outSc.z);   // …at the outlet's real (downslope) height
                        // Gravity drain: water can only leave the weir DOWNHILL. Daylight no
                        // higher than the tap — if the surveyed surface point reads above it
                        // (LiDAR/GPS slack), hold the outlet at tap level so the channel never
                        // runs uphill (which the old "dip then rise to the surface" did).
                        end = new THREE.Vector3(outSc.x, Math.min(outY + 0.05, start.y), outSc.z);
                    } else {
                        end = new THREE.Vector3(bp.x + 1.7, bp.y - 0.6, bp.z + 5.0);
                    }
                    // Monotonic descent from tap to outlet (no siphon dip that would trap water).
                    const mid = new THREE.Vector3((start.x + end.x) / 2,
                        (start.y + end.y) / 2, (start.z + end.z) / 2);
                    const ofc = QD ? BS.water : COL.overflow;
                    // board look: drawn as the panel draws it (boardSediment.overflowSketch, in shaft widths from the
                    // P-4 foot toward P-5): a diagonal line down to the spring, a blob — not the surveyed geometry
                    const osk = QD && (SSOT.gallery.gallery.boardSediment || {}).overflowSketch, oT = osk && shaftBaseById[osk.toward];
                    if (oT) {
                        const dir = Math.sign(oT.x - bp.x) || -1, P = osk.path.map(([u, v]) => [bp.x + dir * u * BS.W, bp.y + BS.WT * 0.2 + v * BS.W]);
                        const ln = bsLine(P, () => bp.z, BS.WT, bsLineMat(ofc, ugDT)); ln.renderOrder = 9; subsurfaceGroup.add(ln);
                        const [ex, ey] = P[P.length - 1], rx = BS.W * (osk.blob || 0.4), ry = rx * 0.38, el = [];
                        for (let i = 0; i < 20; i++) { const a = i / 20 * Math.PI * 2; el.push([ex + Math.cos(a) * rx, ey + Math.sin(a) * ry]); }
                        const bl = bsPrism(el, () => bp.z, bsFill(ofc, 0, ugDT)); bl.renderOrder = 9; bl.raycast = () => {}; subsurfaceGroup.add(bl);
                        end.set(ex, ey, bp.z);
                    } else {
                        const cv = new THREE.CatmullRomCurve3([start, mid, end]);
                        const g = new THREE.TubeGeometry(cv, 56, QD ? BS.WT / 2 : sceneRadius((oc.diameterCm / 100) / 2), 8, false);   // board: a thin water line
                        const mm = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: ofc, depthTest: false }));
                        mm.renderOrder = QD ? 9 : 5; subsurfaceGroup.add(mm);
                        if (QD) mm.material.userData.boardInk = true;
                    }
                    // Weir tap marker + label at the branch point.
                    const dot = new THREE.Mesh(new THREE.SphereGeometry(QD ? BS.WT * 0.6 : 0.22, 12, 10),
                        new THREE.MeshBasicMaterial({ color: ofc, depthTest: false }));
                    if (QD) dot.material.userData.boardInk = true;
                    dot.position.copy(start); dot.renderOrder = 6; subsurfaceGroup.add(dot);
                    const s = createTextSprite('overflow weir (P‑4, Ø80 cm)', '#0a9bc4', 20);
                    s.scale.set(6.0, 1.0, 1);
                    s.position.set(start.x, start.y + 1.0, start.z);
                    if (!QD) modelGroup.add(s);
                    // Surveyed resurgence outlet: a clickable spring marker at the daylight GPS.
                    if (out && out.lon != null) {
                        const rr = QD ? 0.075 : 0.34;   // board look: a small spring dot, as drawn on the board
                        const rm = new THREE.Mesh(new THREE.SphereGeometry(rr, 12, 12),
                            new THREE.MeshBasicMaterial({ color: ofc, depthTest: false }));
                        if (QD) rm.position.copy(end);   // board look: the spring dot ends the drawn drain line
                        else rm.position.set(end.x, outY + rr, end.z);
                        rm.renderOrder = 8;
                        rm.userData = { spot: true, kind: 'resurgence',
                            name: 'Overflow resurgence (P-4 deviation)',
                            lat: out.lat, lon: out.lon, luref: out.luref,
                            source: 'field GPS', note: oc.surfaceOutlet.note };
                        modelGroup.add(rm); spotMeshes.push(rm);
                        if (QD) { rm.material.transparent = true; boardCollars.push(rm); }   // fades with the qanat
                        const rl = createTextSprite('overflow resurgence (surveyed)', '#0a9bc4', 18);
                        rl.scale.set(8.0, 0.95, 1);
                        rl.position.set(end.x, outY + 1.1, end.z);
                        if (!QD) modelGroup.add(rl);
                    }
                }
            }
        }

        // The first (default) camera view, framed on the route.
        function setInitialModelView(basePts) {
            // Default / reset camera: azimuth 358° (just west of due south), elevation 21°,
            // distance 142.8 units — a shallow, near-level three-quarter view centred on the
            // qanat, framing its full length. Matches the readout's own convention: azimuth =
            // atan2(off.x, off.z) (0° = due south), elevation = asin(off.y / distance).
            if (basePts.length) {
                const c = basePts.reduce((a, p) => a.clone().add(p), new THREE.Vector3())
                    .multiplyScalar(1 / basePts.length);
                const dist = 142.8;
                const az = 358 * Math.PI / 180;
                const el = 21 * Math.PI / 180;
                const horiz = dist * Math.cos(el);
                DEFAULT_CAM.target.copy(c);
                DEFAULT_CAM.pos.set(c.x + horiz * Math.sin(az), c.y + dist * Math.sin(el), c.z + horiz * Math.cos(az));
                if (!initialViewSet && camera && controls) {
                    // Skip the snap when the URL carried a shared camera position (urlCam) —
                    // init() already applied it, and it should win over this computed default,
                    // the same way it needs to survive this first buildParametricModel() call.
                    if (!urlCam) {
                        camera.position.copy(DEFAULT_CAM.pos);
                        controls.target.copy(DEFAULT_CAM.target);
                        controls.update();
                    }
                    initialViewSet = true;
                }
            }
        }

        // Region labels. Returns whether the board look is on (the villa reads it).
        function buildRegionLabels({ halfW, isGeo }) {
            // --- Region labels (placed per terrain source; flip-aware in GeoData) ---
            function placeLabel(text, x, yOff, color, size) {
                const s = createTextSprite(text, color, size);
                s.position.set(x, getTerrainHeight(x, 0) + yOff, 0);
                modelGroup.add(s);
            }
            // Region names come from the SSOT (site.regions), placed by terrain source.
            const regionName = id => titleCase((SSOT.site.regions.find(r => r.id === id) || {}).name || id);
            const boardLook = params.qanatDetailed || params.geologyDetailed;   // chosen in the panel (the tour keeps its own labels)
            if (!params.labelPlaces) {
                // place names off
            } else if (isGeo) {
                const S = params.flipWE ? -1 : 1;   // real DEM: valley west, plateau east
                placeLabel(regionName('alzette'),   -22 * S, 3.0, "#555555", 30);
                placeLabel(regionName('petschend'),  16 * S, 3.2, "#333333", 34);
                placeLabel(regionName('haedchen'),   31 * S, 2.6, "#555555", 26);
            } else {
                placeLabel(regionName('alzette'),    -17, 3.2, "#555555", 30);
                placeLabel(regionName('petschend'),    2, 4.5, "#333333", 34);
                placeLabel(regionName('haedchen'),    22, 3.2, "#555555", 30);
            }

            if (params.labelPlaces && isGeo && boardLook && SSOT.site.villa) {
                const S = params.flipWE ? -1 : 1, vx = -(halfW - 6.5) * S, vz = (xsecRouteZ || 0) + 2.2;
                const m = createTextSprite(S > 0 ? '◀  to the Roman villa' : 'to the Roman villa  ▶', '#d01f7a', 22);
                m.scale.set(6.5, 1.2, 1); m.position.set(vx, getTerrainHeight(vx, vz) + 1.4, vz);
                modelGroup.add(m);
            }
            return boardLook;
        }

        // The context: buildings and the terrain apron around the window.
        function buildContextApron({ halfW, halfD, isGeo }) {
            // --- "Ghost" valley context: a faded, low-res terrain apron extending WEST from the
            // window toward the inferred villa, so the recipient site sits on ground rather than
            // floating. Uses real (in-bbox) LiDAR via getTerrainHeight; on by default, toggleable.
            updateBuildings(halfW, halfD);   // 3D buildings (OSM) on the context terrain
            if (params.showGhostApron && isGeo && geodataContext.ready) {
                addContextApron(halfD);
            } else if (params.showGhostApron && isGeo && SSOT.site.villa && SSOT.site.villa.geo && SSOT.site.villa.geo.lat != null) {
                const vsc = geoToScene(SSOT.site.villa.geo.lat, SSOT.site.villa.geo.lon);
                const westEnd = params.flipWE ? halfW : -halfW;               // window's west edge (scene x)
                const beyond = params.flipWE ? (vsc.x > westEnd) : (vsc.x < westEnd);
                if (beyond) {
                    const outer = vsc.x + (params.flipWE ? 4 : -4);           // a little past the villa
                    const x0 = Math.min(westEnd, outer), x1 = Math.max(westEnd, outer);
                    const w = Math.max(2, x1 - x0), cx = (x0 + x1) / 2;
                    const geo = new THREE.PlaneGeometry(w, params.depth, 30, 22);   // low-res
                    geo.rotateX(-Math.PI / 2);
                    const pos = geo.attributes.position;
                    for (let k = 0; k < pos.count; k++) pos.setY(k, getTerrainHeight(pos.getX(k) + cx, pos.getZ(k)));
                    geo.computeVertexNormals();
                    const apron = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
                        color: 0xe4dccb, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false }));
                    apron.position.set(cx, 0, 0); apron.renderOrder = -1;    // behind the main terrain
                    modelGroup.add(apron);
                }
            }
        }

        // The hi-res LiDAR inset.
        function buildHiresInset({ isGeo }) {
            // --- Hi-res LiDAR inset: a small, denser patch (see scripts/sample-lidar.mjs /
            // bake-lidar.mjs --out/--var) covering just the immediate qanat-shaft area, laid
            // on top of the coarser main terrain grid. Heights are mapped into the MAIN
            // geodata's min/max span (not the inset's own, narrower one) so it sits at the
            // exact same vertical scale as the surrounding terrain — only the horizontal
            // sampling density differs. A tiny constant lift avoids z-fighting with the
            // coarse fill mesh underneath, since the two grids rarely agree to the millimetre.
            if (params.showHiresInset && isGeo && geodataInset.ready) {
                // Render tessellation is deliberately CAPPED below the fetched data's own
                // density by default (see the dev-only "Native inset render res" toggle):
                // buildParametricModel() reruns this per-vertex loop on almost every UI
                // change, so matching a much finer future fetch 1:1 would turn every
                // checkbox toggle into a multi-hundred-ms stall. 88 is already ~native for
                // today's 90x90 bake; the cap only bites once a denser grid is fetched.
                const insetSeg = params.hiresInsetNativeRes
                    ? Math.max(1, Math.min(geodataInset.cols, geodataInset.rows) - 1)
                    : 88;
                const insetGeo = new THREE.PlaneGeometry(1, 1, insetSeg, insetSeg);
                insetGeo.rotateX(-Math.PI / 2);
                const ipos = insetGeo.attributes.position;
                const span = (geodata.maxM - geodata.minM) || 1;
                const gvm = geoVMul();
                for (let k = 0; k < ipos.count; k++) {
                    // ipos.getX/getZ range over [-0.5, 0.5] before rotation-preserved scale of 1x1
                    const fx = ipos.getX(k) + 0.5;   // 0 (west) -> 1 (east), local to the inset bbox
                    const fz = ipos.getZ(k) + 0.5;   // 0 (north) -> 1 (south), local to the inset bbox
                    const lon = geodataInset.west + fx * (geodataInset.east - geodataInset.west);
                    const lat = geodataInset.north - fz * (geodataInset.north - geodataInset.south);
                    const masl = sampleGeoInsetMasl(lon, lat);
                    const s = geoToScene(lat, lon);
                    ipos.setX(k, s.x);
                    ipos.setY(k, (masl - geodata.minM) / span * gvm + 0.3);
                    ipos.setZ(k, s.z);
                }
                insetGeo.computeVertexNormals();
                // Untinted: a LOW-opacity wash (not the terrain's own opaque colour) so the
                // active map layer/contour lines underneath still show through — the point of
                // this patch is sharper elevation, not blanking out whatever base layer is
                // showing. Tinted: high enough to read clearly as "a different colour", per the
                // second UI option, while still letting contour lines ghost through beneath it.
                const insetColor = params.hiresInsetTint ? 0xf2b134 : (prefersDark() ? 0x33363f : 0xf0e8d6);
                const insetBaseOpacity = params.hiresInsetTint ? 0.6 : 0.28;
                // NEGATIVE polygon offset (pulls the fragment CLOSER, scaling with the local
                // depth slope) plus a bigger constant Y lift than the 0.02 the contour lines use
                // — the inset's independently-interpolated fine grid rarely lands exactly
                // coplanar with the coarse fillMat/contour lines, and on steep slopes (where the
                // qanat's own P-1/P0 stretch sits) that tiny world-space mismatch was enough to
                // z-fight into flickering white slivers. This makes "always wins" robust to slope.
                const insetMat = new THREE.MeshBasicMaterial({
                    color: insetColor,
                    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
                    side: THREE.DoubleSide, transparent: true,
                    opacity: insetBaseOpacity * params.terrainOpacity, depthWrite: false
                });
                insetMat.userData.baseOpacity = insetBaseOpacity;
                terrainFadeMats.push(insetMat);
                xsecClipMats.push(insetMat);
                const insetMesh = new THREE.Mesh(insetGeo, insetMat);
                insetMesh.renderOrder = 1;   // draw after the main fill mesh
                insetMesh.userData.isMapLayer = true;   // vector export's raster-map capture isolates this too
                modelGroup.add(insetMesh);
            }
        }

        // The inferred villa.
        function buildVilla({ halfW, halfD, isGeo }, { basePts, auxPts }, boardLook) {
            // --- Inferred recipient villa at the valley (west) end (SSOT: site.villa).
            // The qanat fed a Roman estate downslope to the west; the exact site is not
            // established, so it's drawn as a faded box with a dashed (inferred) outline. ---
            const villa = SSOT.site.villa;
            // Placement: in GeoData mode use the villa's INFERRED georeferenced coordinate
            // (site.villa.geo — a working estimate, not surveyed); otherwise fall back to the old
            // schematic "~200 m west of the west-most shaft". Shown even when it falls OUTSIDE the
            // rendered window (the inferred site is downslope, west of the modelled terrain) — it
            // then floats off-map at its documented elevation, clearly labelled.
            const flipV = isGeo && params.flipWE;
            let vx = 0, vz = 0;
            if (isGeo && villa && villa.geo && villa.geo.lat != null) {
                const at = (villa.reconstruction && villa.reconstruction.house) || villa.geo;   // the house, if one is drawn
                const sc = geoToScene(at.lat, at.lon);
                vx = sc.x; vz = sc.z;
            } else {
                const shaftXs = [...basePts, ...auxPts].map(v => v.x);
                const westX = shaftXs.length ? (flipV ? Math.max(...shaftXs) : Math.min(...shaftXs)) : 0;
                vx = westX + (flipV ? 1 : -1) * (200 / metersPerXUnit());
            }
            villaLook.ghost = []; villaLook.detail = []; villaLook.extra = [];
            if (villa && params.showVilla) {
                const inside = Math.abs(vx) <= halfW && Math.abs(vz) <= halfD;
                // Sit on the ground: getTerrainHeight samples the full LiDAR bbox, so it's valid
                // west of the window too (where the ghost apron shows the terrain).
                const vy = getTerrainHeight(vx, vz);
                const R = isGeo && villa.reconstruction, mH = metersPerUnitH(), yU = metersToYDepth(1);
                const geoAt = (lat, lon, eM = 0, nM = 0) => geoToScene(lat + nM / 111320, lon + eM / (111320 * Math.cos(lat * Math.PI / 180)));
                // A model in metres onto the terrain: long axis N–S, front to the west (downslope); based on
                // the lowest corner, with a stone plinth up to the highest (the fields slope ~5–10 %).
                const placeOnGround = (build, lat, lon, L, D) => {
                    const c = geoAt(lat, lon), hs = [[1, 1], [1, -1], [-1, 1], [-1, -1], [0, 0]].map(([a, b]) => {
                        const q = geoAt(lat, lon, a * D / 2, b * L / 2); return getTerrainHeight(q.x, q.z); });
                    const lo = Math.min(...hs), hi = Math.max(...hs), out = { c, lo, hi };
                    [false, true].forEach(detail => {   // the ghost and the detailed look (updateVillaLook cross-fades them)
                        const m = build(L, D, (hi - lo) / yU + 0.5, detail);
                        m.scale.set(1 / mH, yU, 1 / mH); m.rotation.y = flipV ? Math.PI / 2 : -Math.PI / 2;
                        m.position.set(c.x, lo - 0.3 * yU, c.z); modelGroup.add(m);
                        (detail ? villaLook.detail : villaLook.ghost).push(m);
                        if (detail) { m.updateMatrix(); out.m = m; }
                    });
                    return out;
                };
                let top = vy + 1.2, hit;
                if (R && R.house) {
                    const Hh = R.house, p = placeOnGround(buildVillaHouse, Hh.lat, Hh.lon, Hh.lengthM, Hh.depthM);
                    // the detailed look's gravel court in front of the portico (house frame: x along, +z out), draped on the ground
                    {
                        const cw = Hh.lengthM + 6, cd = 24, nx = 12, nz = 6, z0 = Hh.depthM / 2 + 10.5, pos = [], uv = [], idx = [], v = new THREE.Vector3();
                        for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
                            const x = (i / nx - 0.5) * cw, z = z0 + j / nz * cd;
                            v.set(x, 0, z).applyMatrix4(p.m.matrix);
                            pos.push(v.x, getTerrainHeight(v.x, v.z) + 0.12 * yU, v.z); uv.push(x / 8, z / 8);
                            if (i < nx && j < nz) { const a = j * (nx + 1) + i; idx.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2); }
                        }
                        const geo = new THREE.BufferGeometry();
                        geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
                        geo.setIndex(idx); geo.computeVertexNormals();
                        const court = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: 0x9c9284, map: villaTextures().gravel, side: THREE.DoubleSide,
                            polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
                        modelGroup.add(court); villaLook.detail.push(court);
                    }
                    // (site.json `outbuildings`, the conjectural auxiliary barns, are not drawn: only the house is shown.)
                    // the found rooms: solid, true size (they are the evidence)
                    (R.finds || []).forEach(f => {
                        const q = geoAt(f.lat, f.lon), y = getTerrainHeight(q.x, q.z);
                        const m = new THREE.Mesh(new THREE.BoxGeometry(f.dM / mH, 1.2 * yU, f.wM / mH), new THREE.MeshLambertMaterial({ color: VILLA_COL.find }));
                        m.position.set(q.x, y + 0.3 * yU, q.z); modelGroup.add(m);
                        m.userData.villaSolid = true; villaLook.extra.push(m);
                    });
                    // Faber's conjectural enclosure: a dashed line on the ground
                    const E = R.enclosure;
                    if (E) {
                        const pts = [], N = 24, cs = [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]];
                        for (let k = 0; k < 4; k++) for (let t = 0; t < N; t++) {
                            const f = t / N, e = (cs[k][0] + (cs[k + 1][0] - cs[k][0]) * f) * E.ewM / 2, n = (cs[k][1] + (cs[k + 1][1] - cs[k][1]) * f) * E.nsM / 2;
                            const q = geoAt(E.lat, E.lon, e, n); pts.push(new THREE.Vector3(q.x, getTerrainHeight(q.x, q.z) + 0.8 * yU, q.z));
                        }
                        pts.push(pts[0].clone());
                        const ln = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),
                            new THREE.LineDashedMaterial({ color: VILLA_COL.edge, dashSize: 5 / mH, gapSize: 4 / mH, transparent: true, opacity: 0.85 }));
                        ln.computeLineDistances(); modelGroup.add(ln); villaLook.extra.push(ln);
                    }
                    // an invisible hit box over the house: the whole thing opens the villa's panel
                    hit = new THREE.Mesh(new THREE.BoxGeometry(Hh.depthM / mH, (p.hi - p.lo) + 11 * yU, Hh.lengthM / mH), new THREE.MeshBasicMaterial({ visible: false }));
                    hit.position.set(p.c.x, (p.lo + p.hi) / 2 + 5 * yU, p.c.z);
                    top = p.hi + 13 * yU;
                    villaAnchor = { pos: new THREE.Vector3(p.c.x, (p.lo + p.hi) / 2, p.c.z), lengthM: Hh.lengthM, enclosure: E };
                } else {   // no reconstruction data (or no geodata): the old marker box
                    hit = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.2, 1.6),
                        new THREE.MeshBasicMaterial({ color: 0xb08d57, transparent: true, opacity: 0.45, depthTest: false }));
                    hit.position.set(vx, vy + 0.6, vz); hit.renderOrder = 9;
                    villaAnchor = null;
                }
                // The assumed water line: from the qanat's outflow (data/poi.json "spring") down to the
                // house, dashed — nothing of such a conduit has been found. A ribbon a few metres wide
                // draped on the ground (dashes in metres), blue with a light outline so it reads over the aerial photo.
                const wFrom = villaWaterFrom();
                // Not in the panel's board look: there the pink "to the Roman villa" arrow stands in for it, and
                // the dashed line and its label would cross the P-7A labels (the tour's villa stop keeps it).
                if (params.showVillaWater && R && R.house && wFrom && !(boardLook && !tourLook())) {
                    const a = geoAt(R.house.lat, R.house.lon);
                    [[7, 0xf4f8ff, 0.92, 4], [4, 0x1f7fe0, 1, 5]].forEach(([wM, color, op, ro], i) => {
                        const wl = new THREE.Mesh(dashedGroundRibbon(wFrom, a, { widthM: wM, dashM: 14, gapM: 9, extendM: i ? 0 : 1.5, liftM: 1.2 }),
                            new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, side: THREE.DoubleSide, depthWrite: false,
                                polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
                        wl.renderOrder = ro; wl.raycast = () => {}; wl.userData.villaWater = true;
                        modelGroup.add(wl); villaLook.extra.push(wl);
                    });
                }
                hit.userData = Object.assign({ kind: 'villa' }, villa);   // clickable → inspector
                modelGroup.add(hit); spotMeshes.push(hit);
                const vs = createTextSprite('Roman villa (hypothetical' + (inside || tourLook() ? ')' : ', off‑map west)'), '#6b4f2a', 18);
                vs.scale.set(7.4, 1.05, 1); vs.position.set(vx, top, vz);
                modelGroup.add(vs); villaLook.extra.push(vs);
                // A dashed connector from the west edge out to the off-map marker, so its
                // direction/offset reads even though it floats beyond the terrain.
                if (!inside) {
                    const edgeX = Math.max(-halfW, Math.min(halfW, vx)), edgeZ = Math.max(-halfD, Math.min(halfD, vz));
                    const conn = new THREE.Line(new THREE.BufferGeometry().setFromPoints([
                        new THREE.Vector3(edgeX, getTerrainHeight(edgeX, edgeZ) + 0.1, edgeZ),
                        new THREE.Vector3(vx, vy + 0.1, vz)]),
                        new THREE.LineDashedMaterial({ color: 0x6b4f2a, dashSize: 1.2, gapSize: 0.9, transparent: true, opacity: 0.6, depthTest: false }));
                    conn.computeLineDistances(); conn.renderOrder = 9; modelGroup.add(conn); villaLook.extra.push(conn);
                }
            }
        }
        export { terrainFillMatRef, lastTerrainSeg, subsurfaceGroup, terrainFadeMats, xsecClipMats, lastBasePts,
            xsecRouteZ, xsecHollowMinX, xsecHollowMaxX, waterMats, maxShaftLenUnits, villaAnchor, lastQanatPts,
            modelBuildCount, requestRebuild, flushRebuild, buildParametricModel };
