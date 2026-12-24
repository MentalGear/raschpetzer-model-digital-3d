        // A view of 0 × 0 (a background tab, a minimised window, a collapsing layout) is ignored: it
        // would make the camera's aspect NaN and leave only the background colour on screen until the
        // next resize. animate() re-syncs whenever the canvas and its container disagree.
        let _canvasBox = null;
        const canvasBox = () => _canvasBox || (_canvasBox = document.getElementById('canvas-container'));
        function onResize() {
            const c = canvasBox(), w = c.clientWidth, h = c.clientHeight;
            if (w < 2 || h < 2) return;
            camera.aspect = w / h;
            camera.updateProjectionMatrix();
            renderer.setSize(w, h);
        }
        const _rsSize = new THREE.Vector2();
        function keepCanvasSized() {
            const c = canvasBox();
            renderer.getSize(_rsSize);
            if ((c.clientWidth !== _rsSize.x || c.clientHeight !== _rsSize.y || !isFinite(camera.aspect)) && c.clientWidth >= 2 && c.clientHeight >= 2) onResize();
        }

        let _lastFrameAt = 0;
        const _goodPos = new THREE.Vector3(), _goodTgt = new THREE.Vector3();
        function animate() {
            requestAnimationFrame(animate);
            const now = performance.now();
            if (_lastFrameAt && now - _lastFrameAt > 1000) shiftClocks(now - _lastFrameAt - 16);   // tab hidden / stalled: resume where it left off
            _lastFrameAt = now;
            frameNow = now;
            keepCanvasSized();
            flushRebuild();   // one model rebuild for all the slider moves since the last frame
            if (camAnim) {
                const k = camAnim.dur > 0 ? Math.min(1, (now - camAnim.t0) / camAnim.dur) : 1;
                const q = camBlend({ pos: camAnim.fromP, target: camAnim.fromT }, { pos: camAnim.toP, target: camAnim.toT }, k);
                camera.position.copy(q.pos); controls.target.copy(q.target);
                if (k >= 1) camAnim = null;
                _readoutDirty = true;
                if (!_camURLPending) _camURLPendingSince = now;
                _camURLPending = true; _camURLLastChange = now;
            }
            updateFlow(now);
            // Scroll the shared water ripple normal so the PBR gallery reads as flowing.
            if (waterMats.length && TEX.water) TEX.water.offset.y = -(now * 0.00012) % 1;
            if (measureMode) updateMeasureOverlay();
            updateHitboxOverlay();
            updateCutawayPlane();   // keep the look-inside cut facing the camera
            updateXsecCutawayPlane();   // keep the qanat cross-section cut on the correct side (and following, if enabled)
            updateSelectionDismiss();
            if (!updateAttract(now)) controls.update();
            declutterBoardLabels();   // the title-screen tour owns the camera while it runs
            const cp = camera.position, ct = controls.target;   // never let one bad frame leave the camera at NaN
            if (isFinite(cp.x + cp.y + cp.z + ct.x + ct.y + ct.z)) { _goodPos.copy(cp); _goodTgt.copy(ct); }
            else if (_goodPos.lengthSq()) { cp.copy(_goodPos); ct.copy(_goodTgt); camera.lookAt(ct); }
            camera.updateMatrixWorld();
            updatePoiScales();         // POI markers: constant screen size or model size × slider
            updateShaftCovers(now);    // the shaft heads' real covers, up close
            updateShaftMarkers(now);   // the shaft heads' markers, at the site
            if (geodata.ready) updateWalkway();   // visitor routes (title tour, or the panel's "Visitor routes")
            updateSelectionMarker();   // billboard + constant screen size, from this frame's camera
            updateBuildingFade();      // buildings between the camera and its target dissolve
            updateEdgeFade();          // the town context fades into the background at its border
            if (!attract.on) {
                updateQanatFade(now, params.showQanat);
                if (tourEd.open && skyDome) skyDome.position.copy(camera.position);
            }
            updateVillaLook(now);
            fadeApply(now);
            if (attract.on) renderAttractFrame(now); else renderer.render(scene, camera);
            fadeRestore();
            // Camera readout: throttled repaint (~10 Hz) driven by OrbitControls 'change'
            // events and the fly-to animation above.
            if (_readoutDirty && now - _readoutLastPaint > 100) {
                updateCameraReadout();
                _readoutDirty = false;
                _readoutLastPaint = now;
            }
            // Shareable camera URL: debounced, not throttled — written once the camera has sat
            // still for 3s since its last 'change' ... OR after 5s of this pending burst
            // regardless, whichever comes first. The second clause is the actual fix for a real
            // bug: OrbitControls' damping decay is FRAME-count-based, not wall-clock-based, so
            // after a fast/large drag (or on a slower/lower-fps device) it can keep dispatching
            // negligible 'change' events for many seconds — each one re-arming the first-clause
            // 3s timer, so on its own that clause could starve forever and never write. The hard
            // 5s cap guarantees a write happens soon after the interaction, even mid-coast.
            if (_camURLPending && !attract.on && (now - _camURLLastChange > 3000 || now - _camURLPendingSince > 5000)) {
                setCameraURL();
                _camURLPending = false;
            }
        }

        init();
        animate();
