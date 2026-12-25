        import { params, DEFAULT_PARAMS, PARAM_CONTROLS, hydrateControlsHook, tourEd } from './params.js';
        import { SSOT, SHAFTS, val } from './data.js';
        import { applyTerrainOpacity, applyXrayMode, rebuildFaded, applyEffectiveSubsurfaceOpacity } from './fades.js';
        import { geodata, QSCALE, geoToScene, getTerrainHeight, metersToYDepth } from './geodata.js';
        import { sceneBackgroundColor, sceneZToLat, sceneXToLon } from './theme-board.js';
        import { camera, scene, controls } from './init.js';
        import { poiGroups, metersPerUnitH } from './poi.js';
        import { DEFAULT_CAM, easeInOut, camSet, updateZoomClamp } from './camera.js';
        import { skyDome, attract, buildAttractShots, attractPose, attractCaptionAt, attractRevealMode } from './attract.js';
        import { teToast } from './tour-editor.js';
        // --- Camera paths set by hand (camera path editor) ---------------------------------
        // A path = keyframes captured from the normal camera controls. Stored as data in
        // geographic terms — lat / lon / metres above ground — so it survives changes to the
        // map window, vertical exaggeration or the W↔E flip:
        //   { lookAt: 'site' | 'keys', style: 'smooth' | 'straight', duration: s,
        //     keys: [{ lat, lon, agl, via?, look?: { lat, lon, agl } }] }
        // Source: the editor's draft in this browser (localStorage) if any, else data/render/tour.json.
        // Playback guards: constant speed along the path (arc length), eased start/stop,
        // never lower than TOUR_MIN_AGL_M above the ground, no roll.
        const TOUR_MIN_AGL_M = 20;
        const TOUR_DRAFT_KEY = 'rasch-tour-path-';
        function tourPathData(name) {
            try { const d = localStorage.getItem(TOUR_DRAFT_KEY + name); if (d) return JSON.parse(d); } catch (e) {}
            const t = SSOT.tour && SSOT.tour.paths && SSOT.tour.paths[name];
            return t ? JSON.parse(JSON.stringify(t)) : null;
        }
        function geoKeyToScene(k) {
            const sc = geoToScene(k.lat, k.lon);
            return new THREE.Vector3(sc.x, getTerrainHeight(sc.x, sc.z) + (k.agl || 0) * metersToYDepth(1), sc.z);
        }
        function sceneToGeoKey(v) {
            const r6 = x => Math.round(x * 1e6) / 1e6;
            return { lat: r6(sceneZToLat(v.z)), lon: r6(sceneXToLon(v.x)),
                     agl: Math.round((v.y - getTerrainHeight(v.x, v.z)) / metersToYDepth(1) * 10) / 10 };
        }
        function buildPathCurve(pts, style) {
            if (style === 'straight') {
                const cp = new THREE.CurvePath();
                for (let i = 0; i < pts.length - 1; i++) cp.add(new THREE.LineCurve3(pts[i], pts[i + 1]));
                return cp;
            }
            return new THREE.CatmullRomCurve3(pts, false, 'centripetal');
        }
        // Build a tour shot from a stored path (null if there is none / it's too short).
        function tourPathShot(name, sitePos) {
            const P = tourPathData(name);
            if (!P || !P.keys || P.keys.length < 2 || !geodata.ready) return null;
            const pts = P.keys.map(geoKeyToScene);
            const curve = buildPathCurve(pts, P.style);
            // Look targets: the site, or per key (via points borrow their neighbours').
            let looks = null;
            if (P.lookAt === 'keys') {
                const lk = P.keys.map(k => k.look && !k.via ? geoKeyToScene(k.look) : null);
                for (let i = 0; i < lk.length; i++) if (!lk[i]) {
                    let a = i - 1; while (a >= 0 && !lk[a]) a--;
                    let b = i + 1; while (b < lk.length && !lk[b]) b++;
                    const A = a >= 0 ? lk[a] : null, B = b < lk.length ? lk[b] : null;
                    lk[i] = A && B ? A.clone().lerp(B, (i - a) / (b - a)) : (A || B || sitePos).clone();
                }
                looks = new THREE.CatmullRomCurve3(lk, false, 'centripetal');
            }
            const ym = metersToYDepth(1), u = 1 / metersPerUnitH();
            const siteAim = sitePos.clone().add(new THREE.Vector3(0, 20 * u, 0));
            // --- timeline: legs (eased travel between stops) and holds ---------------------------
            // A key with `hold` seconds makes the camera ease to a stop there, linger, and ease away
            // (an optional `station` name gives it its own dot on the title screen, `poiId` makes
            // that POI's orb the active one during the hold). Legs are timed per stretch
            // ('segments': every key-to-key stretch takes duration / stretches seconds) or by arc
            // length ('speed'); the path's `duration` is the TRAVEL time, holds come on top.
            const n = P.keys.length - 1, T = Math.max(4, +P.duration || 30), segMode = P.timing === 'segments';
            const smooth = P.style !== 'straight';
            let knot;   // each key's position in the parameter space posAt() takes
            if (segMode && smooth) knot = P.keys.map((_, i) => i);
            else if (smooth) { const L = curve.getLengths(n * 50), tot = L[L.length - 1] || 1; knot = P.keys.map((_, i) => L[i * 50] / tot); }
            else { const L = curve.getCurveLengths(), tot = L[L.length - 1] || 1; knot = [0, ...L.map(x => x / tot)]; }
            const posAt = p => !smooth ? curve.getPoint(Math.min(1, Math.max(0, p)))
                : segMode ? curve.getPoint(Math.min(1, Math.max(0, p / n))) : curve.getPointAt(Math.min(1, Math.max(0, p)));
            const keySpace = p => {   // parameter -> position in key units (for the per-key look targets)
                for (let i = 0; i < n; i++) if (p <= knot[i + 1] + 1e-9) return i + (knot[i + 1] > knot[i] ? (p - knot[i]) / (knot[i + 1] - knot[i]) : 0);
                return n;
            };
            const openLookPt = P.openLook && P.lookAt !== 'keys' ? geoKeyToScene(P.openLook) : null;
            const holdOf = i => Math.max(0, +P.keys[i].hold || 0);
            const breaks = [0]; for (let i = 1; i < n; i++) if (holdOf(i) > 0) breaks.push(i); breaks.push(n);
            const tl = []; let tcur = 0;
            if (holdOf(0) > 0) { tl.push({ hold: true, t0: 0, t1: holdOf(0), a: 0 }); tcur = holdOf(0); }
            for (let j = 0; j < breaks.length - 1; j++) {
                const a = breaks[j], b = breaks[j + 1];
                const d = segMode ? (b - a) * T / n : (knot[b] - knot[a]) * T;
                tl.push({ t0: tcur, t1: tcur + d, a, b }); tcur += d;
                if (holdOf(b) > 0) { tl.push({ hold: true, t0: tcur, t1: tcur + holdOf(b), a: b }); tcur += holdOf(b); }
            }
            const total = Math.max(4, tcur);
            // When the camera arrives at / leaves each key (used to time what grows along the way, e.g. the walkway)
            const keyTimes = P.keys.map((_, i) => {
                const h = tl.find(e => e.hold && e.a === i);
                if (h) return { arrive: h.t0, leave: h.t1 };
                const sp = tl.find(e => !e.hold && e.a <= i && i <= e.b);   // the travel span containing key i
                if (!sp) return { arrive: 0, leave: total };
                const f = knot[sp.b] > knot[sp.a] ? (knot[i] - knot[sp.a]) / (knot[sp.b] - knot[sp.a]) : 0;
                const x = Math.acos(1 - 2 * Math.min(1, Math.max(0, f))) / Math.PI;   // invert the cosine ease
                const t = sp.t0 + (sp.t1 - sp.t0) * x;
                return { arrive: t, leave: t };
            });
            const stations = [];
            P.keys.forEach((k, i) => {
                if (!k.station) return;
                const h = tl.find(e => e.hold && e.a === i);
                if (h) { if (h.t0 > 0.01) stations.push({ label: k.station, at: h.t0, until: h.t1, poiId: k.poiId || null }); }
                else if (i > 0) {   // a spot the camera flies past without stopping: its own dot, active while passing
                    const at = Math.max(0.5, keyTimes[i].arrive - (+k.lead || 5));   // the spot is in view a few seconds before the camera reaches its key
                    stations.push({ label: k.station, at, until: at + 7, poiId: k.poiId || null });
                }
            });
            // The foot path (data/render/tour.json walkway.caption): described while it is drawn on the ground.
            const W = name === 'town' && SSOT.tour && SSOT.tour.walkway;
            if (W && W.caption && keyTimes[W.fromKey]) {
                const end = keyTimes[W.toKey] ? keyTimes[W.toKey].arrive : total;
                const at = Math.max(keyTimes[W.fromKey].leave, ...stations.filter(x => x.at < end).map(x => x.until));
                if (end - at > 2) stations.push({ label: W.caption.title || W.label || 'On foot', at, until: end, poiId: null, cap: Object.assign({ kicker: 'On foot' }, W.caption) });
            }
            const sampleT = secs => {
                const sec = Math.min(total, Math.max(0, secs));
                const e = tl.find(x => sec <= x.t1) || tl[tl.length - 1];
                let p;
                if (e.hold) p = knot[e.a];
                else { const x = e.t1 > e.t0 ? (sec - e.t0) / (e.t1 - e.t0) : 1; p = knot[e.a] + (knot[e.b] - knot[e.a]) * (0.5 - 0.5 * Math.cos(Math.PI * x)); }
                const pos = posAt(p);
                pos.y = Math.max(pos.y, getTerrainHeight(pos.x, pos.z) + TOUR_MIN_AGL_M * ym);
                let target;
                if (looks) target = looks.getPoint(Math.min(1, keySpace(p) / n));
                else {
                    target = siteAim.clone(); target.y -= pos.distanceTo(target) * 0.1;
                    // Opening composition: until key `openLook.untilKey` the camera looks at its own point
                    // (the aerial view over the town) and turns toward the site as the flight goes on.
                    if (openLookPt) {
                        const x = Math.min(1, keySpace(p) / Math.max(0.01, +P.openLook.untilKey || 1)), f = 1 - x * x * (3 - 2 * x);
                        if (f > 0) target.lerp(openLookPt, f);
                    }
                }
                return { pos, target };
            };
            // sample(e): e = 0..1 of the whole timeline (editor scrubber / route preview)
            return { sample: e => sampleT(e * total), sampleT, curve, dur: total, userPath: name, stations, keyTimes };
        }

        // =====================================================================================
        // Saved tours + the tour editor (Tools → 🎥 Tour editor)
        // =====================================================================================
        // A tour is a list of SPOTS. Each spot has a camera (where it is and what it looks at, in
        // geographic terms like the camera paths above), how long the camera lingers there, and the
        // flight time from the previous spot. A "tour stop" also has the caption the title screen
        // shows (small heading, title, text, photo), a highlighted point and, optionally, the
        // directions QR codes; a "fly-over" only shapes the flight.
        // Its SCENE — what the model shows: the right panel's options, plus how the qanat is
        // revealed during the stop — is stored as the changes made AT that spot (`ov`); everything
        // else carries over from the spots before it, so a new or inserted spot starts with the
        // previous spot's scene. While editing, the normal right panel IS the selected spot's scene.
        // Tours live in this browser (localStorage; added photos in IndexedDB) and travel as .json
        // files (export / import, photos packed in). One can be starred to play on this browser's
        // title screen; data/render/tour.json `defaultTour` (same format as one exported tour) makes one the
        // default everywhere. Without either, the title screen plays the built-in tour.
        const TOURS_KEY = 'rasch-tours-v1';
        const TOUR_SCENE_KEYS = ['baseLayer', 'showContourLines', 'contourSpacing', 'overlay', 'showPaths', 'showPois', 'poiScale',
            'poiScreenSize', 'poiDeclutter', 'mountainName', 'showWalkTown', 'showWalkParking', 'showQanat', 'showGeology', 'showDip',
            'xrayUnderground', 'xrayOpacity', 'diameterRealism', 'undergroundOpacity', 'showAux', 'showSounding', 'showOverflow',
            'showSteps', 'showResearchStatus', 'showPerched', 'showVilla', 'showXsec', 'showSides', 'showGhostApron', 'showBuildings',
            'buildingsSeeThrough', 'otherBuildings', 'contextEdgeFade', 'showHiresInset', 'hiresInsetTint', 'terrainCullBack',
            'frontMarginM', 'frontMarginSymmetric', 'clipCenterline', 'terrainOpacity', 'surround', 'vExag',
            'showVillaWater', 'geologyDetailed', 'qanatDetailed', 'contourHeights', 'labelShafts', 'labelDepths', 'labelPlaces', 'labelContours', 'showShaftMarkers'];
        // Applied without rebuilding the model (per frame, or by their own appliers).
        const SCENE_LIVE_KEYS = new Set(['poiScale', 'poiScreenSize', 'poiDeclutter', 'mountainName', 'showWalkTown', 'showWalkParking',
            'showQanat', 'xrayUnderground', 'xrayOpacity', 'undergroundOpacity', 'buildingsSeeThrough', 'otherBuildings', 'contextEdgeFade',
            'terrainOpacity', 'showShaftMarkers']);
        // The control that shows each scene option (from the option registry), for the editor's marks.
        const TOUR_KEY_CONTROLS = Object.fromEntries(Object.entries(PARAM_CONTROLS)
            .filter(([, key]) => TOUR_SCENE_KEYS.includes(key)).map(([id, key]) => [key, id]));
        const TOUR_REVEALS = [['none', 'Nothing cut away'], ['cut', 'Trench along the qanat'], ['slice', 'Slice through the landscape'], ['split', 'Split screen (surface | beneath)']];
        // The QR codes the tour shows (the built-in overview and any saved stop with "QR codes" on).
        const TOUR_QR = [{ img: 'assets/poi/qr-site.svg', title: 'Raschpëtzer site', sub: 'Walking directions to the visitor gallery', color: '#ffb938' },
            { img: 'assets/poi/qr-parking.svg', title: 'Car park', sub: 'Driving directions · then a short walk', color: '#4fe3a8' }];

        // --- Scenes: a set of panel options -----------------------------------------------------
        const sceneClone = v => v === undefined ? undefined : JSON.parse(JSON.stringify(v));
        const sceneEq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
        function sceneSnapshot() { const o = {}; for (const k of TOUR_SCENE_KEYS) o[k] = sceneClone(params[k]); return o; }
        // The explore view as the title screen and the tour editor find it, and give it back.
        function viewSnapshot() {
            return { scene: sceneSnapshot(), fov: camera.fov, far: camera.far, bg: scene.background,
                pos: camera.position.clone(), target: controls.target.clone() };
        }
        function viewRestore(sv, opts = {}) {
            sv = sv || {};
            if (sv.scene) applyScene(sv.scene, { build: false });
            camera.fov = sv.fov || camera.fov; camera.far = sv.far || 1000; camera.updateProjectionMatrix();
            scene.background = sv.bg || new THREE.Color(sceneBackgroundColor());
            scene.fog = null;
            if (skyDome) skyDome.visible = false;
            if (opts.camera !== false && sv.pos) camSet(sv.pos, sv.target);
        }
        // What a saved tour starts from: the title screen's own look (as startAttract sets it), qanat hidden.
        function tourBaseScene() {
            const o = {}; for (const k of TOUR_SCENE_KEYS) o[k] = sceneClone(DEFAULT_PARAMS[k]);
            Object.assign(o, { baseLayer: 'satellite', showGhostApron: true, showPois: true, showContourLines: false, showSides: false,
                showGeology: false, xrayUnderground: true, xrayOpacity: 1.0, showQanat: false });
            o.reveal = 'none';
            return o;
        }
        // The scene at spot i: the tour's start, plus every change made at spots 0..i.
        function tourSpotScene(T, i) {
            const o = tourBaseScene();
            for (let j = 0; j <= Math.min(i, T.spots.length - 1); j++) {
                const ov = T.spots[j].ov || {};
                for (const k in ov) if (k === 'reveal' || TOUR_SCENE_KEYS.includes(k)) o[k] = sceneClone(ov[k]);
            }
            return o;
        }
        // Put a scene on screen: params, the panel's controls, one model rebuild if anything needs it.
        function applyScene(sc, opts = {}) {
            let rebuild = false;
            for (const k of TOUR_SCENE_KEYS) {
                if (!(k in sc) || sceneEq(params[k], sc[k])) continue;
                if (params[k] && typeof params[k] === 'object') Object.assign(params[k], sceneClone(sc[k])); else params[k] = sc[k];
                if (!SCENE_LIVE_KEYS.has(k)) rebuild = true;
            }
            if (hydrateControlsHook) hydrateControlsHook();
            const show = (id, on) => { const e = document.getElementById(id); if (e) e.style.display = on ? '' : 'none'; };
            show('grp-contours', params.showContourLines); show('grp-poi-opts', params.showPois);
            show('row-xray-opacity', params.xrayUnderground); show('row-hires-inset-tint', params.showHiresInset);
            show('legend-research-status', params.showResearchStatus);
            if (rebuild && opts.build !== false) { rebuildFaded(); updateZoomClamp(); }
            applyTerrainOpacity(params.terrainOpacity); applyXrayMode(); applyEffectiveSubsurfaceOpacity();
            return rebuild;
        }

        // --- The library (this browser) ---------------------------------------------------------
        const tourUid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
        function toursLoad() {
            try { const d = JSON.parse(localStorage.getItem(TOURS_KEY) || 'null'); if (d && Array.isArray(d.tours)) return d; } catch (e) {}
            return { v: 1, activeId: null, tours: [] };
        }
        function toursSave() {
            try { localStorage.setItem(TOURS_KEY, JSON.stringify(tourEd.lib)); tourEd.saveFailed = false; return true; }
            catch (e) { tourEd.saveFailed = true; teToast('This browser refused to save (storage full?) — export the tour to keep it'); return false; }
        }
        // The tour the title screen plays: starred here > data/render/tour.json `defaultTour` > (null =) built-in.
        function kioskTour() {
            const lib = toursLoad(), t = lib.tours.find(x => x.id === lib.activeId);
            if (t && t.spots && t.spots.length) return t;
            const d = SSOT.tour && SSOT.tour.defaultTour;
            return d && Array.isArray(d.spots) && d.spots.length ? d : null;
        }

        // --- Photos: added ones are kept in IndexedDB (localStorage is too small), referenced "idb:<id>"
        const tourPhotoCache = new Map();
        let _photoDB = null;
        function photoDB() {
            if (!_photoDB) _photoDB = new Promise((res, rej) => {
                if (!window.indexedDB) { rej(new Error('no IndexedDB')); return; }
                const rq = indexedDB.open('rasch-tour-photos', 1);
                rq.onupgradeneeded = () => rq.result.createObjectStore('p');
                rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error);
            });
            return _photoDB;
        }
        function photoTx(mode, fn) {
            return photoDB().then(db => new Promise((res, rej) => {
                const tx = db.transaction('p', mode), rq = fn(tx.objectStore('p'));
                tx.oncomplete = () => res(rq && rq.result); tx.onerror = () => rej(tx.error);
            }));
        }
        async function photoStore(dataURL) {
            const id = tourUid('ph');
            tourPhotoCache.set(id, dataURL);
            try { await photoTx('readwrite', st => st.put(dataURL, id)); } catch (e) { return dataURL; }   // no IndexedDB: keep it inline
            return 'idb:' + id;
        }
        function tourPhotoURL(src, onReady) {
            if (!src || typeof src !== 'string') return '';
            if (!src.startsWith('idb:')) return src;
            const id = src.slice(4);
            if (tourPhotoCache.has(id)) return tourPhotoCache.get(id);
            photoTx('readonly', st => st.get(id)).then(v => { if (v) { tourPhotoCache.set(id, v); if (onReady) onReady(v); } }).catch(() => {});
            return '';
        }
        function tourPreloadPhotos(T) { (T.spots || []).forEach(s => { if (s.photo) tourPhotoURL(s.photo.src); }); }
        async function photoInline(src) {
            if (!src || !src.startsWith('idb:')) return src || '';
            const id = src.slice(4);
            if (tourPhotoCache.has(id)) return tourPhotoCache.get(id);
            try { return (await photoTx('readonly', st => st.get(id))) || ''; } catch (e) { return ''; }
        }
        function photoFromFile(file) {   // scaled to ≤ 1600 px, JPEG
            return new Promise((res, rej) => {
                const url = URL.createObjectURL(file), img = new Image();
                img.onload = () => {
                    const k = Math.min(1, 1600 / Math.max(img.width, img.height)), c = document.createElement('canvas');
                    c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
                    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
                    URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', 0.85));
                };
                img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('not an image')); };
                img.src = url;
            });
        }

        // --- Playback: a saved tour as ONE title-screen shot ------------------------------------
        function spotCamScene(s) { return { pos: geoKeyToScene(s.cam.pos), look: geoKeyToScene(s.cam.look || s.cam.pos) }; }
        // Per spot: when the flight to it starts, when the camera arrives, when it leaves.
        function userTourTimes(T) {
            const legStart = [], arrive = [], leave = [];
            let t = 0;
            T.spots.forEach((s, i) => {
                legStart.push(t);
                if (i) t += Math.max(0.5, +s.travel || 5);
                arrive.push(t); t += Math.max(0, +s.linger || 0); leave.push(t);
            });
            return { legStart, arrive, leave, total: Math.max(1, t) };
        }
        // When a spot "starts" in playback: shortly before the camera arrives (its dot, its caption,
        // "Play from here").
        function userTourSpotStart(tm, i) {
            const lead = i ? Math.min(2.5, (tm.arrive[i] - tm.legStart[i]) * 0.5) : 0;
            return Math.max(0, tm.arrive[i] - lead);
        }
        function userTourShot(T) {
            const S = T && T.spots;
            if (!S || !S.length || !geodata.ready) return null;
            const P = S.map(spotCamScene), n = S.length - 1;
            const posC = n ? new THREE.CatmullRomCurve3(P.map(p => p.pos), false, 'centripetal') : null;
            const lookC = n ? new THREE.CatmullRomCurve3(P.map(p => p.look), false, 'centripetal') : null;
            const tm = userTourTimes(T), ym = metersToYDepth(1);
            const along = secs => {   // where along the spots (0..n) the camera is at `secs`: eased legs, still during lingers
                for (let i = 0; i <= n; i++) {
                    if (secs <= tm.arrive[i]) {
                        if (!i) return 0;
                        const x = Math.min(1, Math.max(0, (secs - tm.legStart[i]) / Math.max(0.01, tm.arrive[i] - tm.legStart[i])));
                        return i - 1 + (0.5 - 0.5 * Math.cos(Math.PI * x));
                    }
                    if (secs <= tm.leave[i]) return i;
                }
                return n;
            };
            const sampleT = secs => {
                const p = along(Math.min(tm.total, Math.max(0, secs)));
                const pos = n ? posC.getPoint(p / n) : P[0].pos.clone(), target = n ? lookC.getPoint(p / n) : P[0].look.clone();
                pos.y = Math.max(pos.y, getTerrainHeight(pos.x, pos.z) + TOUR_MIN_AGL_M * ym);
                return { pos, target };
            };
            const stations = [];
            S.forEach((s, i) => {
                if (s.type === 'fly') return;
                const ph = s.photo || {};
                stations.push({ label: s.title || 'Stop ' + (stations.length + 1), at: userTourSpotStart(tm, i),
                    until: Math.max(tm.leave[i], tm.arrive[i] + 0.5), poiId: s.poiId || null, spot: i,
                    cap: { kicker: s.kicker || '', title: s.title || '', text: s.text || '', image: ph.src || '', imageCredit: ph.credit || '',
                        imagePlaceholder: !!ph.placeholder, qr: s.qr ? TOUR_QR : null } });
            });
            // "Keep the caption until the next stop" (default): the caption stays through the fly-overs after it.
            stations.forEach((st, k) => {
                if (S[st.spot].keepCap === false) return;
                const nx = stations[k + 1];
                st.until = Math.max(st.until, nx ? nx.at : tm.total);
            });
            const routeOn = {};
            ['showWalkTown', 'showWalkParking'].forEach(k => { routeOn[k] = S.map((_, i) => !!tourSpotScene(T, i)[k]); });
            return { userTour: T, sampleT, sample: e => sampleT(e * tm.total), dur: tm.total, stations, times: tm, routeOn,
                keyTimes: S.map((_, i) => ({ arrive: tm.arrive[i], leave: tm.leave[i] })), title: '', kicker: '', text: '' };
        }
        function userTourSpotIndex(shot, secs) {
            const ls = shot.times.legStart; let i = 0;
            for (let j = 1; j < ls.length; j++) if (secs >= ls[j]) i = j;
            return i;
        }
        function userTourSpotAt(shot, t) { return shot.userTour.spots[userTourSpotIndex(shot, t)] || {}; }
        // A spot's scene comes on as the flight TO it starts.
        function userTourStep(shot, secs) {
            const i = userTourSpotIndex(shot, secs);
            if (i === attract.utSpot) return;
            attract.utSpot = i;
            const sc = tourSpotScene(shot.userTour, i);
            attract.revealMode = sc.reveal;
            applyScene(sc);
        }
        // The qanat is revealed during a stop's linger (when it is long enough), in the stop's way.
        function userTourRevealAt(shot, t) {
            const i = userTourSpotIndex(shot, t), s = shot.userTour.spots[i];
            if (!s || s.type === 'fly' || !attract.revealMode || attract.revealMode === 'none') return 0;
            const a = shot.times.arrive[i], b = shot.times.leave[i];
            if (b - a < 2.5) return 0;
            const ramp = Math.min(1.8, (b - a) / 3), k = Math.min((t - a - 0.2) / ramp, (b - t) / ramp);
            return easeInOut(Math.min(1, Math.max(0, k)));
        }
        // A route that comes on at a spot draws itself during the flight to that spot.
        function userTourRouteProgress(shot, key, t) {
            const on = shot.routeOn[key];
            if (!on) return 0;
            const i = userTourSpotIndex(shot, t);
            if (!on[i]) return 0;
            let j = i; while (j > 0 && on[j - 1]) j--;
            if (j === 0) return 1;
            const a = shot.times.legStart[j], b = shot.times.arrive[j], k = Math.min(1, Math.max(0, (t - a) / Math.max(0.5, b - a)));
            return k * k * (3 - 2 * k);
        }

        // --- Tours made from other things ---------------------------------------------------------
        const siteGeoLook = () => {
            const sp = (poiGroups.find(p => p.site) || { group: { position: DEFAULT_CAM.target } }).group.position;
            return sceneToGeoKey(sp.clone().add(new THREE.Vector3(0, 20 / metersPerUnitH(), 0)));
        };
        // Keep only the changes: drop every wanted value a spot already inherits.
        function tourMinimize(spots) {
            const cur = tourBaseScene();
            spots.forEach(s => {
                const ov = {}, want = s.want || s.ov || {};
                for (const k in want) if (!sceneEq(cur[k], want[k])) { ov[k] = sceneClone(want[k]); cur[k] = sceneClone(want[k]); }
                s.ov = ov; delete s.want;
            });
            return spots;
        }
        // The built-in title tour as spots (for "Copy"): the town flight's keys, then one stop per shot.
        // The built-in shots' slow orbits become still lingers.
        function tourFromBuiltIn() {
            const prevTour = attract.tour; attract.tour = null;
            const shots = buildAttractShots(true);
            attract.tour = prevTour;
            const spots = [], geo = v => sceneToGeoKey(v), W = SSOT.tour && SSOT.tour.walkway;
            const photoOf = (src, credit, ph) => src && !ph ? { src, credit: credit || '' } : null;   // stand-in photos are not copied
            shots.forEach(sh => {
                if (sh.keyTimes && sh.sampleT) {   // the town flight (data/render/tour.json paths.town)
                    const P = tourPathData('town') || { keys: [] };
                    let lastCap = null;
                    P.keys.forEach((k, i) => {
                        const kt = sh.keyTimes[i], pose = sh.sampleT(kt.arrive), first = i === 0, walk = !!(W && i > W.fromKey);
                        // Its caption: exactly what the tour shows as the camera arrives (attractCaptionAt).
                        // A key becomes a stop when it is a station, or where a new caption comes on (the foot path's).
                        const ks = k.station ? (sh.stations || []).find(x => x.label === k.station) : null;
                        const cc = attractCaptionAt(sh, ks ? ks.at + 0.01 : first ? 0 : Math.max(0, kt.arrive - 0.05)), c = cc.cap || {};
                        const stop = first || !!ks || (!!(cc.st && cc.st.cap) && cc.key !== lastCap);
                        if (stop) lastCap = cc.key;
                        spots.push({ type: stop ? 'stop' : 'fly',
                            kicker: stop ? c.kicker || '' : '', title: stop ? c.title || '' : '', text: stop ? c.text || '' : '',
                            photo: stop ? photoOf(c.image, c.imageCredit, c.imagePlaceholder) : null,
                            poiId: k.poiId || '', qr: false, cam: { pos: { lat: k.lat, lon: k.lon, agl: k.agl }, look: geo(pose.target) },
                            linger: Math.max(0, +k.hold || 0) || (first ? 3 : 0),
                            travel: i ? Math.max(1, Math.round((kt.arrive - sh.keyTimes[i - 1].leave) * 10) / 10) : 4,
                            want: { otherBuildings: walk ? 'none' : 'full', showWalkTown: walk } });
                    });
                } else if (sh.path && sh.sample) {   // the app's own town flight (no stored path)
                    const N = 6, c0 = (sh.caps && sh.caps[0]) || {};
                    for (let i = 0; i <= N; i++) {
                        const p = attractPose(sh, sh.dur * i / N);
                        spots.push({ type: i ? 'fly' : 'stop', kicker: i ? '' : c0.kicker || '', title: i ? '' : c0.title || '', text: i ? '' : c0.text || '',
                            photo: i ? null : photoOf(c0.image, c0.imageCredit, c0.imagePlaceholder), poiId: '', qr: false,
                            cam: { pos: geo(p.pos), look: geo(p.target) }, linger: i ? 0 : 3, travel: Math.round(sh.dur / N * 10) / 10,
                            want: { otherBuildings: i > 2 ? 'none' : 'full', showWalkTown: i > 2 } });
                    }
                } else {   // a stop: the qanat, a point of interest, the overview
                    const p = attractPose(sh, sh.dur * 0.45);
                    const rv = sh.reveal ? attractRevealMode(sh) : 'none';
                    spots.push({ type: 'stop', kicker: sh.kicker || '', title: sh.title || '', text: (sh.text || '') + (sh.source ? ` (Source: ${sh.source})` : ''),
                        photo: photoOf(sh.image, sh.imageCredit, sh.imagePlaceholder), poiId: sh.poiId || '', qr: !!sh.qr,
                        cam: { pos: geo(p.pos), look: geo(p.target) }, linger: Math.max(2, Math.round(sh.dur - 3)), travel: 4,
                        want: { reveal: rv, otherBuildings: 'none', showWalkTown: !!sh.overview, showWalkParking: !!sh.overview } });
                }
            });
            spots.forEach(s => { s.id = tourUid('s'); });
            return { id: 'builtin', name: 'Built-in tour', created: Date.now(), updated: Date.now(), spots: tourMinimize(spots) };
        }
        // The shaft-by-shaft tour (developer mode, "Guided tour"): one stop per shaft in survey order, each
        // framed as the old guided tour framed it (a little west of and well south of its head, looking
        // at it), with the shaft's facts as the caption. Played by the title-screen player (playTourNow).
        function tourFromShafts() {
            const list = SHAFTS.filter(s => s.modelPos).slice().sort((a, b) => (a.order || 0) - (b.order || 0));
            const spots = list.map((rec, i) => {
                const p = rec.geo ? geoToScene(rec.geo.lat, rec.geo.lon) : { x: rec.modelPos.x * QSCALE, z: rec.modelPos.z * QSCALE };
                const sy = getTerrainHeight(p.x, p.z), depth = val(rec.depthM), floor = val(rec.floorElevM);
                const text = [rec.notes, depth != null ? `Depth ${depth} m.` : '', floor != null ? `Gallery floor at ${floor} m above sea level.` : '']
                    .filter(Boolean).join(' ');
                return { id: tourUid('s'), type: 'stop', kicker: `Shaft ${i + 1}/${list.length}`, title: rec.id, text, photo: null, poiId: '', qr: false,
                    cam: { pos: sceneToGeoKey(new THREE.Vector3(p.x - 6, sy + 10, p.z + 26)), look: sceneToGeoKey(new THREE.Vector3(p.x, sy - 1, p.z)) },
                    linger: 5, travel: i ? 2 : 4, ov: {} };
            });
            return { id: 'shafts', name: 'Shaft by shaft', spots };
        }
        // An old camera path (the former path editor / data/render/tour.json paths.town) as a tour.
        function tourFromPath(P, name) {
            const look = siteGeoLook(), n = Math.max(1, (P.keys || []).length - 1);
            return { name: name || 'Camera path', spots: (P.keys || []).map((k, i) => ({ type: i === 0 || k.station ? 'stop' : 'fly',
                title: k.station || '', poiId: k.poiId || '', cam: { pos: { lat: k.lat, lon: k.lon, agl: k.agl }, look: P.lookAt === 'keys' && k.look ? k.look : look },
                linger: +k.hold || 0, travel: Math.max(1, (+P.duration || 30) / n), ov: {} })) };
        }
        // Anything read from a file: keep only what a tour can hold, with sane values.
        function tourSanitize(t) {
            if (!t || !Array.isArray(t.spots)) return null;
            const num = (v, d, lo, hi) => Math.min(hi, Math.max(lo, Number.isFinite(+v) ? +v : d));
            const geoOK = g => g && Number.isFinite(+g.lat) && Number.isFinite(+g.lon) && Math.abs(+g.lat) <= 90 && Math.abs(+g.lon) <= 180;
            const geoV = (g, agl) => ({ lat: +g.lat, lon: +g.lon, agl: num(g.agl, agl, -500, 5000) });
            const photoOK = src => typeof src === 'string' && (/^data:image\/(jpeg|png|webp|gif);base64,/.test(src) || /^assets\/[\w\-./]+$/.test(src));
            const sceneOK = ov => {
                const o = {};
                if (!ov || typeof ov !== 'object') return o;
                for (const k of TOUR_SCENE_KEYS) {
                    if (!(k in ov)) continue;
                    const d = DEFAULT_PARAMS[k], v = ov[k];
                    if (d && typeof d === 'object') { if (v && typeof v === 'object') { o[k] = {}; for (const sk in d) o[k][sk] = typeof v[sk] === typeof d[sk] ? v[sk] : d[sk]; } }
                    else if (typeof v === typeof d) o[k] = v;
                }
                if (TOUR_REVEALS.some(r => r[0] === ov.reveal)) o.reveal = ov.reveal;
                return o;
            };
            const spots = t.spots.filter(s => s && s.cam && geoOK(s.cam.pos)).map(s => ({
                id: tourUid('s'), type: s.type === 'fly' ? 'fly' : 'stop',
                kicker: String(s.kicker || '').slice(0, 120), title: String(s.title || '').slice(0, 200), text: String(s.text || '').slice(0, 2000),
                photo: s.photo && photoOK(s.photo.src) ? { src: s.photo.src, credit: String(s.photo.credit || '').slice(0, 300), placeholder: !!s.photo.placeholder } : null,
                poiId: String(s.poiId || '').slice(0, 60), qr: !!s.qr, keepCap: s.keepCap !== false,
                cam: { pos: geoV(s.cam.pos, 50), look: geoOK(s.cam.look) ? geoV(s.cam.look, 0) : geoV(s.cam.pos, 0) },
                linger: num(s.linger, 0, 0, 600), travel: num(s.travel, 5, 0.5, 600), ov: sceneOK(s.ov) }));
            if (!spots.length) return null;
            return { id: tourUid('t'), name: String(t.name || 'Imported tour').slice(0, 80) || 'Imported tour', created: Date.now(), updated: Date.now(), spots };
        }
        export { geoKeyToScene, sceneToGeoKey, tourPathShot, TOUR_SCENE_KEYS, TOUR_KEY_CONTROLS, TOUR_REVEALS,
            TOUR_QR, sceneClone, sceneEq, sceneSnapshot, viewSnapshot, viewRestore, tourBaseScene, tourSpotScene,
            applyScene, tourUid, toursLoad, toursSave, kioskTour, photoStore, tourPhotoURL, tourPreloadPhotos,
            photoInline, photoFromFile, spotCamScene, userTourTimes, userTourSpotStart, userTourShot,
            userTourSpotIndex, userTourSpotAt, userTourStep, userTourRevealAt, userTourRouteProgress,
            tourFromBuiltIn, tourFromShafts, tourFromPath, tourSanitize };
