        import { params, REDUCE_MOTION, tourEd } from './params.js';
        import { MODEL_CONFIG } from './data.js';
        import { setCameraURL } from './selection.js';
        import { getTerrainHeight, metersToYDepth } from './geodata.js';
        import { camera, controls, renderer, modelGroup } from './init.js';
        import { lastBasePts, xsecRouteZ } from './model.js';
        import { updateCompass } from './context.js';
        import { metersPerUnitH } from './poi.js';
        import { attract } from './attract.js';
        // --- Camera helpers: default view + smooth fly-to ---
        const _cc = MODEL_CONFIG.camera || { position: [0, 20, 96], target: [2, 3, 0] };
        const DEFAULT_CAM = { pos: new THREE.Vector3(..._cc.position), target: new THREE.Vector3(..._cc.target) };
        let camAnim = null;
        // Every camera move goes through these: flyTo (an animated move; ms = 'auto' scales the time
        // with the distance), camSet (a cut), camBlend (one frame of a move, also the title tour's
        // glides). "Reduce motion" turns every move into a cut.
        const easeInOut = k => k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
        function flyMsFor(pos) {
            const dm = camera.position.distanceTo(pos) * metersPerUnitH();
            return Math.round(Math.min(2600, Math.max(700, 500 + dm * 1.6)));
        }
        function flyTo(pos, target, ms) {
            camAnim = { fromP: camera.position.clone(), toP: pos.clone(),
                        fromT: controls.target.clone(), toT: target.clone(),
                        t0: performance.now(), dur: REDUCE_MOTION ? 0 : ms === 'auto' ? flyMsFor(pos) : (ms || 700) };
            return camAnim.dur;
        }
        // From pose `from` to pose `to` at progress k (0..1). arc: lift the path over the terrain
        // by that share of the distance (the tour's long glides), instead of cutting through it.
        function camBlend(from, to, k, arc = 0) {
            const e = easeInOut(Math.min(1, Math.max(0, k)));
            const pos = from.pos.clone().lerp(to.pos, e), target = from.target.clone().lerp(to.target, e);
            if (arc) pos.y += Math.sin(Math.PI * e) * arc * from.pos.distanceTo(to.pos);
            return { pos, target };
        }
        function stopCamAnim() { camAnim = null; }
        // One frame of a flyTo (from animate).
        function stepCamAnim(now) {
            if (!camAnim) return;
            const k = camAnim.dur > 0 ? Math.min(1, (now - camAnim.t0) / camAnim.dur) : 1;
            const q = camBlend({ pos: camAnim.fromP, target: camAnim.fromT }, { pos: camAnim.toP, target: camAnim.toT }, k);
            camera.position.copy(q.pos); controls.target.copy(q.target);
            if (k >= 1) camAnim = null;
            noteCameraMoved(now);
        }
        function camSet(pos, target) {
            camAnim = null;
            camera.position.copy(pos); controls.target.copy(target); camera.lookAt(target);
            const damp = controls.enableDamping;   // one undamped update drops leftover drag inertia, which would drift the view
            controls.enableDamping = false; controls.update(); controls.enableDamping = damp;
        }
        // "Side" preset: edge-on side elevation (0° horizon) — the cross-section view — at the
        // same framing distance as the initial 45° view. (The 45° framing is initial-load only.)
        function resetView() {
            const t = DEFAULT_CAM.target.clone();
            const dist = DEFAULT_CAM.pos.distanceTo(t) || 120;
            flyTo(new THREE.Vector3(t.x, t.y, dist), t, 700);
        }
        // "Top view": look straight down on the qanat, keeping the current zoom distance.
        // A tiny 2° tilt off vertical avoids OrbitControls' gimbal singularity (view dir ∥
        // camera.up) and keeps north (−Z) at the top of the screen.
        function topView() {
            const target = DEFAULT_CAM.target.clone();
            const dist = camera.position.distanceTo(controls.target) || 120;
            // "Top" is a deliberate request for top-down, so relax the Normal-mode tilt clamp
            // (otherwise OrbitControls.update() snaps it back). The clamp is re-asserted the
            // moment the user resumes navigating — see the controls 'start' handler.
            controls.minPolarAngle = 0;
            const tilt = THREE.MathUtils.degToRad(2);
            const pos = new THREE.Vector3(
                target.x,
                target.y + dist * Math.cos(tilt),
                target.z + dist * Math.sin(tilt));
            flyTo(pos, target, 700);
        }
        // Preset camera angles, centred on the qanat, preserving the current zoom distance.
        // Azimuth convention matches the readout: 0° = viewed from +Z (south), looking north.
        // The info board's viewpoint: from the south-south-east, slightly above, the whole gallery in view.
        function boardView() {
            const P = lastBasePts;
            if (!P || !P.length) return presetView('north');
            const cx = P.reduce((a, q) => a + q.x, 0) / P.length, cy = P.reduce((a, q) => a + q.y, 0) / P.length;
            // a near-level, slightly diagonal view like the board's drawing; from the west like the board; the qanat fills ~3/4 of the width (at fov 14)
            const t = new THREE.Vector3(cx + (params.flipWE ? 3 : -3), cy + 1, xsecRouteZ), az = THREE.MathUtils.degToRad(params.flipWE ? 24 : -24), el = THREE.MathUtils.degToRad(11);
            const d = 46 * Math.tan(THREE.MathUtils.degToRad(7)) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * (camera.aspect < 2 ? 2 / Math.max(0.5, camera.aspect) : 1);
            flyTo(new THREE.Vector3(t.x + Math.sin(az) * Math.cos(el) * d, t.y + Math.sin(el) * d, t.z + Math.cos(az) * Math.cos(el) * d), t, 900);
        }
        function presetView(kind) {
            const target = DEFAULT_CAM.target.clone();
            const dist = camera.position.distanceTo(controls.target) || 120;
            const P = {
                iso:   { az:  35, el: 28 },   // three-quarter oblique
                north: { az:   0, el: 12 },   // camera south of the qanat, facing north
                south: { az: 180, el: 12 },
                east:  { az:  90, el: 12 },
                west:  { az: 270, el: 12 }
            }[kind] || { az: 35, el: 28 };
            const az = THREE.MathUtils.degToRad(P.az), el = THREE.MathUtils.degToRad(P.el);
            const h = dist * Math.cos(el);
            const pos = new THREE.Vector3(
                target.x + h * Math.sin(az),
                target.y + dist * Math.sin(el),
                target.z + h * Math.cos(az));
            flyTo(pos, target, 700);
        }

        // --- Camera navigation modes -------------------------------------------------------
        // Normal (default, general public): map-like. Left-drag / one-finger PANS; right-drag /
        // two-finger ROTATES + tilts; slower, calmer rotate; the vertical tilt is clamped to a
        // comfortable band so the model can't flip under the ground or go fully top-down. The
        // on-canvas nav pad (⟲ ⟳ tilt) gives keyboard-free axis rotation.
        // Power (opt-in): the original free orbit — left-drag rotates, right-drag pans, full tilt.
        const NORMAL_MIN_POLAR = 0, NORMAL_MAX_POLAR = Math.PI * 0.5;   // allow full top-down; never under the ground
        function applyNavMode() {
            if (!controls || !THREE.MOUSE) return;
            const normal = params.navMode !== 'power';
            const M = THREE.MOUSE, T = THREE.TOUCH;
            if (normal) {
                controls.mouseButtons = { LEFT: M.PAN, MIDDLE: M.DOLLY, RIGHT: M.ROTATE };
                controls.touches = { ONE: T.PAN, TWO: T.DOLLY_ROTATE };
                controls.rotateSpeed = 0.45;                 // calmer, less "spinny"
                controls.minPolarAngle = NORMAL_MIN_POLAR;   // ~22° — free navigation never goes fully top-down
                controls.maxPolarAngle = NORMAL_MAX_POLAR;   // level horizon — never under the ground
            } else {
                controls.mouseButtons = { LEFT: M.ROTATE, MIDDLE: M.DOLLY, RIGHT: M.PAN };
                controls.touches = { ONE: T.ROTATE, TWO: T.DOLLY_PAN };
                controls.rotateSpeed = 0.6;                  // slower drag-rotate (was 1.0)
                controls.minPolarAngle = 0;                  // full tilt, incl. top-down
                controls.maxPolarAngle = Math.PI / 2;
            }
            document.body.classList.toggle('nav-normal', normal);
            const hint = document.getElementById('instructions');
            if (hint && hint.firstChild) hint.firstChild.textContent = normal
                ? 'Drag to pan · right-drag (or two-finger) to rotate · scroll to zoom · click a shaft for info'
                : 'Drag to rotate · ⌘/Ctrl+drag or right-drag to pan · scroll to zoom · click a shaft for info';
        }
        // Two-finger touch gesture exclusivity (Normal nav mode only, where two fingers is
        // TOUCH.DOLLY_ROTATE): the vendored OrbitControls blends pinch-dolly and rotate from
        // the SAME two-finger move unconditionally, which reads as jittery — a slightly-off
        // pinch also rotates the view. Freeze both axes for a small ~6px deadzone while the
        // gesture's direction is unclear, classify it from whichever moved more (finger-to-
        // finger distance = pinch, midpoint = rotate), then lock enableZoom/enableRotate to
        // that ONE axis for the rest of the gesture — "whichever gesture starts first wins".
        // The touchmove listener runs in the CAPTURE phase so the gating takes effect before
        // OrbitControls' own (bubble-phase) touchmove handler processes the same event.
        function setupTouchGestureExclusivity() {
            const dom = renderer.domElement;
            const CLASSIFY_PX = 6;
            let active = false, classified = false, dist0 = 0, mid0 = null;
            const twoTouchState = touches => {
                const dx = touches[0].pageX - touches[1].pageX, dy = touches[0].pageY - touches[1].pageY;
                return { dist: Math.hypot(dx, dy),
                    mid: { x: (touches[0].pageX + touches[1].pageX) / 2, y: (touches[0].pageY + touches[1].pageY) / 2 } };
            };
            const end = () => {
                if (!active) return;
                active = false;
                controls.enableZoom = true; controls.enableRotate = true;   // restore for the next gesture / mouse wheel
            };
            dom.addEventListener('touchstart', ev => {
                if (ev.touches.length !== 2 || controls.touches.TWO !== THREE.TOUCH.DOLLY_ROTATE) return;
                active = true; classified = false;
                const s = twoTouchState(ev.touches);
                dist0 = s.dist; mid0 = s.mid;
            }, { passive: true });
            dom.addEventListener('touchmove', ev => {
                if (!active || classified || ev.touches.length !== 2) return;
                const s = twoTouchState(ev.touches);
                const distDelta = Math.abs(s.dist - dist0);
                const midDelta = Math.hypot(s.mid.x - mid0.x, s.mid.y - mid0.y);
                if (distDelta < CLASSIFY_PX && midDelta < CLASSIFY_PX) {
                    controls.enableZoom = false; controls.enableRotate = false;   // direction unclear yet: freeze
                    return;
                }
                classified = true;
                controls.enableZoom = distDelta >= midDelta;
                controls.enableRotate = !controls.enableZoom;
            }, { capture: true, passive: true });
            dom.addEventListener('touchend', end);
            dom.addEventListener('touchcancel', end);
        }
        // On-canvas nav pad: rotate/tilt the camera around the orbit target by a fixed step.
        // Immediate orbit step (per-frame) around the target — used by the hold-to-move nav pad.
        function orbitBy(dTheta, dPhi) {
            if (!controls) return;
            const off = camera.position.clone().sub(controls.target);
            const sph = new THREE.Spherical().setFromVector3(off);
            sph.theta += dTheta;
            const lo = controls.minPolarAngle + 0.001, hi = controls.maxPolarAngle - 0.001;
            sph.phi = Math.max(lo, Math.min(hi, sph.phi + dPhi));
            sph.makeSafe();
            off.setFromSpherical(sph);
            camera.position.copy(controls.target).add(off);
            controls.update();
        }
        // Continuous rotate/tilt while a nav-pad arrow is held (RAF loop; stops on release).
        let _navHold = null, _navRAF = null;
        function navTick() {
            if (!_navHold) { _navRAF = null; return; }
            if (_navHold.lift) liftBy(_navHold.lift); else orbitBy(_navHold.dTheta, _navHold.dPhi);
            _navRAF = requestAnimationFrame(navTick);
        }
        function startNavHold(dTheta, dPhi) { _navHold = { dTheta, dPhi }; if (!_navRAF) _navRAF = requestAnimationFrame(navTick); }
        function stopNavHold() { _navHold = null; }
        function startLiftHold(k) { _navHold = { lift: k }; if (!_navRAF) _navRAF = requestAnimationFrame(navTick); }
        // Raise / lower the camera and its target together (tour editor height buttons). The step grows
        // with the height above the ground (~1.2 % a frame), never below 2 m above the ground.
        function liftBy(k) {
            const ym = metersToYDepth(1), P = camera.position, g = getTerrainHeight(P.x, P.z);
            let dy = k * Math.max(0.25, Math.abs((P.y - g) / ym) * 0.012) * ym;
            if (P.y + dy < g + 2 * ym) dy = Math.min(0, g + 2 * ym - P.y);
            if (!dy) return;
            camAnim = null; P.y += dy; controls.target.y += dy; controls.update();
        }

        // --- Zoom-to-pointer: dolly toward the mouse cursor instead of the orbit target ---
        // three r128's vendored OrbitControls has no `zoomToCursor` option, so when it's
        // absent we replace the wheel handler: raycast the pointer onto the model, then
        // move BOTH the camera and the orbit target toward that world point by the same
        // fraction (so orbiting after zooming still feels natural), scaled by the zoom step.
        // Base zoom-distance clamps (surround=1); maxDistance grows with `surround` so the
        // physically-larger block (item 2) still fits comfortably at full zoom-out.
        const BASE_MIN_DISTANCE = 25, BASE_MAX_DISTANCE = 400;
        function updateZoomClamp() {
            if (!controls) return;
            if (tourEd.open) { controls.minDistance = 0.2; controls.maxDistance = 3000; return; }
            controls.minDistance = BASE_MIN_DISTANCE;
            // The qanat is a fixed on-screen size regardless of `surround`, so the far clamp
            // must never drop below the base (else at 0.2× it collapses to ~80 and traps the
            // camera short of the ~120 default framing distance). Only GROW it above 1×.
            controls.maxDistance = BASE_MAX_DISTANCE * Math.max(1, params.surround);
            const d = camera.position.distanceTo(controls.target);
            const clamped = Math.min(controls.maxDistance, Math.max(controls.minDistance, d));
            if (clamped !== d) {
                const dir = new THREE.Vector3().subVectors(camera.position, controls.target).setLength(clamped);
                camera.position.copy(controls.target).add(dir);
            }
        }

        function setupZoomToCursor() {
            if (controls.zoomToCursor !== undefined) { controls.zoomToCursor = true; return; }
            const dom = renderer.domElement;
            const zRaycaster = new THREE.Raycaster();
            const zNdc = new THREE.Vector2();
            function pointerWorldPoint(ev) {
                const r = dom.getBoundingClientRect();
                zNdc.x = ((ev.clientX - r.left) / r.width) * 2 - 1;
                zNdc.y = -((ev.clientY - r.top) / r.height) * 2 + 1;
                zRaycaster.setFromCamera(zNdc, camera);
                const hits = zRaycaster.intersectObjects(modelGroup.children, true)
                    .filter(h => h.object.type === 'Mesh');
                if (hits.length) return hits[0].point;
                // Fall back to intersecting the y=target.y ground plane under the cursor.
                const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -controls.target.y);
                const pt = new THREE.Vector3();
                return zRaycaster.ray.intersectPlane(plane, pt) ? pt : null;
            }
            dom.addEventListener('wheel', ev => {
                ev.preventDefault();
                ev.stopPropagation();
                camAnim = null;
                // Respect the same OrbitControls.min/maxDistance clamps as native zoom
                // (item 9) — including the surround-scaled maxDistance.
                const minD = controls.minDistance, maxD = controls.maxDistance;
                const focus = pointerWorldPoint(ev);
                const step = Math.min(Math.abs(ev.deltaY) / 400, 0.6);
                const zoomIn = ev.deltaY < 0;
                const scale = zoomIn ? (1 - step) : (1 + step);
                const camToTarget = camera.position.distanceTo(controls.target);
                const newDist = Math.min(maxD, Math.max(minD, camToTarget * scale));
                const clampedScale = newDist / camToTarget;
                if (focus) {
                    // Shift camera + target toward the cursor's world point by the same
                    // fraction the distance is shrinking (or away from it, if zooming out).
                    const frac = 1 - clampedScale;
                    camera.position.lerp(focus, frac);
                    controls.target.lerp(focus, frac);
                }
                // Re-apply the distance change along the (possibly re-centred) view direction.
                const dir = new THREE.Vector3().subVectors(camera.position, controls.target);
                const dist = dir.length();
                const finalDist = Math.min(maxD, Math.max(minD, dist));
                dir.setLength(finalDist);
                camera.position.copy(controls.target).add(dir);
                controls.update();
            }, { passive: false, capture: true });
        }

        // --- Super-key (Ctrl/Cmd) + left-drag pans; plain left-drag still rotates. ---
        // three r128's vendored OrbitControls already builds this in: with the default
        // mouseButtons.LEFT = ROTATE, holding ctrlKey/metaKey/shiftKey during a left-drag
        // makes it pan instead (see onMouseDown's ROTATE case). Right-drag pans by default
        // too (mouseButtons.RIGHT = PAN). Nothing to wire up beyond the on-screen hint.

        // --- Camera readout (azimuth / elevation / distance) + "Level horizon" button ---
        let _readoutDirty = true, _readoutLastPaint = 0;
        // Shareable camera URL: debounced rather than throttled like the readout above — the
        // URL is only rewritten once the camera has been at rest for 3s (see
        // writeCameraURLWhenSettled), not continuously while navigating, since a URL rewrite is pure overhead
        // mid-drag and the shared link only matters once the user has settled on a view. See
        // setCameraURL/parseCameraFromURL.
        // _camURLPendingSince is the rising-edge timestamp (first 'change' of this pending
        // burst), separate from _camURLLastChange (the most recent one) — see the write
        // condition in writeCameraURLWhenSettled for why both are needed.
        let _camURLPending = false, _camURLLastChange = 0, _camURLPendingSince = 0;
        // The camera moved (a controls 'change' or a frame of a flyTo): repaint the readout, and
        // (re)arm the shareable-URL write.
        function noteCameraMoved(now) {
            _readoutDirty = true;
            if (!_camURLPending) _camURLPendingSince = now;
            _camURLPending = true; _camURLLastChange = now;
        }
        function cancelCameraURLWrite() { _camURLPending = false; }
        // Camera readout: throttled repaint (~10 Hz) driven by OrbitControls 'change'
        // events and the fly-to animation (from animate).
        function paintCameraReadout(now) {
            if (_readoutDirty && now - _readoutLastPaint > 100) {
                updateCameraReadout();
                _readoutDirty = false;
                _readoutLastPaint = now;
            }
        }
        // Shareable camera URL: debounced, not throttled — written once the camera has sat
        // still for 3s since its last 'change' ... OR after 5s of this pending burst
        // regardless, whichever comes first. The second clause is the actual fix for a real
        // bug: OrbitControls' damping decay is FRAME-count-based, not wall-clock-based, so
        // after a fast/large drag (or on a slower/lower-fps device) it can keep dispatching
        // negligible 'change' events for many seconds — each one re-arming the first-clause
        // 3s timer, so on its own that clause could starve forever and never write. The hard
        // 5s cap guarantees a write happens soon after the interaction, even mid-coast.
        function writeCameraURLWhenSettled(now) {
            if (_camURLPending && !attract.on && (now - _camURLLastChange > 3000 || now - _camURLPendingSince > 5000)) {
                setCameraURL();
                _camURLPending = false;
            }
        }
        function updateCameraReadout() {
            const el = document.getElementById('camera-readout');
            if (!el) return;
            const off = new THREE.Vector3().subVectors(camera.position, controls.target);
            const dist = off.length();
            const azimuthRad = Math.atan2(off.x, off.z);              // 0° = looking from +Z (south)
            const azimuthDeg = (THREE.MathUtils.radToDeg(azimuthRad) + 360) % 360;
            const elevationDeg = THREE.MathUtils.radToDeg(Math.asin(THREE.MathUtils.clamp(off.y / (dist || 1), -1, 1)));
            el.textContent = 'Azimuth ' + azimuthDeg.toFixed(0) + '°  ·  Elevation ' +
                elevationDeg.toFixed(0) + '°  ·  Distance ' + dist.toFixed(1) + ' u';
        }
        function setupCameraReadout() {
            updateCameraReadout();
            updateCompassNeedle();
            controls.addEventListener('change', () => {
                noteCameraMoved(performance.now());
                updateCompassNeedle(); updateCompass();
            });
            // Re-assert the Normal-mode tilt clamp when the user starts navigating again (the
            // Top preset relaxes it for the top-down framing). No-op in Power mode.
            controls.addEventListener('start', () => {
                camAnim = null;   // the visitor grabbed the camera: stop any fly-to that would fight them
                if (params.navMode !== 'power' && !tourEd.open) {
                    controls.minPolarAngle = NORMAL_MIN_POLAR;
                    controls.maxPolarAngle = NORMAL_MAX_POLAR;
                }
            });
            document.getElementById('btn-level-horizon').addEventListener('click', levelHorizon);
            const cc = document.getElementById('compass');
            if (cc) cc.addEventListener('click', () => presetView('north'));
        }
        // Rotate the compass rose so the N arrow points to where north (−Z) is on screen.
        // rose rotation = the view azimuth (atan2(offX, offZ)); flipWE mirrors it.
        function updateCompassNeedle() {
            const rose = document.getElementById('compass-rose');
            if (!rose || !camera || !controls) return;
            const off = new THREE.Vector3().subVectors(camera.position, controls.target);
            let azimuthDeg = THREE.MathUtils.radToDeg(Math.atan2(off.x, off.z));
            if (params.flipWE) azimuthDeg = -azimuthDeg;
            rose.style.transform = 'rotate(' + azimuthDeg.toFixed(1) + 'deg)';
        }
        // "Level horizon": keep azimuth + distance, set elevation/pitch to 0° (camera.y ==
        // target.y), i.e. polar angle = 90°, animated via the existing flyTo.
        function levelHorizon() {
            const off = new THREE.Vector3().subVectors(camera.position, controls.target);
            const dist = off.length();
            const horiz = Math.hypot(off.x, off.z) || 1;
            const scale = dist / horiz;             // stretch the horizontal projection back out to `dist`
            const levelPos = new THREE.Vector3(
                controls.target.x + off.x * scale,
                controls.target.y,
                controls.target.z + off.z * scale);
            flyTo(levelPos, controls.target.clone(), 700);
        }
        export { DEFAULT_CAM, camAnim, easeInOut, flyTo, camBlend, stopCamAnim, stepCamAnim, camSet, resetView,
            topView, boardView, presetView, applyNavMode, setupTouchGestureExclusivity, orbitBy, startNavHold,
            stopNavHold, startLiftHold, liftBy, updateZoomClamp, setupZoomToCursor, cancelCameraURLWrite,
            paintCameraReadout, writeCameraURLWhenSettled, setupCameraReadout };
