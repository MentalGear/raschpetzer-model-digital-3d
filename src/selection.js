        import { params } from './params.js';
        import { COL, shaftById } from './data.js';
        import { shaftMeshes, spotMeshes, spotSelId, xsecMeshes, strataMeshes } from './fades.js';
        import { scene, camera, renderer, controls } from './init.js';
        import { lastBasePts } from './model.js';
        import { setPoiHighlight } from './poi.js';
        import { renderInfoPanel, renderStrataPanel, renderXsecPanel, renderQanatPanel } from './inspector.js';
        import { renderSpotPanel } from './panels.js';
        import { projectToScreen } from './tools.js';
        // Selection highlight: a single camera-facing ring, repositioned at the raycast hit
        // point of whatever was clicked (shaft, spring/villa, gallery cross-section hotspot) —
        // one mechanism for every inspectable type instead of type-specific highlight logic per
        // mesh. Lives directly on `scene` (not `modelGroup`) so it survives model rebuilds.
        let selectionMarker = null;
        function initSelectionMarker() {
            const geo = new THREE.RingGeometry(0.55, 0.78, 40);
            // Gold, not blue: blue is already the qanat's own colour (and close to groundwater's
            // cyan), so a blue ring on a blue gallery read as "part of the model", not "this is
            // selected". Reuses the app's existing annotationSel/measure gold (#ffd23f) — already
            // established elsewhere as the "this is the active/selected thing" accent — rather
            // than introducing a new colour with no other meaning in the palette.
            const mat = new THREE.MeshBasicMaterial({ color: COL.annotationSel || 0xffd23f, transparent: true, opacity: 0.95,
                depthTest: false, depthWrite: false, side: THREE.DoubleSide });
            selectionMarker = new THREE.Mesh(geo, mat);
            selectionMarker.renderOrder = 60;
            selectionMarker.visible = false;
            selectionMarker.raycast = () => {};   // never itself pickable
            scene.add(selectionMarker);
        }
        // opts.poiId: the selection IS a POI circle — its own rim turns gold (setPoiHighlight)
        // instead of drawing the ring; the (hidden) marker still tracks the circle's centre and
        // opts.worldRadius so the ✕ chip sits just above the circle's top edge.
        function selectAt(point, opts = {}) {
            if (!selectionMarker || !point) return;
            selectionMarker.position.copy(point);
            selectionMarker.visible = true;
            selectionMarker.material.visible = !opts.poiId;
            selectionMarker.userData.worldRadius = opts.worldRadius || 0;
            selectionMarker.userData.poiDisc = opts.poiDisc || null;
            setPoiHighlight(opts.poiId || null);
            updateSelectionMarker();
        }
        // Select a clicked/restored spot: a POI highlights its whole circle, anything else gets
        // the ring at the hit point.
        function selectSpotAt(d, point) {
            if (d && d.kind === 'poi' && d.disc) selectAt(d.disc.getWorldPosition(new THREE.Vector3()), { poiId: d.id, poiDisc: d.disc });
            else selectAt(point);
        }
        // Keep the ring a CONSTANT on-screen size (outer radius SELECTION_RING_PX css px) and
        // facing the camera, whatever the zoom: rescale it each frame by the world size of one
        // screen pixel at the marker's depth — otherwise it shrinks to a dot when zoomed out
        // and balloons over the target when zoomed in. (The ✕ chip is already pixel-offset.)
        const SELECTION_RING_PX = 20;
        const _selTmp = new THREE.Vector3();
        function updateSelectionMarker() {
            if (!selectionMarker || !selectionMarker.visible) return;
            selectionMarker.quaternion.copy(camera.quaternion);   // billboards toward the camera
            // A selected POI: follow its (live-scaled) circle — centre and radius change as
            // the POI size / screen-size mode rescales it every frame.
            const disc = selectionMarker.userData.poiDisc;
            let wr = selectionMarker.userData.worldRadius;
            if (disc) {
                disc.getWorldPosition(selectionMarker.position);
                wr = disc.getWorldScale(_selTmp).x / 2;
            }
            const worldPerPx = worldPerPxAt(selectionMarker.position);
            selectionMarker.scale.setScalar(Math.max(1e-6, worldPerPx * SELECTION_RING_PX / 0.78));   // 0.78 = ring geometry outer radius
            // On-screen radius of what's highlighted (the ring, or a POI circle) — for the ✕ chip.
            selectionMarker.userData.radiusPx = wr ? wr / worldPerPx : SELECTION_RING_PX;
        }
        // World-space size of one css pixel at `pos`. View-space depth (not straight-line
        // distance), so the size stays uniform off-centre too: that's what the perspective
        // divide uses.
        const _wppTmp = new THREE.Vector3();
        function worldPerPxAt(pos) {
            const depth = _wppTmp.copy(pos).applyMatrix4(camera.matrixWorldInverse).z;
            const h = renderer.domElement.clientHeight || 1;
            return 2 * Math.abs(depth) * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) / camera.zoom / h;
        }
        let toastTimer = null;
        function showToast(msg) {
            const el = document.getElementById('toast');
            if (!el) return;
            el.textContent = msg;
            el.classList.add('show');
            if (toastTimer) clearTimeout(toastTimer);
            toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
        }
        function clearSelectionMarker() {
            if (selectionMarker) selectionMarker.visible = false;
            setPoiHighlight(null);
            clearSelectionURL();
        }
        // Full "nothing is selected" reset — clears the 3D marker AND the Inspector's stale
        // content/has-selection flag, so the empty-state prompt shows immediately rather than
        // leaving the last item's data on screen next to a marker that's already gone. Used by
        // the explicit dismiss actions (the ✕ chip, tapping an already-selected item again);
        // tapping empty terrain intentionally stays lighter-weight (clearSelectionMarker alone,
        // pre-existing behaviour) since that's an incidental miss-click, not a deliberate dismiss.
        function resetInspectorToEmpty() {
            const body = document.getElementById('info-body');
            const pane = document.getElementById('inspector-pane');
            if (body) body.innerHTML = '';
            if (pane) pane.classList.remove('has-selection');
            clearSelectionMarker();
        }
        // Keeps the on-canvas "clear selection" chip glued to the selection marker's projected
        // screen position every frame (called from animate() right alongside the marker's own
        // billboard update). Hidden whenever there's no selection, or the marker's point is
        // off-screen/behind the camera (projectToScreen returns null in that case) — it should
        // never sit at a stale position or float free of the thing it's meant to dismiss.
        function updateSelectionDismiss() {
            const chip = document.getElementById('selection-dismiss');
            if (!chip) return;
            if (!selectionMarker || !selectionMarker.visible) { chip.classList.remove('show'); return; }
            const p = projectToScreen(selectionMarker.position);
            if (!p) { chip.classList.remove('show'); return; }
            const r = selectionMarker.userData.radiusPx || SELECTION_RING_PX;
            if (selectionMarker.userData.poiDisc) {
                // POI circle: pin to its top-right rim, clear of the name label above it.
                chip.style.left = (p.x + r * 0.72) + 'px';
                chip.style.top = (p.y - r * 0.72) + 'px';
            } else {
                chip.style.left = p.x + 'px';
                chip.style.top = (p.y - r - 6) + 'px';   // just above the ring, not on top of it
            }
            chip.classList.add('show');
        }

        // --- Shareable selection link: encode the current inspector selection into the URL
        // (?sel=type:id) via replaceState (no new history entries), so copying the address bar
        // reopens the app with the same item selected. URLSearchParams handles the percent-
        // encoding itself; ids here (shaft names, strata codes, a gallery-position fraction)
        // are already URL-safe, but this keeps it correct if that ever changes.
        function setSelectionURL(type, id) {
            const url = new URL(location.href);
            url.searchParams.set('sel', type + ':' + id);
            history.replaceState(null, '', url);
        }
        function clearSelectionURL() {
            const url = new URL(location.href);
            if (!url.searchParams.has('sel')) return;
            url.searchParams.delete('sel');
            history.replaceState(null, '', url);
        }
        function parseSelectionFromURL() {
            const raw = new URLSearchParams(location.search).get('sel');
            if (!raw) return null;
            const i = raw.indexOf(':');
            if (i < 0) return null;
            return { type: raw.slice(0, i), id: raw.slice(i + 1) };
        }

        // --- Shareable camera link: encode camera.position + controls.target into the URL
        // too (?cam=x,y,z,tx,ty,tz), the same way and for the same reason as setSelectionURL
        // above — so copying the address bar reproduces the exact view, not just the selected
        // item. Written from a 3s-rest debounce in animate() (see _camURLPending), not on
        // every OrbitControls 'change' event, which fires many times a second during a drag.
        function setCameraURL() {
            const url = new URL(location.href);
            const r = (n) => Math.round(n * 100) / 100;
            const p = camera.position, t = controls.target;
            url.searchParams.set('cam', [r(p.x), r(p.y), r(p.z), r(t.x), r(t.y), r(t.z)].join(','));
            history.replaceState(null, '', url);
        }
        function parseCameraFromURL() {
            const raw = new URLSearchParams(location.search).get('cam');
            if (!raw) return null;
            const n = raw.split(',').map(Number);
            if (n.length !== 6 || n.some(Number.isNaN)) return null;
            return { position: n.slice(0, 3), target: n.slice(3, 6) };
        }
        const urlCam = parseCameraFromURL();   // read once at load, applied in init()
        let pendingSelection = parseSelectionFromURL();   // consumed once, after the first model build
        // Re-open whatever was selected when this URL was shared/copied. Mirrors the pointerup
        // dispatcher's own lookups exactly (see setupShaftInteraction) so a restored selection
        // looks identical to one made by clicking — no camera fly, same as a live click.
        function restoreSelectionFromURL() {
            if (!pendingSelection) return;
            const { type, id } = pendingSelection;
            pendingSelection = null;   // one-shot
            if (type === 'shaft') {
                const m = shaftMeshes.find(mm => mm.userData.name === id);
                const rec = shaftById[id];
                if (m && rec) { selectAt(m.position); renderInfoPanel(rec); }
            } else if (type === 'xsec') {
                const m = xsecMeshes[parseInt(id, 10)];
                if (m) { selectAt(m.position); renderXsecPanel(m.userData); }
            } else if (type === 'spot') {
                const m = spotMeshes.find(mm => spotSelId(mm.userData) === id);
                if (m) { selectSpotAt(m.userData, m.position); renderSpotPanel(m.userData); }
            } else if (type === 'strata') {
                const m = strataMeshes.find(mm => mm.userData.code === id);
                if (m) {
                    m.geometry.computeBoundingBox();
                    const c = new THREE.Vector3();
                    m.geometry.boundingBox.getCenter(c);
                    selectAt(c); renderStrataPanel(id);
                }
            } else if (type === 'qanat') {
                const frac = parseFloat(id);
                if (lastBasePts.length >= 2 && !Number.isNaN(frac)) {
                    const sorted = lastBasePts.slice().sort((a, b) => a.x - b.x);
                    const minX = sorted[0].x, maxX = sorted[sorted.length - 1].x;
                    const f = params.flipWE ? 1 - frac : frac;
                    const tx = minX + f * (maxX - minX);
                    let a = sorted[0], b = sorted[sorted.length - 1];
                    for (let i = 0; i < sorted.length - 1; i++) {
                        if (tx >= sorted[i].x && tx <= sorted[i + 1].x) { a = sorted[i]; b = sorted[i + 1]; break; }
                    }
                    const t = b.x === a.x ? 0 : (tx - a.x) / (b.x - a.x);
                    const point = new THREE.Vector3(tx, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t);
                    selectAt(point); renderQanatPanel(point);
                }
            }
        }
        export { selectionMarker, initSelectionMarker, selectAt, selectSpotAt, updateSelectionMarker, worldPerPxAt,
            showToast, clearSelectionMarker, resetInspectorToEmpty, updateSelectionDismiss, setSelectionURL,
            parseSelectionFromURL, setCameraURL, urlCam, pendingSelection, restoreSelectionFromURL };
