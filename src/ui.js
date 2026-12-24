        function setupUI() {
            function bind(id, key, lblId) {
                const sl = document.getElementById(id);
                const lb = document.getElementById(lblId);
                sl.value = params[key];                 // init from model-config sceneScale
                lb.innerText = Number(params[key]).toFixed(2);
                sl.addEventListener('input', e => {
                    const v = parseFloat(e.target.value);
                    params[key] = v;
                    lb.innerText = v.toFixed(2);
                    // Contours are real geometry now, so every parameter rebuilds the model.
                    buildParametricModel();
                });
            }
            bind('param-contours',   'contourSpacing',  'lbl-contours');

            // Vertical exaggeration (single true-scale control for the GeoData surface;
            // 1.0 = true scale). Replaces the old redundant Vertical-Scale × Elevation-Intensity.
            const vexSl = document.getElementById('param-vexag');
            const vexLb = document.getElementById('lbl-vexag');
            vexSl.value = params.vExag;
            vexLb.innerText = params.vExag.toFixed(1) + '×';
            vexSl.addEventListener('input', e => {
                params.vExag = parseFloat(e.target.value);
                vexLb.innerText = params.vExag.toFixed(1) + '×';
                buildParametricModel();
            });

            // GeoData "Surrounding area": grow/shrink a SQUARE window centred on the qanat.
            // Shafts are georeferenced, so they stay locked to the LiDAR terrain; this only
            // reveals more/less surrounding DEM. The range is data-bound (see below).
            const sliceReadout = () => {
                const vb = recomputeGeoView();
                const mLon = (vb.east - vb.west) * 111320 * Math.cos(vb.south * Math.PI / 180);
                const mLat = (vb.north - vb.south) * 111320;
                const el = document.getElementById('slice-readout');
                if (el) el.textContent = 'Visible ≈ ' + Math.round(mLon) + ' × ' + Math.round(mLat) +
                    ' m · qanat ≈ 306 m (georeferenced)';
            };
            const surSl = document.getElementById('param-surround');
            const surLb = document.getElementById('lbl-surround');
            // Restrain the shrink so the min square still ENCOMPASSES THE WHOLE QANAT STRUCTURE
            // (every georeferenced shaft P-7A→P9 plus the gallery between them, which never
            // extends past the end shafts) with clear breathing room — never cropping into it.
            // The window is centred on the grid, so the binding half-extent is the farthest
            // shaft from centre; the square's E–W side is the binding dimension (the qanat is
            // thin N–S, so a square that fits it E–W covers it many times over N–S).
            // min span = 2·(that half-extent) + margin ⇒ min surround = span / GEO_VIEW_SPAN.lon.
            (() => {
                const cLon = (GEO_BBOX.west + GEO_BBOX.east) / 2;
                const geoLons = SHAFTS.filter(s => s.geo).map(s => Math.abs(s.geo.lon - cLon));
                if (!geoLons.length) return;
                const MARGIN_LON = 0.0005;                  // ~36 m clear margin past the end shafts
                const rawMin = (2 * Math.max(...geoLons) + 2 * MARGIN_LON) / GEO_VIEW_SPAN.lon;
                // Snap up to the slider's 0.05 grid, and keep within the slider's [old-min, 1].
                const surMin = Math.min(1, Math.max(0.2, Math.ceil(rawMin / 0.05) * 0.05));
                surSl.min = surMin.toFixed(2);
                if (params.surround < surMin) params.surround = surMin;
                // Max: the square can't grow past the smaller (N–S) sampled dimension. Beyond
                // spanLat == fullLat the window would stop being square, so cap surround there.
                const cLat = (GEO_BBOX.south + GEO_BBOX.north) / 2;
                const fullLat = GEO_BBOX.north - GEO_BBOX.south;
                const surMax = (fullLat / Math.cos(cLat * Math.PI / 180)) / GEO_VIEW_SPAN.lon;
                // Cap the slider AT the data-honest bound (floor, never over it) instead of
                // forcing a fixed "1.2x" ceiling regardless of where the real data runs out.
                // A fixed floor here used to be harmless when GEO_VIEW_SPAN made 1x ≈ 866 m
                // (the honest bound sat close to 1.2 anyway); now that 1x is calibrated to an
                // exact 1000 m and the sampled window's N–S extent is only ~1002 m, the honest
                // bound sits just past 1.0 — a fixed "always allow up to 1.2" left most of the
                // slider's top range a dead no-op (thumb moves, rendered window doesn't).
                surSl.max = (Math.floor(surMax / 0.05) * 0.05).toFixed(2);
                if (params.surround > parseFloat(surSl.max)) params.surround = parseFloat(surSl.max);
            })();
            surSl.value = params.surround; surLb.innerText = params.surround.toFixed(1) + '×';
            surSl.addEventListener('input', e => {
                params.surround = parseFloat(e.target.value);
                surLb.innerText = params.surround.toFixed(1) + '×';
                sliceReadout();
                buildParametricModel();
                updateZoomClamp();   // maxDistance scales with the physically-larger block
            });
            sliceReadout();

            // Qanat front-edge gap: a single slider (qanat is always pinned to the front cut
            // face). 0 m = at the front edge (strata read behind it); larger insets it back.
            document.getElementById('param-front-margin').addEventListener('input', e => {
                params.frontMarginM = parseFloat(e.target.value);
                document.getElementById('lbl-front-margin').innerText = params.frontMarginM + ' m';
                sliceReadout();               // recomputeGeoView (re-frames N–S)
                buildParametricModel();
                updateZoomClamp();
            });
            // Mirror the same front-edge gap onto the back/north side, so the qanat sits
            // centred with an equal margin at both ends instead of the terrain floating
            // freely north.
            document.getElementById('param-front-margin-symmetric').addEventListener('change', e => {
                params.frontMarginSymmetric = e.target.checked;
                syncConditionalOptions();
                sliceReadout();
                buildParametricModel();
                updateZoomClamp();
            });
            // Which straight reference line the Symmetric clip-off measures its margin from
            // (only meaningful while Symmetric is on — see qanatCenterlineAt/QANAT_LINE_*).
            document.getElementById('param-clip-centerline').addEventListener('change', e => {
                params.clipCenterline = e.target.value;
                sliceReadout();
                buildParametricModel();
                updateZoomClamp();
            });
            // Debug: terrain tessellation density multiplier — rebuilds the mesh/contours so the
            // quality-vs-cost trade-off (and the contour-occlusion fix) can be checked live.
            document.getElementById('param-density').addEventListener('input', e => {
                params.terrainDensity = parseFloat(e.target.value);
                document.getElementById('lbl-density').innerText = params.terrainDensity.toFixed(2) + '×';
                buildParametricModel();       // recomputes segX/segZ → lastTerrainSeg
                updateDensityReadout();
            });

            // Realistic PBR stone materials (textured shafts / terrain walls + flowing water)
            document.getElementById('param-pbr').addEventListener('change', e => {
                params.pbr = e.target.checked;
                buildParametricModel();
            });

            // Dev: purple overlay boxes showing the actual pickInMeshes() tap-tolerance area.
            document.getElementById('param-show-hitboxes').addEventListener('change', e => {
                params.showHitboxes = e.target.checked;
                document.body.classList.toggle('show-hitboxes', e.target.checked);
            });

            // Flip West <-> East (GeoData)
            document.getElementById('param-flip').addEventListener('change', e => {
                params.flipWE = e.target.checked;
                buildParametricModel();
            });

            // Base map layer: contour lines / satellite ortho / LiDAR relief / plain
            const attribEl = document.getElementById('ortho-attrib');
            const ATTRIB = {
                satellite: 'Aerial imagery © ACT · geoportail.lu (2019) · Luxembourg open data',
                winter: 'Winter (leaf-off) aerial © ACT · geoportail.lu (2019) · Luxembourg open data',
                ortho1967: 'Historical aerial © ACT · geoportail.lu (1967) · Luxembourg open data',
                topo: 'Topographic map © ACT · geoportail.lu · Luxembourg open data',
                hillshade: 'LiDAR relief © ACT · geoportail.lu (DTM 2019) · Luxembourg open data'
            };
            const grpContours = document.getElementById('grp-contours');
            const syncBaseLayerUI = () => {
                const credit = ATTRIB[params.baseLayer];
                attribEl.textContent = credit || '';
                attribEl.style.display = credit ? 'block' : 'none';
            };
            document.getElementById('param-baselayer').addEventListener('change', e => {
                params.baseLayer = e.target.value;
                syncBaseLayerUI();
                rebuildFaded();
            });
            syncBaseLayerUI();   // initial state
            // Contour lines: an independent overlay (like Forest paths), working over any base
            // layer, no longer tied to picking a dedicated "Contour lines" base layer.
            grpContours.style.display = params.showContourLines ? '' : 'none';
            document.getElementById('param-contour-lines').addEventListener('change', e => {
                params.showContourLines = e.target.checked;
                grpContours.style.display = params.showContourLines ? '' : 'none';
                rebuildFaded();
            });
            // Shaft markers: drawn per frame (updateShaftMarkers), no rebuild
            document.getElementById('param-shaft-markers').addEventListener('change', e => { params.showShaftMarkers = e.target.checked; });
            // Board look, height indication and labels: each a model rebuild (faded)
            [['param-villa-water', 'showVillaWater'], ['param-contour-heights', 'contourHeights'], ['param-label-shafts', 'labelShafts'], ['param-label-depths', 'labelDepths'],
             ['param-label-places', 'labelPlaces'], ['param-label-contours', 'labelContours'],
             ['param-geology-detailed', 'geologyDetailed'], ['param-qanat-detailed', 'qanatDetailed']].forEach(([id, key]) => {
                document.getElementById(id).addEventListener('change', e => {
                    params[key] = e.target.checked;
                    syncConditionalOptions();
                    rebuildFaded();
                    if (key === 'geologyDetailed' && params.xsecCutaway) rebuildXsecStrataCut();
                });
            });

            // Only expose options that do something in the current state: the geology
            // overlays (perched table / horst faults) need "Show geology". The subsurface
            // conduits (aux / overflow) are always available now that underground structures
            // are always built (the x-ray toggle only changes how they're drawn).
            const syncConditionalOptions = () => {
                const g = params.showGeology;
                // Detailed strata is a DEV-only overlay AND needs geology shown.
                document.getElementById('row-strata-detail').style.display = (g && params.devMode) ? '' : 'none';
                document.getElementById('row-perched').style.display = g ? '' : 'none';
                document.getElementById('row-geology-detailed').style.display = g ? '' : 'none';
                document.getElementById('row-contour-spacing').style.display = params.contourHeights ? 'none' : '';
                document.getElementById('row-xsec-fullroute').style.display = (params.devMode && params.xsecCutaway) ? '' : 'none';
                // "Qanat centreline" only matters while Symmetric clip-off is on.
                document.getElementById('row-clip-centerline').style.display = params.frontMarginSymmetric ? '' : 'none';
                // Research-status legend entries only make sense while that overlay is on.
                document.getElementById('legend-research-status').style.display = params.showResearchStatus ? '' : 'none';
                // The inset's tint/native-res options only mean anything while the inset itself is on.
                document.getElementById('row-hires-inset-tint').style.display = params.showHiresInset ? '' : 'none';
                document.getElementById('row-hires-inset-native').style.display = (params.devMode && params.showHiresInset) ? '' : 'none';
            };

            // Developer mode (Super/⌘ + D): red screen frame + exposes the dev-only toggles
            // (Realistic PBR, Detailed strata). Leaving dev mode turns those features back off
            // so nothing dev-only stays active while hidden.
            const syncDevUI = () => {
                document.body.classList.toggle('dev-mode', params.devMode);
                document.getElementById('row-pbr').style.display = params.devMode ? '' : 'none';
                document.getElementById('row-show-hitboxes').style.display = params.devMode ? '' : 'none';
                document.getElementById('grp-vexag').style.display = params.devMode ? '' : 'none';   // vertical exaggeration is dev-only
                document.getElementById('grp-density').style.display = params.devMode ? '' : 'none'; // terrain density is dev-only
                document.getElementById('row-shaft-cutaway').style.display = params.devMode ? '' : 'none';   // look-inside cutaway is dev-only
                document.getElementById('row-see-inside').style.display = params.devMode ? '' : 'none';     // see-inside cutaway is dev-only
                document.getElementById('row-xsec-cutaway').style.display = params.devMode ? '' : 'none';   // qanat lengthwise cutaway is dev-only
                document.getElementById('row-detailed-gallery').style.display = params.devMode ? '' : 'none'; // detailed gallery is dev-only
                document.getElementById('row-hires-inset-native').style.display = (params.devMode && params.showHiresInset) ? '' : 'none'; // native inset render res is dev-only (perf risk) AND nested under the inset toggle
                document.getElementById('btn-measure').style.display = params.devMode ? '' : 'none';  // measure is dev-only (buggy)
                document.getElementById('panel-presets').style.display = params.devMode ? 'none' : '';   // Quick views hide while poking at dev options
                document.getElementById('row-presets-compact').style.display = params.devMode ? '' : 'none';   // its own toggle is dev-only, but the effect persists once dev mode exits
                document.getElementById('btn-dev-mode').classList.toggle('active', params.devMode);
                syncConditionalOptions();
            };
            const setDevMode = on => {
                params.devMode = on;
                if (!on) {   // disable dev-only features on exit
                    let rebuild = false;
                    if (params.pbr) { params.pbr = false; document.getElementById('param-pbr').checked = false; rebuild = true; }
                    if (params.strataDetailed) { params.strataDetailed = false; document.getElementById('param-strata-detail').checked = false; rebuild = true; }
                    // qanatFront is a default-on rendering choice (strata read behind the qanat) — persist it, don't reset on dev exit.
                    if (params.detailedGallery) { params.detailedGallery = false; document.getElementById('param-detailed-gallery').checked = false; rebuild = true; }
                    if (params.hiresInsetNativeRes) { params.hiresInsetNativeRes = false; document.getElementById('param-hires-inset-native').checked = false; rebuild = true; }
                    if (params.showHitboxes) { params.showHitboxes = false; document.getElementById('param-show-hitboxes').checked = false; document.body.classList.remove('show-hitboxes'); }
                    if (params.shaftCutaway || params.seeInside) {
                        params.shaftCutaway = false; params.seeInside = false;
                        document.getElementById('param-shaft-cutaway').checked = false;
                        document.getElementById('param-see-inside').checked = false;
                        applyCutaway();
                        const cn = document.getElementById('cutaway-note'); if (cn) cn.style.display = 'none';
                    }
                    if (params.xsecCutaway) {
                        params.xsecCutaway = false; params.xsecCutawayFullRoute = false;
                        document.getElementById('param-xsec-cutaway').checked = false;
                        document.getElementById('param-xsec-fullroute').checked = false;
                        rebuild = true;
                    }
                    // The "P2-P3 anchored" profile spacing is dev-only; its dropdown option
                    // disappears on exit, so fall back to plain schematic to keep control+chart in sync.
                    if (profileXMode === 'schematic-anchored') { profileXMode = 'schematic'; rebuildProfilePanel(); }
                    if (measureMode) setMeasureMode(false);   // leave measure mode with dev
                    syncDevUI();
                    if (rebuild) { buildParametricModel(); updateZoomClamp(); }
                } else {
                    syncDevUI();
                }
            };
            // Toggle developer mode. Reliable across platforms: ⌘+D (Mac) OR ⌘/Ctrl+Shift+D
            // (Windows/Linux — bare Win+D is swallowed by the OS "show desktop", so we require
            // Shift there). A `#dev` URL fragment is the no-keyboard fallback (see below).
            document.addEventListener('keydown', e => {
                const k = (e.key === 'd' || e.key === 'D');
                const combo = k && (
                    (e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) ||   // ⌘+D (Mac)
                    ((e.ctrlKey || e.metaKey) && e.shiftKey && !e.altKey)        // ⌘/Ctrl+Shift+D (all)
                );
                if (combo) { e.preventDefault(); setDevMode(!params.devMode); }
            });
            // Discoverable entry point: the button at the bottom of the panel.
            document.getElementById('btn-dev-mode').addEventListener('click', () => setDevMode(!params.devMode));

            // Theme: Auto (OS/browser) / Light / Dark — pins the 3D background + terrain fill
            // (and the modal cards) regardless of the system preference. Persisted.
            document.querySelectorAll('#theme-toggle .segmented button').forEach(b => {
                b.classList.toggle('active', b.dataset.theme === themeOverride);
                b.addEventListener('click', () => applyTheme(b.dataset.theme));
            });

            // Dev-only control, persistent effect: shrinks the "Quick views" preset cards
            // (icon + label only, no caption) once dev mode is exited and they reappear.
            document.getElementById('param-presets-compact').addEventListener('change', e => {
                params.presetsCompact = e.target.checked;
                document.body.classList.toggle('presets-compact', params.presetsCompact);
            });
            syncConditionalOptions();   // initial state
            // Dev mode can also be entered by loading with a `#dev` (or `?dev`) URL — a
            // keyboard-free, OS-proof way to reach the debug controls.
            const devFromUrl = /(^|[#&?])dev\b/i.test(location.hash) || /[?&]dev\b/i.test(location.search);
            setDevMode(!!devFromUrl);   // also performs the initial syncDevUI()

            // Dismiss the top hint (pointer devices; it's hidden on touch via CSS).
            const hintClose = document.getElementById('hint-close');
            if (hintClose) {
                const hideHint = () => { const el = document.getElementById('instructions'); if (el) el.style.display = 'none'; };
                hintClose.addEventListener('click', hideHint);
                hintClose.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); hideHint(); } });
            }

            // Segmented tab bar: show one layer-group pane at a time.
            const tabs = document.querySelectorAll('#tab-bar .tab');
            const panes = document.querySelectorAll('#tab-panes .tab-pane');
            tabs.forEach(t => t.addEventListener('click', () => {
                const id = t.dataset.tab;
                tabs.forEach(x => { const on = x === t; x.classList.toggle('active', on); x.setAttribute('aria-selected', on); });
                panes.forEach(p => p.classList.toggle('active', p.dataset.pane === id));
            }));

            // Mobile drawer: hamburger opens the panel; scrim / close button dismiss it.
            const dToggle = document.getElementById('drawer-toggle');
            const dScrim = document.getElementById('drawer-scrim');
            const dClose = document.getElementById('drawer-close');
            const mqMobile = window.matchMedia('(max-width: 760px)');
            const openDrawer = () => document.body.classList.add('drawer-open');
            const closeDrawer = () => document.body.classList.remove('drawer-open');
            // Reopen (☰): mobile slides the drawer in; desktop un-hides the panel.
            if (dToggle) dToggle.addEventListener('click', () => {
                document.body.classList.remove('panel-hidden');
                if (mqMobile.matches) openDrawer(); else onResize();
            });
            if (dScrim) dScrim.addEventListener('click', closeDrawer);
            // Close (×): mobile closes the drawer; desktop hides the panel → floating ☰.
            const hidePanel = () => { document.body.classList.add('panel-hidden');
                document.documentElement.style.setProperty('--panel-w', '340px'); onResize(); };
            if (dClose) dClose.addEventListener('click', () => {
                if (mqMobile.matches) closeDrawer(); else hidePanel();
            });

            // Desktop: drag the inner-edge handle to resize; release very small to hide it.
            const rzH = document.getElementById('panel-resize');
            if (rzH) {
                let rz = false;
                const clamp = (v, a, c) => Math.max(a, Math.min(c, v));
                rzH.addEventListener('pointerdown', ev => {
                    if (mqMobile.matches) return;
                    rz = true; rzH.setPointerCapture(ev.pointerId);
                    document.body.classList.add('panel-resizing'); ev.preventDefault();
                });
                rzH.addEventListener('pointermove', ev => {
                    if (!rz) return;
                    const w = window.innerWidth - ev.clientX;   // panel is on the right
                    document.documentElement.style.setProperty('--panel-w', clamp(w, 80, 560) + 'px');
                    onResize();
                });
                const endRz = ev => {
                    if (!rz) return; rz = false;
                    document.body.classList.remove('panel-resizing');
                    const w = window.innerWidth - ev.clientX;
                    if (w < 180) hidePanel();                    // released too small → hide
                    else { document.documentElement.style.setProperty('--panel-w', clamp(w, 240, 560) + 'px'); onResize(); }
                };
                rzH.addEventListener('pointerup', endRz);
                rzH.addEventListener('pointercancel', endRz);
            }

            // Toggle geological strata + water flows
            document.getElementById('param-geology').addEventListener('change', e => {
                params.showGeology = e.target.checked;
                syncConditionalOptions();
                rebuildFaded();
            });

            // Detailed strata overlay (bedding lines + mounded water table + unit labels)
            document.getElementById('param-strata-detail').addEventListener('change', e => {
                params.strataDetailed = e.target.checked;
                rebuildFaded();
            });

            // Bedding-dip overlay (~2% SE, exaggerated schematic)
            document.getElementById('param-dip').addEventListener('change', e => {
                params.showDip = e.target.checked;
                rebuildFaded();
            });

            // Toggle the optional P-4 overflow / lateral (deviation) channel
            document.getElementById('param-overflow').addEventListener('change', e => {
                params.showOverflow = e.target.checked;
                rebuildFaded();
            });

            document.getElementById('param-steps').addEventListener('change', e => {
                params.showSteps = e.target.checked;
                rebuildFaded();
            });

            document.getElementById('param-research-status').addEventListener('change', e => {
                params.showResearchStatus = e.target.checked;
                document.getElementById('legend-research-status').style.display = e.target.checked ? '' : 'none';
                rebuildFaded();
            });

            // Toggle the optional inferred recipient villa marker
            document.getElementById('param-villa').addEventListener('change', e => {
                params.showVilla = e.target.checked;
                rebuildFaded();
            });

            // Toggle the gallery cross-section hotspots (fig 5-15) along the qanat
            document.getElementById('param-xsec').addEventListener('change', e => {
                params.showXsec = e.target.checked;
                rebuildFaded();
            });

            const grpPoiOpts = document.getElementById('grp-poi-opts');
            grpPoiOpts.style.display = params.showPois ? '' : 'none';
            document.getElementById('param-pois').addEventListener('change', e => {
                params.showPois = e.target.checked;
                grpPoiOpts.style.display = params.showPois ? '' : 'none';
                rebuildFaded();
            });
            // POI size / screen-size mode: applied live every frame (updatePoiScales) — no rebuild.
            const poiSizeSl = document.getElementById('param-poi-size'), poiSizeLb = document.getElementById('lbl-poi-size');
            poiSizeSl.value = params.poiScale; poiSizeLb.innerText = params.poiScale.toFixed(2) + '×';
            poiSizeSl.addEventListener('input', e => {
                params.poiScale = parseFloat(e.target.value);
                poiSizeLb.innerText = params.poiScale.toFixed(2) + '×';
            });
            document.getElementById('param-poi-screen').addEventListener('change', e => {
                params.poiScreenSize = e.target.checked;
            });
            document.getElementById('param-poi-declutter').addEventListener('change', e => {
                params.poiDeclutter = e.target.checked;
            });
            document.getElementById('param-paths').addEventListener('change', e => {
                params.showPaths = e.target.checked;
                rebuildFaded();
            });

            // Toggle the detached auxiliary dry channel (P-7A/P-5A)
            document.getElementById('param-aux').addEventListener('change', e => {
                params.showAux = e.target.checked;
                rebuildFaded();
            });

            // Toggle the exploratory sounding gallery at P1
            document.getElementById('param-sounding').addEventListener('change', e => {
                params.showSounding = e.target.checked;
                rebuildFaded();
            });

            // Toggle the perched pre-construction water table + drawdown band
            document.getElementById('param-perched').addEventListener('change', e => {
                params.showPerched = e.target.checked;
                rebuildFaded();
            });

            // Draped thematic overlays (aquifer / official contours / spot heights / break lines)
            [['ov-aquifer', 'aquifer'], ['ov-contours', 'contours'], ['ov-spot', 'spot'], ['ov-break', 'break']]
                .forEach(([id, key]) => document.getElementById(id).addEventListener('change', e => {
                    params.overlay[key] = e.target.checked;
                    rebuildFaded();
                }));

            // Underground x-ray: applies to the whole subsurface group at once — live, no rebuild.
            document.getElementById('param-underground').addEventListener('change', e => {
                const on = e.target.checked;
                document.getElementById('row-xray-opacity').style.display = on ? '' : 'none';
                // the drawing mode cannot blend: fade the qanat out, switch, fade it back in
                qanatFade.dip = () => { params.xrayUnderground = on; applyXrayMode(); applyEffectiveSubsurfaceOpacity(); };
            });
            document.getElementById('row-xray-opacity').style.display = params.xrayUnderground ? '' : 'none';
            const xraySl = document.getElementById('param-xray-opacity'), xrayLb = document.getElementById('lbl-xray-opacity');
            if (xraySl) xraySl.addEventListener('input', e => {
                const v = parseFloat(e.target.value);
                applyXrayOpacity(v);
                xrayLb.innerText = v.toFixed(2);
            });

            // Show the "solid slice, not hollow interior" caption whenever a cutaway is active.
            const syncCutawayNote = () => {
                const n = document.getElementById('cutaway-note');
                if (n) n.style.display = (params.seeInside || params.shaftCutaway) ? 'block' : 'none';
            };
            // Detailed gallery: swap the solid explored tube for the reconstructed hollow bore
            // (geometry change → rebuild). Cutaway then reveals the walk-through interior.
            document.getElementById('param-detailed-gallery').addEventListener('change', e => {
                params.detailedGallery = e.target.checked;
                rebuildFaded();
            });
            document.getElementById('param-realistic-diameters').addEventListener('input', e => {
                params.diameterRealism = parseFloat(e.target.value);
                document.getElementById('lbl-realism-val').textContent = params.diameterRealism + 'x';
                buildParametricModel();
            });
            // See inside (follow view): clip the view-facing half through the current view
            // target and track it, so the qanat is always open on its camera-facing side — live.
            document.getElementById('param-see-inside').addEventListener('change', e => {
                params.seeInside = e.target.checked;
                applyCutaway(); syncCutawayNote();
            });
            // Look inside (dev cutaway): clip the camera-facing half of the subsurface — live.
            document.getElementById('param-shaft-cutaway').addEventListener('change', e => {
                params.shaftCutaway = e.target.checked;
                applyCutaway(); syncCutawayNote();
            });
            // Qanat cutaway: rebuild is needed because the hollow bore's reach (explored-only
            // vs. full route) and the lengthwise strata-cut mesh are both decided at build time.
            document.getElementById('param-xsec-cutaway').addEventListener('change', e => {
                params.xsecCutaway = e.target.checked;
                syncConditionalOptions();   // "extend hollow along full route" only makes sense once this is on
                buildParametricModel();
            });
            document.getElementById('param-xsec-fullroute').addEventListener('change', e => {
                params.xsecCutawayFullRoute = e.target.checked;
                buildParametricModel();
            });

            // Underground opacity: scale the whole subsurface group's opacity — live.
            const ugSl = document.getElementById('param-underground-opacity');
            const ugLb = document.getElementById('lbl-underground-opacity');
            if (ugSl) {
                ugSl.value = params.undergroundOpacity;
                ugLb.innerText = params.undergroundOpacity.toFixed(2);
                ugSl.addEventListener('input', e => {
                    const v = parseFloat(e.target.value);
                    ugLb.innerText = v.toFixed(2);
                    applyUndergroundOpacity(v);
                });
            }

            // Dev: cull the terrain surface back face (rebuild — the side is set at creation).
            document.getElementById('param-terrain-cullback').addEventListener('change', e => {
                params.terrainCullBack = e.target.checked;
                buildParametricModel();
            });

            // Dev: cull the terrain side-wall back faces (rebuild — the side is set at creation).
            document.getElementById('param-side-cullback').addEventListener('change', e => {
                params.sideCullBack = e.target.checked;
                buildParametricModel();
            });

            // Toggle the terrain block side walls
            document.getElementById('param-sides').addEventListener('change', e => {
                params.showSides = e.target.checked;
                rebuildFaded();
            });

            document.getElementById('param-buildings').addEventListener('change', e => {
                params.showBuildings = e.target.checked;
                rebuildFaded();
            });
            document.getElementById('param-buildings-see').addEventListener('change', e => {
                params.buildingsSeeThrough = e.target.checked;
            });
            document.getElementById('param-other-buildings').addEventListener('change', e => {
                params.otherBuildings = e.target.value;
            });
            document.getElementById('param-mountain-name').addEventListener('change', e => { params.mountainName = e.target.checked; });
            // Live, no rebuild: the subsurface group's visibility and the route ribbons are set per frame.
            document.getElementById('param-show-qanat').addEventListener('change', e => { params.showQanat = e.target.checked; });
            document.getElementById('param-walk-town').addEventListener('change', e => { params.showWalkTown = e.target.checked; });
            document.getElementById('param-walk-parking').addEventListener('change', e => { params.showWalkParking = e.target.checked; });
            document.getElementById('param-hq-assets').addEventListener('change', e => {
                params.hqAssets = e.target.checked;
                loadContextTextures();
                buildParametricModel();
            });
            // Valley context ghost apron (toward the inferred villa)
            document.getElementById('param-ghost-apron').addEventListener('change', e => {
                params.showGhostApron = e.target.checked;
                rebuildFaded();
            });

            // Hi-res LiDAR inset over the immediate qanat-shaft area (+ optional tint) —
            // its two sub-options only mean anything while the inset itself is on, so they're
            // nested under it (see syncConditionalOptions for the devMode-gated native-res row).
            document.getElementById('param-hires-inset').addEventListener('change', e => {
                params.showHiresInset = e.target.checked;
                document.getElementById('row-hires-inset-tint').style.display = params.showHiresInset ? '' : 'none';
                document.getElementById('row-hires-inset-native').style.display = (params.devMode && params.showHiresInset) ? '' : 'none';
                rebuildFaded();
            });
            document.getElementById('param-hires-inset-tint').addEventListener('change', e => {
                params.hiresInsetTint = e.target.checked;
                rebuildFaded();
            });
            document.getElementById('param-hires-inset-native').addEventListener('change', e => {
                params.hiresInsetNativeRes = e.target.checked;
                buildParametricModel();
            });

            // Terrain opacity: lets shafts/gallery show through the fill surface.
            const opSl = document.getElementById('param-terrain-opacity');
            const opLb = document.getElementById('lbl-terrain-opacity');
            opSl.value = params.terrainOpacity;
            opLb.innerText = params.terrainOpacity.toFixed(2);
            opSl.addEventListener('input', e => {
                const v = parseFloat(e.target.value);
                opLb.innerText = v.toFixed(2);
                applyTerrainOpacity(v);   // fill + contour lines, live (no rebuild)
            });

            // Timeline year slider (piecewise-scaled axis; see sliderToYear).
            setupTimeline();

            // Action buttons
            // Share: the current URL already encodes camera position, the active selection,
            // and UI options (see setSelectionURL / the camera- and options-URL sync added
            // earlier). navigator.share() opens the OS share sheet on mobile; desktop browsers
            // that lack it get a copy-to-clipboard + toast instead.
            document.getElementById('btn-share').addEventListener('click', async () => {
                const url = location.href;
                if (navigator.share) {
                    try { await navigator.share({ title: document.title, url }); }
                    catch (e) { /* user cancelled the share sheet — not an error */ }
                    return;
                }
                try {
                    await navigator.clipboard.writeText(url);
                    showToast('Link copied to clipboard');
                } catch (e) {
                    showToast('Could not copy link');
                }
            });
            document.getElementById('btn-profile').addEventListener('click', toggleProfile);
            // Timeline: hidden by default; the tool button shows/hides it.
            document.getElementById('btn-timeline').addEventListener('click', () => {
                const on = document.body.classList.toggle('timeline-on');
                document.getElementById('btn-timeline').classList.toggle('active', on);
            });
            // Legend is a modal (same shell as Data sources / Qanat Profile) — wired in
            // initSourcesModal() alongside the other two, so all modal wiring lives in one place.

            // Navigation mode: Normal (map-like, default) ⇄ Power (free orbit).
            const navHint = document.getElementById('nav-mode-hint');
            const setNavMode = mode => {
                params.navMode = mode;
                const normal = mode !== 'power';
                document.getElementById('btn-nav-normal').classList.toggle('active', normal);
                document.getElementById('btn-nav-power').classList.toggle('active', !normal);
                if (navHint) navHint.textContent = normal
                    ? 'Drag pans · right-drag / two-finger rotates · scroll zooms. Use the on-screen arrows to rotate/tilt.'
                    : 'Drag rotates · right-drag pans · scroll zooms (free orbit).';
                applyNavMode();
                scheduleParamsURLWrite();   // button-driven, not an input/change event — see onParamControlEvent
            };
            // Flash the hint below the toggle so the (changed) navigation guidance draws the eye.
            const flashNavHint = () => {
                if (!navHint) return;
                navHint.classList.remove('flash'); void navHint.offsetWidth; navHint.classList.add('flash');
            };
            document.getElementById('btn-nav-normal').addEventListener('click', () => { setNavMode('normal'); flashNavHint(); });
            document.getElementById('btn-nav-power').addEventListener('click', () => { setNavMode('power'); flashNavHint(); });

            // On-canvas nav pad (Normal mode): HOLD an arrow to rotate/tilt continuously; a
            // quick tap gives a small nudge. Per-frame deltas (≈ rad/frame at ~60 fps).
            // Keyboard: Enter/Space (or arrow keys while focused) apply one discrete step, so the
            // pad is fully operable without a pointer.
            const ROT = 0.012, TILT = 0.009, KEY_STEP = 12;   // one keypress ≈ 12 frames of hold
            [['nav-rot-left', -ROT, 0], ['nav-rot-right', ROT, 0], ['nav-tilt-up', 0, -TILT], ['nav-tilt-down', 0, TILT]]
                .forEach(([id, dt, dp]) => {
                    const el = document.getElementById(id);
                    if (!el) return;
                    el.addEventListener('pointerdown', ev => { ev.preventDefault(); try { el.setPointerCapture(ev.pointerId); } catch (e) {} startNavHold(dt, dp); });
                    ['pointerup', 'pointercancel', 'pointerleave'].forEach(t => el.addEventListener(t, stopNavHold));
                    el.addEventListener('keydown', ev => {
                        if (ev.key === 'Enter' || ev.key === ' ' || ev.key === 'Spacebar') {
                            ev.preventDefault(); orbitBy(dt * KEY_STEP, dp * KEY_STEP);
                        }
                    });
                });
            [['nav-up', 1], ['nav-down', -1]].forEach(([id, k]) => {
                const el = document.getElementById(id);
                if (!el) return;
                el.addEventListener('pointerdown', ev => { ev.preventDefault(); try { el.setPointerCapture(ev.pointerId); } catch (e) {} startLiftHold(k); });
                ['pointerup', 'pointercancel', 'pointerleave'].forEach(t => el.addEventListener(t, stopNavHold));
                el.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); for (let i = 0; i < KEY_STEP; i++) liftBy(k); } });
            });
            document.getElementById('btn-reset').addEventListener('click', resetView);
            document.getElementById('btn-top-view').addEventListener('click', topView);
            document.getElementById('btn-iso').addEventListener('click', () => presetView('iso'));
            document.getElementById('btn-view-n').addEventListener('click', () => presetView('north'));
            document.getElementById('btn-view-e').addEventListener('click', () => presetView('east'));
            document.getElementById('btn-view-s').addEventListener('click', () => presetView('south'));
            document.getElementById('btn-view-w').addEventListener('click', () => presetView('west'));

            // --- Quick views (presets): one-tap curated states for people who don't want to
            // hand-tune the checkboxes/sliders below. Each preset is a FULL scene description
            // (baseline + a few overrides), not a diff against whatever was already on screen —
            // so results are deterministic no matter what state a previous preset (or manual
            // tweaking) left behind. Controls are set directly (params + DOM value/checked +
            // labels), not by dispatching input/change events: dispatching would fire ~20
            // individual listeners, each doing its own buildParametricModel() rebuild — a
            // visible multi-second stall. One rebuild at the end instead.
            const PRESET_BASELINE = {
                'param-baselayer': 'none', 'param-geology': true, 'param-dip': false,
                'param-underground': true, 'param-realistic-diameters': 1.25,
                'param-underground-opacity': 1.0, 'param-villa': true, 'param-xsec': true,
                'param-aux': false, 'param-sounding': false, 'param-overflow': false,
                'param-steps': false, 'param-research-status': false, 'param-perched': false, 'param-paths': false, 'param-pois': true,
                'ov-aquifer': false, 'ov-contours': false, 'ov-spot': false, 'ov-break': false,
                'param-sides': true, 'param-ghost-apron': true, 'param-terrain-cullback': true,
                'param-hires-inset': false, 'param-hires-inset-tint': false,
                'param-terrain-opacity': 1.0, 'param-surround': 1.0,
                'param-front-margin': 1, 'param-front-margin-symmetric': false,
                'param-clip-centerline': 'p3p9', 'param-detailed-gallery': false,
                'param-villa-water': true, 'param-geology-detailed': false, 'param-qanat-detailed': false, 'param-contour-heights': false,
                'param-label-shafts': true, 'param-label-depths': false, 'param-shaft-markers': true, 'param-label-places': true, 'param-label-contours': true,
                'param-vexag': 1.0
            };
            const PRESET_SETTERS = {
                'param-baselayer': v => { params.baseLayer = v; },
                'param-clip-centerline': v => { params.clipCenterline = v; },
                'param-geology': v => { params.showGeology = v; },
                'param-dip': v => { params.showDip = v; },
                'param-underground': v => { params.xrayUnderground = v; },
                'param-realistic-diameters': v => { params.diameterRealism = v; },
                'param-underground-opacity': v => applyUndergroundOpacity(v),
                'param-villa': v => { params.showVilla = v; },
                'param-xsec': v => { params.showXsec = v; },
                'param-aux': v => { params.showAux = v; },
                'param-sounding': v => { params.showSounding = v; },
                'param-overflow': v => { params.showOverflow = v; },
                'param-steps': v => { params.showSteps = v; },
                'param-research-status': v => { params.showResearchStatus = v; },
                'param-perched': v => { params.showPerched = v; },
                'param-paths': v => { params.showPaths = v; },
                'param-pois': v => { params.showPois = v; },
                'ov-aquifer': v => { params.overlay.aquifer = v; },
                'ov-contours': v => { params.overlay.contours = v; },
                'ov-spot': v => { params.overlay.spot = v; },
                'ov-break': v => { params.overlay.break = v; },
                'param-sides': v => { params.showSides = v; },
                'param-ghost-apron': v => { params.showGhostApron = v; },
                'param-hires-inset': v => { params.showHiresInset = v; },
                'param-hires-inset-tint': v => { params.hiresInsetTint = v; },
                'param-terrain-cullback': v => { params.terrainCullBack = v; },
                'param-terrain-opacity': v => applyTerrainOpacity(v),
                'param-surround': v => { params.surround = v; },
                'param-front-margin': v => { params.frontMarginM = v; },
                'param-front-margin-symmetric': v => { params.frontMarginSymmetric = v; },
                'param-detailed-gallery': v => { params.detailedGallery = v; },
                'param-villa-water': v => { params.showVillaWater = v; },
                'param-geology-detailed': v => { params.geologyDetailed = v; },
                'param-qanat-detailed': v => { params.qanatDetailed = v; },
                'param-contour-heights': v => { params.contourHeights = v; },
                'param-label-shafts': v => { params.labelShafts = v; },
                'param-label-depths': v => { params.labelDepths = v; },
                'param-shaft-markers': v => { params.showShaftMarkers = v; },
                'param-label-places': v => { params.labelPlaces = v; },
                'param-label-contours': v => { params.labelContours = v; },
                'param-vexag': v => { params.vExag = v; }
            };
            // Labels these controls carry, formatted exactly like their own live listeners do.
            const PRESET_LABELS = {
                'param-realistic-diameters': v => ['lbl-realism-val', v + 'x'],
                'param-underground-opacity': v => ['lbl-underground-opacity', v.toFixed(2)],
                'param-terrain-opacity': v => ['lbl-terrain-opacity', v.toFixed(2)],
                'param-surround': v => ['lbl-surround', v.toFixed(1) + '×'],
                'param-front-margin': v => ['lbl-front-margin', v + ' m'],
                'param-poi-size': v => ['lbl-poi-size', v.toFixed(2) + '×'],
                'param-xray-opacity': v => ['lbl-xray-opacity', v.toFixed(2)],
                'param-vexag': v => ['lbl-vexag', v.toFixed(1) + '×'],
                'param-contours': v => ['lbl-contours', v.toFixed(2)]
            };
            // Mirrors PRESET_SETTERS' targets (plus the controls no preset ever touches) but
            // reads the CURRENT value instead of setting one. Used once at startup to reflect
            // any ?ui=-restored params state into the actual controls — otherwise a restored
            // params.showGeology=false would still show its checkbox checked (the HTML's
            // hardcoded default), even though the model built from the correct, overridden
            // value. devMode is deliberately excluded: it's a dev/debug toggle, not something
            // worth round-tripping through a shared link.
            const PARAM_GETTERS = {
                'param-baselayer': () => params.baseLayer,
                'param-clip-centerline': () => params.clipCenterline,
                'param-geology': () => params.showGeology,
                'param-dip': () => params.showDip,
                'param-underground': () => params.xrayUnderground,
                'param-realistic-diameters': () => params.diameterRealism,
                'param-underground-opacity': () => params.undergroundOpacity,
                'param-villa': () => params.showVilla,
                'param-xsec': () => params.showXsec,
                'param-aux': () => params.showAux,
                'param-sounding': () => params.showSounding,
                'param-overflow': () => params.showOverflow,
                'param-steps': () => params.showSteps,
                'param-research-status': () => params.showResearchStatus,
                'param-perched': () => params.showPerched,
                'param-paths': () => params.showPaths,
                'param-pois': () => params.showPois,
                'param-attract': () => params.attractMode,
                'param-buildings': () => params.showBuildings,
                'param-buildings-see': () => params.buildingsSeeThrough,
                'param-other-buildings': () => params.otherBuildings,
                'param-mountain-name': () => params.mountainName,
                'param-show-qanat': () => params.showQanat,
                'param-walk-town': () => params.showWalkTown,
                'param-walk-parking': () => params.showWalkParking,
                'param-xray-opacity': () => params.xrayOpacity,
                'param-hq-assets': () => params.hqAssets,
                'param-attract-reveal': () => params.attractReveal,
                'param-attract-blur': () => params.attractBlur,
                'param-edge-fade': () => params.contextEdgeFade,
                'param-poi-size': () => params.poiScale,
                'param-poi-screen': () => params.poiScreenSize,
                'param-poi-declutter': () => params.poiDeclutter,
                'ov-aquifer': () => params.overlay.aquifer,
                'ov-contours': () => params.overlay.contours,
                'ov-spot': () => params.overlay.spot,
                'ov-break': () => params.overlay.break,
                'param-sides': () => params.showSides,
                'param-ghost-apron': () => params.showGhostApron,
                'param-hires-inset': () => params.showHiresInset,
                'param-hires-inset-tint': () => params.hiresInsetTint,
                'param-terrain-cullback': () => params.terrainCullBack,
                'param-terrain-opacity': () => params.terrainOpacity,
                'param-surround': () => params.surround,
                'param-front-margin': () => params.frontMarginM,
                'param-front-margin-symmetric': () => params.frontMarginSymmetric,
                'param-detailed-gallery': () => params.detailedGallery,
                'param-villa-water': () => params.showVillaWater,
                'param-geology-detailed': () => params.geologyDetailed,
                'param-qanat-detailed': () => params.qanatDetailed,
                'param-contour-heights': () => params.contourHeights,
                'param-label-shafts': () => params.labelShafts,
                'param-label-depths': () => params.labelDepths,
                'param-shaft-markers': () => params.showShaftMarkers,
                'param-label-places': () => params.labelPlaces,
                'param-label-contours': () => params.labelContours,
                'param-vexag': () => params.vExag,
                'param-flip': () => params.flipWE,
                'param-density': () => params.terrainDensity,
                'param-pbr': () => params.pbr,
                'param-strata-detail': () => params.strataDetailed,
                'param-see-inside': () => params.seeInside,
                'param-shaft-cutaway': () => params.shaftCutaway,
                'param-xsec-cutaway': () => params.xsecCutaway,
                'param-xsec-fullroute': () => params.xsecCutawayFullRoute,
                'param-side-cullback': () => params.sideCullBack,
                'param-hires-inset-native': () => params.hiresInsetNativeRes,
                'param-presets-compact': () => params.presetsCompact,
                'param-show-hitboxes': () => params.showHitboxes,
                'param-contours': () => params.contourSpacing
            };
            function hydrateControlsFromParams() {
                Object.entries(PARAM_GETTERS).forEach(([id, get]) => {
                    const el = document.getElementById(id);
                    if (!el) return;
                    const v = get();
                    if (el.type === 'checkbox') el.checked = v; else el.value = v;
                    const lbl = PRESET_LABELS[id];
                    if (lbl) { const [lid, txt] = lbl(v); const le = document.getElementById(lid); if (le) le.textContent = txt; }
                });
                // Timeline slider position is derived (tlT), not a direct params.year mirror —
                // reuse the same path applyPreset() uses so the slider thumb agrees too.
                if (params.year !== DEFAULT_PARAMS.year) {
                    tlT = yearToSlider(params.year);
                    const yearSl = document.getElementById('param-year');
                    if (yearSl) yearSl.value = Math.round(tlT * 1000);
                    updateTimelineReadout();
                }
                document.body.classList.toggle('show-hitboxes', params.showHitboxes);
                syncBaseLayerUI();
                syncConditionalOptions();
            }
            hydrateControlsHook = hydrateControlsFromParams;   // the tour editor applies whole scenes through it
            const PRESETS = {
                overview: { year: 2025, controls: {},
                    cam: () => presetView('iso') },
                underground: { year: 2025, controls: {},
                    cam: () => presetView('iso') },
                water: { year: 2025, controls: { 'param-baselayer': 'satellite', 'param-overflow': true },
                    cam: () => resetView() },
                geology: { year: 2025, controls: { 'param-dip': true, 'param-terrain-opacity': 0.45 },
                    cam: () => resetView() },
                // Forest paths, not the official-contours overlay, alongside the aerial: contour
                // LINES drawn over a satellite photo mostly just clutter it, whereas the paths
                // overlay reads as useful, real-world context on top of real imagery.
                satellite: { year: 2025, controls: { 'param-baselayer': 'satellite', 'ov-aquifer': true, 'param-paths': true },
                    cam: () => topView() },
                // The info board at the site: the section along the gallery, everything labelled
                board: { year: 2025, controls: { 'param-geology-detailed': true, 'param-qanat-detailed': true, 'param-contour-heights': true,
                    'param-label-depths': true, 'param-aux': true, 'param-sounding': true, 'param-overflow': true, 'param-xsec': false,
                    'param-pois': false, 'param-ghost-apron': false, 'param-realistic-diameters': 3, 'param-vexag': 1.5 },
                    cam: () => boardView() }
            };
            function applyPreset(key) {
                const preset = PRESETS[key];
                if (!preset) return;
                const merged = Object.assign({}, PRESET_BASELINE, preset.controls);
                Object.entries(merged).forEach(([id, v]) => {
                    const el = document.getElementById(id);
                    if (el) { if (el.type === 'checkbox') el.checked = v; else el.value = v; }
                    const lbl = PRESET_LABELS[id];
                    if (lbl) { const [lid, txt] = lbl(v); const le = document.getElementById(lid); if (le) le.textContent = txt; }
                    (PRESET_SETTERS[id] || (() => {}))(v);
                });
                syncBaseLayerUI();
                syncConditionalOptions();
                tlPause();
                tlT = yearToSlider(preset.year);
                params.year = preset.year;
                const yearSl = document.getElementById('param-year');
                if (yearSl) yearSl.value = Math.round(tlT * 1000);
                updateTimelineReadout();
                rebuildFaded();   // the board look ⇄ the standard look (and every other layer) cross-fade instead of popping
                updateZoomClamp();
                preset.cam();
                scheduleParamsURLWrite();   // el.value/el.checked set programmatically above, no input/change event fires
            }
            document.querySelectorAll('.preset-card').forEach(card => {
                card.addEventListener('click', () => applyPreset(card.dataset.preset));
            });

            hydrateControlsFromParams();   // reflect any ?ui=-restored params into the controls
            setupShaftInteraction();
        }

