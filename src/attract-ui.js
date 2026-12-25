        import { params, tourEd } from './params.js';
        import { QANAT, TOUR_SHOTS } from './data.js';
        import { selectSpotAt, setSelectionURL } from './selection.js';
        import { spotSelId } from './fades.js';
        import { poiSelectedId, poiGroups, flyToPoi } from './poi.js';
        import { renderSpotPanel } from './panels.js';
        import { attract, markInteraction, startAttract, playTourNow, stopAttract, attractTakeControl, attractResume } from './attract.js';
        import { tourFromShafts } from './tours.js';
        import { initTourEditor } from './tour-editor.js';
        function isTypingTarget(t) {
            return !!(t && (t.isContentEditable || /^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName)));
        }
        // Tour: jump to the previous/next shot (the tour keeps running from there).
        function attractGoto(i, secs = 0) {
            const n = attract.shots.length;
            if (!n) return;
            const wasManual = attract.manual;
            attractResume();   // (sets attract.from to the visitor's camera when they had the controls)
            if (!wasManual && attract.pose) attract.from = { pos: attract.pose.pos.clone(), target: attract.pose.target.clone() };
            attract.idx = ((i % n) + n) % n;
            attract.shotStart = performance.now() - secs * 1000; attract.blendStart = performance.now();
            attract.capKey = undefined;   // the next frame shows the caption of exactly this moment (attractCaptionAt)
            attract.revealDone = false; attract.revealOpen = false;   // a manual jump shows the cut-through (and everything else) in action, not its resting state
            markInteraction();
        }
        // ← / → : the previous / next DOT, exactly as clicking it (a dot is a shot or a station inside one).
        function attractGotoDot(j) {
            const map = attract.dotMap;
            if (!map || !map.length) return attractGoto(Math.max(0, attract.idx) + (j < 0 ? -1 : 1));
            const m = map[((j % map.length) + map.length) % map.length];
            attractGoto(m.shot, m.secs);
        }
        function attractDotAt(secs) {   // the current dot (as updateAttractDots marks it)
            const map = attract.dotMap || [];
            let cur = -1;
            for (let j = 0; j < map.length; j++) if (map[j].shot === attract.idx && secs >= map[j].secs - 1e-6) cur = j;
            return cur;
        }
        function attractJump(step) {
            const secs = ((attract.manual ? attract.pausedAt : performance.now()) - attract.shotStart) / 1000;
            let cur = attractDotAt(secs);   // from the clock, so quick repeated presses keep stepping
            if (cur < 0) {   // before the shot's first dot: its next / previous dot
                const first = (attract.dotMap || []).findIndex(m => m.shot === attract.idx);
                cur = first < 0 ? -1 : first - (step > 0 ? 1 : 0);
            }
            attractGotoDot(cur + step);
        }
        // Station dots: one per tour shot, plus one per named station INSIDE a shot (a key with
        // `station` in the camera path, e.g. the sports complex in the town flight). The current
        // one shows its progress; tap / click any to jump there (a tooltip names it).
        function buildAttractDots() {
            const dots = document.getElementById('at-dots');
            if (!dots) return;
            attract.dotMap = [];
            attract.shots.forEach((sh, i) => {
                if (!sh.userTour) attract.dotMap.push({ shot: i, secs: 0, label: sh.title || sh.kicker || '' });   // a saved tour: one dot per stop
                (sh.stations || []).forEach(st => attract.dotMap.push({ shot: i, secs: st.at, label: st.label }));
            });
            const q = t => String(t).replace(/"/g, '&quot;');
            dots.innerHTML = attract.dotMap.map((m, j) =>
                `<button type="button" class="at-dot" data-i="${j}" data-label="${q(m.label)}" aria-label="Station ${j + 1}: ${q(m.label)}"></button>`).join('');
            attract.dotCur = -1;
        }
        function updateAttractDots(secs) {
            const map = attract.dotMap, dots = document.getElementById('at-dots');
            if (!map || !dots) return;
            const cur = attractDotAt(secs);
            if (cur !== attract.dotCur) {
                attract.dotCur = cur;
                [...dots.children].forEach((d, j) => d.classList.toggle('on', j === cur));
            }
            const el = dots.children[cur];
            if (el && cur >= 0) {
                const sh = attract.shots[attract.idx], nx = map[cur + 1] && map[cur + 1].shot === attract.idx ? map[cur + 1].secs : sh.dur;
                el.style.setProperty('--p', Math.max(0, Math.min(1, (secs - map[cur].secs) / Math.max(0.01, nx - map[cur].secs))).toFixed(3));
            }
        }
        // Explore: select the previous/next point of interest (data/poi.json order, without
        // the whole-site marker) and fly to it.
        // Stations in tour order: the car park last ("how to get there"), then the rest.
        const TOUR_POI_ORDER = (TOUR_SHOTS.pois && TOUR_SHOTS.pois.order) || [];   // data/render/tour.json shots.pois.order
        const TOUR_OMIT = (TOUR_SHOTS.pois && TOUR_SHOTS.pois.omit) || [];   // not part of the title tour (no stop, no marker while it runs)
        function poiStations() {
            const rank = pg => { const id = pg.disc.userData.id, i = TOUR_POI_ORDER.indexOf(id);
                return pg.kiosk ? -1 : i >= 0 ? i : 100 + poiGroups.indexOf(pg); };
            return poiGroups.filter(p => !p.site).sort((a, b) => rank(a) - rank(b));
        }
        function stepPoi(step) {
            const list = poiStations();
            if (!list.length) return;
            const cur = list.findIndex(p => p.disc.userData.id === poiSelectedId);
            const pg = list[cur < 0 ? (step > 0 ? 0 : list.length - 1) : ((cur + step) % list.length + list.length) % list.length];
            const d = pg.disc.userData;
            selectSpotAt(d, pg.group.position); renderSpotPanel(d);
            setSelectionURL('spot', spotSelId(d));
            // The kiosk is out in the town: frame it wider than the on-site stops.
            flyToPoi(d.id, pg.kiosk ? 700 : 380);
        }
        function initAttract() {
            // Developer mode's "Guided tour": the shafts one by one, on the title-screen player.
            document.getElementById('btn-tour').addEventListener('click', () => playTourNow(tourFromShafts()));
            // Any deliberate interaction ends the title screen (and is swallowed, so the same
            // touch doesn't also select or drag); every interaction resets the idle timer.
            const onInteract = ev => {
                markInteraction();
                if (ev.type === 'keydown' && (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight') &&
                    !ev.metaKey && !ev.ctrlKey && !ev.altKey && !ev.shiftKey && !isTypingTarget(ev.target) && !tourEd.open) {
                    // ← / → : previous / next station — tour shot, or (exploring) point of interest.
                    ev.preventDefault(); ev.stopPropagation();
                    const step = ev.key === 'ArrowRight' ? 1 : -1;
                    if (attract.on) attractJump(step); else stepPoi(step);   // attractGoto resumes from the visitor's camera itself
                    return;
                }
                if (!attract.on) return;
                if (ev.type === 'pointermove') return;
                if (ev.target && ev.target.closest && ev.target.closest('#at-controls, #at-dots')) return;   // its own buttons
                if (ev.type === 'keydown') {
                    if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); stopAttract(); }   // (startAttract closed the modals: theirs has nothing to do)
                    return;
                }
                // Touch / drag / wheel: the visitor takes the camera. The title screen stays;
                // the tour pauses (Resume / Explore buttons appear) and resumes by itself after
                // ATTRACT_MANUAL_IDLE_MS without input. The event is NOT swallowed, so this same
                // gesture already orbits / zooms.
                if (!attract.manual) attractTakeControl();
            };
            ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(t =>
                window.addEventListener(t, onInteract, { capture: true, passive: false }));
            window.addEventListener('pointermove', onInteract, { capture: true, passive: true });
            const cb = document.getElementById('param-attract');
            if (cb) cb.addEventListener('change', e => {
                params.attractMode = e.target.checked;
                markInteraction();
            });
            const rv = document.getElementById('param-attract-reveal');
            if (rv) rv.addEventListener('change', e => { params.attractReveal = e.target.value; });
            const bl = document.getElementById('param-attract-blur');
            const applyBlur = () => {
                document.getElementById('attract').classList.toggle('blur', !!params.attractBlur);
                document.body.classList.toggle('panel-blur', !!params.attractBlur);
            };
            if (bl) bl.addEventListener('change', e => { params.attractBlur = e.target.checked; applyBlur(); });
            applyBlur();
            const ef = document.getElementById('param-edge-fade');
            if (ef) ef.addEventListener('change', e => { params.contextEdgeFade = e.target.checked; });
            document.getElementById('at-dots').addEventListener('click', ev => {
                const b = ev.target.closest && ev.target.closest('.at-dot');
                const m = b && attract.dotMap && attract.dotMap[+b.dataset.i];
                if (b && attract.on) attractGotoDot(+b.dataset.i);
            });
            const btn = document.getElementById('btn-attract');
            if (btn) btn.addEventListener('click', () => setTimeout(startAttract, 0));
            initTourEditor();
            // Title facts, taking turns under the subtitle. Each one is in the SSOT:
            // service AD 140–350 and water still running out at the spring (site.json, poi.json),
            // the deepest shaft (QANAT.maxDepthM), the 1986 rediscovery (poi.json P5).
            const facts = ['Still carrying water after nearly 1,900 years',
                `Shafts dug by hand up to ${QANAT.maxDepthM} m into the hill`,
                'Rediscovered in 1986 — open to visitors'];
            let fi = 0;
            setInterval(() => {
                const el = document.getElementById('at-subsub');
                if (!el || !attract.on) return;
                el.classList.add('fade');
                setTimeout(() => { fi = (fi + 1) % facts.length; el.textContent = facts[fi]; el.classList.remove('fade'); }, 800);
            }, 9000);
            const btn2 = document.getElementById('btn-title-screen');
            if (btn2) btn2.addEventListener('click', () => setTimeout(startAttract, 0));
            document.getElementById('at-resume').addEventListener('click', () => attractResume());
            document.getElementById('at-exit').addEventListener('click', () => stopAttract());
        }
        export { isTypingTarget, attractGoto, attractGotoDot, buildAttractDots, updateAttractDots, TOUR_POI_ORDER,
            TOUR_OMIT, poiStations, stepPoi, initAttract };
