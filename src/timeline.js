        import { params } from './params.js';
        import { SHAFTS, TIMELINE, sliderToYear, yearToSlider, shaftTimeState, timelineEventAt } from './data.js';
        import { buildParametricModel } from './model.js';
        // --- Timeline slider: colour bands per era + a live year/period readout ------
        const TL_KIND_COLORS = {
            build: '#e08a2b', use: '#2f7fd6', dormant: '#7c8794',
            rediscovery: '#2fae66', investigation: '#22b8b0', exploration: '#8b5cf6'
        };
        // Two macro-phases: the ancient aqueduct life-cycle vs. the modern research campaigns.
        const TL_MODERN = ['rediscovery', 'investigation', 'exploration'];
        const TL_DORMANT_START = 350;   // antiquity | modern boundary (start of the dormant gap)
        // Which macro-era + colour a given year sits in (drives the big header pill).
        function eraInfo(year) {
            if (year < TIMELINE.spanAD[0] + 31) return { name: 'Before construction', color: '#7c8794' };
            const ev = timelineEventAt(year);
            if (ev) {
                const macro = TL_MODERN.includes(ev.kind) ? 'Modern research'
                    : (ev.kind === 'build' ? 'Roman construction'
                    : ev.kind === 'use' ? 'Roman service' : 'Dormant');
                return { name: macro, color: TL_KIND_COLORS[ev.kind] || '#7c8794' };
            }
            const lastEnd = Math.max(...(TIMELINE.events || [{ toAD: 2000 }]).map(e => e.toAD));
            if (year > lastEnd) return { name: 'Present day', color: '#2fae66' };
            return { name: '—', color: '#7c8794' };
        }
        function buildTimelineBands() {
            const track = document.getElementById('timeline-track');
            if (!track) return;
            track.innerHTML = '';
            (TIMELINE.events || []).forEach(e => {
                const l = yearToSlider(e.fromAD), r = yearToSlider(e.toAD);
                const d = document.createElement('div');
                d.className = 'tl-band' + (e.kind === 'dormant' ? ' tl-dormant' : '');
                d.style.left = (l * 100).toFixed(2) + '%';
                d.style.width = Math.max(0.8, (r - l) * 100).toFixed(2) + '%';
                if (e.kind !== 'dormant') d.style.background = TL_KIND_COLORS[e.kind] || '#6b7280';
                d.title = e.label + ' (' + e.fromAD + '–' + e.toAD + ' AD) — click to jump';
                // Label the dormant gap with its true duration so the compressed axis is honest.
                if (e.kind === 'dormant') {
                    const dur = document.createElement('span');
                    dur.className = 'tl-dur';
                    dur.textContent = '≈ ' + Math.round((e.toAD - e.fromAD) / 10) * 10 + ' yrs dormant';
                    d.appendChild(dur);
                }
                d.addEventListener('click', () => { tlPause(); tlSetT(yearToSlider(e.fromAD), true); });
                track.appendChild(d);
            });
            // Break marker at the antiquity | modern boundary (start of the compressed gap).
            const brk = document.createElement('div');
            brk.className = 'tl-break';
            brk.style.left = (yearToSlider(TL_DORMANT_START) * 100).toFixed(2) + '%';
            track.appendChild(brk);
            // Axis tick labels at the era boundaries (piecewise-scaled positions).
            const axis = document.getElementById('timeline-axis');
            if (axis) {
                axis.innerHTML = '';
                [[131, '131 AD'], [350, '350'], [1913, '1913'], [2025, 'present']].forEach(([y, lab]) => {
                    const s = document.createElement('span');
                    s.textContent = lab;
                    s.style.left = (yearToSlider(y) * 100).toFixed(2) + '%';
                    axis.appendChild(s);
                });
            }
        }
        function updateTimelineReadout() {
            const lbl = document.getElementById('lbl-year');
            const ro = document.getElementById('timeline-readout');
            const ph = document.getElementById('tl-playhead');
            const y = params.year;
            const yTxt = y >= 2025 ? 'present' : (y + ' AD');
            if (lbl) lbl.textContent = yTxt;
            // Reflect the perched water table's auto-show (pre-construction years) in the
            // checkbox too, so it doesn't look "off" while the feature is visibly rendered.
            const perchedCb = document.getElementById('param-perched');
            if (perchedCb) perchedCb.checked = params.showPerched || y < 131;
            // Match the native range thumb (inset by half its width), so the knob sits exactly
            // under the pointer instead of drifting by ~half a thumb toward the ends.
            if (ph) ph.style.left = 'calc(var(--tl-thumb) / 2 + ' + yearToSlider(y).toFixed(4) + ' * (100% - var(--tl-thumb)))';
            // Big era pill (name + colour) — the "which era" answer, always in sync.
            const era = eraInfo(y);
            const eraName = document.getElementById('tl-era-name');
            const eraDot = document.querySelector('#tl-era .tl-era-dot');
            const knob = document.getElementById('tl-playhead');
            if (eraName) eraName.textContent = era.name;
            if (eraDot) eraDot.style.background = era.color;
            if (knob) knob.style.borderColor = era.color;
            if (!ro) return;
            const ev = timelineEventAt(y);
            const lastEnd = Math.max(...(TIMELINE.events || [{ toAD: 2000 }]).map(e => e.toAD));
            if (ev) {
                const span = (ev.fromAD === ev.toAD) ? (ev.fromAD + ' AD') : (ev.fromAD + '–' + ev.toAD + ' AD');
                ro.innerHTML = '<b style="color:' + era.color + '">' + ev.label + '</b> · ' + span +
                    (ev.status === 'inferred' ? ' · inferred' : '');
            } else if (y < TIMELINE.spanAD[0] + 31) {
                ro.innerHTML = '<b style="color:' + era.color + '">Before construction</b> · plateau not yet worked';
            } else if (y > lastEnd) {
                ro.innerHTML = '<b style="color:' + era.color + '">Present day</b> · excavated & conserved (~310 m explored)';
            } else {
                ro.textContent = '—';
            }
        }

        // --- Timeline playback: smooth animated year sweep -------------------------------
        // The slider fraction t (0..1) advances at a constant rate, so the piecewise year
        // axis gives each era screen-time proportional to its track width (the Roman era gets
        // the most). The heavy model rebuild only fires when the discrete shaft/gallery STATE
        // actually changes (state signature), so playback stays smooth between transitions.
        let tlT = 1, tlPlaying = false, tlRAF = null, tlLastTs = 0, tlSig = null;
        function setTlT(t) { tlT = t; }   // the slider position only (the caller syncs the thumb)
        const TL_SWEEP_MS = 16000;
        function tlStateSig(year) {
            let s = (year >= 131 ? 'G' : '') + (year >= 140 && year <= 350 ? 'S' : '');
            for (const sh of SHAFTS) {
                if (!sh.dates) continue;
                const st = shaftTimeState(sh, year);
                s += st.show ? (st.solid ? '2' : '1') : '0';
            }
            return s;
        }
        function setPlayLabel() {
            const b = document.getElementById('tl-play');
            if (b) { b.textContent = tlPlaying ? '⏸ Pause' : '▶ Play'; b.classList.toggle('active', tlPlaying); }
        }
        function tlApply(year, force) {
            params.year = year;
            updateTimelineReadout();
            const sig = tlStateSig(year);
            if (force || sig !== tlSig) { tlSig = sig; buildParametricModel(); }
        }
        function tlSetT(t, force) {
            tlT = Math.max(0, Math.min(1, t));
            const sl = document.getElementById('param-year');
            if (sl) sl.value = Math.round(tlT * 1000);
            tlApply(sliderToYear(tlT), force);
        }
        function tlTick(ts) {
            if (!tlPlaying) return;
            if (!tlLastTs) tlLastTs = ts;
            const dt = ts - tlLastTs; tlLastTs = ts;
            const t = tlT + dt / TL_SWEEP_MS;
            if (t >= 1) { tlSetT(1, false); tlPause(); return; }
            tlSetT(t, false);
            tlRAF = requestAnimationFrame(tlTick);
        }
        function tlPlay() {
            if (tlT >= 1) tlSetT(0, true);   // restart from the beginning if parked at the end
            tlPlaying = true; tlLastTs = 0; setPlayLabel();
            tlRAF = requestAnimationFrame(tlTick);
        }
        function tlPause() {
            tlPlaying = false;
            if (tlRAF) { cancelAnimationFrame(tlRAF); tlRAF = null; }
            setPlayLabel();
        }
        function setupTimeline() {
            const sl = document.getElementById('param-year');
            if (!sl) return;
            buildTimelineBands();
            tlT = yearToSlider(params.year);
            sl.value = Math.round(tlT * 1000);
            sl.addEventListener('input', e => { tlPause(); tlSetT(parseFloat(e.target.value) / 1000, false); });
            // Magnetic snap: on release, if the playhead landed very near an era boundary
            // (event start/end, construction, present), snap exactly to it. Helps touch users
            // hit the meaningful moments; the small threshold leaves precise years untouched.
            const SNAP_TS = [...new Set((TIMELINE.events || []).flatMap(e => [e.fromAD, e.toAD])
                .concat([TIMELINE.spanAD[0] + 31, TIMELINE.spanAD[1]]))].map(yearToSlider);
            const SNAP_THRESH = 0.02;
            sl.addEventListener('change', () => {
                let best = null, bestD = SNAP_THRESH;
                for (const bt of SNAP_TS) { const d = Math.abs(tlT - bt); if (d < bestD) { bestD = d; best = bt; } }
                if (best != null) tlSetT(best, false);
            });
            document.getElementById('tl-play').addEventListener('click', () => tlPlaying ? tlPause() : tlPlay());
            document.getElementById('tl-present').addEventListener('click', () => { tlPause(); tlSetT(1, true); });
            updateTimelineReadout();
        }
        export { updateTimelineReadout, tlT, setTlT, tlPause, setupTimeline };
