        import { tourEd } from './params.js';
        import { showToast } from './selection.js';
        import { rebuildFaded } from './fades.js';
        import { geodata } from './geodata.js';
        import { controls, camera, scene, renderer } from './init.js';
        import { poiGroups, metersPerUnitH } from './poi.js';
        import { camAnim, flyTo, stopCamAnim, camSet, applyNavMode, updateZoomClamp } from './camera.js';
        import { measureMode, setMeasureMode } from './tools.js';
        import { ATTRACT_FOV, ATTRACT_BG, ensureSky, attract, markInteraction, startAttract, stopAttract } from './attract.js';
        import { geoKeyToScene, sceneToGeoKey, TOUR_SCENE_KEYS, TOUR_KEY_CONTROLS, TOUR_REVEALS, sceneClone, sceneEq,
            sceneSnapshot, viewSnapshot, viewRestore, tourBaseScene, tourSpotScene, applyScene, tourUid, toursLoad,
            toursSave, photoStore, tourPhotoURL, photoInline, photoFromFile, spotCamScene, userTourTimes,
            userTourSpotStart, userTourShot, userTourSpotIndex, tourFromBuiltIn, tourFromPath, tourSanitize } from './tours.js';
        import { isTypingTarget, attractGoto } from './attract-ui.js';
        import { onResize } from './main.js';
        // --- Editor state helpers ------------------------------------------------------------------
        const teEsc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
        const teFmt = t => Math.floor(t / 60) + ':' + String(Math.round(t % 60)).padStart(2, '0');
        function teTour() { return tourEd.tourId === 'builtin' ? tourEd.builtin : (tourEd.lib.tours.find(t => t.id === tourEd.tourId) || null); }
        function teEditable() { return tourEd.tourId !== 'builtin' && !!teTour(); }
        function teSpot() { const T = teTour(); return T && T.spots[tourEd.sel]; }
        function teSpotName(s) { return s.type === 'fly' ? 'Fly-over · ' + Math.round(s.cam.pos.agl) + ' m up' : (s.title || 'Untitled stop'); }
        // One undo step per action; typing in one field (same tag) stays one step.
        function teEdit(tag, label, fn, toastMsg, kind) {
            const T = teTour();
            if (!T || !teEditable()) return;
            const snap = JSON.stringify({ tour: T, sel: tourEd.sel });
            fn(T);
            if (!(tag && tag === tourEd.lastTag)) { tourEd.past.push({ snap, label, kind }); if (tourEd.past.length > 200) tourEd.past.shift(); }
            tourEd.future = []; tourEd.lastTag = tag || '';
            T.updated = Date.now(); toursSave(); teRender();
            if (toastMsg) teToast(toastMsg, true);
        }
        function teHistory(from, to) {
            const T = teTour();
            if (!T || !from.length) return;
            const e = from.pop();
            to.push({ snap: JSON.stringify({ tour: T, sel: tourEd.sel }), label: e.label, kind: e.kind });
            const o = JSON.parse(e.snap), i = tourEd.lib.tours.findIndex(t => t.id === o.tour.id);
            if (i >= 0) tourEd.lib.tours[i] = o.tour;
            tourEd.lastTag = ''; toursSave(); teToastHide();
            teSelect(Math.min(o.sel, o.tour.spots.length - 1), { go: e.kind === 'cam' || !tourEd.camMoved });
        }
        const teUndo = () => teHistory(tourEd.past, tourEd.future);
        const teRedo = () => teHistory(tourEd.future, tourEd.past);

        // --- Camera ----------------------------------------------------------------------------------
        function teGo(s) {
            if (!s) return;
            const p = spotCamScene(s);
            controls.minPolarAngle = 0; controls.maxPolarAngle = Math.PI * 0.98;   // spots may look up a slope
            camSet(p.pos, p.look);
            tourEd.camMoved = false; tourEd.scrubView = false; tourEd.flying = null; teCamUI();
            markInteraction();
        }
        // Fly the camera to a spot (time grows with the distance), then land exactly on its view.
        function teFly(s) {
            if (!s) return;
            const p = spotCamScene(s), dm = camera.position.distanceTo(p.pos) * metersPerUnitH();
            if (dm < 0.5 && controls.target.distanceTo(p.look) * metersPerUnitH() < 0.5) { teGo(s); return; }
            controls.minPolarAngle = 0; controls.maxPolarAngle = Math.PI * 0.98;
            const ms = flyTo(p.pos, p.look, 'auto');
            tourEd.flying = s; tourEd.camMoved = false; teCamUI();
            clearTimeout(tourEd.flyT);
            tourEd.flyT = setTimeout(() => { if (tourEd.open && tourEd.flying === s) { tourEd.flying = null; if (!camAnim) teGo(s); else teCheckMoved(); } }, ms + 80);
        }
        function teCheckMoved() {
            const s = teSpot();
            if (!tourEd.open || !s || tourEd.flying) return;
            const p = spotCamScene(s), tol = 0.5 / metersPerUnitH();   // half a metre
            const moved = camera.position.distanceTo(p.pos) > tol || controls.target.distanceTo(p.look) > tol;
            if (moved !== tourEd.camMoved) { tourEd.camMoved = moved; teCamUI(); }
        }
        function teCamUI() {
            const bar = document.getElementById('te-cam-bar'), s = teSpot();
            bar.classList.toggle('show', !!(tourEd.open && tourEd.camMoved && s && teEditable()));
            if (s) document.getElementById('te-cam-sub').textContent = `“${teSpotName(s)}” still uses its saved view. Keep framing, then:`;
            const b = document.querySelector('#te-insp [data-a=setcam]');
            if (b) b.disabled = !(tourEd.camMoved && teEditable());
        }
        function teSaveCam() {
            const s = teSpot();
            if (!s || !teEditable()) return;
            const cam = { pos: sceneToGeoKey(camera.position), look: sceneToGeoKey(controls.target) };
            teEdit('', 'Camera', T => { T.spots[tourEd.sel].cam = cam; }, `Camera of “${teSpotName(s)}” updated`, 'cam');
            tourEd.camMoved = false; teCamUI();
        }

        // --- Selecting a spot: its scene, its camera ------------------------------------------------
        function teSelect(i, opts = {}) {
            const T = teTour();
            if (!T) return;
            tourEd.sel = Math.max(0, Math.min(i, T.spots.length - 1));
            tourEd.lastTag = '';
            if (opts.go !== false) tourEd.scrubView = false;   // the playhead goes back to the spot
            if (T.spots.length) {
                applyScene(tourSpotScene(T, tourEd.sel));
                if (opts.go === false) teCheckMoved();
                else if (opts.go === 'jump' || tourEd.jump) teGo(T.spots[tourEd.sel]);
                else teFly(T.spots[tourEd.sel]);
            }
            teRender();
        }
        // The right panel changed: store it as this spot's changes (against what it inherits).
        function teCaptureScene(tag) {
            if (!tourEd.open) return;
            if (!teEditable()) {
                if (!tourEd.roWarned) { tourEd.roWarned = true; teToast('The built-in tour can’t be changed — “Copy” it to make your own'); }
                return;
            }
            const T = teTour(), i = tourEd.sel, s = T.spots[i];
            if (!s) return;
            const inh = i ? tourSpotScene(T, i - 1) : tourBaseScene(), cur = sceneSnapshot(), ov = {};
            for (const k of TOUR_SCENE_KEYS) if (!sceneEq(cur[k], inh[k])) ov[k] = cur[k];
            if (s.ov && 'reveal' in s.ov) ov.reveal = s.ov.reveal;
            if (sceneEq(ov, s.ov || {})) return;
            teEdit('scene:' + tag + ':' + i, 'Scene', T2 => { T2.spots[i].ov = ov; });
        }

        // --- Rendering the sidebar, the panel's scene bar and the overlays ----------------------------
        function teRender() {
            if (!tourEd.open) return;
            const $ = id => document.getElementById(id);
            const lib = tourEd.lib, T = teTour(), ed = teEditable(), S = T ? T.spots : [];
            const tm = T && S.length ? userTourTimes(T) : null;
            $('te-tour').innerHTML = '<option value="builtin">Built-in tour (read-only)</option>' +
                lib.tours.map(t => `<option value="${teEsc(t.id)}">${t.id === lib.activeId ? '★ ' : ''}${teEsc(t.name)}</option>`).join('');
            $('te-tour').value = tourEd.tourId;
            $('te-status').textContent = !T ? '' : (ed ? (tourEd.saveFailed ? '⚠ Not saved — export it' : 'Saved in this browser') : 'The app’s own tour') +
                ` · ${S.length} spot${S.length === 1 ? '' : 's'} · ${tm ? teFmt(tm.total) : '0:00'}` +
                '';
            ['te-rename', 'te-del', 'te-star', 'te-add'].forEach(id => { $(id).disabled = !ed; });
            $('te-star').checked = !!(ed && lib.activeId === T.id);
            $('te-undo').disabled = !tourEd.past.length; $('te-redo').disabled = !tourEd.future.length;
            $('te-undo').title = tourEd.past.length ? `Undo: ${tourEd.past[tourEd.past.length - 1].label} (Ctrl+Z)` : 'Undo (Ctrl+Z)';
            const ro = $('te-ro');
            ro.classList.toggle('show', !ed);
            ro.innerHTML = ed ? '' : 'The built-in tour can’t be changed here. Its slow orbits play as still lingers in a copy.<br><button type="button" data-a="copy" class="te-gold">Edit a copy</button>';
            const stops = S.filter(s => s.type !== 'fly').length;
            $('te-count').textContent = `Spots · ${stops} stop${stops === 1 ? '' : 's'}, ${S.length - stops} fly-over${S.length - stops === 1 ? '' : 's'}`;
            // spot list
            let n = 0;
            $('te-list').innerHTML = S.map((s, i) => {
                const fly = s.type === 'fly'; if (!fly) n++;
                const img = !fly && s.photo ? tourPhotoURL(s.photo.src, () => teRenderSoon()) : '';
                const meta = (fly ? 'Camera passes' : (s.linger ? 'Linger ' + s.linger + ' s' : 'No linger')) + ' · ' + (tm ? teFmt(tm.arrive[i]) : '');
                const scn = i > 0 && Object.keys(s.ov || {}).length;
                const next = S[i + 1];
                return `<button class="te-spot${i === tourEd.sel ? ' sel' : ''}${fly ? ' fly' : ''}" type="button" role="option" aria-selected="${i === tourEd.sel}" data-i="${i}">` +
                    (fly ? '<span class="te-dotfly"></span><span class="te-thumb fly">fly-over</span>'
                         : `<span class="te-num">${n}</span>${img ? `<img class="te-thumb" src="${teEsc(img)}" alt="">` : '<span class="te-thumb"></span>'}`) +
                    `<span class="te-nm"><b>${teEsc(teSpotName(s))}</b><small>${teEsc(meta)}</small></span>` +
                    (scn ? '<span class="te-scn" title="The scene changes at this spot">scene</span>' : '') + '</button>' +
                    (ed && next ? `<button class="te-ins" type="button" data-ins="${i}" title="Insert a spot here" aria-label="${teEsc(`Insert a spot between “${teSpotName(s)}” and “${teSpotName(next)}”`)}"><span></span>+<span></span></button>` : '');
            }).join('') || '<p class="te-dim" style="padding:8px">No spots.</p>';
            const selEl = $('te-list').querySelector('.te-spot.sel');
            if (selEl && !tourEd.noScroll) selEl.scrollIntoView({ block: 'nearest' });
            tourEd.noScroll = false;
            teRenderInspector(T, ed, tm);
            teRenderPanelBar(T, ed);
            tePreviewCaption();
            teCamUI();
            teTimelineRender();
            teRoutePreviewSoon();
        }
        let _teRenderT = 0;
        function teRenderSoon() { clearTimeout(_teRenderT); _teRenderT = setTimeout(() => { tourEd.noScroll = true; teRender(); }, 60); }
        function teRenderInspector(T, ed, tm) {
            const box = document.getElementById('te-insp'), s = T && T.spots[tourEd.sel];
            if (!s) { box.innerHTML = ''; return; }
            const keepScroll = box.dataset.spot === s.id ? box.scrollTop : 0;
            const i = tourEd.sel, stop = s.type !== 'fly', dis = ed ? '' : ' disabled';
            const inh = i ? tourSpotScene(T, i - 1).reveal : 'none', revName = v => (TOUR_REVEALS.find(r => r[0] === v) || TOUR_REVEALS[0])[1];
            const own = s.ov && 'reveal' in s.ov ? s.ov.reveal : '';
            const img = s.photo ? tourPhotoURL(s.photo.src, () => teRenderSoon()) : '';
            const pg = s.poiId && poiGroups.find(p => p.disc.userData.id === s.poiId), poiPhoto = pg && !pg.disc.userData.tourPhotoPlaceholder && pg.disc.userData.tourPhoto;
            const pois = poiGroups.map(p => p.disc.userData).filter(d => d && d.id);
            const c = s.cam.pos, stopNo = T.spots.slice(0, i + 1).filter(x => x.type !== 'fly').length;
            const sec = (title, body) => `<div class="ti-sec"><h4>${title}</h4>${body}</div>`;
            const f = (label, id, ctrl, hint) => `<div class="ti-f">${label ? `<label class="te-lbl" for="${id}">${label}</label>` : ''}${ctrl}${hint ? `<p class="ti-hint">${hint}</p>` : ''}</div>`;
            box.dataset.spot = s.id;
            box.innerHTML =
                `<div class="ti-head"><div><small>${stop ? `Stop ${stopNo}` : 'Fly-over'} · spot ${i + 1} of ${T.spots.length}</small><b>${teEsc(teSpotName(s))}</b></div>` +
                `<button type="button" data-a="up" aria-label="Move up" title="Move up (Alt+↑)"${ed && i > 0 ? '' : ' disabled'}>↑</button>` +
                `<button type="button" data-a="down" aria-label="Move down" title="Move down (Alt+↓)"${ed && i < T.spots.length - 1 ? '' : ' disabled'}>↓</button>` +
                `<button type="button" data-a="del" aria-label="Delete this spot" title="Delete this spot"${ed && T.spots.length > 1 ? '' : ' disabled'}>✕</button></div>` +
                `<div class="te-seg" role="group" aria-label="Spot type"><button type="button" data-a="stop" class="${stop ? 'on' : ''}" aria-pressed="${stop}"${dis} title="Gets a dot, a caption and a photo on the title screen">Tour stop</button>` +
                `<button type="button" data-a="fly" class="${stop ? '' : 'on'}" aria-pressed="${!stop}"${dis} title="The camera only passes over this point">Fly-over only</button></div>` +
                (stop ? sec('Caption',
                    f('Small heading', 'ti-kicker', `<input type="text" id="ti-kicker" data-f="kicker" value="${teEsc(s.kicker)}" placeholder="e.g. Walfer"${dis}>`) +
                    f('Title', 'ti-title', `<input type="text" id="ti-title" data-f="title" value="${teEsc(s.title)}" placeholder="Title on the title screen"${dis}>`) +
                    f('Text', 'ti-text', `<textarea id="ti-text" data-f="text" rows="3"${dis}>${teEsc(s.text)}</textarea>`) +
                    `<div class="ti-f"><span class="te-lbl">Photo</span><div class="ti-photo" style="margin-top:4px">${img ? `<img src="${teEsc(img)}" alt="Photo of this stop">` : '<img alt="">'}<div style="flex:1;display:flex;flex-direction:column;gap:5px">` +
                    `<div class="te-row"><button type="button" data-a="photo"${dis}>Choose…</button>${poiPhoto ? `<button type="button" data-a="poiphoto"${dis} title="The highlighted point's own photo">Point’s</button>` : ''}<button type="button" data-a="nophoto"${ed && s.photo ? '' : ' disabled'}>Remove</button></div>` +
                    `<input type="text" data-f="credit" aria-label="Photo credit" placeholder="Credit" value="${teEsc(s.photo ? s.photo.credit : '')}"${ed && s.photo ? '' : ' disabled'}></div></div>` +
                    `<input type="file" id="ti-file" accept="image/*" hidden></div>` +
                    `<label class="te-check"><input type="checkbox" data-f="keepCap"${s.keepCap !== false ? ' checked' : ''}${dis}> Keep the caption until the next stop</label>`) +
                  sec('At this stop',
                    f('Highlighted point', 'ti-poi', `<select id="ti-poi" data-f="poiId"${dis} title="Its marker is enlarged during the stop. Picking one fills an empty title, text and photo from it."><option value="">None</option>` +
                        pois.map(d => `<option value="${teEsc(d.id)}"${d.id === s.poiId ? ' selected' : ''}>${teEsc(d.name || d.id)}</option>`).join('') + `</select>`) +
                    f('The qanat', 'ti-reveal', `<select id="ti-reveal" data-f="reveal"${dis} title="How the ground opens to show the qanat while the camera lingers (3 s or more)">` +
                        `<option value="">As before (${teEsc(revName(inh))})</option>` +
                        TOUR_REVEALS.map(r => `<option value="${r[0]}"${own === r[0] ? ' selected' : ''}>${teEsc(r[1])}</option>`).join('') + `</select>`,
                        own ? '<span class="te-chgnote">● Set at this stop.</span>' : '') +
                    `<label class="te-check"><input type="checkbox" data-f="qr"${s.qr ? ' checked' : ''}${dis}> Show directions (QR codes, route facts)</label>`)
                : '') +
                sec('Camera',
                    `<div class="te-row" style="margin-top:6px"><button type="button" data-a="setcam" class="te-blue"${ed && tourEd.camMoved ? '' : ' disabled'} title="Save the 3D view as this spot's camera">◎ Set to current view</button>` +
                    `<button type="button" data-a="go" title="Fly to this spot's saved view">✈ Fly to</button><button type="button" data-a="jump" title="Jump to this spot's saved view">⚡</button></div>` +
                    `<p class="ti-hint">${Math.round(c.agl)} m above the ground · ${c.lat.toFixed(5)}, ${c.lon.toFixed(5)}</p>` +
                    `<label class="te-check"><input type="checkbox" data-a="safe"${document.body.classList.contains('safe-area') ? ' checked' : ''}> Show where the title and caption sit</label>`) +
                sec('Timing',
                    `<div class="ti-f"><label class="te-lbl" for="ti-linger">Linger</label><div class="ti-num"><input type="range" min="0" max="30" step="0.5" value="${+s.linger || 0}" data-f="linger" aria-label="Linger, seconds"${dis}>` +
                    `<input type="number" id="ti-linger" min="0" max="600" step="0.5" value="${+s.linger || 0}" data-f="linger"${dis}> s</div></div>` +
                    (i ? `<div class="ti-f"><label class="te-lbl" for="ti-travel">Flight from the previous spot</label><div class="ti-num"><input type="number" id="ti-travel" min="0.5" max="600" step="0.5" value="${+s.travel || 5}" data-f="travel"${dis}> s</div></div>` : ''));
            box.scrollTop = keepScroll;
        }
        function teRenderPanelBar(T, ed) {
            const s = T && T.spots[tourEd.sel];
            document.getElementById('te-sb-name').textContent = s ? `${tourEd.sel + 1} · ${teSpotName(s)}` : '—';
            const keys = s ? Object.keys(s.ov || {}).filter(k => k !== 'reveal') : [];
            document.getElementById('te-sb-info').textContent = !ed ? 'Built-in tour: changes here are not saved.'
                : !s ? '' : keys.length ? `${keys.length} option${keys.length > 1 ? 's' : ''} changed at this spot (●). They carry over to the next spots.`
                : tourEd.sel ? 'Same scene as the previous spot. A change here applies from this spot on.' : 'The tour’s starting scene. A change here applies from the start.';
            document.getElementById('te-sb-reset').disabled = !(ed && s && Object.keys(s.ov || {}).length);
            document.getElementById('te-sb-copy').disabled = !(ed && s && tourEd.sel < T.spots.length - 1);
            // the blue dots on the options changed here
            document.querySelectorAll('#ui-panel .te-chg').forEach(e => e.classList.remove('te-chg'));
            if (!s || !ed) return;
            const mark = id => { const e = document.getElementById(id); if (!e) return; e.classList.add('te-chg'); const r = e.closest('.check-row'); if (r) r.classList.add('te-chg'); };
            const inh = tourEd.sel ? tourSpotScene(T, tourEd.sel - 1) : tourBaseScene();
            for (const k of keys) {
                if (k === 'overlay') { for (const sk in s.ov.overlay) if (s.ov.overlay[sk] !== (inh.overlay || {})[sk]) mark('ov-' + sk); }
                else if (TOUR_KEY_CONTROLS[k]) mark(TOUR_KEY_CONTROLS[k]);
            }
        }
        function tePreviewCaption() {
            const box = document.getElementById('te-preview'), T = teTour();
            let s = teSpot();
            if (s && s.type === 'fly' && T) {   // a fly-over shows the caption still on screen from the stop before (if kept)
                let j = tourEd.sel; while (j >= 0 && T.spots[j].type === 'fly') j--;
                s = j >= 0 && T.spots[j].keepCap !== false ? T.spots[j] : null;
            }
            const on = !!(tourEd.open && s && s.type !== 'fly' && (s.title || s.text || s.kicker || s.photo));
            box.classList.toggle('show', on);
            if (!on) return;
            box.querySelector('.tp-kicker').textContent = s.kicker || '';
            box.querySelector('.tp-title').textContent = s.title || '';
            box.querySelector('.tp-text').textContent = s.text || '';
            const im = box.querySelector('.tp-photo'), src = s.photo ? tourPhotoURL(s.photo.src, v => { im.src = v; }) : '';
            if (src) im.src = src; else im.removeAttribute('src');
        }
        // The tour's flight in the 3D view: the route (gold), stops (red) and fly-overs (blue).
        let _teRouteT = 0;
        function teRoutePreviewSoon() { clearTimeout(_teRouteT); _teRouteT = setTimeout(teRoutePreview, 120); }
        function teRoutePreview() {
            if (tourEd.preview) { scene.remove(tourEd.preview); tourEd.preview.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); tourEd.preview = null; }
            const T = teTour();
            if (!tourEd.open || !T || !T.spots.length || !tourEd.showRoute) return;
            const g = new THREE.Group(), shot = T.spots.length > 1 ? userTourShot(T) : null;
            if (shot) {
                const line = [];
                for (let k = 0; k <= 400; k++) line.push(shot.sample(k / 400).pos);
                const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(line),
                    new THREE.LineBasicMaterial({ color: 0xe3b25c, depthTest: false, transparent: true, opacity: 0.9 }));
                l.renderOrder = 40; l.raycast = () => {}; g.add(l);
            }
            // the spots: round dots of a fixed size on screen (stops red, fly-overs blue, the selected one larger)
            if (!tourEd.dotTex) {
                const c = document.createElement('canvas'); c.width = c.height = 64;
                const x = c.getContext('2d'); x.beginPath(); x.arc(32, 32, 26, 0, Math.PI * 2);
                x.fillStyle = '#fff'; x.fill(); x.lineWidth = 7; x.strokeStyle = 'rgba(0,0,0,0.55)'; x.stroke();
                tourEd.dotTex = new THREE.CanvasTexture(c);
            }
            const dots = (list, color, size) => {
                if (!list.length) return;
                const pt = new THREE.Points(new THREE.BufferGeometry().setFromPoints(list),
                    new THREE.PointsMaterial({ color, size, sizeAttenuation: false, map: tourEd.dotTex, transparent: true, depthTest: false, alphaTest: 0.1 }));
                pt.renderOrder = 41; pt.raycast = () => {}; g.add(pt);
            };
            const P = T.spots.map(s => spotCamScene(s).pos);
            dots(P.filter((_, i) => i !== tourEd.sel && T.spots[i].type !== 'fly'), 0xd62828, 13);
            dots(P.filter((_, i) => i !== tourEd.sel && T.spots[i].type === 'fly'), 0x4fb6e8, 11);
            dots([P[tourEd.sel]].filter(Boolean), 0xffd36b, 20);
            tourEd.preview = g; scene.add(g);
        }

        // --- Toast with Undo, confirm dialog ---------------------------------------------------------
        function teToast(msg, undoable, onUndo) {
            const el = document.getElementById('te-toast');
            if (!tourEd.open) { showToast(msg); return; }
            el.querySelector('span').textContent = msg;
            el.querySelector('[data-a=undo]').style.display = undoable ? '' : 'none';
            tourEd.toastUndo = undoable ? (onUndo || teUndo) : null;
            el.classList.add('show');
            clearTimeout(tourEd.toastTimer);
            tourEd.toastTimer = setTimeout(teToastHide, 8000);
        }
        function teToastHide() { document.getElementById('te-toast').classList.remove('show'); tourEd.toastUndo = null; }
        // A dialog over the 3D view; with opts.input it asks for a text (fn gets it).
        function teConfirm(title, text, ok, fn, opts = {}) {
            const el = document.getElementById('te-confirm'), inp = document.getElementById('te-confirm-in');
            el.classList.toggle('ask', 'input' in opts);
            inp.value = opts.input || '';
            document.getElementById('te-confirm-t').textContent = title;
            document.getElementById('te-confirm-p').textContent = text;
            el.querySelector('[data-a=yes]').textContent = ok;
            tourEd.confirm = fn;
            el.classList.add('show');
            if ('input' in opts) { inp.focus(); inp.select(); } else el.querySelector('[data-a=yes]').focus();
        }
        function teConfirmClose(run) {
            const fn = tourEd.confirm; tourEd.confirm = null;
            document.getElementById('te-confirm').classList.remove('show');
            if (run && fn) fn(document.getElementById('te-confirm-in').value);
        }

        // --- Open / close / play ------------------------------------------------------------------------
        function tourEdOpen(resume) {
            if (tourEd.open || !camera || !geodata.ready) {
                if (!tourEd.open) showToast('The terrain is still loading — try again in a moment');
                return;
            }
            if (attract.on) stopAttract();
            if (typeof measureMode !== 'undefined' && measureMode) setMeasureMode(false);
            tourEd.open = true;
            tourEd.lib = toursLoad();
            tourEd.saved = resume && resume.saved || viewSnapshot();
            stopCamAnim();
            camera.fov = ATTRACT_FOV; camera.far = 5000; camera.updateProjectionMatrix();   // the title screen's lens, so framing matches
            scene.background = new THREE.Color(ATTRACT_BG); ensureSky().visible = true;
            document.body.classList.add('tour-editing'); document.body.classList.remove('drawer-open');
            rebuildFaded();   // the surroundings as the title screen draws them (tourLook), cross-faded
            updateZoomClamp();
            try { tourEd.builtin = tourFromBuiltIn(); } catch (e) { console.warn('built-in tour', e); tourEd.builtin = { id: 'builtin', name: 'Built-in tour', spots: [] }; }
            const want = (resume && resume.tourId) || tourEd.tourId || tourEd.lib.activeId || (tourEd.lib.tours[0] && tourEd.lib.tours[0].id) || 'builtin';
            tourEd.tourId = want === 'builtin' || tourEd.lib.tours.some(t => t.id === want) ? want : 'builtin';
            tourEd.past = resume && resume.past || []; tourEd.future = resume && resume.future || []; tourEd.lastTag = '';
            onResize();
            teSelect(resume ? resume.sel : 0, { go: 'jump' });
        }
        function tourEdClose() {
            if (!tourEd.open) return;
            tourEd.open = false;
            document.body.classList.remove('tour-editing', 'safe-area');
            teToastHide(); teConfirmClose(false);
            document.getElementById('te-cam-bar').classList.remove('show');
            document.getElementById('te-preview').classList.remove('show');
            document.querySelectorAll('#ui-panel .te-chg').forEach(e => e.classList.remove('te-chg'));
            tourEd.camMoved = false;
            teRoutePreview();   // (removes it)
            viewRestore(tourEd.saved);
            rebuildFaded();   // back to the explore view's surroundings, cross-faded
            applyNavMode(); updateZoomClamp();
            onResize();
        }
        // Play the tour as the title screen does, from the selected spot; Esc / "Explore" comes back here.
        function tePlay() {
            const T = teTour();
            if (!T || !T.spots.length) return;
            const secs = userTourSpotStart(userTourTimes(T), tourEd.sel) || 0;
            const back = { tourId: tourEd.tourId, sel: tourEd.sel, past: tourEd.past, future: tourEd.future, saved: tourEd.saved,
                tour: tourEd.tourId === 'builtin' ? null : sceneClone(T) };   // the built-in one plays as itself
            const from = { pos: camera.position.clone(), target: controls.target.clone() };   // the editor's view
            tourEdClose();
            tourEd.playing = back;
            startAttract();
            if (!attract.on) return;
            attract.from = from;   // the tour glides on from where the editor was looking
            if (back.tour) attractGoto(0, secs);
        }

        // --- Spot and tour operations -------------------------------------------------------------------
        function teNewSpot(type, cam, extra) {
            return Object.assign({ id: tourUid('s'), type, kicker: '', title: '', text: '', photo: null, poiId: '', qr: false, cam, linger: type === 'fly' ? 0 : 4, travel: 5, ov: {} }, extra || {});
        }
        const teCurCam = () => ({ pos: sceneToGeoKey(camera.position), look: sceneToGeoKey(controls.target) });
        function teAddAfter() {
            const T = teTour(), s = teSpot();
            if (!T || !teEditable()) return;
            const at = Math.min(T.spots.length, tourEd.sel + 1);
            teEdit('', 'Add spot', T2 => { T2.spots.splice(at, 0, teNewSpot('stop', teCurCam())); tourEd.sel = at; },
                s ? `New stop after “${teSpotName(s)}”, at the current view — same scene as it` : 'New stop at the current view');
            teSelect(at, { go: false });
        }
        function teInsertBetween(i) {   // half-way between spots i and i+1: a fly-over that bends the route
            const T = teTour(), a = T && T.spots[i], b = T && T.spots[i + 1];
            if (!a || !b || !teEditable()) return;
            const mid = (p, q) => sceneToGeoKey(geoKeyToScene(p).lerp(geoKeyToScene(q), 0.5));
            const half = Math.max(0.5, Math.round((+b.travel || 5) / 2 * 10) / 10);
            teEdit('', 'Insert spot', T2 => {
                T2.spots[i + 1].travel = half;
                T2.spots.splice(i + 1, 0, teNewSpot('fly', { pos: mid(a.cam.pos, b.cam.pos), look: mid(a.cam.look, b.cam.look) }, { travel: half }));
                tourEd.sel = i + 1;
            }, `Fly-over inserted after “${teSpotName(a)}” — drag the view, then “Set to current view”`);
            teSelect(i + 1);
        }
        function teSpotAction(a) {
            const T = teTour(), i = tourEd.sel, s = teSpot();
            if (!s) return;
            if (a === 'go') { teFly(s); return; }
            if (a === 'jump') { teGo(s); return; }
            if (a === 'safe') { document.body.classList.toggle('safe-area'); return; }
            if (!teEditable()) return;
            if (a === 'setcam') teSaveCam();
            else if (a === 'stop' || a === 'fly') { if ((s.type === 'fly') !== (a === 'fly')) teEdit('', a === 'fly' ? 'Make fly-over' : 'Make tour stop', T2 => { T2.spots[i].type = a; if (a === 'stop' && !T2.spots[i].linger) T2.spots[i].linger = 4; }); }
            else if (a === 'up' && i > 0) teMoveSpot(i, i - 1);
            else if (a === 'down' && i < T.spots.length - 1) teMoveSpot(i, i + 1);
            else if (a === 'del' && T.spots.length > 1) {
                teEdit('', `Delete “${teSpotName(s)}”`, T2 => teReorder(T2, sc => { sc.splice(i, 1); }), `“${teSpotName(s)}” deleted`);
                teSelect(Math.min(i, T.spots.length - 1));
            }
            else if (a === 'photo') { const f = document.getElementById('ti-file'); if (f) f.click(); }
            else if (a === 'nophoto') teEdit('', 'Remove photo', T2 => { T2.spots[i].photo = null; }, 'Photo removed');
            else if (a === 'poiphoto') {
                const pg = poiGroups.find(p => p.disc.userData.id === s.poiId), d = pg && pg.disc.userData;
                if (d && d.tourPhoto && !d.tourPhotoPlaceholder) teEdit('', 'Photo', T2 => { T2.spots[i].photo = { src: d.tourPhoto, credit: d.tourPhotoCredit || '', placeholder: !!d.tourPhotoPlaceholder }; });
            }
        }
        // Reorder / remove spots so every remaining spot keeps the scene it showed: the full scenes
        // are taken first, the list changed (fn gets [{spot, scene}]), then each spot's changes are
        // worked out again against its new predecessor.
        function teReorder(T, fn) {
            const items = T.spots.map((sp, i) => ({ spot: sp, scene: tourSpotScene(T, i) }));
            fn(items);
            let cur = tourBaseScene();
            T.spots = items.map(it => {
                const ov = {};
                for (const k of [...TOUR_SCENE_KEYS, 'reveal']) if (k in it.scene && !sceneEq(it.scene[k], cur[k])) ov[k] = sceneClone(it.scene[k]);
                it.spot.ov = ov; cur = it.scene;
                return it.spot;
            });
        }
        function teMoveSpot(from, to) {
            const T = teTour();
            if (!T || !teEditable() || from === to || to < 0 || to >= T.spots.length) return;
            const name = teSpotName(T.spots[from]);
            teEdit('', 'Move spot', T2 => teReorder(T2, it => { it.splice(to, 0, it.splice(from, 1)[0]); }),
                to < from || to > from + 1 ? `“${name}” moved to place ${to + 1} — its scene stays as it was` : null);
            teSelect(to, { go: from === tourEd.sel ? false : true });
        }
        function teField(f, el, live) {
            const i = tourEd.sel, s = teSpot();
            if (!s || !teEditable()) return;
            const v = el.type === 'checkbox' ? el.checked : el.value;
            if (f === 'linger' || f === 'travel') {
                const num = Math.min(600, Math.max(f === 'travel' ? 0.5 : 0, +v || 0));
                document.querySelectorAll(`#te-insp [data-f=${f}]`).forEach(x => { if (x !== el) x.value = num; });
                teEdit(f + i, f === 'linger' ? 'Linger' : 'Flight time', T2 => { T2.spots[i][f] = num; });
                return;
            }
            if (f === 'reveal') { teEdit('', 'Reveal', T2 => { const ov = T2.spots[i].ov = T2.spots[i].ov || {}; if (v) ov.reveal = v; else delete ov.reveal; }); return; }
            if (f === 'qr') { teEdit('', 'Directions', T2 => { T2.spots[i].qr = !!v; }); return; }
            if (f === 'keepCap') { teEdit('', 'Keep caption', T2 => { T2.spots[i].keepCap = !!v; }); return; }
            if (f === 'credit') { if (s.photo) teEdit('credit' + i, 'Photo credit', T2 => { T2.spots[i].photo.credit = v; }, null); return; }
            if (f === 'poiId') {
                const pg = v && poiGroups.find(p => p.disc.userData.id === v), d = pg ? pg.disc.userData : null;
                teEdit('', 'Highlighted point', T2 => {
                    const sp = T2.spots[i]; sp.poiId = v;
                    if (d && !sp.title) { sp.title = d.name || ''; if (!sp.text) sp.text = d.caption || ''; if (!sp.photo && d.tourPhoto && !d.tourPhotoPlaceholder) sp.photo = { src: d.tourPhoto, credit: d.tourPhotoCredit || '', placeholder: !!d.tourPhotoPlaceholder }; }
                });
                return;
            }
            // text fields: no re-render while typing (keeps the cursor); the list and preview follow
            const T = teTour(), snap = JSON.stringify({ tour: T, sel: i }), tag = f + i;
            s[f] = v;
            if (tag !== tourEd.lastTag) { tourEd.past.push({ snap, label: 'Edit ' + f }); tourEd.future = []; tourEd.lastTag = tag; }
            T.updated = Date.now(); toursSave();
            if (live) {
                const row = document.querySelector(`#te-list .te-spot[data-i="${i}"] b`); if (row) row.textContent = teSpotName(s);
                const hd = document.querySelector('#te-insp .ti-head b'); if (hd) hd.textContent = teSpotName(s);
                document.getElementById('te-undo').disabled = false;
                tePreviewCaption(); teRenderPanelBar(T, true);
            }
        }
        function teSwitchTour(id) {
            tourEd.tourId = id; tourEd.past = []; tourEd.future = []; tourEd.roWarned = false;
            teSelect(0);
        }
        function teUniqueName(base) {
            const names = new Set(tourEd.lib.tours.map(t => t.name));
            let n = base, k = 2; while (names.has(n)) n = `${base} ${k++}`;
            return n;
        }
        function teNewTour() {
            const sp = teNewSpot('stop', teCurCam(), { title: '' });
            const cur = sceneSnapshot(), base = tourBaseScene();
            for (const k of TOUR_SCENE_KEYS) if (!sceneEq(cur[k], base[k])) sp.ov[k] = cur[k];   // starts with what is on screen
            const t = { id: tourUid('t'), name: teUniqueName('New tour'), created: Date.now(), updated: Date.now(), spots: [sp] };
            tourEd.lib.tours.push(t); toursSave();
            teSwitchTour(t.id);
            teToast(`“${t.name}” started at the current view — frame the next spot and add it with “+ Spot after this”`);
        }
        function teCopyTour() {
            const T = teTour();
            if (!T) return;
            const t = sceneClone(T);
            t.id = tourUid('t'); t.name = teUniqueName((T.id === 'builtin' ? 'Built-in tour' : T.name) + ' — copy'); t.created = t.updated = Date.now();
            t.spots.forEach(s => { s.id = tourUid('s'); });
            tourEd.lib.tours.push(t); toursSave();
            const sel = tourEd.sel;
            teSwitchTour(t.id); teSelect(sel);
            teToast(`“${t.name}” made — it’s yours to change`);
        }
        function teRenameTour() {
            const T = teTour();
            if (!T || !teEditable()) return;
            teConfirm('Rename this tour', 'The name shows in the tour list and in exported file names.', 'Rename', v => {
                const n = String(v || '').trim();
                if (n && n !== T.name) teEdit('', 'Rename', T2 => { T2.name = n.slice(0, 80); });
            }, { input: T.name });
        }
        function teDeleteTour() {
            const T = teTour();
            if (!T || !teEditable()) return;
            teConfirm(`Delete “${T.name}”?`, `Its ${T.spots.length} spots are removed from this browser. You can undo this right after, or keep a file of it with “Export” first.`, 'Delete tour', () => {
                const lib = tourEd.lib, idx = lib.tours.findIndex(t => t.id === T.id), wasStar = lib.activeId === T.id;
                lib.tours.splice(idx, 1); if (wasStar) lib.activeId = null; toursSave();
                teSwitchTour(lib.activeId || (lib.tours[0] && lib.tours[0].id) || 'builtin');
                teToast(`“${T.name}” deleted`, true, () => {
                    lib.tours.splice(Math.min(idx, lib.tours.length), 0, T); if (wasStar) lib.activeId = T.id; toursSave();
                    teToastHide(); teSwitchTour(T.id);
                });
            });
        }
        function teToggleStar(on) {
            const T = teTour();
            if (!T || !teEditable()) return;
            tourEd.lib.activeId = on ? T.id : null; toursSave(); teRender();
            teToast(on ? `The title screen now plays “${T.name}” in this browser` : 'The title screen plays the built-in tour again');
        }
        async function teExport(all) {
            const list = all ? tourEd.lib.tours : [teTour()].filter(Boolean);
            if (!list.length) { teToast('No saved tours to export yet'); return; }
            const tours = [];
            for (const t of list) {
                const c = sceneClone(t); delete c.id;
                for (const s of c.spots) { delete s.id; if (s.photo) s.photo.src = await photoInline(s.photo.src); }
                tours.push(c);
            }
            const data = { format: 'raschpetzer-tour', version: 1, exported: new Date().toISOString(), tours };
            const slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'tour';
            const name = (all ? 'raschpetzer-tours' : 'tour-' + slug(list[0].name)) + '-' + new Date().toISOString().slice(0, 10) + '.json';
            const a = document.createElement('a');
            a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' }));
            a.download = name; document.body.appendChild(a); a.click();
            setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
            teToast(`Downloaded ${name}`);
        }
        async function teImport(file) {
            let d;
            try { d = JSON.parse(await file.text()); } catch (e) { teToast('That file isn’t a tour (it isn’t JSON)'); return; }
            let raw = [];
            if (d && d.format === 'raschpetzer-tour' && Array.isArray(d.tours)) raw = d.tours;
            else if (d && Array.isArray(d.spots)) raw = [d];
            else if (d && d.defaultTour && Array.isArray(d.defaultTour.spots)) raw = [d.defaultTour];
            else if (d && Array.isArray(d.keys)) raw = [tourFromPath(d, file.name.replace(/\.json$/i, ''))];
            else if (d && d.paths && d.paths.town && Array.isArray(d.paths.town.keys)) raw = [tourFromPath(d.paths.town, 'Town flight (data/render/tour.json)')];
            const lib = tourEd.lib, names = new Set(lib.tours.map(t => t.name));
            let ok = 0, skipped = 0, first = null;
            for (const r of raw) {
                const t = tourSanitize(r);
                if (!t) { skipped++; continue; }
                while (names.has(t.name)) t.name += ' (imported)';
                names.add(t.name);
                for (const s of t.spots) if (s.photo && s.photo.src.startsWith('data:')) s.photo.src = await photoStore(s.photo.src);
                lib.tours.push(t); ok++; first = first || t.id;
            }
            if (!ok) { teToast(raw.length ? 'No usable tour in that file (no spots with a camera)' : 'No tour found in that file'); return; }
            toursSave(); teSwitchTour(first);
            teToast(`${ok} tour${ok > 1 ? 's' : ''} imported${skipped ? `, ${skipped} skipped (no spots with a camera)` : ''}`);
        }

        // --- Preview scrubber: flies the camera along the tour; nothing is changed ---------------
        // The timeline: a dot per spot at its arrival (stops red, fly-overs blue), its linger as a gold bar,
        // a white playhead. Rebuilt with the sidebar; the playhead follows scrubbing.
        function teTimelineRender() {
            const T = teTour(), marks = document.getElementById('te-marks');
            const tm = T && T.spots.length ? userTourTimes(T) : null;
            if (!tm) { marks.innerHTML = ''; teScrubUpdate(); return; }
            const pc = t => (100 * t / tm.total).toFixed(3) + '%';
            marks.innerHTML = T.spots.map((sp, i) => (sp.linger ? `<div class="tt-ling" style="left:${pc(tm.arrive[i])};width:${pc(tm.leave[i] - tm.arrive[i])}"></div>` : '') +
                `<button type="button" class="tt-dot${sp.type === 'fly' ? ' fly' : ''}${i === tourEd.sel ? ' sel' : ''}" data-i="${i}" style="left:${pc(tm.arrive[i])}" ` +
                `title="${teEsc(`${i + 1} · ${teSpotName(sp)} · ${teFmt(tm.arrive[i])}`)}" aria-label="${teEsc(`Spot ${i + 1}: ${teSpotName(sp)}`)}"></button>`).join('');
            teScrubUpdate();
        }
        function teScrubUpdate() {
            const T = teTour(), out = document.getElementById('te-scrub-t'), head = document.getElementById('te-head');
            const tm = T && T.spots.length ? userTourTimes(T) : null;
            if (!tm) { out.textContent = '0:00 / 0:00'; head.style.left = '0'; return; }
            if (!tourEd.scrubbing && !tourEd.scrubView) tourEd.scrubV = Math.round(1000 * (tm.arrive[tourEd.sel] || 0) / tm.total);
            const v = tourEd.scrubV || 0;
            head.style.left = (v / 10) + '%';
            document.getElementById('te-track').setAttribute('aria-valuenow', String(v));
            out.textContent = `${teFmt(tm.total * v / 1000)} / ${teFmt(tm.total)}`;
        }
        function teScrub(v) {
            const T = teTour();
            if (!T || T.spots.length < 2) return;
            if (!tourEd.scrubbing) { tourEd.scrubbing = true; tourEd.scrubShot = userTourShot(T); tourEd.scrubSpot = -1; }
            const shot = tourEd.scrubShot;
            if (!shot) return;
            tourEd.scrubV = v = Math.max(0, Math.min(1000, v));
            const secs = shot.dur * v / 1000, i = userTourSpotIndex(shot, secs);
            if (i !== tourEd.scrubSpot) { tourEd.scrubSpot = i; applyScene(tourSpotScene(T, i)); }
            const q = shot.sampleT(secs);
            camSet(q.pos, q.target);
            tourEd.scrubView = true; tourEd.camMoved = false; teCamUI();
            teScrubUpdate();
        }
        function teScrubEnd() {   // keep the view; select the spot being flown to (its scene is on)
            if (!tourEd.scrubbing) return;
            tourEd.scrubbing = false;
            const i = Math.max(0, tourEd.scrubSpot);
            if (i !== tourEd.sel) { tourEd.sel = i; tourEd.noScroll = false; teRender(); }
            teScrubUpdate();
        }

        // --- Drag the spots' dots in the 3D view (moves where the camera is; height and view direction stay)
        function teDotAt(x, y) {
            const T = teTour();
            if (!T || !teEditable() || !tourEd.preview) return -1;
            const r = renderer.domElement.getBoundingClientRect();
            let best = -1, bd = 14;
            T.spots.forEach((sp, i) => {
                const p = spotCamScene(sp).pos;
                if (p.distanceTo(camera.position) < 1e-3) return;   // the camera sits on it
                const v = p.clone().project(camera);
                if (v.z > 1 || v.z < -1) return;
                const d = Math.hypot(r.left + (v.x + 1) / 2 * r.width - x, r.top + (1 - v.y) / 2 * r.height - y);
                if (d < bd) { bd = d; best = i; }
            });
            return best;
        }
        function teInit3dDrag() {
            const box = document.getElementById('canvas-container'), ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
            let drag = null, justDragged = false;
            const groundAt = (e, y) => {
                const r = renderer.domElement.getBoundingClientRect();
                ndc.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
                ray.setFromCamera(ndc, camera);
                const hit = new THREE.Vector3();
                return ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -y), hit) ? hit : null;
            };
            box.addEventListener('pointerdown', e => {
                if (!tourEd.open || e.button !== 0 || e.target !== renderer.domElement) return;
                const i = teDotAt(e.clientX, e.clientY);
                if (i < 0) return;
                e.stopPropagation(); e.preventDefault();
                const sp = teTour().spots[i];
                drag = { i, orig: sceneClone(sp.cam), y: spotCamScene(sp).pos.y, id: e.pointerId, moved: false };
                document.body.classList.add('te-dragging');
                try { box.setPointerCapture(e.pointerId); } catch (er) {}
            }, true);
            box.addEventListener('pointermove', e => {
                if (!tourEd.open) return;
                if (!drag) { if (e.buttons === 0) document.body.classList.toggle('te-spot-hover', teDotAt(e.clientX, e.clientY) >= 0); return; }
                e.stopPropagation();
                const h = groundAt(e, drag.y);
                if (!h) return;
                const sp = teTour().spots[drag.i], g = sceneToGeoKey(h);
                sp.cam.pos = { lat: g.lat, lon: g.lon, agl: drag.orig.pos.agl };
                drag.moved = true; teRoutePreview();
            }, true);
            const end = e => {
                if (!drag) return;
                e.stopPropagation();
                const d = drag; drag = null;
                document.body.classList.remove('te-dragging');
                const T = teTour(), sp = T.spots[d.i], cam = sceneClone(sp.cam);
                sp.cam = d.orig;
                if (d.moved) {
                    justDragged = true; setTimeout(() => { justDragged = false; }, 0);
                    teEdit('', 'Move spot in 3D', T2 => { T2.spots[d.i].cam = cam; }, `“${teSpotName(sp)}” moved — the camera keeps its height and direction`);
                } else if (d.i !== tourEd.sel) teSelect(d.i);   // a click on a dot selects that spot
                else teRoutePreview();
            };
            box.addEventListener('pointerup', end, true);
            box.addEventListener('pointercancel', end, true);
            box.addEventListener('click', e => { if (justDragged) { e.stopPropagation(); e.preventDefault(); } }, true);
        }

        // --- Drag to reorder in the list ------------------------------------------------------------
        function teInitListDrag() {
            const list = document.getElementById('te-list');
            let d = null;
            const gapAt = y => {   // index of the gap nearest to y (0..n)
                const rows = [...list.querySelectorAll('.te-spot')];
                for (let k = 0; k < rows.length; k++) { const r = rows[k].getBoundingClientRect(); if (y < r.top + r.height / 2) return k; }
                return rows.length;
            };
            list.addEventListener('pointerdown', e => {
                const b = e.target.closest('.te-spot');
                if (!b || e.button !== 0 || !teEditable()) return;
                d = { from: +b.dataset.i, y0: e.clientY, on: false, el: b, id: e.pointerId };
            });
            list.addEventListener('pointermove', e => {
                if (!d) return;
                if (!d.on) {
                    if (Math.abs(e.clientY - d.y0) < 6) return;
                    d.on = true; d.el.classList.add('dragging'); document.body.classList.add('te-dragging');
                    try { list.setPointerCapture(d.id); } catch (er) {}
                    d.line = document.createElement('div'); d.line.className = 'te-drop'; list.appendChild(d.line);
                }
                e.preventDefault();
                const lr = list.getBoundingClientRect();
                if (e.clientY < lr.top + 24) list.scrollTop -= 8; else if (e.clientY > lr.bottom - 24) list.scrollTop += 8;
                const rows = [...list.querySelectorAll('.te-spot')], g = gapAt(e.clientY);
                const ref = rows[Math.min(g, rows.length - 1)].getBoundingClientRect();
                d.gap = g;
                d.line.style.top = ((g < rows.length ? ref.top : ref.bottom) - lr.top + list.scrollTop) + 'px';
            });
            const end = () => {
                if (!d) return;
                const x = d; d = null;
                if (!x.on) return;
                document.body.classList.remove('te-dragging');
                if (x.line) x.line.remove();
                x.el.classList.remove('dragging');
                tourEd.dragClick = true; setTimeout(() => { tourEd.dragClick = false; }, 0);
                const to = x.gap > x.from ? x.gap - 1 : x.gap;
                if (x.gap != null && to !== x.from) teMoveSpot(x.from, to);
            };
            list.addEventListener('pointerup', end);
            list.addEventListener('pointercancel', end);
        }

        function initTourEditor() {
            const $ = id => document.getElementById(id);
            $('btn-path-editor').addEventListener('click', () => setTimeout(() => tourEd.open ? tourEdClose() : tourEdOpen(), 0));
            $('te-close').addEventListener('click', tourEdClose);
            $('te-undo').addEventListener('click', teUndo);
            $('te-redo').addEventListener('click', teRedo);
            $('te-tour').addEventListener('change', e => teSwitchTour(e.target.value));
            $('te-new').addEventListener('click', teNewTour);
            $('te-dup').addEventListener('click', teCopyTour);
            $('te-rename').addEventListener('click', teRenameTour);
            $('te-del').addEventListener('click', teDeleteTour);
            $('te-star').addEventListener('change', e => teToggleStar(e.target.checked));
            $('te-add').addEventListener('click', teAddAfter);
            $('te-play').addEventListener('click', tePlay);
            $('te-export').addEventListener('click', () => teExport(false));
            $('te-export-all').addEventListener('click', () => teExport(true));
            $('te-import').addEventListener('click', () => $('te-file').click());
            $('te-file').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) teImport(f); });
            $('te-ro').addEventListener('click', e => { if (e.target.closest('[data-a=copy]')) teCopyTour(); });
            $('te-list').addEventListener('click', e => {
                if (tourEd.dragClick) return;
                const ins = e.target.closest('.te-ins');
                if (ins) { teInsertBetween(+ins.dataset.ins); return; }
                const b = e.target.closest('.te-spot');
                if (b) teSelect(+b.dataset.i, e.shiftKey ? { go: 'jump' } : {});
            });
            $('te-list').addEventListener('keydown', e => {   // ↑ / ↓ move through the spots
                if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
                e.preventDefault(); e.stopPropagation();
                const dir = e.key === 'ArrowDown' ? 1 : -1;
                if (e.altKey) teMoveSpot(tourEd.sel, tourEd.sel + dir); else teSelect(tourEd.sel + dir);
                const b = $('te-list').querySelector('.te-spot.sel'); if (b) b.focus();
            });
            const insp = $('te-insp');
            insp.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) teSpotAction(b.dataset.a); });
            insp.addEventListener('input', e => {
                const f = e.target.dataset && e.target.dataset.f;
                if (f === 'kicker' || f === 'title' || f === 'text') teField(f, e.target, true);
                else if (f === 'linger' && e.target.type === 'range') { const n = insp.querySelector('input[type=number][data-f=linger]'); if (n) n.value = e.target.value; }
            });
            insp.addEventListener('change', e => {
                const f = e.target.dataset && e.target.dataset.f;
                if (f && f !== 'kicker' && f !== 'title' && f !== 'text') teField(f, e.target, false);
                else if (f) teRender();   // a text field done: refresh times and labels
                if (e.target.id === 'ti-file' && e.target.files[0]) {
                    const file = e.target.files[0], i = tourEd.sel;
                    photoFromFile(file).then(photoStore).then(src => {
                        teEdit('', 'Photo', T2 => { if (T2.spots[i]) T2.spots[i].photo = { src, credit: '' }; }, 'Photo added — add its credit below');
                    }).catch(() => teToast('That file couldn’t be read as a picture'));
                }
            });
            $('te-cam-save').addEventListener('click', teSaveCam);
            $('te-cam-back').addEventListener('click', () => teGo(teSpot()));
            $('te-toast').addEventListener('click', e => {
                const a = e.target.closest('[data-a]'); if (!a) return;
                if (a.dataset.a === 'undo' && tourEd.toastUndo) { const fn = tourEd.toastUndo; teToastHide(); fn(); } else teToastHide();
            });
            $('te-confirm').addEventListener('click', e => {
                const a = e.target.closest('[data-a]');
                if (a) teConfirmClose(a.dataset.a === 'yes'); else if (e.target.id === 'te-confirm') teConfirmClose(false);
            });
            // The right panel's own buttons for the spot's scene
            $('te-sb-reset').addEventListener('click', () => {
                const s = teSpot(); if (!s || !teEditable()) return;
                teEdit('', 'Reset scene', T2 => { T2.spots[tourEd.sel].ov = {}; }, `Scene of “${teSpotName(s)}” reset to the previous spot’s`);
                applyScene(tourSpotScene(teTour(), tourEd.sel)); teRender();
            });
            $('te-sb-copy').addEventListener('click', () => {
                const T = teTour(), s = teSpot(); if (!s || !teEditable()) return;
                const k = T.spots.length - 1 - tourEd.sel;
                teConfirm(`Copy this scene to the ${k} following spot${k > 1 ? 's' : ''}?`,
                    'Their own scene changes (layers, buildings, routes, the qanat and how it is revealed) are dropped, so they all look like this spot. Cameras, texts and photos stay. You can undo this.',
                    `Copy to ${k} spot${k > 1 ? 's' : ''}`, () => {
                        teEdit('', 'Copy scene to following', T2 => { for (let j = tourEd.sel + 1; j < T2.spots.length; j++) T2.spots[j].ov = {}; },
                            `Scene of “${teSpotName(s)}” copied to ${k} following spot${k > 1 ? 's' : ''}`);
                    });
            });
            // Any change in the right panel while editing = this spot's scene (after the control's own handler ran).
            const onPanel = e => {
                const id = e.target && e.target.id;
                if (!tourEd.open || !id || !(id.startsWith('param-') || id.startsWith('ov-')) || !e.target.closest('#ui-panel')) return;
                setTimeout(() => teCaptureScene(id), 0);
            };
            document.addEventListener('change', onPanel);
            document.addEventListener('input', onPanel);
            const grid = $('preset-grid');
            if (grid) grid.addEventListener('click', () => { if (tourEd.open) setTimeout(() => teCaptureScene('preset'), 80); });
            controls.addEventListener('change', () => { if (tourEd.open && !tourEd.scrubView) teCheckMoved(); });
            controls.addEventListener('start', () => {
                if (tourEd.flying) tourEd.flying = null;   // the visitor took the camera mid-flight
                if (tourEd.scrubView) { tourEd.scrubView = false; teCheckMoved(); }
            });
            // Clicking a spot flies there; the ✈ / ⚡ toggle (or Shift+click) jumps instead.
            try { tourEd.jump = localStorage.getItem('rasch-tour-ed-jump') === '1'; tourEd.showRoute = localStorage.getItem('rasch-tour-ed-route') === '1'; } catch (e) {}
            const jumpUI = () => {
                const b = $('te-jump');
                b.textContent = tourEd.jump ? '⚡' : '✈';
                b.setAttribute('aria-pressed', String(!!tourEd.jump));
                b.title = tourEd.jump ? 'Clicking a spot jumps there — click to fly instead' : 'Clicking a spot flies there (Shift+click jumps) — click to always jump';
                b.setAttribute('aria-label', tourEd.jump ? 'Jump to spots (on)' : 'Jump to spots (off: flying)');
            };
            jumpUI();
            $('te-jump').addEventListener('click', () => { tourEd.jump = !tourEd.jump; try { localStorage.setItem('rasch-tour-ed-jump', tourEd.jump ? '1' : '0'); } catch (e) {} jumpUI(); });
            $('te-route').checked = !!tourEd.showRoute;
            $('te-route').addEventListener('change', e => { tourEd.showRoute = e.target.checked; try { localStorage.setItem('rasch-tour-ed-route', tourEd.showRoute ? '1' : '0'); } catch (er) {} teRoutePreview(); });
            // Timeline: drag along it to fly the camera; a click on a dot selects that spot.
            const track = $('te-track');
            let tdrag = null;
            const trackV = e => { const r = track.getBoundingClientRect(); return Math.round(1000 * (e.clientX - r.left) / Math.max(1, r.width)); };
            track.addEventListener('pointerdown', e => {
                if (e.button !== 0) return;
                const dot = e.target.closest('.tt-dot');
                tdrag = { x0: e.clientX, dot: dot ? +dot.dataset.i : -1, on: !dot };
                try { track.setPointerCapture(e.pointerId); } catch (er) {}
                if (tdrag.on) teScrub(trackV(e));
                e.preventDefault();
            });
            track.addEventListener('pointermove', e => {
                if (!tdrag) return;
                if (!tdrag.on && Math.abs(e.clientX - tdrag.x0) > 4) tdrag.on = true;
                if (tdrag.on) teScrub(trackV(e));
            });
            const tEnd = () => {
                if (!tdrag) return;
                const d = tdrag; tdrag = null;
                if (d.on) teScrubEnd(); else if (d.dot >= 0) teSelect(d.dot);
            };
            track.addEventListener('pointerup', tEnd);
            track.addEventListener('pointercancel', tEnd);
            track.addEventListener('keydown', e => {   // ← / → step 1 %, Shift 10 %
                if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
                e.preventDefault(); e.stopPropagation();
                teScrub((tourEd.scrubV || 0) + (e.key === 'ArrowRight' ? 1 : -1) * (e.shiftKey ? 100 : 10));
                clearTimeout(tourEd.keyScrubT); tourEd.keyScrubT = setTimeout(teScrubEnd, 600);
            });
            teInitListDrag(); teInit3dDrag();
            document.addEventListener('keydown', e => {
                if (!tourEd.open) return;
                if (e.key === 'Escape' && tourEd.confirm) { e.preventDefault(); teConfirmClose(false); return; }
                if (e.key === 'Enter' && tourEd.confirm && e.target.id === 'te-confirm-in') { e.preventDefault(); teConfirmClose(true); return; }
                if (isTypingTarget(e.target)) return;
                const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
                if (mod && k === 'z') { e.preventDefault(); if (e.shiftKey) teRedo(); else teUndo(); }
                else if (mod && k === 'y') { e.preventDefault(); teRedo(); }
            });
        }
        export { teToast, tourEdOpen, tourEdClose, initTourEditor };
