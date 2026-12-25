        import { params } from './params.js';
        import { SSOT, shaftById, REAL_FLOOR, provOf } from './data.js';
        import { selectAt, selectSpotAt, clearSelectionMarker, resetInspectorToEmpty, setSelectionURL,
            parseSelectionFromURL } from './selection.js';
        import { shaftMeshes, spotMeshes, spotSelId, xsecMeshes, strataMeshes, qanatMeshes, clipHidesHit } from './fades.js';
        import { camera, renderer, modelGroup } from './init.js';
        import { lastBasePts } from './model.js';
        import { SITE_LOD, flyToPoi } from './poi.js';
        import { renderSpotPanel, setPanelMode, showInspector } from './panels.js';
        import { annotateMode, addAnnotation, measureMode, addMeasurePoint, markProfileShaft } from './tools.js';
        import { attract } from './attract.js';
        // --- Shaft hover (tooltip, shown only after a long dwell) + click (info panel) ---
        const raycaster = new THREE.Raycaster();
        const ndc = new THREE.Vector2();
        let hoverActive = false;
        const HOVER_DWELL_MS = 600;
        // Widen TAPS (not hover) to a ~44px box: try the exact point first, then a ring of
        // offset points covering a 44px-square around it, closest-first, so a shaft/hotspot/
        // qanat tube that only projects to a few screen pixels at typical zoom is still
        // reliably tappable (Apple HIG minimum touch target — applies on desktop clicks too).
        const TAP_SAMPLE_RADIUS_PX = 18;   // half-width of the sampled box; also drives the hitbox overlay (see updateHitboxOverlay)
        const TAP_SAMPLE_OFFSETS = [[0, 0], [TAP_SAMPLE_RADIUS_PX, 0], [-TAP_SAMPLE_RADIUS_PX, 0],
            [0, TAP_SAMPLE_RADIUS_PX], [0, -TAP_SAMPLE_RADIUS_PX],
            [TAP_SAMPLE_RADIUS_PX, TAP_SAMPLE_RADIUS_PX], [TAP_SAMPLE_RADIUS_PX, -TAP_SAMPLE_RADIUS_PX],
            [-TAP_SAMPLE_RADIUS_PX, TAP_SAMPLE_RADIUS_PX], [-TAP_SAMPLE_RADIUS_PX, -TAP_SAMPLE_RADIUS_PX]];
        function pickInMeshes(dom, ev, meshes, filter) {
            const r = dom.getBoundingClientRect();
            for (const [dx, dy] of TAP_SAMPLE_OFFSETS) {
                ndc.x = ((ev.clientX + dx - r.left) / r.width) * 2 - 1;
                ndc.y = -((ev.clientY + dy - r.top) / r.height) * 2 + 1;
                raycaster.setFromCamera(ndc, camera);
                const hits = raycaster.intersectObjects(meshes, false);
                const hit = filter ? hits.find(filter) : hits[0];
                if (hit) return hit;
            }
            return undefined;
        }
        function setupShaftInteraction() {
            const dom = renderer.domElement;
            const tip = document.getElementById('shaft-tooltip');
            const HOVER_TOOLTIP = false;   // hover overlays disabled — click a shaft for its info panel
            let dwellTimer = null, dwellShaft = null, lastEv = null;
            function pick(ev) {
                if (!params.showQanat && !attract.on) return undefined;   // hidden qanat: nothing to click
                return pickInMeshes(dom, ev, shaftMeshes, h => !clipHidesHit(h));
            }
            function pickSpot(ev) {
                // Raycasting ignores .visible, so skip POI markers hidden by the declutter pass.
                const shown = o => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
                return pickInMeshes(dom, ev, spotMeshes, h => shown(h.object));
            }
            function pickXsec(ev) {
                if (!params.showQanat && !attract.on) return undefined;
                return pickInMeshes(dom, ev, xsecMeshes);
            }
            function pickStrata(ev) {
                return pickInMeshes(dom, ev, strataMeshes, h => !clipHidesHit(h));
            }
            function pickQanat(ev) {
                return pickInMeshes(dom, ev, qanatMeshes, h => !clipHidesHit(h));
            }
            function showTooltip(hit, ev) {
                const d = hit.object.userData;
                let html = '<span class="t-name">' + d.name + '</span><br>' +
                    '<span class="t-depth">shaft depth ≈ ' + Math.round(d.depthMeters) + ' m' +
                    (d.documented ? ' (documented)' : '') + '</span>';
                if (d.floorM != null) {
                    const surveyed = REAL_FLOOR[d.name] != null;
                    html += '<br><span class="t-depth">gallery floor ≈ ' +
                        (surveyed ? REAL_FLOOR[d.name].toFixed(1) + ' m (surveyed)'
                                  : d.floorM.toFixed(1) + ' m') + '</span>';
                }
                tip.innerHTML = html;
                tip.style.left = (ev.clientX - dom.getBoundingClientRect().left) + 'px';
                tip.style.top = (ev.clientY - dom.getBoundingClientRect().top) + 'px';
                tip.style.display = 'block';
            }
            function clearDwell() {
                if (dwellTimer) { clearTimeout(dwellTimer); dwellTimer = null; }
                dwellShaft = null;
            }
            dom.addEventListener('mousemove', ev => {
                const hit = pick(ev);
                if (hit) {
                    const d = hit.object.userData;
                    dom.style.cursor = 'pointer';   // still clickable for the info panel
                    hoverActive = true;
                    lastEv = ev;
                    if (HOVER_TOOLTIP) {
                        if (dwellShaft !== d.name) {
                            // Entered a (new) shaft: reset the dwell timer, hide any prior tooltip.
                            clearDwell();
                            dwellShaft = d.name;
                            tip.style.display = 'none';
                            dwellTimer = setTimeout(() => {
                                if (dwellShaft === d.name) showTooltip(hit, lastEv);
                            }, HOVER_DWELL_MS);
                        } else if (tip.style.display === 'block') {
                            // Already showing: keep it glued to the cursor while dwelling on the same shaft.
                            tip.style.left = (ev.clientX - dom.getBoundingClientRect().left) + 'px';
                            tip.style.top = (ev.clientY - dom.getBoundingClientRect().top) + 'px';
                        }
                    }
                } else {
                    // No shaft under the cursor: show a pointer over clickable spots / hotspots / strata too.
                    dom.style.cursor = (pickSpot(ev) || pickXsec(ev) || pickStrata(ev) || pickQanat(ev)) ? 'pointer' : 'default';
                    if (hoverActive) { tip.style.display = 'none'; hoverActive = false; clearDwell(); }
                }
            });
            dom.addEventListener('mouseleave', () => {
                tip.style.display = 'none'; hoverActive = false; clearDwell();
            });
            // Raycast the model meshes and return the first surface hit point (or null).
            function pickSurface(ev) {
                const r = dom.getBoundingClientRect();
                ndc.x = ((ev.clientX - r.left) / r.width) * 2 - 1;
                ndc.y = -((ev.clientY - r.top) / r.height) * 2 + 1;
                raycaster.setFromCamera(ndc, camera);
                const hits = raycaster.intersectObjects(modelGroup.children, true);
                const h = hits.find(hh => hh.object.type === 'Mesh');
                return h ? h.point : null;
            }
            // Tap detector via pointer events: OrbitControls calls preventDefault on touch
            // gestures, which suppresses the synthesized `click` on iOS — so shafts became
            // un-tappable. Track pointerdown→pointerup and treat a short, near-stationary
            // press as a tap (works identically for mouse and touch).
            let tapStart = null;
            dom.addEventListener('pointerdown', ev => {
                tapStart = { x: ev.clientX, y: ev.clientY, t: performance.now() };
            });
            dom.addEventListener('pointerup', ev => {
                if (!tapStart) return;
                const moved = Math.hypot(ev.clientX - tapStart.x, ev.clientY - tapStart.y);
                const dt = performance.now() - tapStart.t;
                tapStart = null;
                if (moved > 8 || dt > 600) return;   // a drag/orbit or long-press, not a tap
                if (attract.on) return;   // title screen: taps only hand over the camera (no inspector there)
                if (measureMode) {
                    const p = pickSurface(ev);
                    if (p) addMeasurePoint(p);
                    return;
                }
                if (annotateMode) {
                    const p = pickSurface(ev);
                    if (p) addAnnotation(p.x, p.z);
                    return;
                }
                // Tapping the SAME item that's already selected toggles it off — an explicit,
                // discoverable "click again to deselect" path alongside the ✕ chip and tapping
                // empty space. Checked against the URL's ?sel= (the same source of truth
                // restoreSelectionFromURL reads), so it stays correct without a separate
                // "currently selected" variable to keep in sync.
                const curSel = parseSelectionFromURL();
                const isReselect = (type, id) => curSel && curSel.type === type && curSel.id === String(id);
                const xhit = pickXsec(ev);   // gallery cross-section hotspot → inspector
                if (xhit) {
                    const idx = xsecMeshes.indexOf(xhit.object);
                    if (isReselect('xsec', idx)) { resetInspectorToEmpty(); setPanelMode('views'); return; }
                    selectAt(xhit.point); renderXsecPanel(xhit.object.userData);
                    setSelectionURL('xsec', idx);
                    return;
                }
                const hit = pick(ev);
                if (hit) {
                    const name = hit.object.userData.name;
                    if (isReselect('shaft', name)) { resetInspectorToEmpty(); setPanelMode('views'); return; }
                    // Tapping a shaft opens the info overlay (no camera fly).
                    selectAt(hit.point);
                    renderInfoPanel(shaftById[name]);
                    setSelectionURL('shaft', name);
                    // Keep the Qanat Profile chart's highlighted tick in sync, in case it's open.
                    markProfileShaft(name);
                    return;
                }
                const shit = pickSpot(ev);   // springs / boreholes / resurgence
                if (shit) {
                    const kind = spotSelId(shit.object.userData);
                    if (isReselect('spot', kind)) { resetInspectorToEmpty(); setPanelMode('views'); return; }
                    selectSpotAt(shit.object.userData, shit.point); renderSpotPanel(shit.object.userData);
                    setSelectionURL('spot', kind);
                    // The whole-site marker (far view): fly in until the detailed POIs appear.
                    if (shit.object.userData.site) flyToPoi(shit.object.userData.id, SITE_LOD.near * 0.7);
                    return;
                }
                const qhit = pickQanat(ev);   // qanat gallery tube → inspector
                if (qhit) {
                    selectAt(qhit.point); renderQanatPanel(qhit.point);
                    // Same west→east fraction renderQanatPanel itself displays — see restoreSelectionFromURL.
                    if (lastBasePts.length >= 2) {
                        const sorted = lastBasePts.slice().sort((a, b) => a.x - b.x);
                        const minX = sorted[0].x, maxX = sorted[sorted.length - 1].x;
                        if (maxX > minX) {
                            let frac = (qhit.point.x - minX) / (maxX - minX);
                            if (params.flipWE) frac = 1 - frac;
                            setSelectionURL('qanat', Math.min(1, Math.max(0, frac)).toFixed(4));
                        }
                    }
                    return;
                }
                const sthit = pickStrata(ev);   // geology strata band (weathered/sandstone/marl/keuper)
                if (sthit) {
                    const code = sthit.object.userData.code;
                    if (isReselect('strata', code)) { resetInspectorToEmpty(); setPanelMode('views'); return; }
                    selectAt(sthit.point); renderStrataPanel(code);
                    setSelectionURL('strata', code);
                    return;
                }
                clearSelectionMarker();   // tapped empty terrain/space: drop the previous selection
            });
        }

        // --- Feature info panel (SSOT-driven, with citations) ---
        // Compact single-letter knowledge-status badge (green D = documented, etc.) — decorative
        // only; the row itself (a native <details>, see detailRow) is what discloses the source.
        const STATUS_LETTER = { documented: 'D', inferred: 'I', reconstructed: 'R', hypothetical: 'H', schematic: 'S' };
        // Class-wide disclosure state: which detail rows are open, keyed by row label (e.g.
        // "Position", "Depth") rather than by DOM node or by which shaft/feature is selected —
        // renderInfoPanel rebuilds info-body's HTML from scratch on every selection, so without
        // this a row you'd opened would silently re-close the moment you picked a different
        // item. Persisting by label means "Position expanded" carries across items.
        const openDetailRows = new Set();
        function statusBadge(status) {
            if (!status) return '';
            const letter = STATUS_LETTER[status] || status[0].toUpperCase();
            return `<span class="ip-badge s-${status}" title="${status}">${letter}</span>`;
        }
        function citeChip(pv) {
            if (!pv || !pv.source) return '';
            const s = SSOT.sources[pv.source];
            const label = s ? (s.short || pv.source) : pv.source;
            const loc = pv.loc || (s && s.locator) || '';
            const text = label + (loc ? ' ' + loc : '');
            const title = (s && (s.title || s.full)) ? ` title="${(s.title || s.full).replace(/"/g, '')}"` : '';
            return `<span class="ip-cite">${s && s.url
                ? `<a href="${s.url}" target="_blank" rel="noopener"${title}>${text}</a>`
                : `<a${title}>${text}</a>`}</span>`;
        }
        // The content revealed inside an open <details> row: full status word + citation +
        // (if the SSOT recorded one) the underlying provenance note — e.g. the reasoning behind
        // an OSM-derived position, or a corrected/superseded-survey callout.
        function citeDetail(pv) {
            if (!pv || !pv.status) return '';
            const cite = citeChip(pv);
            const note = pv.note ? `<div class="ip-detail-note">${pv.note}</div>` : '';
            return `<div class="ip-detail"><span class="ip-detail-status">${pv.status}</span>${cite}${note}</div>`;
        }
        // A fact row that discloses its source via a native <details>/<summary> (arrow in
        // front of the label, keyboard/screen-reader support for free) — falls back to a plain,
        // non-interactive row when there's nothing to disclose (no recorded status/citation).
        function detailRow(labelHtml, valueHtml, pv, key) {
            const inner = `<span class="ip-k">${labelHtml}</span><span class="ip-v">${valueHtml}${statusBadge(pv && pv.status)}</span>`;
            const detail = citeDetail(pv);
            if (!detail) return `<div class="ip-row">${inner}</div>`;
            const open = key && openDetailRows.has(key) ? ' open' : '';
            return `<details class="ip-row-d" data-key="${key || ''}"${open}><summary class="ip-row">${inner}</summary>${detail}</details>`;
        }
        // Caveat shown under every "GPS (WGS84)" map link: the link's own pin sits at OUR
        // coordinate (accurate), but OpenStreetMap's page also shows ITS OWN pre-existing,
        // crowd-mapped icons for this site, which can be positioned differently and shouldn't
        // be mistaken for the pin we just dropped.
        function osmCaveatNote() {
            return `<div class="ip-note" style="font-size:0.7rem;color:var(--panel-text-dim);margin-top:-4px">` +
                `Opens a pin at this exact coordinate. OpenStreetMap's own site icons on that ` +
                `page are separately, crowd-mapped and may sit at a different spot — trust the ` +
                `pin, not the icon.</div>`;
        }
        function factRow(label, rec, field, unit) {
            const raw = rec[field]; if (raw == null) return '';
            const pv = provOf(rec, field);
            const value = Array.isArray(raw) ? raw.join('–') : raw;
            return detailRow(label, value + (unit ? ' ' + unit : ''), pv, label);
        }
        function renderInfoPanel(rec) {
            if (!rec) return;
            const body = document.getElementById('info-body');
            let h = `<h3>Shaft ${rec.id}</h3><div class="ip-sub">${rec.role || ''}` +
                `${rec.existence ? ' · existence ' + rec.existence : ''}` +
                `${rec.confidence ? ' · confidence ' + rec.confidence : ''}</div>`;
            h += factRow('Surface elevation', rec, 'surfaceElevM', 'm a.s.l.');
            h += factRow('Depth', rec, 'depthM', 'm');
            h += factRow('Gallery floor', rec, 'floorElevM', 'm a.s.l.');
            h += factRow('Diameter', rec, 'diameterM', 'm');
            // Original survey coordinates (LUREF/LTM, EPSG:2169) shown ABOVE the derived GPS —
            // that's the CRS the source measurement was actually taken in; GPS/WGS84 below is
            // a conversion for the map link, not the primary record.
            if (rec.geo && Array.isArray(rec.geo.luref)) {
                const gp = Object.assign({}, provOf(rec, 'geo'), { status: rec.geo.status || provOf(rec, 'geo').status });
                h += detailRow('<span title="LUREF/LTM, EPSG:2169">LUREF/LTM</span>',
                    `<span style="white-space:nowrap">${rec.geo.luref[0].toFixed(1)} E · ${rec.geo.luref[1].toFixed(1)} N</span>`,
                    gp, 'LUREF/LTM');
            }
            // GPS coordinates (WGS84 lat/lon) — clickable to open a map. Caveat note only when
            // we hold an independent, more-precise LUREF measurement for this shaft (above) —
            // that's specifically when we KNOW OpenStreetMap's own site icon can disagree with
            // it; shafts without a LUREF fix are themselves OSM-derived, so there's no
            // independent check to justify the caveat there.
            if (rec.geo && rec.geo.lat != null && rec.geo.lon != null) {
                const lat = rec.geo.lat.toFixed(6), lon = rec.geo.lon.toFixed(6);
                const osm = `https://www.openstreetmap.org/?mlat=${rec.geo.lat}&mlon=${rec.geo.lon}#map=18/${rec.geo.lat}/${rec.geo.lon}`;
                h += `<div class="ip-row"><span class="ip-k">GPS (WGS84)</span>` +
                     `<span class="ip-v"><a href="${osm}" target="_blank" rel="noopener" style="color:#58a6ff">${lat}, ${lon}</a></span></div>` +
                     (Array.isArray(rec.geo.luref) ? osmCaveatNote() : '');
            }
            // Where on the shaft the survey measurement was taken (from the Werner SIT
            // survey table: "Petz Mittelpunkt" = shaft centrepoint, "Mittelpunkt Mulde" =
            // centre of the surface depression, "Markierung" = approximate marking only).
            if (rec.geo && rec.geo.measuredAt)
                h += `<div class="ip-row"><span class="ip-k">Survey point</span>` +
                     `<span class="ip-v">${rec.geo.measuredAt}</span></div>`;
            if (rec.position && rec.position.status) {
                // Use the shaft's own `geo` provenance (source + the full reasoning note — OSM
                // derivation caveats, survey corrections, candidate re-measurements, etc.) for
                // the detail, but the more specific `position.status` for the badge colour —
                // `_prov.geo` rarely carries its own status, so it would otherwise silently
                // fall back to the shaft's overall "documented" status and mis-colour this row.
                const posPv = Object.assign({}, provOf(rec, 'geo'), { status: rec.position.status });
                h += detailRow('Position', rec.position.crs || '—', posPv, 'Position');
            }
            // Per-shaft positional confidence (from OSM georeferencing) — the honesty note
            // promises this here, and it varies (some OSM nodes are well-placed, some are off).
            if (rec.geoConfidence) {
                const gc = String(rec.geoConfidence).toLowerCase();
                const col = gc === 'high' ? '#16a34a' : gc === 'medium' ? '#d97706' : '#dc2626';
                const cap = gc.charAt(0).toUpperCase() + gc.slice(1);
                h += `<div class="ip-row"><span class="ip-k">Position confidence</span>` +
                     `<span class="ip-v" style="color:${col}">${cap}</span></div>`;
            }
            if (rec.notes) { const np = provOf(rec, 'notes'); h += `<div class="ip-note">${rec.notes}</div>` + citeChip(np); }
            // Reasoning: combine the shaft's own paradata with its POSITION paradata (the
            // OSM-georeferencing caveats — e.g. the P2 offset — that would otherwise never surface).
            // Reasoning is detailed provenance — show it only in developer mode, as a bullet list.
            const refIds = [...(rec.paradataRef || []), ...((rec.position && rec.position.paradataRef) || [])];
            if (params.devMode && refIds.length) {
                const seen = new Set();
                const notes = refIds.filter(id => !seen.has(id) && seen.add(id))
                    .map(id => SSOT.paradata[id]).filter(Boolean);
                if (notes.length) h += `<div class="ip-para"><b>Reasoning</b>` +
                    `<ul class="ip-reasons">` + notes.map(n => `<li>${n.rationale}</li>`).join('') + `</ul></div>`;
            }
            body.innerHTML = h;
            showInspector();
        }
        // Geology strata band (weathered/sandstone/marl/keuper) → inspector: name/role/
        // thickness/elevation from data/geology.json, looked up by the band's `code`. Records
        // that don't carry their own source/status (a few of the shallower units) fall back to
        // the brochure — every figure in this dataset traces back to it one way or another.
        function renderStrataPanel(code) {
            const raw = (SSOT.geology && SSOT.geology.geology.strata || []).find(s => s.code === code);
            if (!raw) return;
            const rec = Object.assign({ source: 'brochure2018', status: 'documented' }, raw);
            const geo = SSOT.geology.geology;
            const body = document.getElementById('info-body');
            let h = `<h3>${rec.name}</h3><div class="ip-sub">${rec.role || ''}</div>`;
            h += factRow('Thickness', rec, 'thicknessRangeM', 'm');
            h += factRow('Thickness', rec, 'thicknessM', 'm');
            h += factRow('Thickness (at least)', rec, 'thicknessMinM', 'm');
            h += factRow('Liassic package (li2 + li1 combined)', rec, 'liassicPackageM', 'm');
            h += factRow('Elevation', rec, 'elevationRangeMasl', 'm a.s.l.');
            if (code === 'li2' || code === 'li1') {
                h += detailRow('Bedding dip', `${geo.strataDipPct}% ${geo.dipDirection}`, provOf(geo, 'strataDipPct'), 'Bedding dip');
            }
            if (code === 'li2' && geo.li2Base) {   // its sourced base, per shaft (data/geology.json li2Base)
                const B = geo.li2Base, v = Object.values(B.masl);
                h += detailRow('Base along the qanat', `${Math.min(...v)}–${Math.max(...v)} m a.s.l. (±${B.uncertaintyM} m), above the gallery`, provOf(B, 'masl'), 'li2Base');
            }
            if (code === 'li2' && geo.groundwater) {
                h += `<div class="ip-note">This is the aquifer: groundwater accumulates at the ` +
                    `${geo.groundwater.accumulatesAt}, flowing ${geo.groundwater.flowDirection}.` +
                    (geo.groundwater.drainedLevel ? ` The qanat drains it down to the ${geo.groundwater.drainedLevel}, in the marl beds below.` : '') + `</div>` +
                    citeChip(provOf(geo.groundwater, 'accumulatesAt'));
            }
            body.innerHTML = h;
            showInspector();
        }
        // Inferred recipient villa (no surveyed coordinates — see site.villa).
        // Gallery cross-section hotspot → inspector: the fig 5-15 drawing plus the documented
        // gallery facts from the SSOT (they hold along the whole gallery).
        function renderXsecPanel(x) {
            const body = document.getElementById('info-body');
            const g = (SSOT.gallery && SSOT.gallery.gallery) || {};
            const gp = g._prov || {};
            const pos = x.frac != null ? ' · ≈' + Math.round(x.frac * 100) + '% from the west (P‑5→P9)' : '';
            let h = `<h3>Qanat cross-section</h3><div class="ip-sub">Section at a point along the qanat${pos}</div>`;
            const dims = (x.w && x.h) ? ` width="${x.w}" height="${x.h}"` : '';
            h += `<div class="ip-figure"><img class="lb-img" src="${x.img}"${dims} alt="${x.label || 'Qanat cross-section'}" title="Click to enlarge"></div>`;
            if (x.label) h += `<div class="ip-note">${x.label}</div>`;
            const row = (k, v, pvKey) => v == null ? '' :
                detailRow(k, v, { status: 'documented', source: g.source, loc: pvKey && gp[pvKey] ? gp[pvKey].loc : null }, k);
            const rng = a => Array.isArray(a) ? a.join('–') : a;
            h += `<div class="ip-note" style="margin-top:6px"><b>Documented gallery (holds along its length):</b></div>`;
            h += row('Gradient', g.gradientPct != null ? g.gradientPct + ' %' : null, 'gradientPct');
            h += row('Channel height', g.channelHeightCm != null ? g.channelHeightCm + ' cm' : null, 'channelHeightCm');
            h += row('Channel width', g.channelWidthRangeCm ? rng(g.channelWidthRangeCm) + ' cm' : null, 'channelWidthRangeCm');
            h += row('Water depth', g.waterFlowHeightRangeCm ? rng(g.waterFlowHeightRangeCm) + ' cm' : null, 'waterFlowHeightRangeCm');
            h += row('Cover slabs', g.coverSlabThicknessRangeCm ? rng(g.coverSlabThicknessRangeCm) + ' cm' : null, 'coverSlabThicknessRangeCm');
            h += row('Construction', g.construction, null);
            h += row('Floor follows', g.floorFollows, 'floorFollows');
            h += `<div class="ip-note" style="font-size:0.72rem;color:var(--panel-text-dim)">Drawing: Brochure 2018, fig 5‑15 · click to enlarge.</div>`;
            body.innerHTML = h;
            showInspector();
        }
        // Clicking the qanat tube itself (anywhere along its length, not just an xsec
        // hotspot) → the same documented gallery facts, without the fig 5-15 drawing.
        function renderQanatPanel(point) {
            const body = document.getElementById('info-body');
            const g = (SSOT.gallery && SSOT.gallery.gallery) || {};
            const gp = g._prov || {};
            let pos = '';
            if (point && lastBasePts.length >= 2) {
                const sorted = lastBasePts.slice().sort((a, b) => a.x - b.x);
                const minX = sorted[0].x, maxX = sorted[sorted.length - 1].x;
                if (maxX > minX) {
                    let frac = (point.x - minX) / (maxX - minX);
                    if (params.flipWE) frac = 1 - frac;
                    frac = Math.min(1, Math.max(0, frac));
                    pos = ' · ≈' + Math.round(frac * 100) + '% from the west (P‑5→P9)';
                }
            }
            let h = `<h3>Qanat gallery</h3><div class="ip-sub">Main gallery / channel${pos}</div>`;
            const row = (k, v, pvKey) => v == null ? '' :
                detailRow(k, v, { status: 'documented', source: g.source, loc: pvKey && gp[pvKey] ? gp[pvKey].loc : null }, k);
            const rng = a => Array.isArray(a) ? a.join('–') : a;
            h += row('Gradient', g.gradientPct != null ? g.gradientPct + ' %' : null, 'gradientPct');
            h += row('Channel height', g.channelHeightCm != null ? g.channelHeightCm + ' cm' : null, 'channelHeightCm');
            h += row('Channel width', g.channelWidthRangeCm ? rng(g.channelWidthRangeCm) + ' cm' : null, 'channelWidthRangeCm');
            h += row('Water depth', g.waterFlowHeightRangeCm ? rng(g.waterFlowHeightRangeCm) + ' cm' : null, 'waterFlowHeightRangeCm');
            h += row('Cover slabs', g.coverSlabThicknessRangeCm ? rng(g.coverSlabThicknessRangeCm) + ' cm' : null, 'coverSlabThicknessRangeCm');
            h += row('Construction', g.construction, null);
            h += row('Floor follows', g.floorFollows, 'floorFollows');
            body.innerHTML = h;
            showInspector();
        }
        export { TAP_SAMPLE_RADIUS_PX, setupShaftInteraction, openDetailRows, statusBadge, citeChip, renderInfoPanel,
            renderStrataPanel, renderXsecPanel, renderQanatPanel };
