        import { params, REDUCE_MOTION, tourEd } from './params.js';
        import { QANAT, SSOT, TOUR_SHOTS, fillTourText } from './data.js';
        import { resetInspectorToEmpty } from './selection.js';
        import { qanatFade, rebuildFaded, updateQanatFade, applyEffectiveSubsurfaceOpacity } from './fades.js';
        import { geodata, CONTEXT_BBOX, geodataContext, contextTextures, baseTextures, geoToScene, getTerrainHeight,
            metersToYDepth } from './geodata.js';
        import { strataColumnYs, BOARD, BOARD_BANDS, boardBands, boardMat, geologyDetailedNow, strataColors } from './theme-board.js';
        import { scene, renderer, camera, controls, modelGroup } from './init.js';
        import { subsurfaceGroup, lastBasePts, xsecRouteZ, villaAnchor } from './model.js';
        import { buildingsGroup, buildingsBuild, B3, wantHqBuildings, bldTexPending } from './context.js';
        import { poiTourExpands, POI_DIAM, POI_LIFT, POI_SCREEN_PX, poiGroups, metersPerUnitH, updatePoiScales } from './poi.js';
        import { titleCaseHTML } from './labels.js';
        import { DEFAULT_CAM, camAnim, easeInOut, flyTo, camBlend, stopCamAnim, applyNavMode, updateZoomClamp,
            cancelCameraURLWrite } from './camera.js';
        import { shaftCovers, shaftMarkers, villaWaterFrom } from './site-details.js';
        import { sourceCite, setPanelMode, closeAllModals } from './panels.js';
        import { annotateMode, measureMode, setMeasureMode } from './tools.js';
        import { tourPathShot, TOUR_QR, viewSnapshot, viewRestore, tourSpotScene, applyScene, kioskTour,
            tourPhotoURL, tourPreloadPhotos, userTourShot, userTourStep, userTourRevealAt } from './tours.js';
        import { tourEdOpen, tourEdClose } from './tour-editor.js';
        import { buildAttractDots, updateAttractDots, TOUR_POI_ORDER } from './attract-ui.js';
        import { onResize } from './main.js';
        // --- Title screen / kiosk attract mode -----------------------------------------
        // A DVD-menu-style title card over a looping ~90 s camera tour: from the town (the
        // "You are here" kiosk) → overview from above → the qanat → a fly-by of each point of
        // interest, with a caption per shot. Any touch / click / key ends it; after
        // ATTRACT_IDLE_MS without interaction it starts again (params.attractMode). Shared
        // links that carry a view or a selection (?cam= / ?sel=) skip it on load.
        const ATTRACT_IDLE_MS = 120000;
        const ATTRACT_FOV = 35;
        // Split-view "reveal" (title tour): the frame is drawn twice with a scissor — the left
        // part as the real SURFACE (2019 aerial, qanat hidden), the right part as an abstract
        // BENEATH view (dark blueprint ground, luminous contour lines, the x-ray shafts and
        // gallery). Objects tagged at build time go in only one of the two passes.
        const surfaceOnly = [], blueprintOnly = [];
        const BLUEPRINT = { bg: 0x0b1622, ground: 0x10202e, contour: 0x2d6f86, contourIndex: 0x69b7d1, gallery: 0x4cc3ff };
        const ATTRACT_BG = 0x8aa8c8;   // the sky's horizon haze: the fog and the context terrain's soft edge fade into it
        // Sky dome for the tour: deep blue overhead, pale haze at the horizon (flat below it).
        // Follows the camera, drawn first, ignores depth and fog; hidden in the split view's
        // blueprint pass and outside the tour.
        let skyDome = null;
        function ensureSky() {
            if (skyDome) return skyDome;
            skyDome = new THREE.Mesh(new THREE.SphereGeometry(4200, 24, 12), new THREE.ShaderMaterial({
                side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
                uniforms: { cTop: { value: new THREE.Color(0x0d1730) }, cMid: { value: new THREE.Color(0x35557f) }, cHor: { value: new THREE.Color(ATTRACT_BG) } },
                vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
                fragmentShader: `uniform vec3 cTop, cMid, cHor; varying vec3 vD;
                    void main() { float h = normalize(vD).y;
                        vec3 c = mix(cHor, cMid, smoothstep(0.0, 0.22, h));
                        c = mix(c, cTop, smoothstep(0.18, 0.78, h));
                        gl_FragColor = vec4(c, 1.0); }` }));
            skyDome.renderOrder = -1000; skyDome.frustumCulled = false; skyDome.raycast = () => {};
            scene.add(skyDome);
            return skyDome;
        }
        const attract = { loading: false, on: false, shots: [], idx: -1, shotStart: 0, from: null, saved: null, pose: null };
        let lastInteraction = performance.now();
        function markInteraction() { lastInteraction = performance.now(); }   // the visitor did something: the idle timer starts again
        let autoTownPoints = null;   // the built-in town flight's points (the editor's "Load the built-in flight")
        // Camera pose on a sphere around `target`: az 0° = from the south (+Z), el = elevation.
        function orbitPose(target, dist, elDeg, azDeg) {
            const el = THREE.MathUtils.degToRad(elDeg), az = THREE.MathUtils.degToRad(azDeg);
            return new THREE.Vector3(target.x + dist * Math.cos(el) * Math.sin(az),
                target.y + dist * Math.sin(el), target.z + dist * Math.cos(el) * Math.cos(az));
        }
        function buildAttractShots(builtinOnly) {
            if (!builtinOnly && attract.tour) { const ut = userTourShot(attract.tour); if (ut) return [ut]; }
            const shots = [], D = TOUR_SHOTS;   // the shots' framing and texts: data/render/tour.json shots
            const keys = a => (a || []).map(k => k.slice());   // a reveal's [seconds, amount] keys, the shot's own copy
            const byId = id => poiGroups.find(pg => pg.disc.userData.id === id);
            const qanat = DEFAULT_CAM.target.clone();
            const site = (SSOT.site && SSOT.site.site) || {};
            const here = poiGroups.find(pg => pg.kiosk);
            // 1. From the town to the site, in ONE continuous flight. The camera always looks at
            // the Raschpëtzer (the whole-site marker) up the hill while it glides back from the
            // kiosk and then low over the town hall and the sports complex (data/render/poi.json
            // landmarks with `tour: true`) — just high enough that each landmark's orb and its
            // roof pass by at the bottom of the frame, no stop, no extra caption — and then
            // climbs away toward the plateau.
            const sitePg = poiGroups.find(p => p.site);
            const sitePos = sitePg ? sitePg.group.position.clone() : qanat.clone();
            const ground = (x, z) => getTerrainHeight(x, z);
            if (here) {
                const u = 1 / metersPerUnitH();   // scene units per metre
                const behind = (p, backM, upM) => {   // a point on the far side of p from the site
                    const dir = new THREE.Vector3(sitePos.x - p.x, 0, sitePos.z - p.z).normalize();
                    const q = p.clone().addScaledVector(dir, -backM * u);
                    q.y = Math.max(ground(q.x, q.z), p.y) + upM * u;
                    return q;
                };
                const h = here.group.position.clone(), hd = here.disc.userData;
                // Start LOW and CLOSE (55 m behind the kiosk, 12 m up: the square, the façades and the
                // kiosk marker ahead, the hill beyond), then rise and pull back as the flight goes on.
                const pts = [behind(h, 55, 12), behind(h, 190, 47)];
                const T = D.town || {};
                const caps = [{ at: 0, kicker: T.kicker || '', title: T.title || '', text: hd.caption || '',
                    image: hd.tourPhoto, imageCredit: hd.tourPhotoCredit, imagePlaceholder: hd.tourPhotoPlaceholder }];
                const lms = poiGroups.filter(pg => pg.landmark && pg.disc.userData.tour);
                // Then drifting BACK (still facing the hill) over the town hall and sideways over the
                // sports complex: each waypoint is ~80 m short of the landmark and ~45 m up
                // (roofs ~10–20 m, orbs ≥ 24 m), so its roof and orb come into view from below
                // and sit in the lower part of the frame while the camera passes.
                lms.forEach(pg => pts.push(behind(pg.group.position, 200, 66)));
                // Take-off: up and out toward the plateau, ending where the qanat shot picks up.
                const last = pts[pts.length - 1];
                const toSite = sitePos.clone().sub(last); toSite.y = 0;
                const lift = last.clone().addScaledVector(toSite, 0.35); lift.y = Math.max(last.y, ground(lift.x, lift.z)) + 160 * u;
                const near = last.clone().addScaledVector(toSite, 0.7); near.y = Math.max(ground(near.x, near.z), sitePos.y) + 230 * u;
                pts.push(lift, near);
                const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
                const n = pts.length - 1;
                caps.forEach(c => { if (c.idx != null) c.at = Math.max(0, (c.idx - 0.6) / n); });
                const dur = 8 + 5 * n;
                const aim = sitePos.clone().add(new THREE.Vector3(0, 20 * u, 0));
                const auto = { path: curve, target: aim, dur, caps, ...caps[0],
                    sample: e => { const pos = curve.getPoint(e), target = aim.clone(); target.y -= pos.distanceTo(target) * 0.1; return { pos, target }; } };
                const user = tourPathShot('town', sitePos);
                shots.push(user ? Object.assign(user, { caps, ...caps[0] }) : auto);
                autoTownPoints = pts;   // for the editor's "Load the built-in flight"
            }
            // 3. The qanat itself (x-ray: shafts and gallery under the plateau).
            // Split-view reveal: the "beneath" side sweeps in from the right, holds, sweeps out.
            const Q = D.qanat || {}, per = site.servicePeriod || {};
            const qv = { maxDepthM: QANAT.maxDepthM, channelExploredM: site.channelExploredM || null, fromAD: per.fromAD, toAD: per.toAD };
            shots.push({ target: qanat, dist: Q.dist, el: Q.el, az: Q.az, spin: Q.spin, dur: Q.dur, wide: !!Q.wide,
                reveal: keys(Q.reveal), splitTo: Q.splitTo,
                kicker: Q.kicker || '', title: Q.title || '',
                ...(() => { const sp = SSOT.poi.pois.find(p => p.site) || {};
                    return { image: sp.tourPhoto, imageCredit: sp.tourPhotoCredit, imagePlaceholder: sp.tourPhotoPlaceholder }; })(),
                text: (fillTourText(Q.text, qv) || '') + (fillTourText(Q.exploredText, qv) || '') +
                    (site.servicePeriod ? fillTourText(Q.periodText, qv) || '' : Q.noPeriodText || '') });
            // The Roman villa below the hill (hypothetical; data/site.json villa), seen from the south-west.
            function pushVillaShot() {
                const V = SSOT.site.villa, VS = D.villa || {};
                if (!villaAnchor || !params.showVilla || !V) return;
                const mH = metersPerUnitH(), az = params.flipWE ? VS.azFlipped : VS.az;   // from the west-south-west: its front
                // Wide and slow: the villa in front, the hill with the qanat behind it, and the assumed water line between
                const t = villaAnchor.pos.clone(), w = villaWaterFrom();
                if (w && params.showVillaWater) { const dx = w.x - t.x, dz = w.z - t.z, L = Math.hypot(dx, dz) || 1, k = Math.min(L * VS.towardWater, VS.towardWaterMaxM / mH) / L; t.x += dx * k; t.z += dz * k; }
                shots.push({ target: t, dist: VS.distM / mH, el: VS.el, az, spin: VS.spin, dur: VS.dur, villa: true,
                    kicker: VS.kicker || '', title: VS.title || '',
                    text: (VS.text || '') + (params.showVillaWater && w ? VS.waterText || '' : '') + (VS.closingText || ''),
                    source: sourceCite(V.source) });
            }
            // 4. Fly-by of the points of interest.
            const PS = D.pois || {};
            const tourIds = TOUR_POI_ORDER;
            const stops = tourIds.map(byId).filter(Boolean);
            stops.forEach((pg, i) => {
                const d = pg.disc.userData;
                if (d.id === (D.villa || {}).before) pushVillaShot();   // the villa: after the qanat, before how to get there
                // Shafts (P5, P-4): reveal the shaft and gallery beneath the ground too.
                const reveal = (PS.revealKinds || []).includes(d.poiKind);
                // Aim between the ground spot and the floating (enlarged) circle, so both sit
                // mid-frame below the title: the circle's height at this distance in screen-size
                // mode is POI_LIFT × lift × (world size of its 64 px diameter / POI_DIAM).
                const wpp = 2 * PS.dist * Math.tan(THREE.MathUtils.degToRad(ATTRACT_FOV) / 2) / (renderer.domElement.clientHeight || 900);
                const liftW = POI_LIFT * (d.lift || 1) * (params.poiScreenSize ? wpp * POI_SCREEN_PX * params.poiScale / POI_DIAM : params.poiScale);
                // …and a little to the camera's right, so the POI sits left of centre, clear
                // of the title card in the upper-right corner.
                const az = PS.az[i % PS.az.length], azR = THREE.MathUtils.degToRad(az);
                const right = new THREE.Vector3(Math.cos(azR), 0, -Math.sin(azR));
                shots.push({ target: pg.group.position.clone().add(new THREE.Vector3(0, liftW * 0.85, 0)).addScaledVector(right, PS.toRight),
                    dist: PS.dist, el: PS.el, az, spin: PS.spin, dur: PS.dur,
                    reveal: reveal ? keys(PS.reveal) : null, splitTo: PS.splitTo,
                    kicker: fillTourText(PS.kicker, { n: i + 1, count: stops.length }) || '', title: d.name, text: d.caption || '', poiId: d.id,
                    image: d.tourPhoto, imageCredit: d.tourPhotoCredit, imagePlaceholder: d.tourPhotoPlaceholder });
            });
            if (!shots.some(s => s.villa)) pushVillaShot();
            // 5. Finale: overview from above, town and plateau together (then the loop restarts in town).
            // North-up (az ≈ 0) so the town map reads the way locals know it; the aim point sits
            // a little north of the town–qanat midpoint so both land below the title card.
            const O = D.overview || {};
            const mid = (here ? here.group.position.clone().lerp(qanat, O.townToQanat) : qanat.clone()).add(new THREE.Vector3(0, 0, -O.north));
            shots.push({ target: mid, dist: O.dist, el: O.el, az: O.az, spin: O.spin, dur: O.dur, overview: true,
                qr: O.qr ? TOUR_QR : undefined,
                kicker: O.kicker || '', title: O.title || '',
                text: O.text || '' });
            return shots;
        }
        function attractPose(shot, secs) {
            if (shot.sampleT) return shot.sampleT(secs);   // a user-authored path (camera path editor), with holds
            if (shot.sample) {   // the built-in flight
                const k = Math.min(1, secs / shot.dur);
                return shot.sample(0.5 - 0.5 * Math.cos(Math.PI * k));
            }
            if (shot.path) {   // a flight along a camera path, always looking at shot.target
                const k = Math.min(1, secs / shot.dur);
                const e = 0.5 - 0.5 * Math.cos(Math.PI * k);   // gentle start and end
                const pos = shot.path.getPoint(e), target = shot.target.clone();
                target.y -= pos.distanceTo(target) * 0.1;   // aim ~6° below the site: it rides high, the town below
                return { pos, target };
            }
            let { target, dist, el, az } = shot;
            if (shot.end) {   // a moving shot: ease from the start framing to shot.end
                const f = shot.end.from || 0;
                const k = easeInOut(Math.min(1, Math.max(0, (secs / shot.dur - f) / (1 - f))));
                target = shot.target.clone().lerp(shot.end.target, k);
                dist = dist + (shot.end.dist - dist) * k;
                el = el + (shot.end.el - el) * k;
                az = az + (shot.end.az - az) * k;
            }
            return { pos: orbitPose(target, dist, el, az + shot.spin * secs), target };
        }
        // THE caption of a shot at `secs` (built-in and saved tours, playback and "Copy" alike).
        // One rule: the caption that came on LAST is shown, and it stays until the next one comes
        // on; the tour never falls back to an earlier caption (the shot's opening one). Only a
        // saved tour's stop can end its caption early (its "keep the caption" option off: its
        // `until`). key changes exactly when the caption does; `live` = the station is in its
        // hold (its point of interest is the active one).
        function attractCaptionAt(shot, secs) {
            let ci = 0, cAt = 0;
            if (shot.caps) {   // captions that change during the shot (the app's own town flight), at eased progress c.at
                const k = 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, secs / shot.dur));
                shot.caps.forEach((c, i) => { if (k >= c.at) { ci = i; cAt = shot.dur * Math.acos(1 - 2 * c.at) / Math.PI; } });
            }
            let si = -1;   // the station that came on last (overlapping ones: the newest, as its dot shows)
            (shot.stations || []).forEach((x, i) => {
                if (secs >= x.at && (!shot.userTour || secs < x.until) && (si < 0 || x.at >= shot.stations[si].at)) si = i;
            });
            const st = si >= 0 ? shot.stations[si] : null, live = !!st && secs < st.until;
            if (shot.userTour) return { key: 's' + si, cap: st ? st.cap || {} : {}, st, live };   // between captions: none
            if (!st || cAt > st.at) return { key: 'c' + ci, cap: shot.caps ? Object.assign({}, shot, shot.caps[ci]) : shot, st: null, live: false };
            if (st.cap) return { key: 's' + si, cap: st.cap, st, live };   // a stop with its own text (the foot path)
            // a named point the town flight passes: its point of interest's caption
            const pg = st.poiId && poiGroups.find(p => p.disc.userData.id === st.poiId), d = pg ? pg.disc.userData : {};
            return { key: 's' + si, st, live, cap: Object.assign({}, shot, { kicker: 'Walfer', title: st.label, text: d.caption || '',
                image: d.tourPhoto, imageCredit: d.tourPhotoCredit, imagePlaceholder: d.tourPhotoPlaceholder }) };
        }
        function setAttractCaption(shot) {
            const cap = document.querySelector('#attract .at-caption');
            if (!cap) return;
            const ph = document.getElementById('at-photo'), qrEl = document.getElementById('at-qr');
            cap.classList.add('hidden'); ph.classList.add('hidden'); qrEl.classList.add('hidden');
            setTimeout(() => {
                if (!attract.on) return;
                document.getElementById('at-cap-kicker').textContent = shot.kicker || '';
                document.getElementById('at-cap-title').innerHTML = titleCaseHTML(shot.title || '');
                document.getElementById('at-cap-text').textContent = shot.text || '';
                document.getElementById('at-cap-src').textContent = shot.source ? 'Source: ' + shot.source : '';
                const im = document.getElementById('at-cap-img'), cr = document.getElementById('at-cap-credit');
                const image = shot.imagePlaceholder ? '' : shot.image;   // no real photo yet: show none (no "photo coming soon" stand-in)
                const imgSrc = tourPhotoURL(image, v => { if (attract.on && im.dataset.want === image) im.src = v; });
                im.dataset.want = image || '';
                if (image) {
                    if (imgSrc) im.src = imgSrc; else im.removeAttribute('src');
                    im.hidden = false;
                    im.classList.toggle('placeholder', !!shot.imagePlaceholder);
                    cr.textContent = shot.imageCredit ? 'Photo: ' + shot.imageCredit : '';
                } else { im.hidden = true; im.removeAttribute('src'); cr.textContent = ''; }
                qrEl.innerHTML = (shot.qr || []).map(q => `<div class="qr" style="--qc:${q.color}"><b>${q.title}</b><span>${q.sub}</span><img src="${q.img}" alt="QR code: ${q.title}"></div>`).join('');
                if (shot.qr) qrEl.classList.remove('hidden');
                if (shot.title || shot.text || shot.kicker) cap.classList.remove('hidden');   // a fly-over leg of a saved tour has none
                if (image) ph.classList.remove('hidden');
            }, attract.loading ? 0 : 650);   // the first overlay is already up when the loading screen lifts
        }

        // Loading screen (#loading): covers the page until the terrain, aerial photos and building
        // textures are in (the tour is built and frozen at t = 0 behind it, so every texture is
        // already on the GPU when it lifts); then the tour starts. A 45 s cap lets a slow
        // connection through with whatever has arrived.
        function loadingItems() {
            const ctx = contextTextures, base = baseTextures.satellite;
            const bOK = () => {
                if (!window.RASCH_BUILDINGS3D) return true;
                if (!B3 || !buildingsGroup || !buildingsGroup.children.length || bldTexPending > 0) return false;
                return !wantHqBuildings() || !!(B3.sets.hq && B3.sets.hq.tex.length);
            };
            return [
                ['Terrain', !!(geodata.ready && geodataContext.ready)],
                ['aerial photos', !!(base && base.ready && ctx.ortho && ctx.ortho.ready && ctx.topo && ctx.topo.ready)],
                ['buildings', bOK()],
            ];
        }
        function watchLoading(expectTour) {
            const t0 = performance.now(), el = document.getElementById('loading');
            if (!el) { attract.loading = false; return; }
            const fill = document.getElementById('ld-fill'), msg = document.getElementById('ld-msg');
            let okFrames = 0;
            const iv = setInterval(() => {
                const items = loadingItems(), n = items.filter(i => i[1]).length;
                const waited = performance.now() - t0, timeout = waited > 45000;
                fill.style.width = Math.round(100 * (n + (expectTour && attract.on ? 0 : 0)) / (items.length + 1)) + '%';
                const next = items.find(i => !i[1]);
                msg.textContent = next ? 'Loading ' + next[0].toLowerCase() + '…' : 'Starting…';
                const ready = items.every(i => i[1]) && (!expectTour || (attract.on && attract.shots.length));
                okFrames = ready ? okFrames + 1 : 0;
                if ((okFrames >= 8 && waited > 900) || timeout) {   // ready for ~1 s: textures uploaded behind the screen
                    clearInterval(iv);
                    fill.style.width = '100%';
                    attract.loading = false;
                    el.classList.add('done');
                    setTimeout(() => el.remove(), 1200);
                }
            }, 120);
        }
        function startAttract() {
            if (attract.on || !camera) return;
            if (tourEd.open) tourEdClose();
            // Which tour: the editor's "Play" > one asked for by playTourNow (developer mode's shaft-by-shaft
            // tour) > the one starred for the title screen > data/render/tour.json `defaultTour` > the
            // built-in one (buildAttractShots).
            attract.tour = tourEd.playing ? tourEd.playing.tour : attract.request || kioskTour();
            attract.request = null;
            attract.saved = viewSnapshot();
            if (measureMode) setMeasureMode(false);
            attract.on = true;
            updatePoiScales.first = false;   // snap the site level of detail to the first shot (no fade-in from the old view)
            params.baseLayer = 'satellite'; params.showGhostApron = true; params.showPois = true;
            params.showContourLines = true;    // drawn only in the split view's blueprint pass
            params.showSides = false;          // no block walls: the tour shows continuous ground
            params.showGeology = false;        // the cut-face section would float over the lower hillside
            params.xrayUnderground = true; params.xrayOpacity = 1.0;   // crisp qanat in the blueprint pass
            if (attract.tour) {   // a saved tour: its first spot's scene from the start
                const sc0 = tourSpotScene(attract.tour, 0);
                applyScene(sc0, { build: false });
                attract.utSpot = 0; attract.revealMode = sc0.reveal;
                tourPreloadPhotos(attract.tour);
            }
            attract.capKey = undefined;
            scene.background = new THREE.Color(ATTRACT_BG);
            scene.fog = new THREE.Fog(ATTRACT_BG, 200, 900);
            cancelCameraURLWrite();   // never write the tour's camera into the shareable URL
            resetInspectorToEmpty(); setPanelMode('views'); closeAllModals();
            document.body.classList.remove('drawer-open');
            document.body.classList.add('attract');
            controls.enabled = false; stopCamAnim();
            // A wider, cinematic lens for the tour (the explore view's 14° telephoto can't hold
            // the town and the plateau 1.4 km behind it in one frame).
            camera.fov = ATTRACT_FOV; camera.far = 5000; camera.updateProjectionMatrix();
            rebuildFaded();   // into the tour's look (the board look's section drawing): cross-faded, no pop
            // the explore view's qanat fades out with the old model; the tour's section drawing starts hidden
            // and fades in with its first reveal (no flash of it at the explore view's fade level)
            qanatFade.k = 0; applyEffectiveSubsurfaceOpacity(); if (subsurfaceGroup) subsurfaceGroup.visible = false;
            onResize();
            attract.shots = buildAttractShots();
            buildAttractDots();
            attract.idx = -1; attract.pose = null;
            // The first shot is the starting position itself: no swoop in from the explore view (only a
            // restart after an idle spell glides in).
            attract.from = attract.loading ? null : { pos: camera.position.clone(), target: controls.target.clone() };
        }
        // Play this saved-format tour on the title-screen player now (it loops until the visitor takes over).
        function playTourNow(T) {
            if (attract.on) stopAttract();
            attract.request = T;
            startAttract();
        }
        function stopAttract() {
            if (!attract.on) return;
            attract.on = false; attract.activePoi = null; attract.manual = false;
            document.body.classList.remove('attract', 'attract-manual');
            viewRestore(attract.saved, { camera: false });   // the camera flies home below
            attract.tour = null;
            updateTourCut(0);
            if (subsurfaceGroup) subsurfaceGroup.visible = true;
            const div = document.getElementById('at-split'); if (div) div.classList.remove('show');
            // Hand the full set of controls back: a tour stopped halfway (touch, wheel or drag had taken
            // over, a pinch left half-way …) must not leave zoom/orbit restricted.
            controls.enabled = true;
            controls.enableZoom = controls.enableRotate = controls.enablePan = true;
            applyNavMode(); updateZoomClamp();
            rebuildFaded();   // back to the explore view's look: the tour's section drawing fades out
            onResize();
            flyTo(DEFAULT_CAM.pos.clone(), DEFAULT_CAM.target.clone(), 1400);
            document.querySelector('#attract .at-caption').classList.add('hidden');
            lastInteraction = performance.now();
            if (tourEd.playing) {   // the editor's "Play" ended: back to the editor, same spot
                const back = tourEd.playing; tourEd.playing = null;
                setTimeout(() => tourEdOpen(back), 0);
            }
        }
        const ATTRACT_TRANSITION_S = REDUCE_MOTION ? 0 : 3.0;   // the glide onto a shot's path
        // Per frame (from animate): drive the camera while the title screen runs, or start it
        // after the idle timeout. Returns true when it owns the camera this frame.
        // Haze of the tour. It scales with the camera's distance from what it looks at, so the visitor
        // zooming OUT (manual mode) pushes it away instead of washing the map out; never closer than
        // 500 m / 2.2 km (a low, close start used to fog the far landmarks away, then reveal them as
        // the camera pulled back: they "popped in").
        function updateTourFog(d) {
            if (!scene.fog) return;
            const u = 1 / metersPerUnitH();
            scene.fog.near = Math.max(d * 3, 500 * u); scene.fog.far = Math.max(d * 9, 2200 * u);
        }
        // A hidden tab must not run the tour on: the clock stops while it is hidden, and resumes where it left off.
        // The gap is measured between frames, not from visibilitychange: Firefox may run the first
        // frame after a tab switch before that event, which advanced the shot and then shifted its
        // clock into the future (negative tour time → no valid camera → only the sky colour).
        function shiftClocks(gap) {
            attract.shotStart += gap; if (attract.blendStart) attract.blendStart += gap; if (attract.pausedAt) attract.pausedAt += gap;
            if (camAnim) camAnim.t0 += gap;
            lastInteraction += gap;
        }
        document.addEventListener('visibilitychange', () => {
            if (!document.hidden && typeof onResize === 'function') onResize();   // the window may have changed while hidden
        });
        function updateAttract(now) {
            if (!attract.on) {
                if (params.attractMode && now - lastInteraction > ATTRACT_IDLE_MS && !annotateMode && !tourEd.open) startAttract();
                if (!attract.on) return false;
            }
            if (attract.manual) {   // the visitor is looking around; resume after a quiet spell
                if (now - lastInteraction > ATTRACT_MANUAL_IDLE_MS) attractResume();
                else { updateTourFog(camera.position.distanceTo(controls.target)); return false; }
            }
            const shots = attract.shots;
            if (!shots.length) return true;
            if (attract.loading) { attract.shotStart = now; attract.blendStart = now; }   // the loading screen is up: hold at t = 0
            let shot = shots[attract.idx];
            if (attract.idx < 0 || (now - attract.shotStart) / 1000 > shot.dur) {
                if (attract.idx >= 0 && attract.pose) attract.from = { pos: attract.pose.pos.clone(), target: attract.pose.target.clone() };
                attract.idx = (attract.idx + 1) % shots.length;
                attract.shotStart = now; attract.blendStart = now;
                shot = shots[attract.idx];
                attract.capKey = undefined;
            }
            const secs = Math.max(0, (now - attract.shotStart) / 1000);
            updateAttractDots(secs);   // current dot + its progress
            if (shot.userTour) userTourStep(shot, secs);   // a saved tour: each spot brings its own scene
            const cc = attractCaptionAt(shot, secs);
            // enlarge the POI we're flying past (a station's, during its hold)
            attract.activePoi = cc.live && cc.st.poiId && poiTourExpands(cc.st.poiId) ? cc.st.poiId : (shot.poiId || null);
            if (cc.key !== attract.capKey) { attract.capKey = cc.key; setAttractCaption(cc.cap); }
            const p = attractPose(shot, secs);
            const k = ATTRACT_TRANSITION_S ? Math.min(1, (now - (attract.blendStart || attract.shotStart)) / 1000 / ATTRACT_TRANSITION_S) : 1;
            attract.pose = k < 1 && attract.from ? camBlend(attract.from, p, k, 0.25) : p;
            camera.position.copy(attract.pose.pos);
            controls.target.copy(attract.pose.target);
            camera.lookAt(attract.pose.target);
            updateTourFog(attract.pose.pos.distanceTo(attract.pose.target));
            return true;
        }
        // How far the current shot's reveal is open (0 = closed, 1 = fully revealed).
        function attractRevealAt(now) {
            const shot = attract.shots[attract.idx];
            if (shot && shot.userTour) return userTourRevealAt(shot, ((attract.manual ? attract.pausedAt : now) - attract.shotStart) / 1000);
            if (!shot || !shot.reveal || attract.revealDone) return 0;   // the cut-through plays once per visit
            const t = ((attract.manual ? attract.pausedAt : now) - attract.shotStart) / 1000, k = shot.reveal;
            let r = k[k.length - 1][1];
            if (t <= k[0][0]) r = k[0][1];
            else for (let i = 0; i < k.length - 1; i++) {
                const [t0, v0] = k[i], [t1, v1] = k[i + 1];
                if (t <= t1) { r = v0 + (v1 - v0) * easeInOut((t - t0) / (t1 - t0)); break; }
            }
            if (r > 0.5) attract.revealOpen = true;
            else if (attract.revealOpen && r <= 0.02 && t > k[1][0]) attract.revealDone = true;   // it has opened and closed again
            return r;
        }
        function setAttractPass(pass) {
            const bp = pass === 'blueprint';
            surfaceOnly.forEach(o => { o.visible = !bp; });
            shaftCovers.list.forEach(g => { g.visible = !bp && shaftCovers.k > 0.01; });   // surface features: not in the blueprint half
            shaftMarkers.list.forEach(g => { g.visible = !bp && shaftMarkers.k > 0.01; });
            blueprintOnly.forEach(o => { o.visible = bp; });
            if (subsurfaceGroup) subsurfaceGroup.visible = bp;   // the qanat is only revealed beneath
            scene.background.set(bp ? BLUEPRINT.bg : ATTRACT_BG);
            if (scene.fog) scene.fog.color.set(bp ? BLUEPRINT.bg : ATTRACT_BG);
            if (skyDome) skyDome.visible = !bp;
        }
        // How a shot reveals the qanat: a saved tour per spot; the built-in one by the panel option
        // ('mixed': the wide qanat shot slices the whole landscape, close-ups dig a trench).
        function attractRevealMode(shot) {
            if (shot.userTour) return attract.revealMode || 'none';
            return params.attractReveal === 'mixed' ? (shot.wide ? 'slice' : 'cut') : params.attractReveal;
        }
        function renderAttractFrame(now) {
            ensureSky().position.copy(camera.position);
            const r = attractRevealAt(now);
            attract.lastReveal = r;   // (the shaft markers step aside while the cut is open)
            const div = document.getElementById('at-split');
            const el = renderer.domElement, w = el.clientWidth, h = el.clientHeight;
            const shot = attract.shots[attract.idx] || {};
            const rmode = attractRevealMode(shot);
            if (rmode !== 'split' || r < 0.001) {
                // Terrain cut: one normal render; the trench / slice + exposed qanat do the reveal.
                if (div) div.classList.remove('show');
                updateTourCut(r, rmode);
                setAttractPass('surface');
                // from afar only the site label marks the place (no outline) — unless a saved tour's spot shows the qanat
                updateQanatFade(now, r > 0.02 || (!!shot.userTour && params.showQanat));
                renderer.render(scene, camera);
                return;
            }
            updateTourCut(0);
            const f = 1 - r * (1 - (shot.splitTo || 0.42));
            if (f >= 0.999) {
                setAttractPass('surface');
                renderer.render(scene, camera);
                if (div) div.classList.remove('show');
                return;
            }
            const sx = Math.round(w * Math.max(0, f));
            renderer.setScissorTest(true);
            setAttractPass('surface');
            renderer.setScissor(0, 0, sx, h); renderer.render(scene, camera);
            setAttractPass('blueprint');
            renderer.setScissor(sx, 0, w - sx, h); renderer.render(scene, camera);
            renderer.setScissorTest(false);
            setAttractPass('surface');   // leave the scene in its normal state between frames
            if (div) { div.style.left = sx + 'px'; div.classList.add('show'); }
        }
        // --- Title-tour terrain cut: a trench opened in front of the qanat ---------------
        // Four clipping planes (clipIntersection) remove the ground inside a box that spans
        // the qanat's length, from the qanat line (cutZ) to zFront; strata-coloured walls —
        // same layer maths as the geology section — close the trench, and the x-ray shafts
        // and gallery read against the back wall. `r` (0..1) slides the back wall from the
        // front edge to the qanat line, so the ground is "cut away" towards it.
        const tourCut = { planes: null, on: false, mats: [], walls: null, lastKey: '' };
        // [surface, w, g, m, k, base] at (x, z): the standard strata (strataColumnYs, from
        // data/geology.json). board: g is the water line instead (the board draws the
        // water-bearing sandstone down to it).
        function strataColumn(x, z, bottom, board) {
            const base = bottom != null ? bottom : params.baseY;
            const sT = getTerrainHeight(x, z), C = strataColumnYs(x, sT, base);
            return [sT, C.w, board ? C.wl : C.g, C.m, C.k, base].map(v => Math.max(v, base));
        }
        function buildTrenchWalls(xmin, xmax, cutZ, zFront, bottom, slice) {
            const C = strataColors(), cols = [C.weath, C.sand, C.marl, C.ko, C.km], BD = geologyDetailedNow();
            const pos = [], col = [], pats = [];
            // [[top, bottom, colour, pattern], …] at one point of a wall
            const bandsAt = (x, z) => {
                const c = strataColumn(x, z, bottom, BD);
                if (BD) return boardBands(c).filter(([, , k]) => !BOARD_BANDS[k].skip).map(([t, b, k]) => [t, b, new THREE.Color(BOARD_BANDS[k].c).toArray(), BOARD_BANDS[k].pat]);
                return cols.map((cc, j) => [c[j], c[j + 1], cc, 0]);
            };
            const wall = pts => {   // pts: [{x,z}, ...] along the wall
                const colsAt = pts.map(p => bandsAt(p.x, p.z));
                for (let i = 0; i < pts.length - 1; i++) {
                    const a = pts[i], b = pts[i + 1], A = colsAt[i], B = colsAt[i + 1];
                    for (let band = 0; band < A.length; band++) {
                        const a0 = A[band][0], a1 = A[band][1], b0 = B[band][0], b1 = B[band][1];
                        if (a0 - a1 < 0.005 && b0 - b1 < 0.005) continue;
                        pos.push(a.x, a0, a.z, a.x, a1, a.z, b.x, b0, b.z, b.x, b0, b.z, a.x, a1, a.z, b.x, b1, b.z);
                        for (let q = 0; q < 6; q++) { col.push(...A[band][2]); pats.push(A[band][3]); }
                    }
                }
            };
            const line = (x0, z0, x1, z1, n) => Array.from({ length: n + 1 }, (_, i) => ({ x: x0 + (x1 - x0) * i / n, z: z0 + (z1 - z0) * i / n }));
            if (slice) {
                // Slice: only the section face, across the whole landscape (one column / ~12 m).
                wall(line(xmin, cutZ, xmax, cutZ, Math.min(400, Math.ceil((xmax - xmin) * metersPerUnitH() / 12))));
                const g = new THREE.BufferGeometry();
                g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
                g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
                g.setAttribute('pat', new THREE.Float32BufferAttribute(pats, 1));
                return g;
            }
            wall(line(xmin, cutZ, xmax, cutZ, 90));       // back wall: the section along the qanat
            wall(line(xmin, cutZ, xmin, zFront, 24));     // side walls
            wall(line(xmax, cutZ, xmax, zFront, 24));
            wall(line(xmin, zFront, xmax, zFront, 60));   // front wall (seen when orbiting round)
            // Trench floor, in the colour of whichever stratum it cuts (marl at this depth).
            const fc = BD ? new THREE.Color(BOARD.marl).toArray() : C.marl;
            pos.push(xmin, bottom, cutZ, xmax, bottom, cutZ, xmin, bottom, zFront,
                     xmax, bottom, cutZ, xmax, bottom, zFront, xmin, bottom, zFront);
            for (let q = 0; q < 6; q++) { col.push(fc[0] * 0.8, fc[1] * 0.8, fc[2] * 0.8); pats.push(0); }
            const g = new THREE.BufferGeometry();
            g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
            g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
            g.setAttribute('pat', new THREE.Float32BufferAttribute(pats, 1));
            return g;
        }
        // mode 'cut': a trench in front of the qanat (x-range of the qanat, ~90 m deep toward the
        // camera). mode 'slice': ONE section across the WHOLE landscape — everything south of
        // the qanat line (terrain, context, buildings) is removed and the strata face runs the
        // full width; the cut sweeps in from the landscape's southern edge.
        function updateTourCut(r, mode) {
            const slice = mode === 'slice';
            const on = r > 0.01 && lastBasePts.length >= 2;
            // (Re)collect the clip targets after each model / buildings rebuild.
            if (!tourCut.mats.length || !tourCut.mats[0].__alive || tourCut.bBuild !== buildingsBuild) {
                if (tourCut.on) tourCut.mats.forEach(m => { m.clippingPlanes = null; m.needsUpdate = true; });
                tourCut.mats = [];
                modelGroup.traverse(o => { if (o.userData && o.userData.tourClip && o.material) tourCut.mats.push(o.material); });
                if (buildingsGroup) buildingsGroup.children.forEach(o => tourCut.mats.push(o.material));
                tourCut.mats.forEach(m => { m.__alive = true; });
                tourCut.bBuild = buildingsBuild;
                tourCut.on = false; tourCut.lastKey = '';
                if (tourCut.walls) { tourCut.walls.parent && tourCut.walls.parent.remove(tourCut.walls); tourCut.walls.geometry.dispose(); tourCut.walls = null; }
            }
            if (!tourCut.planes) tourCut.planes = [new THREE.Plane(), new THREE.Plane(), new THREE.Plane(), new THREE.Plane()];
            if (on !== tourCut.on) {
                tourCut.on = on;
                tourCut.mats.forEach(m => { m.clippingPlanes = on ? tourCut.planes : null; m.clipIntersection = true; m.needsUpdate = true; });
                if (tourCut.walls) tourCut.walls.visible = on;
            }
            if (!on) return;
            const xs = lastBasePts.map(p => p.x), zs = lastBasePts.map(p => p.z);
            let xmin = Math.min(...xs) - 3, xmax = Math.max(...xs) + 3, zFront = Math.max(...zs) + 9;
            if (slice) {   // the whole context block
                const B = CONTEXT_BBOX, a = geoToScene(B.north, B.west), b = geoToScene(B.south, B.east);
                xmin = Math.min(a.x, b.x) - 1; xmax = Math.max(a.x, b.x) + 1; zFront = Math.max(a.z, b.z) + 1;
            }
            const cutZFinal = xsecRouteZ + 0.4;
            // Dig only ~12 m below the lowest gallery floor, not down to the scene base.
            let bottom = Math.min(...lastBasePts.map(p => p.y)) - metersToYDepth(12);
            const cutZ = zFront - easeInOut(Math.min(1, r)) * (zFront - cutZFinal);
            if (slice) {   // the section crosses the valley too: reach below its lowest ground
                let lo = Infinity;
                for (let i = 0; i <= 60; i++) lo = Math.min(lo, getTerrainHeight(xmin + (xmax - xmin) * i / 60, cutZFinal));
                bottom = Math.min(bottom, lo - metersToYDepth(15));
            }
            const P = tourCut.planes;
            P[0].set(new THREE.Vector3(0, 0, -1), cutZ);     // clipped where z > cutZ …
            P[1].set(new THREE.Vector3(0, 0, 1), -zFront);   // … and z < zFront …
            P[2].set(new THREE.Vector3(-1, 0, 0), xmin);     // … and x > xmin …
            P[3].set(new THREE.Vector3(1, 0, 0), -xmax);     // … and x < xmax (clipIntersection)
            const key = mode + cutZ.toFixed(2);
            if (key !== tourCut.lastKey) {
                tourCut.lastKey = key;
                const g = buildTrenchWalls(xmin, xmax, cutZ, zFront, bottom, slice);
                if (!tourCut.walls) {
                    tourCut.walls = new THREE.Mesh(g, geologyDetailedNow() ? boardMat({ vertexColors: true, side: THREE.DoubleSide }, 'attr')
                        : new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
                    tourCut.walls.renderOrder = 2; tourCut.walls.raycast = () => {};
                    modelGroup.add(tourCut.walls);
                } else { tourCut.walls.geometry.dispose(); tourCut.walls.geometry = g; }
                tourCut.walls.visible = true;
            }
        }
        // Title screen, visitor in control: the automatic camera pauses (the shot's clock
        // freezes, so reveals and captions hold) and OrbitControls take over.
        const ATTRACT_MANUAL_IDLE_MS = 45000;
        function attractTakeControl() {
            attract.manual = true;
            attract.pausedAt = performance.now();
            controls.enabled = true;
            document.body.classList.add('attract-manual');
        }
        function attractResume() {
            if (!attract.manual) return;
            const now = performance.now();
            attract.shotStart += now - attract.pausedAt;   // continue the shot where it paused …
            attract.from = { pos: camera.position.clone(), target: controls.target.clone() };
            attract.blendStart = now;                       // … gliding back onto its path
            attract.manual = false;
            controls.enabled = false;
            document.body.classList.remove('attract-manual');
        }
        export { ATTRACT_FOV, surfaceOnly, blueprintOnly, BLUEPRINT, ATTRACT_BG, skyDome, ensureSky, attract,
            markInteraction, buildAttractShots, attractPose, attractCaptionAt, watchLoading, startAttract,
            playTourNow, stopAttract, shiftClocks, updateAttract, attractRevealAt, attractRevealMode, renderAttractFrame, tourCut,
            attractTakeControl, attractResume };
