        import { params, frameDt } from './params.js';
        import { SSOT, COL } from './data.js';
        import { selectionMarker, worldPerPxAt } from './selection.js';
        import { spotMeshes } from './fades.js';
        import { geodata, overlayTextures, GEO_BBOX, geoView, pillarDefs, geoToScene, getTerrainHeight, metersToYDepth } from './geodata.js';
        import { sceneXToLon } from './theme-board.js';
        import { modelGroup, camera, controls, renderer, scene } from './init.js';
        import { lastBasePts } from './model.js';
        import { tourOpening, inContextApron } from './context.js';
        import { titleCase, createTextSprite } from './labels.js';
        import { flyTo } from './camera.js';
        import { attract } from './attract.js';
        import { userTourSpotAt, userTourRouteProgress } from './tours.js';
        import { TOUR_OMIT } from './attract-ui.js';
        // (Surveyed springs + boreholes from geoportail.lu WFS were removed from the
        // visualization — see docs/BACKLOG.md. The WFS spring coordinates could not be
        // corroborated to survey accuracy, and the boreholes carried no depth/log data.)

        // Forest/hiking paths (OpenStreetMap, baked into window.RASCH_PATHS). Each path is a
        // draped polyline that follows the terrain; segments are split as they cross the
        // visible window so nothing shoots off to an out-of-frame vertex.
        // --- Points of interest (data/poi.json): a floating circle — photo or drawn icon —
        // with a connector line + arrowhead down to the POI's ground position. Visitor
        // orientation aids, not qanat facts. The circle textures are cached per POI across
        // rebuilds (Material.dispose() in buildParametricModel leaves .map textures alone),
        // so a photo loads once and later rebuilds reuse it.
        const POI_TEX = {};
        const POI_TEX_SIZE = 256;
        function drawPoiIcon(ctx, icon, S, bg) {   // bg = the disc colour: details are PAINTED in it, never cut out (the circle stays opaque)
            ctx.save();
            ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#ffffff';
            ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            if (icon === 'parking') {
                ctx.font = `800 ${Math.round(S * 0.5)}px -apple-system, sans-serif`;
                ctx.fillText('P', S / 2, S / 2 + S * 0.02);
            } else if (icon === 'spring') {
                // Water drop.
                const cx = S / 2, top = S * 0.24, r = S * 0.17, cy = S * 0.58;
                ctx.beginPath();
                ctx.moveTo(cx, top);
                ctx.bezierCurveTo(cx + r * 0.4, top + r * 0.9, cx + r, cy - r * 0.6, cx + r, cy);
                ctx.arc(cx, cy, r, 0, Math.PI);
                ctx.bezierCurveTo(cx - r, cy - r * 0.6, cx - r * 0.4, top + r * 0.9, cx, top);
                ctx.fill();
            } else if (icon === 'shaft') {
                // Shaft seen from above: a ring (the masonry lining) around a dark opening.
                ctx.lineWidth = S * 0.07;
                ctx.beginPath(); ctx.arc(S / 2, S / 2, S * 0.22, 0, Math.PI * 2); ctx.stroke();
                ctx.lineWidth = S * 0.03;
                ctx.beginPath(); ctx.arc(S / 2, S / 2, S * 0.11, 0, Math.PI * 2); ctx.stroke();
            } else if (icon === 'gallery') {
                // Tunnel portal: an arched doorway.
                const w = S * 0.36, h = S * 0.40, x0 = S / 2 - w / 2, yb = S * 0.70;
                ctx.beginPath();
                ctx.moveTo(x0, yb); ctx.lineTo(x0, yb - h + w / 2);
                ctx.arc(S / 2, yb - h + w / 2, w / 2, Math.PI, 0);
                ctx.lineTo(x0 + w, yb); ctx.closePath(); ctx.fill();
                ctx.fillStyle = 'rgba(0,0,0,0.55)';   // dark opening
                const iw = w * 0.55, ix = S / 2 - iw / 2, ih = h * 0.72;
                ctx.beginPath();
                ctx.moveTo(ix, yb); ctx.lineTo(ix, yb - ih + iw / 2);
                ctx.arc(S / 2, yb - ih + iw / 2, iw / 2, Math.PI, 0);
                ctx.lineTo(ix + iw, yb); ctx.closePath(); ctx.fill();
            } else if (icon === 'here') {
                // Map pin with a hollow centre.
                const cx = S / 2, cy = S * 0.42, r = S * 0.19;
                ctx.beginPath();
                ctx.arc(cx, cy, r, Math.PI * 0.82, Math.PI * 0.18);
                ctx.lineTo(cx, S * 0.78); ctx.closePath(); ctx.fill();
                ctx.fillStyle = bg;
                ctx.beginPath(); ctx.arc(cx, cy, r * 0.42, 0, Math.PI * 2); ctx.fill();
            } else if (icon === 'site') {
                // The whole qanat in section, like the title art: a hill rising to the east,
                // shafts of growing depth dropping from it, the near-level gallery at their feet.
                const x0 = S * 0.2, x1 = S * 0.8, g = S * 0.68;
                const hill = x => { const f = (x - x0) / (x1 - x0); return S * (0.52 - 0.24 * Math.sin(f * Math.PI * 0.62)); };
                ctx.lineCap = 'round'; ctx.lineJoin = 'round';
                ctx.lineWidth = S * 0.04;
                ctx.beginPath();
                for (let i = 0; i <= 24; i++) { const x = x0 - S * 0.03 + (x1 - x0 + S * 0.06) * i / 24; i ? ctx.lineTo(x, hill(x)) : ctx.moveTo(x, hill(x)); }
                ctx.stroke();
                ctx.lineWidth = S * 0.026;
                for (const f of [0.14, 0.38, 0.62, 0.86]) {
                    const x = x0 + (x1 - x0) * f;
                    ctx.beginPath(); ctx.moveTo(x, hill(x) + S * 0.02); ctx.lineTo(x, g); ctx.stroke();
                }
                ctx.strokeStyle = '#bfe9f5';   // the water-carrying gallery
                ctx.lineWidth = S * 0.055;
                ctx.beginPath(); ctx.moveTo(x0 - S * 0.04, g + S * 0.012); ctx.lineTo(x1 + S * 0.02, g - S * 0.012); ctx.stroke();
            } else if (icon === 'church') {
                // Nave with a pitched roof and a tower with a cross.
                const b = S * 0.72;
                ctx.fillRect(S * 0.30, S * 0.50, S * 0.30, b - S * 0.50);                       // nave
                ctx.beginPath(); ctx.moveTo(S * 0.28, S * 0.52); ctx.lineTo(S * 0.45, S * 0.40); ctx.lineTo(S * 0.62, S * 0.52); ctx.closePath(); ctx.fill();
                ctx.fillRect(S * 0.60, S * 0.36, S * 0.12, b - S * 0.36);                       // tower
                ctx.beginPath(); ctx.moveTo(S * 0.58, S * 0.37); ctx.lineTo(S * 0.66, S * 0.27); ctx.lineTo(S * 0.74, S * 0.37); ctx.closePath(); ctx.fill();
                ctx.fillRect(S * 0.655, S * 0.16, S * 0.012 * 2, S * 0.10);                      // cross
                ctx.fillRect(S * 0.635, S * 0.19, S * 0.065, S * 0.022);
            } else if (icon === 'landmark') {
                // A public building: pediment, columns, steps.
                const x0 = S * 0.27, x1 = S * 0.73, top = S * 0.26, eave = S * 0.40, base = S * 0.70;
                ctx.beginPath(); ctx.moveTo(S / 2, top); ctx.lineTo(x1 + S * 0.03, eave); ctx.lineTo(x0 - S * 0.03, eave); ctx.closePath(); ctx.fill();
                for (const f of [0.08, 0.36, 0.64, 0.92]) ctx.fillRect(x0 + (x1 - x0) * f - S * 0.025, eave + S * 0.03, S * 0.05, base - eave - S * 0.06);
                ctx.fillRect(x0 - S * 0.03, base - S * 0.03, x1 - x0 + S * 0.06, S * 0.05);
            } else if (icon === 'train') {
                // Train, front view: rounded body, windscreen, two lamps, rails.
                const w = S * 0.40, h = S * 0.46, x0 = S / 2 - w / 2, y0 = S * 0.22, r = S * 0.09;
                ctx.beginPath();
                ctx.moveTo(x0 + r, y0); ctx.arcTo(x0 + w, y0, x0 + w, y0 + h, r);
                ctx.arcTo(x0 + w, y0 + h, x0, y0 + h, r * 0.4); ctx.arcTo(x0, y0 + h, x0, y0, r * 0.4);
                ctx.arcTo(x0, y0, x0 + w, y0, r); ctx.closePath(); ctx.fill();
                ctx.fillRect(x0 - S * 0.02, y0 + h + S * 0.035, w * 0.3, S * 0.03);      // rails
                ctx.fillRect(x0 + w * 0.7 + S * 0.02, y0 + h + S * 0.035, w * 0.3, S * 0.03);
                ctx.fillStyle = bg;
                ctx.fillRect(x0 + w * 0.12, y0 + h * 0.13, w * 0.76, h * 0.38);            // windscreen
                ctx.beginPath(); ctx.arc(x0 + w * 0.26, y0 + h * 0.78, S * 0.032, 0, Math.PI * 2); ctx.fill();   // lamps
                ctx.beginPath(); ctx.arc(x0 + w * 0.74, y0 + h * 0.78, S * 0.032, 0, Math.PI * 2); ctx.fill();
            } else if (icon === 'sports') {
                // A basketball: ring, centre cross and the two curved seams (all strokes, no cut-outs).
                const cx = S / 2, cy = S / 2, R0 = S * 0.27;
                ctx.lineWidth = S * 0.045; ctx.lineCap = 'round';
                ctx.beginPath(); ctx.arc(cx, cy, R0, 0, Math.PI * 2); ctx.stroke();
                ctx.lineWidth = S * 0.032;
                ctx.beginPath(); ctx.moveTo(cx, cy - R0); ctx.lineTo(cx, cy + R0); ctx.moveTo(cx - R0, cy); ctx.lineTo(cx + R0, cy); ctx.stroke();
                ctx.beginPath(); ctx.arc(cx - R0 * 1.25, cy, R0 * 0.82, -0.9, 0.9); ctx.stroke();
                ctx.beginPath(); ctx.arc(cx + R0 * 1.25, cy, R0 * 0.82, Math.PI - 0.9, Math.PI + 0.9); ctx.stroke();
            } else if (icon === 'runner') {
                // A person running (sports): head, leaning torso, swinging arms and striding legs.
                const L = (pts, w) => { ctx.lineWidth = S * w; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.beginPath();
                    pts.forEach(([x, y], i) => (i ? ctx.lineTo : ctx.moveTo).call(ctx, S * x, S * y)); ctx.stroke(); };
                ctx.beginPath(); ctx.arc(S * 0.585, S * 0.235, S * 0.062, 0, Math.PI * 2); ctx.fill();   // head
                L([[0.545, 0.34], [0.47, 0.52]], 0.075);                                   // torso, leaning forward
                L([[0.53, 0.37], [0.63, 0.45], [0.70, 0.39]], 0.05);                       // front arm
                L([[0.53, 0.37], [0.43, 0.41], [0.36, 0.35]], 0.05);                       // back arm
                L([[0.47, 0.52], [0.58, 0.61], [0.55, 0.75]], 0.058);                      // front leg
                L([[0.47, 0.52], [0.40, 0.64], [0.29, 0.66]], 0.058);                      // back leg
            } else if (icon === 'bus') {
                // Bus front: body, windscreen, wheels.
                const w = S * 0.40, h = S * 0.40, x0 = S / 2 - w / 2, y0 = S * 0.28, r = S * 0.05;
                ctx.beginPath();
                ctx.moveTo(x0 + r, y0); ctx.arcTo(x0 + w, y0, x0 + w, y0 + h, r);
                ctx.arcTo(x0 + w, y0 + h, x0, y0 + h, r); ctx.arcTo(x0, y0 + h, x0, y0, r);
                ctx.arcTo(x0, y0, x0 + w, y0, r); ctx.closePath(); ctx.fill();
                ctx.fillRect(x0 + w * 0.08, y0 + h, w * 0.18, S * 0.06);
                ctx.fillRect(x0 + w * 0.74, y0 + h, w * 0.18, S * 0.06);
                ctx.fillStyle = bg;
                ctx.fillRect(x0 + w * 0.12, y0 + h * 0.14, w * 0.76, h * 0.42);   // windscreen
                ctx.beginPath(); ctx.arc(x0 + w * 0.22, y0 + h * 0.78, S * 0.028, 0, Math.PI * 2); ctx.fill();
                ctx.beginPath(); ctx.arc(x0 + w * 0.78, y0 + h * 0.78, S * 0.028, 0, Math.PI * 2); ctx.fill();
            } else {
                ctx.font = `700 italic ${Math.round(S * 0.46)}px Georgia, serif`;
                ctx.fillText('i', S / 2, S / 2 + S * 0.02);
            }
            ctx.restore();
        }
        function paintPoiCircle(ctx, poi, img, selected) {
            const S = POI_TEX_SIZE, R = S / 2, ring = S * (selected ? 0.09 : 0.055);
            ctx.clearRect(0, 0, S, S);
            // White outer ring (gold + thicker when selected — the circle itself is the
            // selection highlight), then a thin coloured rim, then the photo / icon disc.
            ctx.beginPath(); ctx.arc(R, R, R - 2, 0, Math.PI * 2);
            ctx.fillStyle = selected ? '#' + new THREE.Color(COL.annotationSel || 0xffd23f).getHexString() : '#ffffff';
            ctx.fill();
            ctx.beginPath(); ctx.arc(R, R, R - ring, 0, Math.PI * 2);
            ctx.fillStyle = poi.color || '#444'; ctx.fill();
            const inner = R - ring - S * 0.02;
            if (img) {
                ctx.save();
                ctx.beginPath(); ctx.arc(R, R, inner, 0, Math.PI * 2); ctx.clip();
                // Cover-fit: fill the disc, crop the longer side.
                const k = Math.max((2 * inner) / img.width, (2 * inner) / img.height);
                const w = img.width * k, h = img.height * k;
                ctx.drawImage(img, R - w / 2, R - h / 2, w, h);
                ctx.restore();
            } else {
                drawPoiIcon(ctx, poi.icon, S, poi.color || '#444');
            }
        }
        function poiTexture(poi) {
            const key = poi.id + '|' + (poi.photo || '') + '|' + (poi.icon || '') + '|' + (poi.color || '');
            if (POI_TEX[key]) return POI_TEX[key].tex;
            const canvas = document.createElement('canvas');
            canvas.width = canvas.height = POI_TEX_SIZE;
            const ctx = canvas.getContext('2d');
            const tex = new THREE.CanvasTexture(canvas);
            tex.minFilter = THREE.LinearFilter; tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = false;
            const st = { poi, ctx, tex, img: null, selected: poi.id === poiSelectedId, active: poi.id === poiActiveId };
            // Icon on the small at-rest marker (legible at 64 px); the photo fills the circle
            // only while the POI is ACTIVE and enlarged (see updatePoiScales).
            st.repaint = () => { paintPoiCircle(ctx, poi, st.active ? st.img : null, st.selected); tex.needsUpdate = true; };
            st.repaint();   // icon first; swapped for the photo once it loads
            if (poi.photo) {
                const img = new Image();
                img.onload = () => { st.img = img; st.repaint(); };
                img.src = poi.photo;   // on error the drawn icon simply stays
            }
            POI_TEX[key] = st;
            return tex;
        }
        // Highlight one POI's circle (or none). Textures are cached across rebuilds, so the
        // highlight survives them too.
        let poiSelectedId = null;
        let poiActiveId = null;          // the enlarged POI: the selection, or the tour's current stop
        const POI_ACTIVE_SCALE = 2.4;    // how much the active POI's circle (and label) grows
        // A point the tour passes is enlarged while the tour is there, unless data/render/poi.json says
        // "tourExpand": false (a landmark that is only named, e.g. the station).
        function poiTourExpands(id) {
            const pg = poiGroups.find(p => p.disc.userData.id === id);
            return !(pg && pg.disc.userData.tourExpand === false);
        }
        function setPoiActive(id) {
            if (id === poiActiveId) return;
            poiActiveId = id;
            Object.values(POI_TEX).forEach(st => {
                const a = st.poi.id === id;
                if (a !== st.active) { st.active = a; st.repaint(); }
            });
        }
        function setPoiHighlight(id) {
            if (id === poiSelectedId) return;
            poiSelectedId = id;
            Object.values(POI_TEX).forEach(st => {
                const sel = st.poi.id === id;
                if (sel !== st.selected) { st.selected = sel; st.repaint(); }
            });
        }
        // Each POI is ONE group anchored at its ground point (circle, stalk, arrowhead, ground
        // ring and label all in local coords), so it can be scaled uniformly every frame by
        // updatePoiScales(): either a constant on-screen size (params.poiScreenSize) or a fixed
        // model-space size — both times the "POI size" slider (params.poiScale).
        const POI_DIAM = 3.4;        // circle diameter at scale 1 (scene units)
        const POI_LIFT = 9.0;        // circle centre above the ground point at scale 1
        const POI_SCREEN_PX = 64;    // circle diameter (css px) in screen-size mode, at POI size 1×
        let poiGroups = [];          // [{ group, disc }] for the current build
        function addPois(halfW, halfD) {
            poiGroups = [];
            const list = (SSOT.poi && SSOT.poi.pois) || [];
            if (!params.showPois || !list.length) return;
            const isGeo = geodata.ready;
            list.forEach(poi => {
                if (poi.floatingMarker === false) return;   // a landmark area only (data/render/poi.json, e.g. the château): no floating circle / label
                const DIAM = POI_DIAM * (poi.site ? 1.35 : 1);   // the whole-site marker is a little larger
                const LIFT = POI_LIFT * (poi.lift || 1);   // optional per-POI stagger (data/render/poi.json `lift`)
                let x, z;
                if (poi.anchorShaft) {
                    const pd = pillarDefs.find(d => d.id === poi.anchorShaft);
                    if (!pd) return;
                    x = pd.x; z = pd.z;
                } else if (poi.geo && isGeo) {
                    const sc = geoToScene(poi.geo.lat, poi.geo.lon);
                    x = sc.x; z = sc.z;
                } else return;
                const inside = (Math.abs(x) <= halfW && Math.abs(z) <= halfD) ||
                    (poi.geo && inContextApron(poi.geo.lat, poi.geo.lon));
                // A shaft-anchored POI points at the top of the shaft's own label, not through it.
                const gy = getTerrainHeight(x, z) + (poi.anchorShaft ? 1.6 : 0);
                const col = new THREE.Color(poi.color || '#444');
                const noPick = o => { o.raycast = () => {}; return o; };
                const group = new THREE.Group();
                group.position.set(x, gy, z);

                // Connector: thin stalk from under the circle to just above the arrowhead.
                const tipH = 0.9, stalkTop = LIFT - DIAM / 2;
                const stalk = noPick(new THREE.Mesh(
                    new THREE.CylinderGeometry(0.06, 0.06, stalkTop - tipH, 6),
                    new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.85 })));
                stalk.position.y = (stalkTop + tipH) / 2;
                stalk.renderOrder = 29; group.add(stalk);
                // Arrowhead pointing down at the ground position.
                const arrow = noPick(new THREE.Mesh(new THREE.ConeGeometry(0.32, tipH, 12),
                    new THREE.MeshBasicMaterial({ color: col, transparent: true })));
                arrow.rotation.x = Math.PI;
                arrow.position.y = tipH / 2;
                arrow.renderOrder = 29; group.add(arrow);
                // Flat ground ring marking the spot itself.
                const ring = noPick(new THREE.Mesh(new THREE.RingGeometry(0.45, 0.7, 28),
                    new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.8,
                        side: THREE.DoubleSide, depthWrite: false })));
                ring.rotation.x = -Math.PI / 2;
                ring.position.y = 0.08;
                ring.renderOrder = 29; group.add(ring);

                // The floating circle (clickable → inspector).
                const disc = new THREE.Sprite(new THREE.SpriteMaterial({
                    map: poiTexture(poi), transparent: true, depthTest: true, depthWrite: false }));
                disc.scale.set(DIAM, DIAM, 1);
                disc.position.y = LIFT;
                disc.renderOrder = 31;
                disc.userData = Object.assign({}, poi, { kind: 'poi', poiKind: poi.kind, inside, disc });
                group.add(disc); spotMeshes.push(disc);

                // poi.tourName: its name in the title tour (the tour says "Walfer"; the map keeps the official name)
                const lbl = createTextSprite(titleCase(attract.on && poi.tourName || poi.name) + (inside ? '' : ' (off‑map)'), poi.color || '#333', 22,
                    disc.userData);   // the name is as clickable as the circle
                const li = lbl.material.map.image;
                const LBL_H = 2.6;   // label sprite height: ~14 px text in screen mode at 1×
                lbl.scale.set(LBL_H * li.width / li.height, LBL_H, 1);   // keep the text's aspect
                lbl.position.y = LIFT + DIAM / 2 + LBL_H * 0.4;   // re-aimed per frame (updatePoiScales)
                group.add(lbl); spotMeshes.push(lbl);

                modelGroup.add(group);
                lbl.material.transparent = true;
                const pg = { group, disc, lbl, ring, stalk, stalkTop, tipH, conn: null, kiosk: !!poi.kiosk, site: !!poi.site, landmark: !!poi.landmark,
                    lblOffset: DIAM / 2 + LBL_H * 0.4, baseDiam: DIAM, lift: LIFT,
                    lblW: lbl.scale.x, lblH: lbl.scale.y, grow: poi.id === poiActiveId ? POI_ACTIVE_SCALE : 1,
                    fade: null,   // 0..1 visibility (site level of detail × dimming), eased per frame
                    // every material with its full opacity, so the group can fade as a whole
                    mats: [stalk, arrow, ring, disc, lbl].map(o => [o.material, o.material.opacity]) };
                poiGroups.push(pg);

                // Off-map (e.g. south of the qanat's front cut): a dashed ground connector from
                // the nearest window edge out to the marker, the same cue the villa uses.
                if (!inside) {
                    const ex = Math.max(-halfW, Math.min(halfW, x)), ez = Math.max(-halfD, Math.min(halfD, z));
                    const conn = noPick(new THREE.Line(new THREE.BufferGeometry().setFromPoints([
                        new THREE.Vector3(ex, getTerrainHeight(ex, ez) + 0.1, ez),
                        new THREE.Vector3(x, gy + 0.1, z)]),
                        new THREE.LineDashedMaterial({ color: col, dashSize: 1.2, gapSize: 0.9,
                            transparent: true, opacity: 0.7, depthTest: false })));
                    conn.computeLineDistances(); conn.renderOrder = 9; modelGroup.add(conn);
                    pg.conn = conn; pg.mats.push([conn.material, conn.material.opacity]);
                }
            });
            // A selected POI survives the rebuild: re-point the selection at its new circle.
            if (poiSelectedId && selectionMarker && selectionMarker.visible && selectionMarker.userData.poiDisc) {
                const g = poiGroups.find(pg => pg.disc.userData.id === poiSelectedId);
                if (g) selectionMarker.userData.poiDisc = g.disc;
            }
            updatePoiScales();
        }
        // Per frame: size every POI group. Screen mode keeps the circle POI_SCREEN_PX × size
        // on screen at any zoom (world size of one pixel at the POI's ground point); model mode
        // keeps a fixed scene size (scale 1 = the original model-space marker) × size.
        const _poiTmp = new THREE.Vector3(), _poiTmp2 = new THREE.Vector3();
        const POI_DIM_SCALE = 0.72, POI_DIM_OPACITY = 0.72;
        const POI_MIN_LIFT_M = 24;   // an orb never floats lower than this above its ground (roofs are ~10–20 m)   // the other markers while one is active
        // Site LOD thresholds: view height (m) at the site centre above which the whole-site
        // marker replaces the details (far) / below which the details return (near).
        const SITE_LOD = { near: 620, far: 860 };
        let siteFar = 0, siteLodGoal = 0;   // 0 = detailed POIs, 1 = one whole-site marker
        // Horizontal metres per scene unit (GeoData; ~10 m/unit otherwise).
        function metersPerUnitH() {
            if (!geodata.ready) return 10;
            const lat = (geoView.north + geoView.south) / 2;
            return (geoView.east - geoView.west) * 111320 * Math.cos(lat * Math.PI / 180) / params.width;
        }
        // Fly the camera to a POI so the view height at it is `spanM` metres, keeping the
        // current viewing direction (but at least 22° above the horizon).
        function flyToPoi(id, spanM) {
            const pg = poiGroups.find(p => p.disc.userData.id === id);
            if (!pg || !camera) return;
            const target = pg.group.getWorldPosition(new THREE.Vector3());
            const dir = camera.position.clone().sub(controls.target);
            if (dir.lengthSq() < 1e-6) dir.set(0, 1, 1);
            dir.normalize();
            const minEl = Math.sin(THREE.MathUtils.degToRad(22));
            if (dir.y < minEl) { const hz = Math.sqrt(1 - minEl * minEl), l = Math.hypot(dir.x, dir.z) || 1; dir.set(dir.x / l * hz, minEl, dir.z / l * hz); }
            const dist = spanM / metersPerUnitH() / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) / camera.zoom);
            flyTo(target.clone().addScaledVector(dir, dist), target, 1100);
        }
        function siteViewSpanM(pg) {
            const h = renderer.domElement.clientHeight || 1;
            return worldPerPxAt(pg.group.getWorldPosition(_poiTmp)) * h * metersPerUnitH();
        }
        function updatePoiScales() {
            if (!poiGroups.length || !camera || !renderer) return;
            const dt = frameDt(updatePoiScales);
            setPoiActive(attract.on ? attract.activePoi : poiSelectedId);
            const ease = 1 - Math.exp(-dt * 7), fadeEase = 1 - Math.exp(-dt * 4);
            // Site level of detail: far away (e.g. from the town) the whole site is ONE marker;
            // the detailed POIs take over once you're close enough to tell them apart. Measured
            // as the view height (m) at the site — fov-independent, with hysteresis so it
            // doesn't flicker at the threshold; siteFar eases the crossfade.
            const siteG = poiGroups.find(p => p.site);
            if (siteG) {
                const span = siteViewSpanM(siteG);
                if (span > SITE_LOD.far) siteLodGoal = 1; else if (span < SITE_LOD.near) siteLodGoal = 0;
            } else siteLodGoal = 0;
            siteFar = updatePoiScales.first ? siteFar + (siteLodGoal - siteFar) * fadeEase : siteLodGoal;
            updatePoiScales.first = true;
            const activeShown = poiActiveId != null && poiGroups.some(p => p.disc.userData.id === poiActiveId);
            for (const pg of poiGroups) {
                const { group } = pg;
                const id = pg.disc.userData.id, isActive = id === poiActiveId, isSel = id === poiSelectedId;
                // Visibility: kiosk always; the site marker when far; the details when near;
                // whatever is active/selected stays. Others dim + shrink while one is active.
                let vis = pg.kiosk ? 1 : (pg.site || pg.landmark) ? siteFar : 1 - siteFar;
                if (tourOpening() && !pg.kiosk) vis = 0;   // the opening view shows only "You are here"
                if (attract.on && TOUR_OMIT.includes(id)) vis = 0;
                if (params.mountainName && pg.site) vis = 0;   // the name is written into the hill instead
                if (isActive || isSel) vis = 1;
                const dimmed = activeShown && !isActive;
                const opGoal = vis * (dimmed ? POI_DIM_OPACITY : 1);
                pg.fade = pg.fade == null ? opGoal : pg.fade + (opGoal - pg.fade) * fadeEase;
                for (const [m, o] of pg.mats) m.opacity = o * pg.fade * (pg.dc == null ? 1 : pg.dc);
                pg.faded = pg.fade < 0.03;
                const goal = isActive ? POI_ACTIVE_SCALE : dimmed ? POI_DIM_SCALE : 1;
                pg.grow = pg.grow == null ? goal : pg.grow + (goal - pg.grow) * ease;
                // Grow the circle + label only (not the stalk): keep the circle's bottom where the
                // stalk ends, so the enlarged marker doesn't float away from its spot.
                const d = pg.baseDiam * pg.grow;
                let s = params.poiScale;
                if (params.poiScreenSize) s *= worldPerPxAt(group.getWorldPosition(_poiTmp)) * POI_SCREEN_PX / POI_DIAM;
                s = Math.max(1e-6, s);
                group.scale.setScalar(s);
                // Up close, screen-size markers get small AND low — the orb would sink into the
                // houses. Keep the orb at least POI_MIN_LIFT_M above its ground (above roof level)
                // by stretching the stalk, without enlarging the orb.
                const extra = Math.max(0, POI_MIN_LIFT_M / metersPerUnitH() / s - pg.lift);
                pg.disc.scale.set(d, d, 1);
                pg.disc.position.y = pg.lift + extra - pg.baseDiam / 2 + d / 2;
                const top = pg.stalkTop + extra;
                pg.stalk.scale.y = (top - pg.tipH) / (pg.stalkTop - pg.tipH);
                pg.stalk.position.y = (top + pg.tipH) / 2;
                pg.lbl.scale.set(pg.lblW * pg.grow, pg.lblH * pg.grow, 1);
                pg.lblOffset = d / 2 + pg.lblH * pg.grow * 0.4;
            }
            // Labels sit above their circle along the SCREEN's up direction (not world +Y), so
            // they don't slide behind the circle when looking down from above.
            _poiTmp2.set(0, 1, 0).applyQuaternion(camera.quaternion);
            for (const pg of poiGroups) pg.lbl.position.copy(pg.disc.position).addScaledVector(_poiTmp2, pg.lblOffset);
            // Kiosk marker: a slow pulsing ground ring, so "You are here" catches the eye.
            const pulse = 1 + 0.6 * (0.5 + 0.5 * Math.sin(performance.now() / 420));
            for (const pg of poiGroups) if (pg.kiosk) pg.ring.scale.setScalar(pulse);
            declutterPois();
            updateFarView();
            updateMountainName();
        }
        // Far site view (siteFar → 1): the model's small text labels (shaft ids, depths, …) are
        // unreadable specks from the town, so they hide; the qanat gallery gets a bold glowing
        // x-ray line (fixed ~6 m radius ≈ a few px at that distance) that says "it's here".
        const FAR_LINE = false;   // the thick glowing aqueduct line seen from afar: off (the site label says where it is)
        let farLabelsHidden = false, farLabelsSig = '', farLine = null, farLineSig = '';
        function updateFarView() {
            if (!modelGroup) return;
            modelGroup.children.forEach(o => { if (o.userData && o.userData.scaleBar) o.visible = !attract.on; });   // no scale bar on the title screen
            // From far away (the site label is on) neither the shafts nor their labels show.
            const hide = siteFar > 0.15;
            const sig = modelGroup.children.length + ':' + (modelGroup.children[0] ? modelGroup.children[0].uuid : '');
            if (hide !== farLabelsHidden || sig !== farLabelsSig) {
                farLabelsHidden = hide; farLabelsSig = sig;
                modelGroup.traverse(o => {
                    if (o.__textLabel && !(o.userData && o.userData.kind === 'poi')) o.material.visible = !hide;
                });
                // shaft collars / stalks and their outlines (modelGroup children; the shafts proper are in subsurfaceGroup)
                modelGroup.children.forEach(o => {
                    const isShaftPart = (o.userData && o.userData.depthM !== undefined) || (o.type === 'LineSegments' && Object.keys(o.userData || {}).every(k => k === '_farPrev'));
                    if (!isShaftPart) return;
                    if (hide) { if (o.userData._farPrev === undefined) o.userData._farPrev = o.visible; o.visible = false; }
                    else if (o.userData._farPrev !== undefined) { o.visible = o.userData._farPrev; delete o.userData._farPrev; }
                });
            }
            const pts = lastBasePts;
            const lsig = pts.length ? pts.length + ':' + pts[0].x.toFixed(2) + ':' + pts[0].y.toFixed(2) : '';
            if (lsig !== farLineSig || (farLine && farLine.parent !== modelGroup)) {
                farLineSig = lsig;
                if (farLine) { farLine.parent && farLine.parent.remove(farLine); farLine.geometry.dispose(); farLine = null; }
                if (pts.length >= 2) {
                    const sorted = pts.slice().sort((a, b) => a.x - b.x).map(p => new THREE.Vector3(p.x, p.y, p.z));
                    const curve = new THREE.CatmullRomCurve3(sorted), r = 3 / metersPerUnitH();
                    farLine = new THREE.Mesh(new THREE.TubeGeometry(curve, sorted.length * 2, r, 8, false),
                        new THREE.MeshBasicMaterial({ color: 0x6fdcf5, transparent: true, opacity: 0, depthTest: false, depthWrite: false }));
                    farLine.renderOrder = 28; farLine.raycast = () => {};
                    farLine.userData.far = { curve, segs: sorted.length * 2, r, centre: sorted[Math.floor(sorted.length / 2)].clone() };
                    modelGroup.add(farLine);
                }
            }
            if (farLine) {
                farLine.material.opacity = FAR_LINE ? 0.9 * Math.max(0, (siteFar - 0.15) / 0.85) : 0;
                farLine.visible = farLine.material.opacity > 0.01;
                // Constant ~3.5 px thickness on screen (between 0.5 m and 6 m real): a fixed world
                // radius turned the line into a fat bar when the camera started low and close.
                const F = farLine.userData.far;
                if (farLine.visible && F && camera) {
                    const mpu = metersPerUnitH();
                    const want = Math.min(6 / mpu, Math.max(0.5 / mpu, worldPerPxAt(F.centre) * 3.5));
                    if (Math.abs(want - F.r) / F.r > 0.2) {
                        F.r = want;
                        farLine.geometry.dispose();
                        farLine.geometry = new THREE.TubeGeometry(F.curve, F.segs, want, 8, false);
                    }
                }
            }
        }

        // --- The site's name as a UI label --------------------------------------------------
        // "Raschpëtzer" on a dark pill (a DOM element projected onto the site, always upright and
        // readable) replaces the floating far-away marker. It sits over the plateau, thins out as the
        // camera closes in (the detailed markers take over) and hides behind the camera.
        let siteLbl = null;
        function updateMountainName() {
            const sitePg = poiGroups.find(p => p.site);
            if (!siteLbl) {
                siteLbl = document.createElement('div'); siteLbl.id = 'site-label';
                siteLbl.innerHTML = '<span class="sl-dot"></span>Raschpëtzer';
                (document.getElementById('canvas-container') || document.body).appendChild(siteLbl);
            }
            if (!params.mountainName || !sitePg || !camera || !renderer) { siteLbl.style.opacity = 0; return; }
            const p = sitePg.group.getWorldPosition(_poiTmp).clone();
            const v = p.project(camera);
            const R = renderer.domElement.getBoundingClientRect();
            // Explore view: fades out exactly as the detailed markers fade in (site level of detail). The title
            // tour keeps the name on the site at every stop (it used to vanish after the town flight, once the
            // camera came close enough for the detailed markers).
            const onScreen = !(v.z > 1 || Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1);
            const op = !onScreen ? 0 : attract.on ? 1 : siteFar;
            let sx = (v.x + 1) / 2 * R.width, sy = (1 - v.y) / 2 * R.height;
            if (attract.on) {   // the tour: keep the whole pill on screen near the frame's edge
                const lw = siteLbl.offsetWidth || 150, lh = siteLbl.offsetHeight || 34;
                sx = Math.min(R.width - lw / 2 - 8, Math.max(lw / 2 + 8, sx)); sy = Math.max(lh * 1.2 + 8, sy);
            }
            // never print the label over the big title block, the caption card or the photo
            let covered = false;
            if (attract.on) {
                const lw = siteLbl.offsetWidth || 150, lh = siteLbl.offsetHeight || 34, l = R.left + sx - lw / 2, t = R.top + sy - lh * 1.2;
                covered = ['#attract .at-title', '#attract .at-caption:not(.hidden)', '#at-photo:not(.hidden)'].some(q => {
                    const e = document.querySelector(q); if (!e) return false;
                    const b = e.getBoundingClientRect(); return b.width && l < b.right && l + lw > b.left && t < b.bottom && t + lh > b.top; });
            }
            const goal = covered ? 0 : op * (attract.on && attract.loading ? 0 : 1);
            siteLbl._op = attract.on && siteLbl._op != null ? siteLbl._op + (goal - siteLbl._op) * 0.15 : goal;   // ease (no pop as it slides under a card)
            siteLbl.style.opacity = siteLbl._op < 0.01 ? 0 : siteLbl._op;
            siteLbl.style.transform = `translate(${sx}px, ${sy}px) translate(-50%, -120%)`;
        }

        // --- The way to the site: from the town along Rue Jean Mercatoris --------------------------
        // data/render/tour.json `walkway` (a real foot route, OpenStreetMap, sampled from the town to the
        // visitor gallery). Drawn on the ground as the title tour glides toward the plateau: it
        // grows along the route between the camera's departure from `fromKey` and its arrival at
        // `toKey`. Rebuilt with a screen-constant width (like the far-view line).
        // Two routes, two colours: the town route (amber, grows during the flight and stays for the
        // overview) and the car park route (green, drawn in the overview).
        const WALK_ROUTES = [
            { id: 'town', key: 'walkway', param: 'showWalkTown', color: 0xffb938, mesh: null, sig: '', pts: null, w: 0 },
            { id: 'parking', key: 'walkwayParking', param: 'showWalkParking', color: 0x4fe3a8, mesh: null, sig: '', pts: null, w: 0 },
        ];
        function walkData(R) { const d = SSOT.tour && SSOT.tour[R.key]; return d && d.points && d.points.length > 1 ? d : null; }
        // Ribbon along the route with ROUND ends: a half-disc fan at each end. Index layout: [start cap]
        // [ribbon segments][end cap], so the draw range (start cap + a growing part of the ribbon, + the
        // end cap once it is complete) grows the line from its start with a rounded tip.
        function buildWalkGeometry(R, wM) {
            const u = 1 / metersPerUnitH(), half = wM * u / 2, out = [], ribbon = [], capS = [], capE = [], N = 10;
            R.pts.forEach((p, i) => {
                const a = R.pts[Math.max(0, i - 1)], b = R.pts[Math.min(R.pts.length - 1, i + 1)];
                const tx = b.x - a.x, tz = b.z - a.z, l = Math.hypot(tx, tz) || 1, nx = -tz / l, nz = tx / l;
                for (const sd of [-1, 1]) { const x = p.x + nx * half * sd, z = p.z + nz * half * sd; out.push(x, getTerrainHeight(x, z) + 3 * u, z); }
                if (i) { const k = 2 * (i - 1); ribbon.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
            });
            const cap = (idx, p, a, b, sign) => {   // fan around p, facing away from the segment a -> b
                const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, fx = sign * dx / l, fz = sign * dz / l, nx = -fz, nz = fx;
                const c = out.length / 3;
                out.push(p.x, getTerrainHeight(p.x, p.z) + 3 * u, p.z);
                for (let k = 0; k <= N; k++) {
                    const t = -Math.PI / 2 + Math.PI * k / N;
                    const px = p.x + (fx * Math.cos(t) + nx * Math.sin(t)) * half, pz = p.z + (fz * Math.cos(t) + nz * Math.sin(t)) * half;
                    out.push(px, getTerrainHeight(px, pz) + 3 * u, pz);
                }
                for (let k = 0; k < N; k++) idx.push(c, c + 1 + k, c + 2 + k);
            };
            const P = R.pts, n = P.length;
            cap(capS, P[0], P[1], P[0], 1);          // faces backwards (away from the route)
            cap(capE, P[n - 1], P[n - 2], P[n - 1], 1);
            const g = new THREE.BufferGeometry();
            g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
            g.setIndex([...capS, ...ribbon, ...capE]);
            R.capIdx = capS.length; R.endIdx = capE.length;
            return g;
        }
        // How far route R is drawn (0..1) at this moment of the tour.
        function walkProgress(R, shot, t) {
            if (shot.userTour) return userTourRouteProgress(shot, R.param, t);
            if (shot.overview) return Math.min(1, Math.max(0, (t - (R.id === 'town' ? 0.3 : 1.8)) / 3.5));
            if (R.id !== 'town' || !shot.keyTimes) return 0;
            const W = walkData(R), kt = shot.keyTimes;
            const t0 = kt[W.fromKey] ? kt[W.fromKey].leave : 0, t1 = kt[W.toKey] ? kt[W.toKey].arrive : shot.dur;
            const k = Math.min(1, Math.max(0, (t - t0) / Math.max(1, t1 - t0)));
            return k * k * (3 - 2 * k);
        }
        // Route facts for the overview labels: length, time on foot (5 km/h), net climb from the terrain.
        function walkStats(R) {
            if (R.stats || !R.pts) return R.stats;
            let m = 0; const k = 1 / (1 / metersPerUnitH());
            for (let i = 1; i < R.pts.length; i++) m += Math.hypot(R.pts[i].x - R.pts[i - 1].x, R.pts[i].z - R.pts[i - 1].z) * metersPerUnitH();
            const a = R.pts[0], b = R.pts[R.pts.length - 1];
            const dz = (getTerrainHeight(b.x, b.z) - getTerrainHeight(a.x, a.z)) / metersToYDepth(1);
            return (R.stats = { km: m / 1000, min: Math.max(1, Math.round(m / 83.3)), climb: Math.round(dz) });
        }
        const rlSvg = d => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
        const RL_ICON = {   // route facts, next to the numbers: distance, walking time
            km: rlSvg('<circle cx="6" cy="19" r="2"/><circle cx="18" cy="5" r="2"/><path d="M8 19h8.5a3.5 3.5 0 0 0 0-7h-9a3.5 3.5 0 0 1 0-7H16"/>'),
            walk: rlSvg('<circle cx="13" cy="4" r="2"/><path d="M9 21l3-7 3 3v4"/><path d="M12 14l1-6-4 2-1 3"/><path d="M13 8l2 3h3"/>') };   // height: its ↑ / ↓ arrow
        function updateRouteLabels(shot, t) {
            for (const R of WALK_ROUTES) {
                if (!R.lbl) {
                    R.lbl = document.createElement('div'); R.lbl.className = 'route-lbl'; R.lbl.dataset.r = R.id;
                    R.lbl.style.setProperty('--rc', '#' + R.color.toString(16).padStart(6, '0'));
                    (document.getElementById('canvas-container') || document.body).appendChild(R.lbl);
                }
                const facts = shot && (shot.overview || (shot.userTour && userTourSpotAt(shot, t).qr));   // the route facts: the overview / a stop with directions
                const W = walkData(R), on = facts && W && R.pts && R.mesh && R.mesh.visible && camera;
                const op = on ? Math.min(1, Math.max(0, (walkProgress(R, shot, t) - 0.85) / 0.15)) : 0;
                if (!on || op <= 0) { R.lbl.style.opacity = 0; if (R.pin) R.pin.style.opacity = 0; continue; }
                const st = walkStats(R);
                if (R.lblKey !== st.km + ':' + st.climb) {
                    R.lblKey = st.km + ':' + st.climb;
                    R.lbl.innerHTML = `<b>${W.label || ''}</b><div class="rl-row"><div><small>km</small><em>${RL_ICON.km}${st.km.toFixed(1)}</em></div><div><small>min on foot</small><em>${RL_ICON.walk}${st.min}</em></div><div><small>m height</small><em>${st.climb >= 0 ? '↑' : '↓'} ${Math.abs(st.climb)}</em></div></div>`;
                }
                R.lbl.style.opacity = op;
                if (R.id === 'parking') {   // the car park end of the green route gets a P pin
                    if (!R.pin) { R.pin = document.createElement('div'); R.pin.className = 'route-pin'; R.pin.textContent = 'P'; R.pin.style.setProperty('--rc', '#' + R.color.toString(16).padStart(6, '0')); (document.getElementById('canvas-container') || document.body).appendChild(R.pin); }
                    const q = R.pts[0], v = new THREE.Vector3(q.x, getTerrainHeight(q.x, q.z), q.z).project(camera), r = renderer.domElement.getBoundingClientRect();
                    R.pin.style.opacity = v.z > 1 ? 0 : op;
                    R.pin.style.transform = `translate(${(v.x + 1) / 2 * r.width}px, ${(1 - v.y) / 2 * r.height}px)`;
                }
            }
        }
        function updateWalkway() {
            const shot = attract.on && attract.shots ? attract.shots[attract.idx] : null;
            const t = shot ? ((attract.manual ? attract.pausedAt : performance.now()) - attract.shotStart) / 1000 : 0;
            for (const R of WALK_ROUTES) {
                const W = walkData(R);
                if (!W || !geodata.ready || !renderer) { if (R.mesh) R.mesh.visible = false; continue; }
                // Outside the title screen the panel's "Visitor routes" options show the whole route.
                const e = shot ? walkProgress(R, shot, t) : (params[R.param] ? 1 : 0);
                const sig = [params.width, params.depth, params.flipWE, params.vExag, geodata.ready, W.points.length].join(':');
                if (!R.mesh || sig !== R.sig) {
                    R.sig = sig;
                    if (R.mesh) { scene.remove(R.mesh); R.mesh.geometry.dispose(); R.mesh.material.dispose(); }
                    // resample every ~6 m so it drapes over the coarse terrain
                    const u = 1 / metersPerUnitH(), raw = W.points.map(p => geoToScene(p[0], p[1])), pts = [];
                    for (let i = 0; i < raw.length - 1; i++) {
                        const a = raw[i], b = raw[i + 1], n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / (6 * u)));
                        for (let k = 0; k < n; k++) pts.push({ x: a.x + (b.x - a.x) * k / n, z: a.z + (b.z - a.z) * k / n });
                    }
                    pts.push(raw[raw.length - 1]);
                    R.pts = pts; R.w = 0;
                    R.mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: R.color, transparent: true, opacity: 0.95,
                        depthTest: false, depthWrite: false, side: THREE.DoubleSide, fog: false }));
                    R.mesh.renderOrder = 27; R.mesh.raycast = () => {}; R.mesh.frustumCulled = false;
                    scene.add(R.mesh);
                }
                R.mesh.visible = e > 0.002;
                if (!R.mesh.visible) continue;
                // screen-constant width: ~7 px, between 3 m and 24 m on the ground
                const m = R.pts[R.pts.length >> 1], mid = new THREE.Vector3(m.x, getTerrainHeight(m.x, m.z), m.z);
                const want = Math.min(24, Math.max(3, worldPerPxAt(mid) * (shot && shot.overview ? 6 : 7) * metersPerUnitH()));
                if (!R.w || Math.abs(want - R.w) / R.w > 0.2) { R.w = want; R.mesh.geometry.dispose(); R.mesh.geometry = buildWalkGeometry(R, want); }
                const seg = Math.max(0, Math.floor(e * (R.pts.length - 1))) * 6;
                R.mesh.geometry.setDrawRange(0, R.capIdx + seg + (e >= 0.999 ? R.endIdx : 0));
            }
            updateRouteLabels(shot, t);
        }
        // Screen-space decluttering (params.poiDeclutter): place markers in priority order —
        // the selected POI first, then data/poi.json order — and hide any whose circle or label
        // would overlap one already placed. Zooming in separates them again, like map labels.
        function declutterPois() {
            const R = renderer.domElement.getBoundingClientRect(), W = R.width, H = R.height;
            const rectOf = (obj, halfWpx, halfHpx) => {
                const v = obj.getWorldPosition(_poiTmp).project(camera);
                if (v.z > 1) return null;   // behind the camera
                const x = (v.x + 1) / 2 * W, y = (1 - v.y) / 2 * H;
                return [x - halfWpx, y - halfHpx, x + halfWpx, y + halfHpx];
            };
            const hit = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
            // Kiosk ("You are here") first, then the selection, then data order.
            const rank = pg => (pg.disc.userData.id === poiActiveId ? 4 : 0) + (pg.kiosk ? 2 : 0) + (pg.disc.userData.id === poiSelectedId ? 1 : 0);
            const order = poiGroups.slice().sort((a, b) => rank(b) - rank(a));
            const placed = [];
            for (const pg of order) {
                let show = true;
                if (params.poiDeclutter && !pg.faded && pg.fade > 0.35) {   // near-invisible markers don't block others
                    pg.group.updateMatrixWorld(true);
                    const wpp = worldPerPxAt(pg.disc.getWorldPosition(_poiTmp2));
                    const dr = pg.disc.getWorldScale(_poiTmp2).x / 2 / wpp;
                    const ls = pg.lbl.getWorldScale(_poiTmp2);
                    // Label canvases carry side padding: count ~85% of the width as text.
                    const rects = [rectOf(pg.disc, dr, dr), rectOf(pg.lbl, ls.x / 2 / wpp * 0.85, ls.y / 2 / wpp * 0.6)]
                        .filter(Boolean);
                    const sel = pg.disc.userData.id === poiSelectedId || pg.disc.userData.id === poiActiveId || pg.kiosk;
                    // A hidden marker needs a 14 px clearance to come back (hysteresis): no flicker at the edge of an overlap.
                    const m = pg.hiddenByDeclutter ? 14 : 0;
                    if (!sel && rects.some(r => placed.some(q => hit([r[0] - m, r[1] - m, r[2] + m, r[3] + m], q)))) show = false;
                    else placed.push(...rects);
                }
                if (pg.faded) show = false;
                pg.hiddenByDeclutter = !show && !pg.faded;
                // Cross-fade (≈0.25 s) rather than popping in and out.
                const dcGoal = show ? 1 : 0;
                pg.dc = pg.dc == null ? dcGoal : (Math.abs(pg.dc - dcGoal) < 0.02 ? dcGoal : pg.dc + (dcGoal - pg.dc) * 0.14);
                for (const [mm, o] of pg.mats) mm.opacity = o * pg.fade * pg.dc;
                const vis = pg.dc > 0.01 && !pg.faded;
                pg.group.visible = vis;
                if (pg.conn) pg.conn.visible = vis;
            }
        }

        function addPaths(halfW, halfD) {
            const P = window.RASCH_PATHS;
            if (!params.showPaths || !P || !geodata.ready) return;
            // Draped as tubes (not hairline THREE.Line, which ignores linewidth in WebGL) so
            // the paths read clearly; a bright tan over any base layer. Normal depth-testing
            // (the 0.15 lift above the terrain surface is enough to avoid z-fighting) so a
            // path correctly disappears behind a ridge/hill instead of bleeding through it.
            const mat = new THREE.MeshBasicMaterial({ color: 0xc07a2e, transparent: true, opacity: 0.92 });
            const inWin = sc => Math.abs(sc.x) <= halfW && Math.abs(sc.z) <= halfD;
            (P.paths || []).forEach(way => {
                let seg = [];
                const flush = () => {
                    if (seg.length >= 2) {
                        const cv = new THREE.CatmullRomCurve3(seg);
                        const g = new THREE.TubeGeometry(cv, Math.max(4, seg.length * 3), 0.065, 5, false);
                        const m = new THREE.Mesh(g, mat); m.renderOrder = 4; modelGroup.add(m);
                    }
                    seg = [];
                };
                for (const [lon, lat] of way) {
                    const sc = geoToScene(lat, lon);
                    if (inWin(sc)) {
                        seg.push(new THREE.Vector3(sc.x, getTerrainHeight(sc.x, sc.z) + 0.15, sc.z));
                    } else { flush(); }
                }
                flush();
            });
        }

        // Draped thematic overlays (transparent geoportail rasters conformed to the terrain
        // surface via per-vertex lon/lat UVs). Aquifer under the elevation line-work.
        const OVERLAY_ORDER = ['aquifer', 'break', 'contours', 'spot'];
        const OVERLAY_OPACITY = { aquifer: 0.38, break: 0.85, contours: 0.9, spot: 0.95 };
        function addOverlays(halfW, halfD) {
            if (!geodata.ready) return;
            const bboxLon = GEO_BBOX.east - GEO_BBOX.west, bboxLat = GEO_BBOX.north - GEO_BBOX.south;
            let lift = 0.05, order = 2;
            for (const key of OVERLAY_ORDER) {
                if (!params.overlay[key]) continue;
                const ot = overlayTextures[key];
                if (!ot || !ot.ready) continue;
                const g = new THREE.PlaneGeometry(params.width, params.depth, 240, 108);
                g.rotateX(-Math.PI / 2);
                const pos = g.attributes.position, uv = g.attributes.uv;
                for (let i = 0; i < pos.count; i++) {
                    const x = pos.getX(i), z = pos.getZ(i);
                    pos.setY(i, getTerrainHeight(x, z) + lift);
                    const lon = sceneXToLon(x);
                    const vloc = (z + halfD) / params.depth;
                    const lat = geoView.north - vloc * (geoView.north - geoView.south);
                    uv.setXY(i, (lon - GEO_BBOX.west) / bboxLon, (lat - GEO_BBOX.south) / bboxLat);
                }
                const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({
                    map: ot.tex, transparent: true, opacity: OVERLAY_OPACITY[key] || 0.9,
                    depthWrite: false, side: THREE.DoubleSide,
                    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
                m.renderOrder = order; modelGroup.add(m);
                lift += 0.03; order += 1;
            }
        }
        export { poiSelectedId, poiTourExpands, setPoiHighlight, POI_DIAM, POI_LIFT, POI_SCREEN_PX, poiGroups,
            addPois, SITE_LOD, siteFar, metersPerUnitH, flyToPoi, updatePoiScales, updateWalkway, addPaths,
            addOverlays };
