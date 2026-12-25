        import { SSOT, shaftById } from './data.js';
        import { clearSelectionMarker, resetInspectorToEmpty } from './selection.js';
        import { openDetailRows, statusBadge, citeChip } from './inspector.js';
        import { exportVectorSVG, toggleProfile } from './tools.js';
        import { poiStations, stepPoi } from './attract-ui.js';
        // "Faber 1988/2015" → a full reference line for the UI.
        function sourceCite(id) {
            const s = id && SSOT.sources && SSOT.sources[id];
            if (!s) return id || '';
            const au = (s.authors || []).map(a => a.split(',').reverse().join(' ').trim()).join(', ');
            return `${au}${au ? ', ' : ''}“${s.title}”${s.written && s.written !== s.year ? ` (written ${s.written}, printed ${s.year})` : s.year ? ` (${s.year})` : ''}${s.pages ? `, pp. ${s.pages}` : ''}`;
        }
        function renderVillaPanel(v) {
            const body = document.getElementById('info-body');
            let h = `<h3>${v.name || 'Roman villa'}</h3><div class="ip-sub">Position from find spots · buildings hypothetical` +
                `${v.status ? ' · ' + v.status : ''}${v.confidence ? ' · confidence ' + v.confidence : ''}</div>`;
            if (v.role) h += `<div class="ip-row"><span class="ip-k">Role</span><span class="ip-v">${v.role}</span></div>`;
            if (v.geo && v.geo.lat != null) {
                const lat = v.geo.lat.toFixed(6), lon = v.geo.lon.toFixed(6);
                const osm = `https://www.openstreetmap.org/?mlat=${v.geo.lat}&mlon=${v.geo.lon}#map=18/${v.geo.lat}/${v.geo.lon}`;
                h += `<div class="ip-row"><span class="ip-k">GPS (WGS84)</span>` +
                     `<span class="ip-v"><a href="${osm}" target="_blank" rel="noopener" style="color:#58a6ff">${lat}, ${lon}</a>${statusBadge('inferred')}</span></div>`;
            }
            if (v.approxElevationMasl != null) h += `<div class="ip-row"><span class="ip-k">Approx. elevation</span>` +
                `<span class="ip-v">~${v.approxElevationMasl} m a.s.l.${statusBadge('inferred')}</span></div>`;
            if (v.note) h += `<p style="margin:8px 0;line-height:1.45">${v.note}</p>`;
            const F = (v.reconstruction && v.reconstruction.finds) || [];
            if (F.length) h += `<div class="ip-row"><span class="ip-k">Found</span><span class="ip-v">${F.map(f => `${f.label}${f.loc ? ` <small>(${f.loc})</small>` : ''}`).join('<br>')}</span></div>`;
            if (v.reconstruction) h += `<div class="ip-note">Drawn: the found rooms solid; the house (portico with corner towers) and the dashed enclosure are a <b>hypothetical reconstruction</b>, not excavated buildings.</div>`;
            if (v.source) h += `<div class="ip-row"><span class="ip-k">Source</span><span class="ip-v">${sourceCite(v.source)}</span></div>`;
            body.innerHTML = '<div class="villa-panel">' + h + '</div>';
            showInspector();
        }
        // Info panel for a visitor point of interest (data/poi.json).
        function renderPoiPanel(p) {
            const body = document.getElementById('info-body');
            const kindLabel = { parking: 'Parking', shaft: 'Shaft', spring: 'Spring', gallery: 'Visitor gallery',
                bus: 'Public transport', here: 'Your location' }[p.poiKind] || 'Point of interest';
            let h = `<h3>${p.name}</h3><div class="ip-sub">Point of interest · ${kindLabel}${statusBadge(p.status)}` +
                `${p.inside === false ? ' · outside the shown area' : ''}</div>`;
            if (p.photo) h += `<img src="${p.photo}" alt="${p.name}" style="display:block;width:100%;border-radius:8px;margin:8px 0 4px">` +
                (p.photoCredit ? `<div class="ip-note" style="margin-top:0">Photo: ${p.photoUrl
                    ? `<a href="${p.photoUrl}" target="_blank" rel="noopener" style="color:#58a6ff">${p.photoCredit}</a>` : p.photoCredit}</div>` : '');
            if (p.description) h += `<p style="margin:8px 0;line-height:1.45">${p.description}</p>`;
            const g = p.geo || (p.anchorShaft && shaftById[p.anchorShaft] && shaftById[p.anchorShaft].geo);
            if (g && g.lat != null) {
                const osm = `https://www.openstreetmap.org/?mlat=${g.lat}&mlon=${g.lon}#map=18/${g.lat}/${g.lon}`;
                h += `<div class="ip-row"><span class="ip-k">GPS (WGS84)</span>` +
                     `<span class="ip-v"><a href="${osm}" target="_blank" rel="noopener" style="color:#58a6ff">${g.lat.toFixed(6)}, ${g.lon.toFixed(6)}</a></span></div>`;
            }
            if (p.source) h += `<div class="ip-row"><span class="ip-k">Source</span><span class="ip-v">${citeChip({ source: p.source })}` +
                (p.osm ? ` <a href="https://www.openstreetmap.org/${p.osm}" target="_blank" rel="noopener" style="color:#58a6ff">${p.osm}</a>` : '') + `</span></div>`;
            if (p.note) h += `<div class="ip-note">${p.note}</div>`;
            // Station navigation (also ← / → on the keyboard).
            const st = poiStations(), si = st.findIndex(pg => pg.disc.userData.id === p.id);
            if (si >= 0) h = `<div class="poi-nav"><button type="button" data-step="-1">◀ Previous</button>` +
                `<span>${si + 1} / ${st.length}</span><button type="button" data-step="1">Next ▶</button></div>` + h;
            body.innerHTML = h;
            body.querySelectorAll('.poi-nav [data-step]').forEach(b => b.addEventListener('click', () => stepPoi(+b.dataset.step)));
            showInspector();
        }
        // Info panel for a surveyed "spot" (spring / borehole / overflow resurgence).
        function renderSpotPanel(spot) {
            if (!spot) return;
            if (spot.kind === 'villa') return renderVillaPanel(spot);
            if (spot.kind === 'poi') return renderPoiPanel(spot);
            const body = document.getElementById('info-body');
            const kindLabel = { spring: 'Spring (surveyed)',
                borehole: 'Borehole / piezometer (surveyed)',
                resurgence: 'Overflow resurgence (P-4 deviation)' }[spot.kind] || 'Feature';
            let h = `<h3>${spot.name}</h3><div class="ip-sub">${kindLabel}</div>`;
            const lat = spot.lat.toFixed(6), lon = spot.lon.toFixed(6);
            const osm = `https://www.openstreetmap.org/?mlat=${spot.lat}&mlon=${spot.lon}#map=18/${spot.lat}/${spot.lon}`;
            h += `<div class="ip-row"><span class="ip-k">GPS (WGS84)</span>` +
                 `<span class="ip-v"><a href="${osm}" target="_blank" rel="noopener" style="color:#58a6ff">${lat}, ${lon}</a></span></div>`;
            if (Array.isArray(spot.luref))
                h += `<div class="ip-row"><span class="ip-k">LUREF (EPSG:2169)</span>` +
                     `<span class="ip-v">${spot.luref[0]} E · ${spot.luref[1]} N</span></div>`;
            h += `<div class="ip-row"><span class="ip-k">Source</span>` +
                 `<span class="ip-v">${spot.source || 'geoportail.lu (WFS)'}</span></div>`;
            if (spot.note) h += `<div class="ip-note">${spot.note}</div>`;
            body.innerHTML = h;
            showInspector();
        }
        // Shared side panel: switch between Views, the floating Inspector overlay, and Settings.
        function setPanelMode(mode) {
            const body = document.body;
            body.classList.remove('mode-views', 'mode-inspector', 'mode-config');
            body.classList.add('mode-' + mode);
            const btns = { views: 'mode-views', inspector: 'mode-inspector', config: 'mode-config' };
            Object.entries(btns).forEach(([m, id]) => {
                const b = document.getElementById(id);
                if (!b) return;
                b.classList.toggle('active', m === mode);
                b.setAttribute('aria-selected', m === mode);
            });
        }
        // A selection was made: mark the inspector as populated and reveal its floating
        // overlay. It floats over the 3D view independently of the sidebar/mobile drawer —
        // no drawer-open/panel-hidden juggling needed, it's visible either way.
        function showInspector() {
            const pane = document.getElementById('inspector-pane');
            if (pane) pane.classList.add('has-selection');
            setPanelMode('inspector');
            // One-shot attention pulse on the freshly-populated content — restart it even if a
            // previous pulse is still mid-flight (switching selections quickly) by removing the
            // class and forcing a reflow before re-adding it; a plain re-add is a no-op if the
            // class is already present, since the animation wouldn't restart.
            const body = document.getElementById('info-body');
            if (body) {
                body.classList.remove('select-pulse');
                void body.offsetWidth;
                body.classList.add('select-pulse');
            }
        }
        function initInfoPanel() {
            const bv = document.getElementById('mode-views'), bi = document.getElementById('mode-inspector'),
                  bc = document.getElementById('mode-config');
            if (bv) bv.addEventListener('click', () => { clearSelectionMarker(); setPanelMode('views'); });
            if (bc) bc.addEventListener('click', () => { clearSelectionMarker(); setPanelMode('config'); });
            // Manually switching to Inspector shows the initial prompt again (clearing any stale
            // selection); clicking a shaft/spring/villa repopulates it via showInspector().
            if (bi) bi.addEventListener('click', () => {
                const body = document.getElementById('info-body');
                const pane = document.getElementById('inspector-pane');
                if (body) body.innerHTML = '';
                if (pane) pane.classList.remove('has-selection');
                clearSelectionMarker();
                setPanelMode('inspector');
            });
            const closeBtn = document.getElementById('inspector-close');
            if (closeBtn) closeBtn.addEventListener('click', () => { clearSelectionMarker(); setPanelMode('views'); });
            const dismissChip = document.getElementById('selection-dismiss');
            if (dismissChip) dismissChip.addEventListener('click', () => { resetInspectorToEmpty(); setPanelMode('views'); });
            // Opening/closing a fact row's <details> (native toggle event) records its
            // open/closed state in openDetailRows (keyed by row label) so it survives the next
            // renderInfoPanel/renderStrataPanel/etc. rebuild for a different item — see
            // openDetailRows' own comment above statusBadge(). Delegated + capture:true because
            // 'toggle' doesn't bubble.
            const infoBody = document.getElementById('info-body');
            if (infoBody) infoBody.addEventListener('toggle', ev => {
                const details = ev.target;
                if (!details.classList || !details.classList.contains('ip-row-d')) return;
                const key = details.dataset.key;
                if (!key) return;
                if (details.open) openDetailRows.add(key); else openDetailRows.delete(key);
            }, true);
        }

        // Full-screen image lightbox (scale in/out). Any img.lb-img — or a 3D hotspot — opens it.
        function openLightbox(src, alt) {
            const lb = document.getElementById('lightbox'), lbImg = document.getElementById('lightbox-img');
            if (!lb || !lbImg) return;
            lbImg.src = src; lbImg.alt = alt || '';
            lb.style.display = 'flex';
            void lb.offsetWidth;                     // reflow so the scale/opacity transition plays
            lb.classList.add('open');
        }
        function closeLightbox() {
            const lb = document.getElementById('lightbox');
            if (!lb) return;
            lb.classList.remove('open');
            setTimeout(() => { if (!lb.classList.contains('open')) lb.style.display = 'none'; }, 240);
        }
        function initLightbox() {
            const lb = document.getElementById('lightbox');
            if (!lb) return;
            document.addEventListener('click', ev => {
                const img = ev.target.closest && ev.target.closest('img.lb-img');
                if (img) { ev.preventDefault(); openLightbox(img.currentSrc || img.src, img.alt); }
            });
            lb.addEventListener('click', closeLightbox);   // click anywhere on the overlay closes
            document.getElementById('lightbox-close').addEventListener('click', closeLightbox);
            // stopPropagation so Escape closes ONLY the lightbox when it's open (it can be
            // opened from inside the Qanat Profile modal) — otherwise the window-level Escape
            // handler for the Sources/Profile/Legend modals would also fire on the same keypress
            // and close whatever modal the lightbox was opened from underneath it.
            document.addEventListener('keydown', ev => {
                if (ev.key === 'Escape' && lb.classList.contains('open')) { closeLightbox(); ev.stopPropagation(); }
            });
        }

        // --- Generalized modal shell: Data sources / Qanat Profile / Legend share the same
        // backdrop+card chrome (`.modal-backdrop` / `.modal-card`, see CSS) and the same open/close
        // mechanics. MODAL_REGISTRY is the single source of truth per modal — its trigger button
        // (toggled active/inactive) and any extra reset an individual modal needs on close — so
        // every call site (button clicks, backdrop clicks, Esc) shares one implementation instead
        // of each repeating the button/state bookkeeping inline.
        const MODAL_REGISTRY = {
            'sources-modal-backdrop': { btnId: 'btn-sources' },
            'profile-modal-backdrop': { btnId: 'btn-profile' },
            'legend-modal-backdrop':  { btnId: 'btn-legend' },
        };
        function isModalOpen(backdropId) {
            const el = document.getElementById(backdropId);
            return !!el && el.classList.contains('open');
        }
        function setModalOpen(backdropId, open) {
            const el = document.getElementById(backdropId);
            if (!el) return;
            el.classList.toggle('open', open);
            const reg = MODAL_REGISTRY[backdropId];
            if (reg && reg.btnId) document.getElementById(reg.btnId).classList.toggle('active', open);
        }
        // Only one of these modals is ever meant to be open at once — closing the others whenever
        // one opens keeps that true even if two triggers are activated back to back.
        function closeOtherModals(exceptId) {
            for (const id in MODAL_REGISTRY) if (id !== exceptId && isModalOpen(id)) setModalOpen(id, false);
        }
        function closeAllModals() {
            for (const id in MODAL_REGISTRY) if (isModalOpen(id)) setModalOpen(id, false);
        }

        // --- Data-sources modal ---
        function openSourcesModal() { closeOtherModals('sources-modal-backdrop'); setModalOpen('sources-modal-backdrop', true); }
        function closeSourcesModal() { setModalOpen('sources-modal-backdrop', false); }
        // --- Legend modal ---
        function openLegendModal() { closeOtherModals('legend-modal-backdrop'); setModalOpen('legend-modal-backdrop', true); }
        function closeLegendModal() { setModalOpen('legend-modal-backdrop', false); }
        function initSourcesModal() {
            document.getElementById('btn-sources').addEventListener('click', openSourcesModal);
            document.getElementById('btn-export-svg').addEventListener('click', exportVectorSVG);
            document.getElementById('sources-close').addEventListener('click', closeSourcesModal);
            document.getElementById('sources-modal-backdrop').addEventListener('click', ev => {
                if (ev.target.id === 'sources-modal-backdrop') closeSourcesModal();
            });
            document.getElementById('btn-legend').addEventListener('click', () => {
                isModalOpen('legend-modal-backdrop') ? closeLegendModal() : openLegendModal();
            });
            document.getElementById('legend-close').addEventListener('click', closeLegendModal);
            document.getElementById('legend-modal-backdrop').addEventListener('click', ev => {
                if (ev.target.id === 'legend-modal-backdrop') closeLegendModal();
            });
            document.getElementById('profile-modal-backdrop').addEventListener('click', ev => {
                if (ev.target.id === 'profile-modal-backdrop') toggleProfile();
            });
            // Esc closes whichever of these modals is open (the image lightbox is a separate,
            // stackable-on-top overlay with its own Esc handler that stops propagation — see
            // initLightbox — so this never fires for the lightbox alone).
            window.addEventListener('keydown', ev => { if (ev.key === 'Escape') closeAllModals(); });
        }
        export { sourceCite, renderSpotPanel, setPanelMode, showInspector, initInfoPanel, initLightbox, isModalOpen,
            setModalOpen, closeOtherModals, closeAllModals, openLegendModal, initSourcesModal };
