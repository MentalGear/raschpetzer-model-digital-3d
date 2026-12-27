// diorama-build.js: data-driven geometry for the diorama (round 4 architecture).
// Everything here is built at load time from data/diorama.json (STRATA, compression, terrain, heap, gallery,
// platforms) and data/shafts.json (depth, diameter, surface elevation, neighbours). Blender only supplies the
// hand-made kit (figures, windlass, baskets, tools, trees, rocks): see ARCHITECTURE.md.
// All geometry is authored in Blender's Z-up frame (x east, y into the block, z up) inside a group rotated to Y-up.
import * as THREE from 'three';
import { RoundedBoxGeometry } from './vendor/jsm/geometries/RoundedBoxGeometry.js';

// ---------------- shared value noise (identical to vn() in build_diorama.py) ----------------
const fr = (v) => v - Math.floor(v);
function h13(x, y, z) { x = fr(x * 0.3183099 + 0.1) * 17.0; y = fr(y * 0.3183099 + 0.1) * 17.0; z = fr(z * 0.3183099 + 0.1) * 17.0; return fr(x * y * z * (x + y + z)); }
export function vn(x, y, z) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  let fx = x - ix, fy = y - iy, fz = z - iz; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
  const L = (a, b, t) => a + (b - a) * t, c = (i, j, k) => h13(ix + i, iy + j, iz + k);
  return L(L(L(c(0, 0, 0), c(1, 0, 0), fx), L(c(0, 1, 0), c(1, 1, 0), fx), fy), L(L(c(0, 0, 1), c(1, 0, 1), fx), L(c(0, 1, 1), c(1, 1, 1), fx), fy), fz);
}
export const sn = (x, y, z) => 2 * vn(x, y, z) - 1;
const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function rnd(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// ---------------- context: one shaft, from data ----------------
export function makeContext(cfg, shaftsJson, shaftId, platformsMode = 'auto', channelMode = null) {
  const shafts = shaftsJson.shafts;
  const S = shafts.find((s) => s.id === shaftId) || shafts.find((s) => s.id === cfg.defaultShaft);
  const ref = shafts.find((s) => s.id === cfg.refShaft);
  const refDepth = ref.depthM;
  let depth = S.depthM, depthEstimated = false;
  if (!depth) { depth = Math.round((S.surfaceElevM - cfg.galleryFloorElevFallbackM) * 10) / 10; depthEstimated = true; }
  const shift = ref.surfaceElevM - S.surfaceElevM;            // ref depth d -> this shaft depth d - shift
  const dia = Array.isArray(S.diameterM) ? Math.max(...S.diameterM) : (S.diameterM || cfg.shaft.defaultDiameterM);
  const pinfo = cfg.platforms.byShaft[S.id] || cfg.platforms.defaultEntry;
  const C = cfg.compression, C_TOP = C.trueTopM, K = C.k;
  // r3 (science): landings are never in the compressed middle. The bottom true-scale zone is therefore made deep enough to hold
  // the lowest rock ring, its ledge (where a landing would rest) and the landing card, rounded up to C.bottomZone.roundToM.
  // The ring series itself (every ringSpacingM from 3 m, an assumption) is left alone. See docs/PLATFORMS.md.
  const RH = cfg.shaft.ringHalfHeightM ?? 0.17, ringsHere = pinfo.documented ? ringList(cfg, depth) : [];
  let trueBot = C.trueBottomM;
  if (C.bottomZone?.holdsLowestRing && ringsHere.length) {
    const need = depth - (ringsHere.at(-1) - RH - C.bottomZone.clearAboveLedgeM), r = C.bottomZone.roundToM || 0.5;
    trueBot = Math.max(trueBot, Math.ceil(need / r - 1e-9) * r); }
  const C_BOT = depth - trueBot;
  const zd = (d) => d <= C_TOP ? -d : d <= C_BOT ? -C_TOP - (d - C_TOP) / K : -C_TOP - (C_BOT - C_TOP) / K - (d - C_BOT);
  // r5: the sandstone base is stored as an ELEVATION per shaft (li2BaseMasl); everything else is shifted through elevation
  const li2 = cfg.li2BaseMasl && cfg.li2BaseMasl.masl[S.id] !== undefined && S.surfaceElevM ? S.surfaceElevM - cfg.li2BaseMasl.masl[S.id] : null;
  const li2Ref = cfg.li2BaseMasl ? ref.surfaceElevM - cfg.li2BaseMasl.masl[cfg.refShaft] : null;
  const coverM = cfg.coverAtShaftM ? (cfg.coverAtShaftM.byShaft[S.id] ?? cfg.coverAtShaftM.plateauDefaultM) : 1.5;
  const strata = cfg.STRATA.map((L) => {
    if (L.relativeTo === 'surface') return L.baseFrom === 'coverAtShaftM' && cfg.coverAtShaftM ? { ...L, baseM: cfg.coverAtShaftM.byShaft[S.id] ?? cfg.coverAtShaftM.plateauDefaultM } : { ...L };
    const o = { ...L, topM: Math.max(coverM, L.topM - shift), baseM: L.baseM - shift,
      limestoneBedsM: (L.limestoneBedsM || []).map((d) => d - shift), marlBedsM: (L.marlBedsM || []).map((d) => d - shift),
      labelDepthM: L.labelDepthM !== undefined ? L.labelDepthM - shift : undefined };
    if (L.marlBedsFrom === 'marlBedsMasl' && cfg.marlBedsMasl && S.surfaceElevM) o.marlBedsM = cfg.marlBedsMasl.beds.map(([t, b]) => +(S.surfaceElevM - (t + b) / 2).toFixed(2));
    if (L.baseFrom === 'li2BaseMasl') o.baseM = li2 ?? (li2Ref !== null ? li2Ref - shift : o.baseM);
    if (L.topFrom === 'li2BaseMasl') o.topM = Math.max(coverM, li2 ?? (li2Ref !== null ? li2Ref - shift : o.topM));
    return o;
  });
  const B = cfg.block, T = cfg.terrain, Hc = cfg.heap;
  const scarp = T.scarp[S.id] || null;
  function surfRaw(x, y) {
    let h = T.slopeX * x + T.slopeY * y;
    if (scarp) { const t = clamp((x - scarp.x0) / (scarp.x1 - scarp.x0), 0, 1); h -= scarp.h * t * t * (3 - 2 * t); }
    for (const [a, f, o] of T.noise) h += a * sn(x * f, y * f, o);
    const k = clamp((Math.hypot(x, y) - T.mouthFlatR[0]) / (T.mouthFlatR[1] - T.mouthFlatR[0]), 0, 1);
    return h * k;
  }
  const REPOSE = Math.tan(Hc.reposeDeg * Math.PI / 180);
  function heapRaw(r, phi) {
    const t = (r - Hc.r0) / (Hc.r1 - Hc.r0); if (t <= 0 || t >= 1) return 0;
    const prof = Math.pow(Math.sin(Math.PI * t), 1.3) * (1 - 0.35 * t);
    const dd = Math.abs(phi - Hc.gapPhi[0] * Math.PI) / (Hc.gapPhi[1] * Math.PI);
    const gap = Math.min(1, Math.max(0, Math.min(1, (dd - 0.55) * 2)));
    const x = r * Math.cos(phi), y = r * Math.sin(phi);
    let n = sn(x * 0.7, y * 0.7, 1.7) * 0.25 + sn(x * 2.5, y * 2.5, 3.1) * 0.08;
    n += 0.05 * sn(x * 7, y * 7, 5.3) + 0.04 * Math.max(0, vn(x * 4, y * 4, 0.5) - 0.5);
    const h = Math.max(0, Hc.height * prof * (0.85 + n) * gap);
    return Math.min(h, REPOSE * Math.min(r - Hc.r0, Hc.r1 - r));
  }
  function heapH(r, phi) {
    let h = heapRaw(r, phi); const x = r * Math.cos(phi), y = r * Math.sin(phi);
    const [cx, cy, hx, hy, fo] = Hc.platform;
    const dpl = Math.hypot(Math.max(0, Math.abs(x - cx) - hx), Math.max(0, Math.abs(y - cy) - hy));
    h = Math.min(h * sstep(0, fo, dpl), REPOSE * dpl);
    for (const [px, py, pr] of Hc.pads) {
      const hp = heapRaw(Math.hypot(px, py), Math.atan2(py, px)) * 0.92;
      h = hp + (h - hp) * sstep(pr, pr + 0.45, Math.hypot(x - px, y - py));
    }
    return h;
  }
  const surf = surfRaw;
  const H0 = surf(0, 0);
  const groundZ = (x, y) => surf(x, y) + (y > 0 ? heapH(Math.hypot(x, y), Math.atan2(y, x)) : 0);
  const Z_FLOOR = zd(depth), waterDepth = depth - cfg.water.seepageLevelAboveFloorM;   // construction-time seepage level (not the operating drainedLevel)
  const ctx = { cfg, S, shafts, shaftId: S.id, depth, depthEstimated, shift, dia, R: dia / 2, pinfo, platformsMode,
    C_TOP, C_BOT, K, zd, strata, surf, H0, heapH, groundZ, Z_FLOOR, Z_IF: zd(waterDepth), waterDepth,
    Z_BOT: zd(depth + B.belowFloorM), X0: B.x0, X1: B.x1, Y0: B.y0, Y1: B.y1, G: cfg.gallery };
  ctx.showPlatforms = platformsMode === 'off' ? false : platformsMode === 'on' ? pinfo.platforms !== 'none' : pinfo.platforms === 'possible';
  ctx.platformTag = platformsMode === 'on' && pinfo.platforms !== 'possible' ? 'illustrative' : 'possible';
  ctx.rings = ringsHere; ctx.ringHalfM = RH; ctx.trueBottomM = trueBot;
  const lay = strata.find((L) => L.pattern === 'layered');
  ctx.breakouts = (cfg.shaft.breakouts[S.id] || []).map((b) => ({ ...b, depthM: b.onMarlBed !== undefined ? lay.marlBedsM[b.onMarlBed] : b.elevM !== undefined ? S.surfaceElevM - b.elevM : b.depthM }));
  ctx.li2BaseDepth = strata.find((L) => L.pattern === 'sandstone').baseM;
  // r5: story per shaft (diorama.json story.byShaft, else story.default) + neighbours computed from shafts.json
  const st = cfg.story, by = st.byShaft[S.id] || {};
  ctx.story = { ...st.default, ...by };
  const line = shafts.filter((s) => ['main', 'mother', 'not-excavated'].includes(s.role) && s.modelPos).sort((a, b) => a.modelPos.x - b.modelPos.x);
  const i = line.findIndex((s) => s.id === S.id);
  const dist = (a, b) => {
    if (a.geo?.luref && b.geo?.luref) return Math.hypot(a.geo.luref[0] - b.geo.luref[0], a.geo.luref[1] - b.geo.luref[1]);
    if (a.geo && b.geo) { const R = 6371000, r = Math.PI / 180, dl = (b.geo.lat - a.geo.lat) * r, dn = (b.geo.lon - a.geo.lon) * r * Math.cos(a.geo.lat * r); return R * Math.hypot(dl, dn); }
    return null; };
  const nb = (s) => s ? { id: s.id, distM: dist(S, s) !== null ? Math.round(dist(S, s)) : null, excavated: s.role !== 'not-excavated' } : null;
  ctx.neighbours = { west: i > 0 ? nb(line[i - 1]) : null, east: i >= 0 && i < line.length - 1 ? nb(line[i + 1]) : null };
  if (ctx.story.outgoing === 'east' && !ctx.neighbours.east) ctx.story.outgoing = null;
  ctx.hasBreakthrough = !!(ctx.story.breakthrough && ctx.story.incoming);
  ctx.narrowingsDocumented = !!pinfo.documented;
  const L = cfg.channel?.laid, xw = B.x0 + (cfg.gallery.westEndInsetM ?? 0.3);
  // the hypothetical laid stretch is a setting (?channel= / UI): faint (default, drawn as a pencil reconstruction), on, off
  const D = L?.display || { default: 'on', modes: ['on', 'off'] };
  ctx.channelMode = D.modes.includes(channelMode) ? channelMode : D.default;
  const chHere = !!L && (ctx.hasBreakthrough || !L.onlyWithBreakthrough);
  ctx.CH = chHere && ctx.channelMode !== 'off' ? { ...L, x0: xw - 0.12, hi: L.innerWidthM / 2, outer: L.innerWidthM / 2 + L.wallThickM[1],
    inH: cfg.channel.channelHeightCm / 100, faint: ctx.channelMode === 'faint' ? D.faint : null } : null;   // hypothetical stretch of laid channel (diorama.json channel.laid)
  ctx.FLOOR = cfg.floor ? floorSetup(cfg.floor, ctx.hasBreakthrough, ctx.CH) : null;
  // the P4 team's lamp stands on the floor beside the channel front (or where it would be): never in the runnel
  if (chHere) ctx.channelLamp = [L.x1 + 0.3, 0.5, ctx.Z_FLOOR + floorH(ctx, L.x1 + 0.3, 0.5) - 0.02];
  return ctx;
}
function ringList(cfg, depth) { const out = []; for (let d = cfg.shaft.firstRingM ?? 3; d < depth - 1.5; d += cfg.shaft.ringSpacingM) out.push(d); return out; }

// ---------------- materials (names match the kit glb so the merge/paint pipeline treats them alike) ----------------
const MATS = {};
const LIN = { ground_flock: [0.117, 0.188, 0.025, 0.95], section_paint: [0.521, 0.716, 0.888, 0.85], rock_hewn: [0.434, 0.301, 0.133, 0.9],
  spoil_sandstone: [0.552, 0.361, 0.144, 0.95], wood_weathered: [0.195, 0.114, 0.06, 0.8], rope_hemp: [0.462, 0.323, 0.138, 0.85],
  base_walnut: [0.102, 0.042, 0.016, 0.35], enamel_black: [0.008, 0.007, 0.006, 0.5], brass: [0.584, 0.352, 0.068, 0.32], backstop: [0.0, 0.0, 0.0, 1.0],
  floor_marl: [1.0, 1.0, 1.0, 0.85], sandstone_chunk: [0.48, 0.30, 0.12, 0.9], channel_stone: [1.0, 1.0, 1.0, 0.85], channel_ballast: [0.42, 0.30, 0.14, 0.95],
  channel_stone_faint: [1.0, 1.0, 1.0, 0.9], channel_ballast_faint: [0.42, 0.30, 0.14, 0.95] };
export function mat(name) {
  if (!MATS[name]) { const [r, g, b, ro] = LIN[name]; MATS[name] = new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(r, g, b), roughness: ro }); MATS[name].name = name; }
  return MATS[name];
}
function meshFrom(pos, idx, name, extra) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  g.computeVertexNormals(); const m = new THREE.Mesh(g, mat(name)); m.name = extra || name; return m;
}

// ---------------- terrain (top), heap, block faces ----------------
function shaftR(ctx, z, a) {
  // hand-dug shaft wall: radius at drawn height z and angle a (a = 0: +x, pi/2: +y into the block). Noise is in
  // DRAWN coordinates (critic r3): 1.5-3 m +-11 cm, 0.3-0.6 m +-4 cm, ~0.1 m +-1.5 cm; quieter at the mouth.
  const ca = Math.cos(a), sa = Math.sin(a);
  const mouth = 0.35 + 0.65 * sstep(ctx.H0 - 0.1, ctx.H0 - 0.9, z);
  const mid = sstep(ctx.zd(ctx.C_TOP) - 0.2, ctx.zd(ctx.C_TOP) - 0.8, z) * sstep(ctx.zd(ctx.C_BOT) + 0.2, ctx.zd(ctx.C_BOT) + 0.8, z);   // compressed zone, away from the ladders
  let r = ctx.R + mouth * ((0.12 + 0.13 * mid) * sn(z * 0.42, ca * 0.8 + 3, sa * 0.8) + 0.045 * sn(z * 2.2, ca * 2 + 7, sa * 2) + 0.016 * sn(z * 10, ca * 5 + 1, sa * 5) + 0.006 * sn(z * 30, ca * 9 + 2, sa * 9));
  ctx.rings.forEach((d, i) => {
    const rnd_ = h13(d, 3.3, 7.7), tilt = (h13(d, 1.1, 2.2) - 0.5) * 2 * Math.tan(5 * Math.PI / 180) * ctx.R;
    const zc = ctx.zd(d) + tilt * Math.cos(a - 6.28 * rnd_);
    const full = i === 0 || i === ctx.rings.length - 1;
    const depthN = full ? ctx.R - ctx.pinfo.diameterM / 2 : 0.012 + 0.016 * h13(d, 9.1, 4.4);   // r5: shallower notches (banding)
    const hw = full ? ctx.ringHalfM : 0.07 + 0.04 * rnd_;
    const t = Math.abs(z - zc) / hw;
    if (t < 1) r -= depthN * 0.5 * (1 + Math.cos(Math.PI * t)) * (full ? 1 : (0.75 + 0.5 * vn(ca * 3 + d, sa * 3, 1.0)));
  });
  for (const b of ctx.breakouts) {
    const zc = ctx.zd(b.depthM), hw = b.heightM / ctx.K / 2 + 0.06, t = Math.abs(z - zc) / hw;
    if (t < 1) r += b.extraM * Math.pow(Math.cos(t * Math.PI / 2), 1.5) * (0.7 + 0.6 * vn(ca * 2, sa * 2, b.depthM));
  }
  return r;
}

export function buildTerrain(ctx) {
  const { X0, X1, Y0, Y1 } = ctx, st = 0.1, nx = Math.round((X1 - X0) / st), ny = Math.round((Y1 - Y0) / st);
  const pos = [], idx = [], RW = 1.0;
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    let x = X0 + i * st, y = Y0 + j * st; const r = Math.hypot(x, y);
    if (r < RW) {   // warp the disc r < 1 into the annulus [shaft mouth radius, 1]: exact hole for the shaft
      const a = r > 1e-6 ? Math.atan2(y, x) : Math.PI / 2, rm = shaftR(ctx, ctx.H0, a) - 0.025;
      const r2 = rm + (r / RW) * (RW - rm); x = r2 * Math.cos(a); y = r2 * Math.sin(a);
    }
    pos.push(x, y, ctx.surf(x, y));
  }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; idx.push(a, b, d, a, d, c);
  }
  return meshFrom(pos, idx, 'ground_flock', 'ground_block');
}

export function buildHeap(ctx) {
  const Hc = ctx.cfg.heap, nr = 90, np = 360, pos = [], idx = [];
  for (let j = 0; j <= np; j++) { const phi = Math.PI * j / np;
    for (let i = 0; i <= nr; i++) {
      const r = Hc.r0 - 0.06 + (Hc.r1 - Hc.r0 + 0.12) * i / nr, x = r * Math.cos(phi), y = r * Math.sin(phi);
      const h = ctx.heapH(r, phi); pos.push(x, y, ctx.surf(x, y) + (h > 0.002 ? h : -0.03));
    } }
  for (let j = 0; j < np; j++) for (let i = 0; i < nr; i++) { const a = j * (nr + 1) + i, b = a + 1, c = a + nr + 1, d = c + 1; idx.push(a, b, d, a, d, c); }
  // section caps of the heap on the cut plane (y = 0)
  const n0 = pos.length / 3;
  for (const sgn of [1, -1]) for (let i = 0; i <= nr; i++) {
    const r = Hc.r0 - 0.06 + (Hc.r1 - Hc.r0 + 0.12) * i / nr, x = sgn * r, phi = sgn > 0 ? 0 : Math.PI;
    pos.push(x, 0, ctx.surf(x, 0) - 0.03, x, 0, ctx.surf(x, 0) + Math.max(0, ctx.heapH(r, phi)));
  }
  for (let s = 0; s < 2; s++) for (let i = 0; i < nr; i++) { const a = n0 + s * 2 * (nr + 1) + 2 * i; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  return meshFrom(pos, idx, 'spoil_sandstone', 'spoil_heap');
}

function vFace(pts, zBot, name, skip) {   // vertical face from a top polyline [[x, y, ztop]...] down to zBot
  const pos = [], idx = [], rows = 24;
  pts.forEach(([x, y, zt]) => { for (let k = 0; k <= rows; k++) pos.push(x, y, zBot + (zt - zBot) * k / rows); });
  for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < rows; k++) {
    const a = i * (rows + 1) + k, b = a + rows + 1;
    if (skip && skip(pts[i], pts[i + 1], zBot + (pts[i][2] - zBot) * (k + 0.5) / rows)) continue;
    idx.push(a, b, b + 1, a, b + 1, a + 1);
  }
  return meshFrom(pos, idx, 'section_paint', name);
}
export function buildFaces(ctx) {
  const { X0, X1, Y1, Z_BOT } = ctx, out = [], st = 0.05;
  const along = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
  out.push(vFace(along(Math.round((Y1 - 0) / st), (t) => [X1, t * Y1, ctx.surf(X1, t * Y1)]), Z_BOT, 'face_east'));
  out.push(vFace(along(Math.round((X1 - X0) / st), (t) => [X1 - t * (X1 - X0), Y1, ctx.surf(X1 - t * (X1 - X0), Y1)]), Z_BOT, 'face_back'));
  out.push(vFace(along(Math.round(Y1 / st), (t) => [X0, Y1 - t * Y1, ctx.surf(X0, Y1 - t * Y1)]), Z_BOT, 'face_west'));   // r5: block corner intact; the tunnel ends 0.3 m inside
  // front (cut) face: its own material with the opening mask (alpha-tested, also for shadows)
  const n = Math.round((X1 - X0) / st), pos = [], uv = [], idx = [];
  const zTop = ctx.faceTop;
  for (let i = 0; i <= n; i++) { const x = X0 + (X1 - X0) * i / n, zt = ctx.surf(x, 0);
    for (const z of [Z_BOT, zt]) { pos.push(x, 0, z); uv.push((x - X0) / (X1 - X0), (z - Z_BOT) / (zTop - Z_BOT)); } }
  for (let i = 0; i < n; i++) { const a = 2 * i; idx.push(a, a + 2, a + 3, a, a + 3, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const front = new THREE.Mesh(g, null); front.name = 'face_front';
  return { sides: out, front };
}

// ---------------- shaft interior (back half, y >= 0) ----------------
export function buildShaft(ctx) {
  const zTop = ctx.H0 + 0.12, zB = ctx.Z_FLOOR + 1.0, seg = 48, pos = [], idx = [], zs = [];
  for (let z = zTop; z > zB; z -= 0.02) zs.push(z); zs.push(zB);
  const zCut = []; for (let i = 0; i <= seg; i++) { const a = Math.PI * i / seg, r = shaftR(ctx, ctx.Z_FLOOR + ctx.G.heightM, a); zCut.push(crownAt(ctx, r * Math.cos(a), r * Math.sin(a)) - 0.04); }
  zs.forEach((z) => { for (let i = 0; i <= seg; i++) { const a = Math.PI * i / seg, zz = Math.max(z, zCut[i]), r = shaftR(ctx, zz, a); pos.push(r * Math.cos(a), r * Math.sin(a), zz); } });
  for (let k = 0; k < zs.length - 1; k++) for (let i = 0; i < seg; i++) { const a = k * (seg + 1) + i, b = a + seg + 1; idx.push(a, a + 1, b + 1, a, b + 1, b); }
  const zs2 = zs.filter((z) => z > ctx.Z_FLOOR + 1.5);
  ctx.shaftOutline = { right: zs2.map((z) => [shaftR(ctx, z, 0), z]), left: zs2.map((z) => [-shaftR(ctx, z, Math.PI), z]) };
  return meshFrom(pos, idx, 'rock_hewn', 'shaft_wall');
}

// ---------------- galleries: east heading (P5 team), foot chamber, incoming P4 tunnel, septum + breakthrough ----------------
function galleryParams(ctx, x, west) {
  const G = ctx.G, s0 = west ? 5.0 : 0.0, foot = Math.exp(-((x / 0.75) ** 2));
  const wf = G.floorWidthM + (west ? G.westWiderM : 0) + 0.11 * sn(x * 0.42, s0, 1.1) + 0.04 * sn(x * 2.2, s0, 1.4) + 0.14 * foot;
  const wc = G.crownWidthM + (west ? G.westWiderM : 0) + 0.1 * sn(x * 0.45, s0, 2.3) + 0.04 * sn(x * 2.0, s0, 2.6) + 0.12 * foot;
  const hh = G.heightM + 0.11 * sn(x * 0.4, s0, 3.7) + 0.04 * sn(x * 2.2, s0, 4.1) + 0.015 * sn(x * 10, s0, 4.6) + 0.2 * foot;
  return { wf, wc, hh, s0 };
}
function mudAt(x, y) { return 0.02 + 0.03 * vn(x * 2.3, y * 2.3, 8.0) + 0.06 * Math.max(0, vn(x * 7, y * 7, 9.0) - 0.5); }   // 3-6 cm trodden mud + chips
function wallD(ctx, x, zrel, side, s0, west) {   // displacement of walls / crown (outward = bigger cavity)
  let d = 0.03 * sn(x * 5.0, zrel * 3, s0 + 7) + 0.015 * sn(x * 10.0, zrel * 9, s0 + 9) + 0.02 * sn(x * 1.2, zrel * 2, s0 + 11);
  const amp = zrel > 0.92 ? 0.06 : 0.022;
  d += amp * (Math.sqrt(Math.abs(Math.sin(Math.PI * (x + 0.6 * zrel * side) / 0.3 + 3.0 * sn(x * 0.9, zrel * 2.5, s0 + 21)))) - 0.5);
  if (west) d += ctx.G.westBlockyM * Math.max(0, sn(Math.floor(x / 0.45) * 1.7, Math.floor(zrel * 3) * 1.3, s0 + 31));
  return d;
}
// half profile (y >= 0): from the floor centre (on the cut plane), out along the floor, up the back wall, over the crown
// back to the crown centre (on the cut plane). Returns [[y, z], ...]
function profile(ctx, x, west) {
  const { wf, wc, hh, s0 } = galleryParams(ctx, x, west), NP = 44, out = [], ex = 6.0;
  for (let j = 0; j <= NP; j++) {
    const th = -Math.PI / 2 + Math.PI * j / NP, cy = Math.cos(th), sz = Math.sin(th);
    const yy = Math.pow(Math.abs(cy), 2 / ex), zz = Math.sign(sz) * Math.pow(Math.abs(sz), 2 / ex);
    const zrel = (zz + 1) / 2, half = (wf + (wc - wf) * zrel) / 2;
    let y = yy * half, z = ctx.Z_FLOOR + zrel * hh;
    if (zz < -0.97) z = ctx.Z_FLOOR + (!ctx.FLOOR ? mudAt(x, y) : j === 0 ? floorH(ctx, x, 0.003) - 0.004 : floorH(ctx, x, y) - 0.035);   // with a floor skin (buildFloor) the rock floor sits just below it; on the cut plane it follows the skin (organic opening edge)
    else { const d = wallD(ctx, x, zrel, 1, s0, west); y += d * Math.min(1, yy * 1.5); z += d * Math.max(0, zz); }
    if (j === NP) y = 0;
    out.push([Math.max(0, y), z]);
  }
  out[0][0] = 0;
  return out;
}
function crownAt(ctx, x, y) {   // gallery crown height at (x, y): where the shaft wall must stop
  const pr = profile(ctx, x, ctx.hasBreakthrough && x < ctx.G.septum[0]);
  for (let j = pr.length - 1; j > pr.length / 2; j--) { const [y0, z0] = pr[j], [y1, z1] = pr[j - 1];
    if (y >= Math.min(y0, y1) && y <= Math.max(y0, y1)) return y1 === y0 ? Math.max(z0, z1) : z0 + (z1 - z0) * (y - y0) / (y1 - y0); }
  return ctx.Z_FLOOR + 1.0;
}
function capX(ctx, cap, y, z, u) {
  const zmid = ctx.Z_FLOOR + ctx.G.heightM / 2;
  return cap.x + cap.sgn * (cap.slant * (z - zmid) + cap.bulge * (1 - u * u) + cap.rag * (0.05 * sn(y * 3, z * 3, cap.seed) + 0.025 * sn(y * 9, z * 9, cap.seed + 1))
    + (cap.fresh ? 0.04 * sn(y * 3.3, z * 3.3, cap.seed + 5) + 0.012 * sn(y * 14, z * 14, cap.seed + 6) : 0));
}
function inHole(ctx, y, z, pad = 0) {
  const H = ctx.G.hole; const dy = (y - H.y) / (H.ry + pad), dz = (z - (ctx.Z_FLOOR + H.z)) / (H.rz + pad);
  return dy * dy + dz * dz < 1 + 0.3 * sn(y * 7, z * 7, 3.3);
}
function buildTube(ctx, x0, x1, west, caps) {
  const pos = [], idx = [], n = Math.max(8, Math.round((x1 - x0) / 0.05)), rings = [];
  const rShaftB = (a) => shaftR(ctx, ctx.Z_FLOOR + ctx.G.heightM, a) + 0.01;
  for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n; rings.push([x, profile(ctx, x, west)]); }
  const NP = rings[0][1].length;
  rings.forEach(([x, pr]) => pr.forEach(([y, z]) => pos.push(x, y, z)));
  for (let i = 0; i < n; i++) for (let j = 0; j < NP - 1; j++) {
    const a = i * NP + j, b = a + NP;
    const cx = (rings[i][0] + rings[i + 1][0]) / 2, cy = (rings[i][1][j][0] + rings[i][1][j + 1][0]) / 2, cz = rings[i][1][j][1];
    if (cz > ctx.Z_FLOOR + 1.2 && Math.hypot(cx, cy) < rShaftB(Math.atan2(cy, cx))) continue;   // the shaft enters through the crown
    idx.push(a, b, b + 1, a, b + 1, a + 1);
  }
  const outline = { crown: rings.map(([x, pr]) => [x, pr[NP - 1][1]]), floor: rings.map(([x, pr]) => [x, pr[0][1]]) };
  // end caps (scaled toward the cut-plane centre), ragged / slanted working faces, hole through the septum
  const capOut = [];
  for (const cap of caps) {
    const pr = cap.sgn > 0 ? rings[n][1] : rings[0][1], zmid = ctx.Z_FLOOR + ctx.G.heightM / 2, us = [1, 0.8, 0.6, 0.4, 0.2, 0.0];
    const base = pos.length / 3;
    us.forEach((u) => pr.forEach(([y, z]) => { const qy = y * u, qz = zmid + (z - zmid) * u; pos.push(capX(ctx, cap, qy, qz, u), qy, qz); }));
    for (let k = 0; k < us.length - 1; k++) for (let j = 0; j < NP - 1; j++) {
      const a = base + k * NP + j, b = a + NP;
      if (cap.hole) { const P = pos, q = (v) => [P[3 * v + 1], P[3 * v + 2]]; const m = [a, a + 1, b, b + 1].map(q);
        const my = m.reduce((s, v) => s + v[0], 0) / 4, mz = m.reduce((s, v) => s + v[1], 0) / 4; if (inHole(ctx, my, mz)) continue; }
      if (cap.sgn > 0) idx.push(a, b, b + 1, a, b + 1, a + 1); else idx.push(a, b + 1, b, a, a + 1, b + 1);
    }
    // cut-plane trace of the cap (y = 0): floor centre -> mid -> crown centre
    const tr = []; for (let k = 20; k >= 0; k--) { const u = k / 20; tr.push([capX(ctx, cap, 0, zmid + (pr[0][1] - zmid) * u, u), zmid + (pr[0][1] - zmid) * u]); }
    for (let k = 1; k <= 20; k++) { const u = k / 20; tr.push([capX(ctx, cap, 0, zmid + (pr[NP - 1][1] - zmid) * u, u), zmid + (pr[NP - 1][1] - zmid) * u]); }
    capOut.push({ sgn: cap.sgn, trace: tr });
  }
  return { mesh: meshFrom(pos, idx, 'rock_hewn', west ? 'tunnel_p4' : 'gallery_p5'), outline, caps: capOut };
}
export function buildGalleries(ctx) {
  const G = ctx.G, [sw, se] = G.septum, xw = ctx.X0 + (G.westEndInsetM ?? 0.3);
  const face = { x: G.eastEndX, sgn: 1, slant: Math.tan(14 * Math.PI / 180), bulge: 0.16, rag: 1.0, seed: 13, fresh: true };   // this team's working face
  const westEnd = { x: xw, sgn: -1, slant: 0.0, bulge: 0.03, rag: 0.8, seed: 23 };   // r5: ends 0.3 m inside the block (black, faded)
  if (!ctx.hasBreakthrough) {   // generic shaft: one continuous gallery, no meeting scene
    const t = buildTube(ctx, xw, G.eastEndX, false, [westEnd, face]);
    ctx.galOutline = { east: t, west: null, hole: null };
    return [t.mesh];
  }
  const east = buildTube(ctx, se, G.eastEndX, false, [{ x: se, sgn: -1, slant: 0.02, bulge: 0.02, rag: 0.4, seed: 41, hole: true }, face]);
  const west = buildTube(ctx, xw, sw, true, [westEnd, { x: sw, sgn: 1, slant: -0.04, bulge: 0.05, rag: 1.0, seed: 17, hole: true }]);
  // breakthrough hole through the septum (back part, y >= 0)
  const H = G.hole, pos = [], idx = [], nx = 6, na = 28, pz = ctx.Z_FLOOR + H.z;
  const phi0 = Math.acos(clamp(-H.y / H.ry, -1, 1));
  for (let i = 0; i <= nx; i++) { const x = sw - 0.04 + (se - sw + 0.08) * i / nx;
    for (let k = 0; k <= na; k++) { const ph = -phi0 + 2 * phi0 * k / na, rr = 1 + 0.24 * sn(x * 6, ph * 1.5, 2.0);
      pos.push(x, Math.max(0, H.y + H.ry * rr * Math.cos(ph)), pz + H.rz * rr * Math.sin(ph)); } }
  for (let i = 0; i < nx; i++) for (let k = 0; k < na; k++) { const a = i * (na + 1) + k, b = a + na + 1; idx.push(a, b, b + 1, a, b + 1, a + 1); }
  const hole = meshFrom(pos, idx, 'rock_hewn', 'breakthrough');
  const extra = [];
  { const R_ = rnd(31);   // r5: 5 fresh chips on the P5 side below the hole (critic r4 check 2)
    for (let k = 0; k < 5; k++) { const c = new THREE.Mesh(new THREE.IcosahedronGeometry(0.035 + 0.03 * R_(), 0), mat('rock_hewn'));
      const x = se + 0.04 + 0.22 * R_(), y = 0.04 + 0.3 * R_(); c.scale.set(1, 1, 0.55); c.rotation.set(R_() * 3, R_() * 3, R_() * 3);
      c.position.set(x, y, ctx.Z_FLOOR + floorH(ctx, x, y) + 0.008); c.name = 'chip_p5'; extra.push(c); } }
  const holeOutline = [], hx = (sw + se) / 2;   // r5: ragged void on the cut face, ~0.4 x 0.36 m (critic: >= 21 x 18 px)
  for (let k = 0; k < 36; k++) { const a = 2 * Math.PI * k / 36, rr = 1 + 0.22 * sn(Math.cos(a) * 2.5, Math.sin(a) * 2.5, 6.1) + 0.1 * sn(Math.cos(a) * 7, Math.sin(a) * 7, 2.2);
    holeOutline.push([hx + 0.21 * rr * Math.cos(a), pz + 0.18 * rr * Math.sin(a)]); }
  ctx.galOutline = { east, west, hole: holeOutline };
  return [east.mesh, west.mesh, hole, ...extra];
}
// ---------------- gallery floor at construction time (diorama.json floor; science ruling SCIENCE_FACTS.md section 9) ----------------
// A dense heightfield 'skin' of wet trodden marl over the (flat) rock floor of the tubes, with a shallow runnel carrying the seepage
// water west, a sump at the shaft foot and a few puddles. The water is a flat-per-slice resin surface: where the noisy mud rises
// above it, the mud hides it, so every shoreline is organic.
function resample(path, step = 0.03, straight = false) {   // Chaikin-smoothed, evenly resampled, gently meandering polyline
  let p = path.map((q) => q.slice());
  for (let it = 0; it < 3; it++) { const o = [p[0]]; for (let i = 0; i < p.length - 1; i++) { const [a, b] = [p[i], p[i + 1]];
    o.push([0.75 * a[0] + 0.25 * b[0], 0.75 * a[1] + 0.25 * b[1]], [0.25 * a[0] + 0.75 * b[0], 0.25 * a[1] + 0.75 * b[1]]); } o.push(p.at(-1)); p = o; }
  const out = [], S = []; let acc = 0;
  for (let i = 0; i < p.length - 1; i++) { const [ax, ay] = p[i], [bx, by] = p[i + 1], L = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.ceil(L / step));
    for (let k = 0; k < n; k++) { const t = k / n, x = ax + (bx - ax) * t; out.push([x, ay + (by - ay) * t + (straight ? 0 : 0.025 * sn(x * 2.6, 0.0, 7.7))]); S.push(acc + L * t); } acc += L; }
  out.push(p.at(-1)); S.push(acc);
  return { pts: out, S, L: acc };
}
function floorSetup(F, breakthrough, CH) {
  // channel off: the runnel goes on to the west end, with wet streaks along it (withoutChannelLook) so the water path reads without the channel
  let runs = F.runs.map((r) => (!CH && r.pathWithoutChannel ? { ...r, path: r.pathWithoutChannel, ...(r.withoutChannelLook || {}) } : { ...r }));
  if (CH) runs.push({ name: 'laid channel', path: [[CH.x1, CH.y], [CH.x0, CH.y]], halfWidthM: [CH.hi, CH.hi], bottomM: [CH.waterBottomM, CH.waterBottomM], waterDepthM: CH.waterDepthM, inChannel: true });
  if (!breakthrough && runs.length > 1) {   // no septum: one continuous runnel past the shaft foot, no sump
    runs = [{ ...runs[0], path: [...runs[0].path, ...runs.slice(1).flatMap((r) => r.path)], bottomM: [runs[0].bottomM[0], runs.at(-1).bottomM[1]] }]; }
  runs = runs.map((r) => { const R = resample(r.path, 0.03, !!r.inChannel); const x0 = Math.min(...R.pts.map((q) => q[0])) - 0.3, x1 = Math.max(...R.pts.map((q) => q[0])) + 0.3; return { ...r, ...R, x0, x1 }; });
  const sump = F.sump && (breakthrough || !F.sump.onlyWithBreakthrough) ? F.sump : null;
  const pools = [...(sump ? [{ x: sump.x, y: sump.y, r: sump.rM, b: sump.bottomM, lev: sump.waterLevelM, sump: true }] : []),
    ...(F.puddles || []).map(([x, y, r]) => ({ x, y, r, b: F.puddleBottomM, lev: F.puddleLevelM }))];
  return { runs, pools, F };
}
function runAt(run, x, y) {   // nearest point on a run: distance, arc length, tangent (downstream)
  if (run.inChannel) { const xa = run.pts[0][0], ya = run.pts[0][1], s0 = clamp(xa - x, 0, run.L), ex = x - (xa - s0);   // straight channel, flowing west
    return { d: Math.hypot(ex, y - ya), s: s0, tx: -1, ty: 0, t: s0 / run.L }; }
  let best = 1e9, bi = 0; const P = run.pts;
  for (let i = 0; i < P.length; i += 2) { const d = (P[i][0] - x) ** 2 + (P[i][1] - y) ** 2; if (d < best) { best = d; bi = i; } }
  const i0 = Math.max(0, bi - 2), i1 = Math.min(P.length - 1, bi + 2); best = 1e9;
  for (let i = i0; i <= i1; i++) { const d = (P[i][0] - x) ** 2 + (P[i][1] - y) ** 2; if (d < best) { best = d; bi = i; } }
  const a = P[Math.max(0, bi - 1)], b = P[Math.min(P.length - 1, bi + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return { d: Math.sqrt(best), s: run.S[bi], tx: (b[0] - a[0]) / L, ty: (b[1] - a[1]) / L, t: run.S[bi] / run.L };
}
const runHalfW = (run, t, s) => run.halfWidthM[0] + (run.halfWidthM[1] - run.halfWidthM[0]) * t + (run.inChannel ? 0 : 0.02 * sn(s * 3.1, 1.0, 4.4));
const runBottom = (run, t) => run.bottomM[0] + (run.bottomM[1] - run.bottomM[0]) * t;
function poolD(P, x, y) { const a = Math.atan2(y - P.y, x - P.x); return Math.hypot(x - P.x, y - P.y) / (P.r * (1 + 0.22 * sn(Math.cos(a) * 1.6 + P.x, Math.sin(a) * 1.6, 3.3) + 0.08 * sn(Math.cos(a) * 5, Math.sin(a) * 5, 1.1))); }
// floor height above Z_FLOOR at (x, y)
export function floorH(ctx, x, y) {
  let h = mudAt(x, y);
  if (ctx.FLOOR) h += 0.012 * vn(x * 13, y * 13, 3.7) + 0.01 * Math.max(0, vn(x * 26, y * 26, 4.9) - 0.45);   // trodden clods and pick spoil, 1-2 cm
  const FL = ctx.FLOOR; if (!FL) return h;
  for (const r of FL.runs) { if (x < r.x0 || x > r.x1) continue; const q = runAt(r, x, y), w = runHalfW(r, q.t, q.s);
    h = Math.min(h, runBottom(r, q.t) + (h - runBottom(r, q.t)) * sstep(w * 0.75, w + 0.04, q.d)); }
  for (const P of FL.pools) { const dn = poolD(P, x, y); if (dn < 1.6) h = Math.min(h, P.b + (h - P.b) * sstep(0.55, 1.25, dn)); }
  const C = ctx.CH; if (C && x < C.x1 + 0.08) {   // levelled bed under the laid channel
    const d = Math.max(Math.abs(y - C.y) - C.outer - 0.02, x - C.x1 - 0.02); h = Math.min(h, C.waterBottomM + (h - C.waterBottomM) * sstep(0, 0.06, d)); }
  return h;
}
export function inChannel(ctx, x, y) { const C = ctx.CH; return !!C && x < C.x1 + 0.02 && Math.abs(y - C.y) < C.outer + 0.01; }
// water level above Z_FLOOR at (x, y), or null where there is no water body
export function waterAt(ctx, x, y) {
  const FL = ctx.FLOOR; if (!FL) return null; let lev = null;
  for (const r of FL.runs) { if (x < r.x0 || x > r.x1) continue; const q = runAt(r, x, y); if (q.d < runHalfW(r, q.t, q.s) + 0.06) lev = Math.max(lev ?? -1, runBottom(r, q.t) + r.waterDepthM); }
  for (const P of FL.pools) if (poolD(P, x, y) < 1.3) lev = Math.max(lev ?? -1, P.lev);
  return lev !== null && lev > floorH(ctx, x, y) ? lev : null;
}
export function buildFloor(ctx) {
  const FL = ctx.FLOOR; if (!FL) return null;
  const G = ctx.G, xw = ctx.X0 + (G.westEndInsetM ?? 0.3) - 0.06, xe = G.eastEndX + 0.12, [sw] = G.septum;
  const nx = Math.round((xe - xw) / 0.025), ny = 34, pos = [], col = [], idx = [];
  const DRY = [0.17, 0.158, 0.122], WET = [0.05, 0.05, 0.04], R0 = 0.003;
  const yMax = (x) => { const p = galleryParams(ctx, x, ctx.hasBreakthrough && x < sw); return p.wf / 2 + 0.12; };
  const colAt = (x, y, h, ym) => {
    let dk = 0, wet = 0.42 + 0.3 * (vn(x * 1.3, y * 1.3, 2.2) - 0.5) + 0.55 * sstep(ym - 0.4, ym - 0.08, y);   // damp everywhere, wettest at the wall feet (fissure seepage)
    const wl = waterAt(ctx, x, y); if (wl !== null || h < 0.03) wet += 0.6;
    for (const r of FL.runs) if (x > r.x0 && x < r.x1) { const q = runAt(r, x, y), e = Math.max(0, q.d - runHalfW(r, q.t, q.s)); wet += 0.5 * Math.exp(-e / 0.07);
      if (r.wetMarginM) { const st = Math.exp(-e / r.wetMarginM) * clamp(0.2 + 1.6 * (vn(x * 1.4, y * 18, 8.3) - 0.35), 0, 1); wet += r.streaks * st; dk = Math.max(dk, r.streaks * st); } }   // streaky wet margin, drawn out along the flow
    wet = clamp(wet, 0, 1);
    const v = 0.82 + 0.36 * vn(x * 9, y * 9, 5.5), tr = 0.9 + 0.2 * vn(x * 3.1, y * 3.1, 6.6);   // grain + trodden patches
    return [0, 1, 2].map((k) => (DRY[k] + (WET[k] - DRY[k]) * wet) * v * tr * (1 - 0.5 * dk));
  };
  for (let i = 0; i <= nx; i++) { const x = xw + (xe - xw) * i / nx, ym = yMax(x);
    for (let j = 0; j <= ny; j++) { const y = R0 + (ym - R0) * Math.pow(j / ny, 0.9), h = floorH(ctx, x, y);
      pos.push(x, y, ctx.Z_FLOOR + h); col.push(...colAt(x, y, h, ym)); } }
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const a = i * (ny + 1) + j, b = a + ny + 1; idx.push(a, b, b + 1, a, b + 1, a + 1); }
  // skirt on the cut plane: closes the gap between the skin and the flat rock floor (seen edge-on in the cut view)
  const base = pos.length / 3;
  for (let i = 0; i <= nx; i++) { const x = xw + (xe - xw) * i / nx, h = floorH(ctx, x, R0), c = colAt(x, R0, h, yMax(x)).map((v) => v * 0.8);
    pos.push(x, R0, ctx.Z_FLOOR + h, x, R0, ctx.Z_FLOOR - 0.03); col.push(...c, ...c); }
  for (let i = 0; i < nx; i++) { const a = base + 2 * i; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  g.computeVertexNormals(); const skin = new THREE.Mesh(g, mat('floor_marl')); skin.name = 'gallery_floor';
  // water: runs as ribbons (uv.x = metres downstream, uv.y = across, -1..1), pools as discs; flat across each slice
  const wpos = [], wuv = [], wflow = [], widx = [];
  const push = (x, y, z, u, v, f) => { wpos.push(x, Math.max(0.012, y), z); wuv.push(u, v); wflow.push(f); };
  for (const r of FL.runs) {
    const b0 = wpos.length / 3, NA = 9, P = r.pts;
    P.forEach(([x, y], i) => { const t = r.S[i] / r.L, w = runHalfW(r, t, r.S[i]) + (r.inChannel ? 0.004 : 0.07), a = P[Math.max(0, i - 1)], c = P[Math.min(P.length - 1, i + 1)];
      const L = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1, nx_ = -(c[1] - a[1]) / L, ny_ = (c[0] - a[0]) / L, z = ctx.Z_FLOOR + runBottom(r, t) + r.waterDepthM;
      for (let k = 0; k <= NA; k++) { const v = -1 + 2 * k / NA; push(x + nx_ * v * w, y + ny_ * v * w, z, r.S[i], v, 1.0); } });
    for (let i = 0; i < P.length - 1; i++) for (let k = 0; k < NA; k++) { const a = b0 + i * (NA + 1) + k, b = a + NA + 1; widx.push(a, b, b + 1, a, b + 1, a + 1); }
  }
  for (const Pl of FL.pools) {
    const b0 = wpos.length / 3, NR = 8, NA = 36, z = ctx.Z_FLOOR + Pl.lev, R = Pl.r * 1.45;
    push(Pl.x, Pl.y, z, -Pl.x, 0, Pl.sump ? 0.25 : 0.0);
    for (let k = 1; k <= NR; k++) for (let a = 0; a < NA; a++) { const ang = 2 * Math.PI * a / NA, rr = R * k / NR; const x = Pl.x + rr * Math.cos(ang), y = Pl.y + rr * Math.sin(ang);
      push(x, y, z, -x, y - Pl.y, Pl.sump ? 0.25 : 0.0); }
    for (let a = 0; a < NA; a++) widx.push(b0, b0 + 1 + a, b0 + 1 + (a + 1) % NA);
    for (let k = 1; k < NR; k++) for (let a = 0; a < NA; a++) { const p0 = b0 + 1 + (k - 1) * NA, p1 = p0 + NA, a1 = (a + 1) % NA; widx.push(p0 + a, p1 + a, p1 + a1, p0 + a, p1 + a1, p0 + a1); }
  }
  const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wpos, 3)); wg.setAttribute('uv', new THREE.Float32BufferAttribute(wuv, 2));
  wg.setAttribute('flow', new THREE.Float32BufferAttribute(wflow, 1)); wg.setIndex(widx); wg.computeVertexNormals();
  const water = new THREE.Mesh(wg); water.name = 'seep_water';
  return { skin, water };
}
// sandstone set aside for the water channel (diorama.json channel.stockpile; reconstruction): roughly squared blocks and slabs
function roughBlock(l, w, h, seed) {
  const g = new THREE.BoxGeometry(l, w, h, 3, 2, 2); g.deleteAttribute('uv'); const P = g.attributes.position, R = rnd(seed);
  const jit = Array.from({ length: 8 }, () => R());
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
    const e = 0.06 * (vn(x * 9 + seed, y * 9, z * 9) - 0.5), k = 1 + e + 0.05 * (jit[(x > 0) + 2 * (y > 0) + 4 * (z > 0)] - 0.5);
    const zz = z < -h / 2 + 1e-4 ? z : z * (1 + 0.5 * e);   // flat bed face
    const ch = 0.18 * Math.min(l, w, h) * (Math.abs(x) > l / 2 - 1e-4 && Math.abs(y) > w / 2 - 1e-4 ? 1 : 0);   // knocked-off arrises
    P.setXYZ(i, x * k - Math.sign(x) * ch * 0.5, y * k - Math.sign(y) * ch * 0.5, zz); }
  g.computeVertexNormals(); return g;
}
export function buildStockpile(ctx) {
  const C = ctx.cfg.channel; if (!C || !C.stockpile) return null;
  const S = C.stockpile, R = rnd(77), out = [], lerp = ([a, b], t) => a + (b - a) * t;
  const place = (g, x, y, zBed, rz, tilt = 0) => { const m = new THREE.Mesh(g, mat('sandstone_chunk')); m.position.set(x, y, zBed); m.rotation.set(tilt, 0, rz); m.name = 'channel_stone'; out.push(m); return m; };
  // side-wall blocks: a bottom row and a second, shorter row on top
  let x = S.x - 0.75; const row = [];
  for (let k = 0; k < S.blocks; k++) {
    const l = lerp(S.blockLenM, R()), w = lerp(S.wallThickM, R()), h = lerp(S.courseHeightM, R());
    if (k < Math.ceil(S.blocks * 0.6)) { const cx = x + l / 2, cy = S.y + 0.05 * (R() - 0.5); const z0 = Math.max(ctx.groundZ(cx - l / 2, cy), ctx.groundZ(cx + l / 2, cy)) - 0.02;
      place(roughBlock(l, w, h, 11 + k), cx, cy, z0 + h / 2, 0.08 * (R() - 0.5)); row.push([cx, cy, z0 + h, l]); x += l + 0.045; }
    else { const b = row[(k - Math.ceil(S.blocks * 0.6)) % row.length], bb = row[Math.min(row.length - 1, (k - Math.ceil(S.blocks * 0.6)) % row.length + 1)];
      const cx = (b[0] + bb[0]) / 2, zt = Math.max(b[2], bb[2]); place(roughBlock(l * 0.9, w, h, 31 + k), cx, b[1] + 0.02, zt + h / 2 + 0.002, 0.15 * (R() - 0.5)); }
  }
  // cover slabs: a leaning stack beside the blocks
  let zs = 0; const sx = S.x + 0.62, sy = S.y + 0.2, gz = ctx.groundZ(sx, sy) - 0.015;
  for (let k = 0; k < S.slabs; k++) { const t = C.coverSlabThicknessRangeCm, L = C.coverSlabLengthRangeCm;
    const th = lerp([t[0] / 100 * 1.3, t[1] / 100 * 0.6], R()), ln = lerp([L[0] / 100, L[1] / 100], 0.4 + 0.6 * R()), wd = lerp(S.slabWidthM, R());
    place(roughBlock(ln, wd, th, 51 + k), sx + 0.04 * (R() - 0.5), sy + 0.04 * (R() - 0.5), gz + zs + th / 2, 0.5 + 0.3 * (R() - 0.5), 0.03 * (R() - 0.5)); zs += th + 0.004; }
  return out;
}
// HYPOTHETICAL stretch of laid channel at the downstream (west) end of the P4 tunnel (diorama.json channel.laid; SCIENCE_FACTS.md
// section 9). It runs on the gallery axis, so the cut face splits it lengthwise: only the back half is built (back wall in 3 courses
// of partly worked sandstone, half of each cover slab, the ballast over them), and the cut faces of slabs, ballast and water are
// drawn on a section plate in the cut plane. The walls step back at the construction front; the last metre is uncovered.
function roundBlock(l, w, h, seed) {   // sandstone block with rounded, knocked arrises and a slightly uneven face
  const g = new THREE.BoxGeometry(l, w, h, 5, 3, 3); g.deleteAttribute('uv'); g.deleteAttribute('normal');
  const P = g.attributes.position, r = Math.min(0.035, 0.22 * Math.min(l, w, h)), v = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i);
    c.set(clamp(v.x, -l / 2 + r, l / 2 - r), clamp(v.y, -w / 2 + r, w / 2 - r), clamp(v.z, -h / 2 + r, h / 2 - r));
    const d = v.clone().sub(c); if (d.lengthSq() > 1e-12) v.copy(c).add(d.setLength(r * (0.75 + 0.5 * vn(v.x * 20 + seed, v.y * 20, v.z * 20))));
    v.multiplyScalar(1 + 0.03 * (vn(v.x * 7 + seed, v.y * 7, v.z * 7) - 0.5)); P.setXYZ(i, v.x, v.y, v.z); }
  const m = mergeVerts(g); m.computeVertexNormals(); return m;
}
function mergeVerts(g) {   // weld the box faces so the rounded block shades smoothly
  const P = g.attributes.position, key = (i) => `${Math.round(P.getX(i) * 1e4)},${Math.round(P.getY(i) * 1e4)},${Math.round(P.getZ(i) * 1e4)}`;
  const map = new Map(), pos = [], remap = [];
  for (let i = 0; i < P.count; i++) { const k = key(i); if (!map.has(k)) { map.set(k, pos.length / 3); pos.push(P.getX(i), P.getY(i), P.getZ(i)); } remap.push(map.get(k)); }
  const idx = Array.from(g.index.array, (i) => remap[i]), o = new THREE.BufferGeometry();
  o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.setIndex(idx); return o;
}
export function buildChannel(ctx) {
  const C = ctx.CH; if (!C) return null;
  const SUF = (n) => C.faint ? n + '_faint' : n;   // faint: own materials, drawn ghosted by the engine (diorama-rt.js paintify opts.faint)
  const R = rnd(91), lerp = ([a, b], t) => a + (b - a) * t, stones = [], Z = ctx.Z_FLOOR + C.waterBottomM, ZW = Z + C.waterDepthM;
  const TINTS = [[0.20, 0.135, 0.062], [0.15, 0.095, 0.048], [0.13, 0.118, 0.098], [0.24, 0.15, 0.058], [0.17, 0.12, 0.075]];
  const fronts = [C.x1]; for (let k = 1; k < 3; k++) fronts.push(fronts[k - 1] - 0.16 - 0.3 * R());   // courses step back at the front
  const coverEnd = fronts[2];
  const stone = (l, w, h, x, y, zBed, rz, seed, wetBelow = ZW + 0.1, inner = false) => {
    const g = roundBlock(l, w, h, seed), base = TINTS[Math.floor(R() * TINTS.length)], P = g.attributes.position, col = [];
    for (let i = 0; i < P.count; i++) { const wx = x + P.getX(i), wy = y + P.getY(i), wz = zBed + h / 2 + P.getZ(i);
      const wet = wetBelow < Z ? 0.15 * vn(wx * 6, wy * 6, wz * 6) : clamp(1 - sstep(Z + 0.02, wetBelow, wz) + 0.25 * (vn(wx * 6, wy * 6, wz * 6) - 0.5), 0, 1);   // darker and wetter near the water
      let k = (0.78 + 0.44 * vn(wx * 9, wy * 9, wz * 9)) * (1 - 0.5 * wet);
      if (inner && wy < C.hi + 0.025) k *= 0.42;   // inside the covered conduit: in the shade of the slabs
      col.push(base[0] * k, base[1] * k, base[2] * k * (1 + 0.15 * wet)); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const m = new THREE.Mesh(g, mat(SUF('channel_stone'))); m.position.set(x, y, zBed + h / 2); m.rotation.set(0, 0, rz); m.name = 'channel_block'; stones.push(m); return m; };
  // back wall: 3 irregular courses on the levelled bed, stepped back at the construction front
  const NC = 3, hk = C.inH / NC; let zc = Z;
  for (let k = 0; k < NC; k++) {
    const front = fronts[k];
    let x = C.x0 - (k % 2 ? 0.17 : 0.05);
    while (x < front - 0.06) { const l = Math.min(lerp(C.blockLenM, R()), front - x), wt = lerp(C.wallThickM, R()), h = hk * (0.95 + 0.08 * R());
      stone(l - 0.014, wt, h, x + l / 2, C.hi + wt / 2 + 0.006 * R(), zc - 0.004, 0.035 * (R() - 0.5), 300 + stones.length, ZW + 0.1, x + l / 2 < coverEnd - 0.1); x += l + 0.004; }
    zc += hk;
  }
  const topZ = zc;
  // cover slabs: half of each (the other half is in front of the cut); open near the front so the water shows
  const T = ctx.cfg.channel.coverSlabLengthRangeCm, slabs = [];
  let x = C.x0;
  while (x < coverEnd - 0.12) { const a = lerp(C.slabAlongM, R()), th = lerp(C.slabThickM, R()), across = Math.max(C.innerWidthM + 0.2, lerp([T[0] / 100, T[1] / 100], 0.3 + 0.7 * R()));
    if (x + a <= coverEnd + 0.01) {   // every slab rests on the top course stone(a, across / 2, th, x + a / 2, across / 4, topZ + 0.003, 0.04 * (R() - 0.5), 700 + stones.length, topZ - 0.2);
      slabs.push([x + 0.01, x + a - 0.01, topZ + 0.003, th]); x += a + 0.01 + 0.015 * R(); } else break; }
  const slabTop = (xx) => { const sl = slabs.find((q) => xx >= q[0] - 0.006 && xx <= q[1] + 0.006); return sl ? sl[2] + sl[3] : null; };
  // a few stones waiting by the front, on the far side of the runnel
  for (let k = 0; k < 3; k++) { const lx = C.x1 + 0.62 + 0.3 * k, ly = 0.52 + 0.05 * R(), l = lerp(C.blockLenM, R()) * 0.85, h = k === 2 ? 0.09 : 0.15;
    stone(l, k === 2 ? 0.3 : 0.17, h, lx, ly, ctx.Z_FLOOR + floorH(ctx, lx, ly) - 0.015, 0.6 * (R() - 0.5), 900 + k, -1); }
  // ballast: a low lumpy layer over the downstream slabs, spilling down against the back wall; cut at y = 0
  const xb = C.ballastToX, yS = C.outer + 0.2, crestRel = topZ + 0.1 - ctx.Z_FLOOR;
  const bh = (xx, y) => {
    const taper = sstep(0, 0.4, xb - xx), lump = 0.03 * vn(xx * 11, y * 11, 1.9) + 0.02 * vn(xx * 27, y * 27, 2.7);
    let h = crestRel + (C.ballastAboveSlabsM * (0.7 + 0.6 * vn(xx * 2.5, y * 2.5, 4.1)) + lump) * taper;
    if (taper < 0.04) h = crestRel - 0.04;
    if (y > C.outer) h = h + (floorH(ctx, xx, y) - h) * sstep(C.outer, yS, y + 0.04 * (vn(xx * 5, y * 5, 8.8) - 0.5));
    const f = floorH(ctx, xx, y); return h > f + 0.004 ? h : f - 0.015; };
  const bx1 = xb + 0.45, nx = Math.round((bx1 - C.x0) / 0.025), ny = 22, pos = [], idx = [];
  for (let i = 0; i <= nx; i++) { const xx = C.x0 + (bx1 - C.x0) * i / nx;
    for (let j = 0; j <= ny; j++) { const y = (yS + 0.05) * j / ny; pos.push(xx, y, ctx.Z_FLOOR + bh(xx, y)); } }
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const a = i * (ny + 1) + j, b = a + ny + 1; idx.push(a, b, b + 1, a, b + 1, a + 1); }
  const ballast = meshFrom(pos, idx, SUF('channel_ballast'), 'channel_ballast');
  for (let k = 0; k < 70; k++) { const xx = C.x0 + 0.1 + (xb - C.x0) * R(), y = 0.03 + yS * Math.pow(R(), 1.4), s = 0.03 + 0.05 * R();   // loose ballast stones
    stone(s * (1 + R()), s * (0.8 + 0.6 * R()), s * 0.7, xx, y, ctx.Z_FLOOR + bh(xx, y) - s * 0.3, 6.3 * R(), 1200 + k, -1); }
  // section plate in the cut plane: cut faces of slabs (sandstone), ballast (mixed stones) and water (the face's water blue)
  const sx0 = ctx.X0 + (ctx.G.westEndInsetM ?? 0.3) + 0.02, sx1 = C.x1 + 0.02, sz0 = Z - 0.004, sz1 = ctx.Z_FLOOR + crestRel + C.ballastAboveSlabsM * 1.4 + 0.08, PPM = 500;
  const cv = document.createElement('canvas'); cv.width = Math.ceil((sx1 - sx0) * PPM); cv.height = Math.ceil((sz1 - sz0) * PPM);
  const g = cv.getContext('2d'), X = (xx) => (xx - sx0) * PPM, Y = (zz) => (sz1 - zz) * PPM, RR = rnd(5);
  g.fillStyle = '#1f5ed6'; g.fillRect(X(Math.max(sx0, C.x0)), Y(ZW), X(C.x1) - X(Math.max(sx0, C.x0)), Y(Z) - Y(ZW));   // water in section
  g.fillStyle = '#9cc6ff'; g.fillRect(X(Math.max(sx0, C.x0)), Y(ZW) - 1.5, X(C.x1) - X(Math.max(sx0, C.x0)), 3);           // water line
  for (const [a, b, z0, th] of slabs) { if (b < sx0) continue;   // slabs: sandstone with grain, dark joint outline
    g.fillStyle = '#b8945a'; g.fillRect(X(a), Y(z0 + th), X(b) - X(a), Y(z0) - Y(z0 + th));
    g.fillStyle = 'rgba(90,60,25,0.25)'; for (let i = 0; i < (b - a) * th * 9000; i++) g.fillRect(X(a) + RR() * (X(b) - X(a)), Y(z0 + th) + RR() * (Y(z0) - Y(z0 + th)), 2, 1);
    g.strokeStyle = '#4a3720'; g.lineWidth = 2.5; g.strokeRect(X(a), Y(z0 + th), X(b) - X(a), Y(z0) - Y(z0 + th)); }
  g.save(); g.beginPath(); let started = false;   // ballast region: between the slab tops and the heap's cut profile
  for (let xx = sx0; xx <= xb + 0.45; xx += 0.01) { const top = ctx.Z_FLOOR + bh(xx, 0), st = slabTop(xx); if (st === null || top <= st + 0.003) continue;
    if (!started) { g.moveTo(X(xx), Y(st)); started = true; } g.lineTo(X(xx), Y(top)); }
  for (let xx = xb + 0.45; xx >= sx0; xx -= 0.01) { const top = ctx.Z_FLOOR + bh(xx, 0), st = slabTop(xx); if (st === null || top <= st + 0.003) continue; g.lineTo(X(xx), Y(st)); }
  g.closePath(); g.fillStyle = '#4b3b2a'; g.fill(); g.clip();
  const BAL = ['#a98a5c', '#8c7a62', '#c2a372', '#6f6252', '#9a7b4e', '#b59a70'];
  for (let i = 0; i < 1400; i++) { const cx = RR() * cv.width, cy = RR() * cv.height, r = (0.012 + 0.03 * RR()) * PPM;
    g.fillStyle = BAL[Math.floor(RR() * BAL.length)]; g.beginPath(); const n = 5 + Math.floor(RR() * 3);
    for (let k = 0; k < n; k++) { const an = 2 * Math.PI * k / n + RR() * 0.6, rr = r * (0.6 + 0.5 * RR()); g.lineTo(cx + rr * Math.cos(an), cy + 0.7 * rr * Math.sin(an)); } g.fill(); }
  g.restore(); g.strokeStyle = '#3a2c1c'; g.lineWidth = 2.5; g.beginPath(); started = false;
  for (let xx = sx0; xx <= xb + 0.45; xx += 0.01) { const top = ctx.Z_FLOOR + bh(xx, 0), st = slabTop(xx); if (st === null || top <= st + 0.003) { started = false; continue; }
    if (!started) { g.moveTo(X(xx), Y(top)); started = true; } else g.lineTo(X(xx), Y(top)); } g.stroke();
  if (C.faint) {   // faint: the drawn section becomes a pencil sketch (desaturated, washed toward the paper colour) before the annotations go on
    const im = g.getImageData(0, 0, cv.width, cv.height), d = im.data, pc = new THREE.Color(C.faint.paper), P = [pc.r * 255, pc.g * 255, pc.b * 255];
    for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 8) continue; const l = 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2];
      for (let k = 0; k < 3; k++) { const c = l + (d[i + k] - l) * (1 - C.faint.desaturate); d[i + k] = c + (P[k] * (0.55 + 0.45 * l / 255) - c) * C.faint.wash; } }
    g.putImageData(im, 0, 0); }
  // annotations, technical-drawing style (readable in the floor and close views): parts of the section and the 45 cm water space
  const cvM = document.createElement('canvas'); cvM.width = cv.width; cvM.height = cv.height; const gM = cvM.getContext('2d');   // label mask: where the tags are
  gM.fillStyle = '#000'; gM.fillRect(0, 0, cvM.width, cvM.height); gM.fillStyle = '#fff';
  const tag = (txt, xx, zz, px, ink, box) => { g.font = `600 ${px}px ${FONT}`; const w = g.measureText(txt).width;
    gM.fillRect(X(xx) - w / 2 - 8, Y(zz) - px * 0.75, w + 16, px * 1.5);
    if (box) { g.fillStyle = box; g.fillRect(X(xx) - w / 2 - 5, Y(zz) - px * 0.62, w + 10, px * 1.24); }
    g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, X(xx), Y(zz)); };
  const sl = slabs.filter((q) => q[0] > C.x0 + 1.2).at(-3) || slabs.at(-1);
  if (sl) tag('cover slab', (sl[0] + sl[1]) / 2, sl[2] + sl[3] / 2, 28, CARD_INK, 'rgba(244,236,220,0.85)');
  const bxL = Math.max(sx0 + 0.3, xb - 0.75), bTop = ctx.Z_FLOOR + bh(bxL, 0), bSt = slabTop(bxL);
  if (bSt !== null && bTop > bSt + 0.05) tag('ballast', bxL, (bTop + bSt) / 2, 30, CARD_INK, 'rgba(244,236,220,0.85)');
  tag('water 5 cm', coverEnd - 1.05, (Z + ZW) / 2, 22, '#ffffff', null);
  const dx = coverEnd - 0.3;   // dimension: inside height of the channel
  g.strokeStyle = '#f4ecdc'; g.lineWidth = 3; g.beginPath(); g.moveTo(X(dx), Y(Z) - 2); g.lineTo(X(dx), Y(topZ) + 2);
  for (const [zz, sg] of [[Z, 1], [topZ, -1]]) { g.moveTo(X(dx) - 7, Y(zz) - sg * 9); g.lineTo(X(dx), Y(zz) - sg * 1); g.lineTo(X(dx) + 7, Y(zz) - sg * 9); }
  g.stroke(); gM.fillRect(X(dx) - 10, Y(topZ) - 4, 20, Y(Z) - Y(topZ) + 8); tag('45 cm', dx + 0.13, (Z + topZ) / 2 + 0.03, 30, CARD_INK, 'rgba(244,236,220,0.9)');
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(sx1 - sx0, sz1 - sz0), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, alphaTest: 0.5, transparent: false }));
  plate.rotation.x = Math.PI / 2; plate.position.set((sx0 + sx1) / 2, -0.003, (sz0 + sz1) / 2); plate.name = 'channel_section';
  plate.userData.label = true; plate.userData.labelMaskCanvas = cvM;   // only the tags and the 45 cm dimension are labels (texture made by the engine)
  return { meshes: [...stones, ballast], section: plate };
}
// black backstop behind the cavities: whatever sliver opens between meshes shows black rock, never the teal back face
export function buildBackstop(ctx) {
  const g = new THREE.PlaneGeometry(ctx.X1 - ctx.X0 - 0.1, 4.0); g.rotateX(Math.PI / 2);
  const m = new THREE.Mesh(g, mat('backstop')); m.position.set(0, 1.3, ctx.Z_FLOOR + 1.6); m.name = 'backstop'; return m;
}
// polygon of one tube's cut-plane opening
function tubePolygon(t) {
  const poly = [];
  t.outline.crown.forEach((p) => poly.push(p));
  const capE = t.caps.find((c) => c.sgn > 0), capW = t.caps.find((c) => c.sgn < 0);
  if (capE) [...capE.trace].reverse().forEach((p) => poly.push(p));
  else poly.push([t.outline.crown.at(-1)[0] + 0.3, t.outline.crown.at(-1)[1]], [t.outline.floor.at(-1)[0] + 0.3, t.outline.floor.at(-1)[1]]);
  [...t.outline.floor].reverse().forEach((p) => poly.push(p));
  if (capW) capW.trace.forEach((p) => poly.push(p));
  else poly.push([t.outline.floor[0][0] - 0.3, t.outline.floor[0][1]], [t.outline.crown[0][0] - 0.3, t.outline.crown[0][1]]);
  return poly;
}

// ---------------- ladders, half-landings, rope, plumb cords ----------------
function rod(a, b, r, name, segs = 6) {
  const A = new THREE.Vector3(...a), Bv = new THREE.Vector3(...b), d = Bv.clone().sub(A), L = d.length();
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, L, segs, 1, false), mat(name));
  m.position.copy(A).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); return m;
}
function ladder(out, x0, x1, y, z0, z1, name = 'ladder') {
  for (const x of [x0, x1]) { const r = rod([x, y, z0], [x, y + 0.04, z1], 0.027, 'wood_weathered'); r.name = name + '_rail'; out.push(r); }
  const n = Math.floor((z1 - z0) / 0.3);
  for (let k = 1; k <= n; k++) { const z = z0 + k * (z1 - z0) / (n + 1), yy = y + 0.04 * (z - z0) / (z1 - z0), r = rod([x0, yy, z], [x1, yy, z], 0.018, 'wood_weathered'); r.name = name + '_rung'; out.push(r); }
}
export function buildShaftFittings(ctx, kitMeta) {
  const out = [], notes = [];
  const lowRing = ctx.rings.length ? ctx.rings.at(-1) : null;
  // top of the lowest ring ledge; without drawn rings (On mode, illustrative) a ledge just inside the bottom true-scale zone,
  // low enough that the landing card stays below the compressed band too
  const zLand = lowRing !== null ? ctx.zd(lowRing) + ctx.ringHalfM : ctx.zd(ctx.C_BOT) - (ctx.cfg.compression.bottomZone?.clearAboveLedgeM ?? 0.26) - 0.02;
  // foot ladder: floor -> lowest ring (true-scale bottom zone); top ladder: 3 m ring -> mouth. Nothing in the compressed middle.
  const LD = ctx.cfg.shaft.ladder || { x: [-0.45, -0.12], y: 0.3 };   // rails x, wall-side y (diorama.json shaft.ladder)
  ladder(out, LD.x[0], LD.x[1], LD.y, ctx.Z_FLOOR, zLand - 0.03, 'ladder_foot');
  ladder(out, LD.x[0], LD.x[1], LD.y, ctx.zd(3) + 0.18, ctx.H0 - 0.2, 'ladder_top');
  if (ctx.showPlatforms) {   // half-landing: planks on one side of the ring ledge, the hoist path stays clear
    const rr = ctx.R - 0.02;   // r5: 4 planks, 8 cm thick, 7.4 cm wide with gaps, on the ring ledge; hoist path (x > 0.12) stays clear
    for (let k = 0; k < 4; k++) { const y = 0.27 + k * 0.08; if (y > rr - 0.03) break;
      const hl = Math.sqrt(rr * rr - (y + 0.037) ** 2), x0 = -hl + 0.01, x1 = Math.min(hl, 0.12) - 0.01 * (k % 2);
      const b = new THREE.Mesh(new RoundedBoxGeometry(x1 - x0, 0.074, 0.08, 1, 0.008), mat('wood_weathered'));
      b.position.set((x0 + x1) / 2, y, zLand + 0.04 + 0.006 * (k % 2)); b.rotation.z = (h13(k, 2, 3) - 0.5) * 0.05; b.rotation.y = (h13(k, 5, 1) - 0.5) * 0.03; b.name = 'landing_plank'; out.push(b); }
    ctx.landingShadow = { zTop: zLand, y0: 0.23, y1: 0.55 };
    notes.push(`half-landing on the ${lowRing ? lowRing + ' m ring' : 'bottom zone'} (${ctx.platformTag})`);
  }
  // hoist rope from the drum to the basket (kit anchor 'hoist'), plumb cords from the rod to the bobs at the floor
  const zc = ctx.H0 + 1.08, hoistZ = ctx.zd(ctx.depth * (kitMeta.hoist_depth_m / 36));
  const rope = rod([0.05, 0.025, zc - 0.15], [0.05, 0.03, hoistZ + 0.42], 0.022, 'rope_hemp', 6); rope.name = 'hoist_rope'; out.push(rope);
  for (const px of [-0.35, 0.35]) { const c = rod([px, 0.2, ctx.H0 + 0.24], [px, 0.2, ctx.Z_FLOOR + 0.2], 0.014, 'rope_hemp', 5); c.name = 'plumb_cord'; out.push(c); }
  ctx.hoistZ = hoistZ; ctx.zLand = zLand;
  return { meshes: out, notes };
}

// ---------------- text: canvas cards, painted face ink, plaques ----------------
const FONT = 'Inter, "DejaVu Sans", sans-serif';
const CARD_W = 600, CARD_INK = '#1f2328';   // r5 (critic r4 issue 4): weight 600, near-black ink, x-height +10 %
function textWidth(s, px, wgt = CARD_W) { const c = document.createElement('canvas').getContext('2d'); c.font = `${wgt} ${px}px ${FONT}`; return c.measureText(s).width; }
let SHADOW_TEX = null;
function shadowTex() {   // soft rounded-rectangle shadow (alpha), shared by every card
  if (SHADOW_TEX) return SHADOW_TEX;
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128; const g = cv.getContext('2d');
  g.filter = 'blur(10px)'; g.fillStyle = '#fff'; g.fillRect(24, 22, 208, 84);
  SHADOW_TEX = new THREE.CanvasTexture(cv); return SHADOW_TEX;
}
// s may be an array of lines: one plaque, lines left-aligned, lineH em apart
export function card(s, size0, x, z, align = 'LEFT', tag = '', lineH = 1.15, style = null) {
  const size = size0 * 1.1, PPM = 520, px = Math.round(size * PPM), wgt = size0 >= 0.3 ? 700 : CARD_W;   // r6: tier-1 labels bold (hero contrast)
  const lines = Array.isArray(s) ? s : [s], n = lines.length;
  const tw = Math.max(...lines.map((l) => textWidth(l, px, wgt))) / PPM, w = tw + size * 0.8, h = size * (1.45 + lineH * (n - 1));
  const cx = x + (align === 'LEFT' ? w / 2 - size * 0.4 : align === 'RIGHT' ? -w / 2 + size * 0.4 : 0);
  const cv = document.createElement('canvas'); cv.width = Math.min(4096, Math.ceil(w * PPM)); cv.height = Math.ceil(h * PPM);
  const g = cv.getContext('2d'); g.scale(cv.width / (w * PPM), 1);
  g.fillStyle = style?.paper || '#f4ecdc'; g.fillRect(0, 0, w * PPM, cv.height);
  g.fillStyle = 'rgba(120,100,70,0.10)'; for (let i = 0; i < 300; i++) g.fillRect(Math.random() * w * PPM, Math.random() * cv.height, 2, 2);
  if (style?.dashed) { g.strokeStyle = style.ink; g.lineWidth = Math.max(2, px * 0.06); g.setLineDash([px * 0.3, px * 0.2]); const m = px * 0.14; g.strokeRect(m, m, w * PPM - 2 * m, cv.height - 2 * m); g.setLineDash([]); }
  g.fillStyle = style?.ink || CARD_INK; g.font = `${wgt} ${px}px ${FONT}`; g.textBaseline = 'middle'; g.textAlign = 'center';
  if (n === 1) g.fillText(lines[0], w * PPM / 2, cv.height / 2 + px * 0.04);
  else { g.textAlign = 'left'; lines.forEach((l, i) => g.fillText(l, size * 0.4 * PPM, cv.height / 2 + px * (0.04 + lineH * (i - (n - 1) / 2)))); }
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const grp = new THREE.Group(); grp.name = 'card'; grp.userData.tag = tag; grp.userData.text = lines.join(' ');
  const T_ = 0.045, body = new RoundedBoxGeometry(w, T_, h, 2, 0.01);   // r5: card board 4.5 cm proud of the face again
  const m0 = new THREE.MeshStandardMaterial({ color: 0xd9ccb2, roughness: 0.85 });
  const b = new THREE.Mesh(body, m0); b.position.set(cx, -0.003 - T_ / 2, z + size * 0.02); grp.add(b);
  const pl = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.012, h - 0.012), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 }));
  pl.rotation.x = Math.PI / 2; pl.position.set(cx, -0.0045 - T_, z + size * 0.02); pl.userData.label = true; grp.add(pl);   // label: kept out of the blur on some tiers
  grp.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  // contact shadow on the face: down-left of the card (key light from the upper right)
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.12, h + 0.12), new THREE.MeshBasicMaterial({ color: 0x000000, alphaMap: shadowTex(), transparent: true, opacity: 0.3, depthWrite: false }));
  sh.rotation.x = Math.PI / 2; sh.position.set(cx - 0.022, -0.0015, z + size * 0.02 - 0.03); sh.renderOrder = 1; grp.add(sh);
  return grp;
}
function circledMarker(n, x, z, size = 0.42) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 256; const g = cv.getContext('2d');
  g.fillStyle = '#f4ecdc'; g.beginPath(); g.arc(128, 128, 120, 0, 7); g.fill();
  g.strokeStyle = CARD_INK; g.lineWidth = 12; g.beginPath(); g.arc(128, 128, 92, 0, 7); g.stroke();
  g.fillStyle = CARD_INK; g.font = `700 130px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(n, 128, 136);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.CircleGeometry(size * 0.62, 32), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 }));
  m.rotation.x = Math.PI / 2; m.position.set(x, -0.022, z); m.castShadow = true; m.userData.label = true; return m;
}
// face mask: G = rock (1) / opening (0) [alpha-tested]; R = rim levels: 0.45 hewn rock (8 cm), 0.7 crevice, 1.0 lit lip
// at the very edge; B = painted ink (ruler). r5 (critic r4 issue 1): no dark gradient trough any more.
// the scale bracket "[" beside the depth ruler: spans exactly zd(C_TOP)..zd(C_BOT), the compressed band (diorama.json compression.bracket)
export function scaleBracket(ctx) {
  const c = ctx.cfg.compression.bracket;
  if (!c || !(ctx.C_BOT > ctx.C_TOP)) return null;
  const x = ctx.X0 + 0.17 + c.offsetM, zTop = ctx.zd(ctx.C_TOP), zBot = ctx.zd(ctx.C_BOT);
  return { cfg: c, x, zTop, zBot, zMid: (zTop + zBot) / 2, tick: c.tickM, leader: c.pairsWith === 'notToScale' ? c.leaderM : 0, topM: ctx.C_TOP, botM: ctx.C_BOT };
}
export function faceMask(ctx) {
  const { X0, X1, Z_BOT } = ctx, zTop = ctx.faceTop, W = X1 - X0, H = zTop - Z_BOT, PPM = 220;
  const cv = document.createElement('canvas'); cv.width = Math.round(W * PPM); cv.height = Math.round(H * PPM);
  const g = cv.getContext('2d'), P = ([x, z]) => [(x - X0) * PPM, (zTop - z) * PPM];
  g.fillStyle = 'rgb(0,255,0)'; g.fillRect(0, 0, cv.width, cv.height);
  const shaftPoly = [...ctx.shaftOutline.right, ...[...ctx.shaftOutline.left].reverse()];
  const GO = ctx.galOutline, polys = [shaftPoly, tubePolygon(GO.east)];
  if (GO.west) polys.push(tubePolygon(GO.west));
  if (GO.hole) polys.push(GO.hole);
  const path = (poly) => { g.beginPath(); poly.forEach((p, i) => (i ? g.lineTo(...P(p)) : g.moveTo(...P(p)))); g.closePath(); };
  if (GO.west) {   // the septum between the two headings is bare rock on the cut face, not paint
    const [sw, se] = ctx.G.septum; g.fillStyle = 'rgb(115,255,0)';
    const zc = ctx.Z_FLOOR + ctx.G.heightM + 0.12, n = 12, poly = [];
    for (let k = 0; k <= n; k++) poly.push([sw - 0.08 + 0.03 * sn(k, 1, 2), ctx.Z_FLOOR - 0.04 + (zc - ctx.Z_FLOOR + 0.04) * k / n]);
    for (let k = n; k >= 0; k--) poly.push([se + 0.08 + 0.03 * sn(k, 3, 2), ctx.Z_FLOOR - 0.04 + (zc - ctx.Z_FLOOR + 0.04) * k / n]);
    path(poly); g.fill();
  }
  g.lineJoin = 'round';
  for (const [wid, r] of [[0.16, 115], [0.07, 180], [0.034, 255]]) { g.strokeStyle = `rgb(${r},255,0)`; g.lineWidth = wid * PPM; polys.forEach((p) => { path(p); g.stroke(); }); }
  g.fillStyle = 'rgb(0,0,0)'; polys.forEach((p) => { path(p); g.fill(); });
  // ink (blue only, added): depth ruler painted on the face (ticks at real depths through the compression), scale-break zigzags
  g.globalCompositeOperation = 'lighter'; g.fillStyle = g.strokeStyle = 'rgb(0,0,255)'; g.lineCap = 'round';
  const rx = X0 + 0.17, ticks = [0, 5, 10, 15, 20, 25, 30].filter((d) => d < ctx.depth - 2).concat([Math.round(ctx.depth)]);
  g.lineWidth = 0.03 * PPM; g.beginPath(); g.moveTo(...P([rx, ctx.surf(X0, 0) - 0.05])); g.lineTo(...P([rx, ctx.Z_FLOOR])); g.stroke();
  g.font = `600 ${0.26 * PPM}px ${FONT}`; g.textBaseline = 'middle';
  for (const d of ticks) { const fl = d === Math.round(ctx.depth), z = d === 0 ? ctx.surf(X0, 0) - 0.05 : fl ? ctx.Z_FLOOR : ctx.zd(d), L = fl ? 0.1 : d % 10 === 0 ? 0.42 : 0.26;
    g.lineWidth = 0.035 * PPM; g.beginPath(); g.moveTo(...P([rx, z])); g.lineTo(...P([rx + L, z])); g.stroke();
    if (d) g.fillText(fl ? `${d} m: gallery floor` : `${d} m`, ...P([fl ? rx - 0.05 : rx + 0.5, fl ? z - 0.3 : z])); }
  const BR = scaleBracket(ctx), inset = BR ? BR.cfg.breakMarkInsetM ?? 0.15 : 0.15;
  for (const zz of [ctx.zd(ctx.C_TOP) - inset, ctx.zd(ctx.C_BOT) + inset]) {
    g.lineWidth = 0.03 * PPM; g.beginPath(); for (let k = 0; k <= 4; k++) { const p = P([rx - 0.24 + k * 0.12, zz + (k % 2 ? 0.05 : -0.05)]); k ? g.lineTo(...p) : g.moveTo(...p); } g.stroke();
  }
  if (BR) {   // the "[" around the compressed band (same ink and weight as the ruler), ticks pointing at the card; leader from its middle
    g.lineCap = 'butt'; g.lineJoin = 'miter';
    g.lineWidth = BR.cfg.lineM * PPM; g.beginPath(); g.moveTo(...P([BR.x + BR.tick, BR.zTop])); g.lineTo(...P([BR.x, BR.zTop])); g.lineTo(...P([BR.x, BR.zBot])); g.lineTo(...P([BR.x + BR.tick, BR.zBot])); g.stroke();
    if (BR.leader) { g.lineWidth = BR.cfg.tickLineM * PPM; g.beginPath(); g.moveTo(...P([BR.x, BR.zMid])); g.lineTo(...P([BR.x + BR.leader, BR.zMid])); g.stroke(); }
    g.lineCap = 'round';
  }
  g.globalCompositeOperation = 'source-over';
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.NoColorSpace; tex.generateMipmaps = true; tex.anisotropy = 8;
  return { tex, W, H, zTop, texel: [1 / cv.width, 1 / cv.height] };
}
function plaqueCanvas(w, h, draw) {
  const PPM = 400, cv = document.createElement('canvas'); cv.width = Math.round(w * PPM); cv.height = Math.round(h * PPM);
  const g = cv.getContext('2d'); g.scale(PPM, PPM); draw(g);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
export function buildBaseAndText(ctx) {
  const out = new THREE.Group(), { X0, X1, Y0, Y1, Z_BOT, zd } = ctx;
  const pz0 = Z_BOT - 1.4, pz1 = Z_BOT, zc = (pz0 + pz1) / 2;
  const plinth = new THREE.Mesh(new RoundedBoxGeometry(X1 - X0 + 0.7, Y1 - Y0 + 0.7, pz1 - pz0, 4, 0.16), mat('base_walnut'));
  plinth.position.set(0, 6, zc); plinth.name = 'base_plinth';
  const lip = new THREE.Mesh(new RoundedBoxGeometry(X1 - X0 + 0.3, Y1 - Y0 + 0.3, 0.06, 2, 0.02), mat('enamel_black'));
  lip.position.set(0, 6, pz1 + 0.02); lip.name = 'base_lip';
  const merged = [plinth, lip];
  ctx.markers = ['plumb', ...(ctx.narrowingsDocumented ? ['rings'] : []), 'colours'];   // ② only where narrowings are documented
  // plaques: brass, engraved text (and the strip map) painted on a canvas
  const ink = '#2a1d0c', T = (g, s, x, y, size, wgt = 500, al = 'center') => { g.font = `${wgt} ${size}px ${FONT}`; g.textAlign = al; g.textBaseline = 'middle'; g.fillStyle = ink; g.fillText(s, x, y); };
  const S = ctx.S, vol = Math.PI * ctx.R * ctx.R * ctx.depth;
  const plaques = [
    [-4.7, (g) => {
      T(g, `RASCHPËTZER  ·  SHAFT ${S.id}`, 4.3, 0.22, 0.28, 600);
      T(g, 'A Roman water tunnel being dug, around AD 131–140: almost 1,900 years ago', 4.3, 0.525, 0.13);
      T(g, `${Math.round(ctx.depth)} m deep${ctx.depthEstimated ? ' (estimated)' : ''}, dug by hand: about ${Math.round(vol)} m³ of rock, more than ${Math.floor(vol * 50 / 100) * 100} baskets, hauled up by rope`, 4.3, 0.775, 0.13);
    }],
    [4.7, (g) => drawKey(g, ctx, T)],
  ];
  for (const [px, draw] of plaques) {
    const b = new THREE.Mesh(new RoundedBoxGeometry(8.6, 0.05, 1.05, 2, 0.02), mat('brass')); b.position.set(px, -0.37, zc); merged.push(b);
    const tex = plaqueCanvas(8.6, 1.05, (g) => draw(g));
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(8.6, 1.05), new THREE.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.3, roughness: 0.5, metalness: 0.2 }));
    pl.rotation.x = Math.PI / 2; pl.position.set(px, -0.396, zc); pl.userData.label = true; out.add(pl);
  }
  // section-face labels (tier 1 from STRATA), honest-simplification note, captions (cut view only), markers.
  // r5: every story string comes from diorama.json story.byShaft[shaft] (else story.default) + neighbours from shafts.json
  for (const L of ctx.strata) if (L.label && L.labelDepthM !== undefined && L.labelDepthM < ctx.depth + 2) {
    const size = L.pattern === 'sandstone' ? 0.36 : L.pattern === 'layered' ? 0.34 : 0.3;
    out.add(card(L.label, size, X1 - 0.35, zd(L.labelDepthM), 'RIGHT'));
  }
  const ST = ctx.story, NB = ctx.neighbours;
  out.add(card('← Water seeps out here', 0.24, ctx.G.eastEndX + 0.75, ctx.Z_IF + 0.28, 'LEFT', 'small'));
  const zm = (zd(ctx.C_TOP) + zd(ctx.C_BOT)) / 2, midM = ctx.C_BOT - ctx.C_TOP, midS = Number.isInteger(midM) ? midM : midM.toFixed(1);
  const BR = scaleBracket(ctx);
  if (BR && BR.leader) {   // the card pair sits beside the bracket's middle, the leader points at the title
    const t = 0.46, xL = BR.x + BR.leader + BR.cfg.cardGapM + t * 1.1 * 0.4, hT = t * 1.1 * 1.45;
    out.add(card('NOT TO SCALE', t, xL, BR.zMid, 'LEFT'));
    const e = 0.2, lh = BR.cfg.explainLineHeightEm, nL = BR.cfg.explainLines.length, hE = e * 1.1 * (1.45 + lh * (nL - 1));   // one two-line plaque under the title, same left edge
    out.add(card(BR.cfg.explainLines.map((s) => s.replace('{mid}', midS).replace('{k}', ctx.K)), e, xL - (t - e) * 1.1 * 0.4,
      BR.zMid - hT / 2 - BR.cfg.explainGapM - hE / 2, 'LEFT', 'small', lh));
  } else {
    out.add(card('NOT TO SCALE', 0.46, -0.85, zm + 0.5, 'RIGHT'));
    out.add(card(`The middle ${midS} m are drawn ${ctx.K}× shorter. People and tools are true size.`, 0.2, -0.85, zm - 0.05, 'RIGHT', 'small'));
  }
  const zg = ctx.Z_FLOOR + ctx.G.heightM, capS = ctx.cfg.story.captionCardM ?? 0.19, capH = capS * 1.1 * 1.45, zRow = zg + (ctx.cfg.story.tunnelRowAboveCrownM ?? 0.3);
  const zCap = BR ? Math.min(zg + 1.05, BR.zBot - BR.cfg.tickLineM / 2 - BR.cfg.captionClearM - capH / 2) : zg + 1.05;   // keep clear of the bracket's bottom tick
  out.add(card(ST.caption || ctx.cfg.story.genericNoData, capS, -1.05, zCap, 'RIGHT', 'cut'));
  // the breakthrough caption shares one row with the west tunnel label (left end / right end, a clear gap between), no staggered overlap
  if (ctx.hasBreakthrough) out.add(card(ST.breakthrough.caption.replace('{from}', ST.incoming.fromShaft), capS, -1.05, BR ? zRow : zg + 0.62, 'RIGHT', 'cut'));
  const inc = ST.incoming ? NB.west && NB.west.id === ST.incoming.fromShaft ? NB.west : { id: ST.incoming.fromShaft, distM: null } : null;
  const westTxt = inc ? `← tunnel from shaft ${inc.id}${inc.distM ? ` (${inc.distM} m)` : ''}` : NB.west ? `← tunnel toward shaft ${NB.west.id}${NB.west.distM ? ` (${NB.west.distM} m)` : ''}` : '← tunnel continues';
  out.add(card(westTxt, 0.2, X0 + 0.5, zRow, 'LEFT', 'small'));   // nearer the ruler: room for the breakthrough card on the same row
  if (ST.outgoing) out.add(card('working face →', 0.17, ctx.G.eastEndX - 0.2, zg + 0.3, 'RIGHT', 'cut'));
  (ST.features || []).forEach((f, i) => out.add(card(f.caption, 0.17, -1.05, zg + 1.45 + 0.4 * i, 'RIGHT', 'cut')));
  if (ctx.showPlatforms) {
    const PL = ctx.cfg.platforms, ill = ctx.platformTag !== 'possible';
    out.add(card(ill ? PL.labelIllustrative : PL.label, 0.2, 0.78, ctx.zLand + 0.05, 'LEFT', ill ? '' : 'small'));   // On mode: the tag is in the model, every view
    const top = ctx.zLand + 0.05 + 0.2 * 1.1 * 1.45 / 2, edge = zd(ctx.C_BOT);   // r3: landing, ledge and card all below the compressed band
    ctx.landingCheck = { ringM: ctx.rings.at(-1) ?? null, bandEdgeM: ctx.C_BOT, cardTopDrawn: +top.toFixed(3), bandEdgeDrawn: +edge.toFixed(3), ok: top <= edge + 1e-6 };
  }
  const MPOS = { plumb: [0.95, zd(6)], rings: [0.95, zd(Math.min(23, ctx.depth - 6))], colours: [X1 - 0.6, zd(17)] };
  ctx.markers.forEach((k, i) => out.add(circledMarker(String(i + 1), ...MPOS[k])));
  // surface signs on the ranging poles (boards are in the kit; the text is per shaft)
  for (const [px, side] of [[ctx.cfg.signs.westX, 'west'], [ctx.cfg.signs.eastX, 'east']]) {
    const n = NB[side], y = ctx.cfg.signs.y, bx = px - (side === 'west' ? -1 : 1) * 1.05, zz = ctx.surf(px, y) + 2.05;
    const txt = n ? (side === 'west' ? `← to shaft ${n.id}${n.distM ? ` · ${n.distM} m` : ''}` : `shaft ${n.id}${n.distM ? ` · ${n.distM} m` : ''} →`) : 'end of the tunnel';
    const t = plaqueCanvas(2.3, 0.42, (g) => { g.fillStyle = '#efe6d2'; g.fillRect(0, 0, 2.3, 0.42); g.font = `600 0.24px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = CARD_INK; g.fillText(txt, 1.15, 0.225, 2.2); });
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(2.26, 0.39), new THREE.MeshStandardMaterial({ map: t, roughness: 0.85 }));
    pl.rotation.x = Math.PI / 2; pl.position.set(bx, y - 0.087, zz); pl.name = 'sign_' + side; pl.userData.label = true; out.add(pl);
  }
  if (ctx.FLOOR && ctx.FLOOR.F.label) out.add(card(ctx.FLOOR.F.label, 0.17, 0.35, ctx.Z_FLOOR - 0.3, 'LEFT', 'small'));
  if (ctx.CH && ctx.CH.label) out.add(card('← ' + ctx.CH.label, 0.17, -6.55, ctx.Z_FLOOR - 0.3, 'LEFT', 'small', 1.15,
    ctx.CH.faint ? { ink: ctx.CH.faint.cardInk, paper: ctx.CH.faint.cardPaper, dashed: true } : null));   // hypothetical: says so on the card; faint: pencil-grey ink, dashed edge
  if (ctx.landingShadow) out.add(landingShadow(ctx));
  return { merged, group: out };
}
function landingShadow(ctx) {   // contact shadow of the landing planks on the shaft wall below them
  const L = ctx.landingShadow, pos = [], uv = [], idx = [], n = 24, a0 = Math.asin(L.y0 / ctx.R), a1 = Math.PI - a0;
  for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n;
    for (const [v, z] of [[0, L.zTop - 0.26], [1, L.zTop + 0.005]]) { const r = shaftR(ctx, z, a) - 0.008; pos.push(r * Math.cos(a), r * Math.sin(a), z); uv.push(i / n, v); } }
  for (let i = 0; i < n; i++) { const k = 2 * i; idx.push(k, k + 2, k + 3, k, k + 3, k + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  const cv = document.createElement('canvas'); cv.width = 8; cv.height = 64; const c2 = cv.getContext('2d'); const gr = c2.createLinearGradient(0, 0, 0, 64);
  gr.addColorStop(0, '#fff'); gr.addColorStop(0.3, '#999'); gr.addColorStop(1, '#000'); c2.fillStyle = gr; c2.fillRect(0, 0, 8, 64);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0, alphaMap: new THREE.CanvasTexture(cv), transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide }));
  m.name = 'landing_shadow'; return m;
}
function drawKey(g, ctx, T) {
  // strip map (science r2): 13 main-line shafts over the explored ~310 m (~40 % of the strip), dashed westwards (unexplored),
  // P-7A / P-5A hollow on a dashed side branch (dry, never connected); dots from shafts.json modelPos.x
  const main = ctx.shafts.filter((s) => (s.role === 'main' || s.role === 'mother' || s.role === 'not-excavated') && s.modelPos);
  const side = ctx.shafts.filter((s) => s.role === 'auxiliary' && s.modelPos);
  const xs = main.map((s) => s.modelPos.x), mn = Math.min(...xs), mx = Math.max(...xs);
  const SX0 = 0.6, SX1 = 8.0, EX0 = SX1 - 0.4 * (SX1 - SX0), X = (v) => EX0 + (v - mn) / (mx - mn) * (SX1 - EX0), zm = 0.16;
  g.strokeStyle = '#2a1d0c'; g.lineWidth = 0.025; g.beginPath(); g.moveTo(EX0, zm); g.lineTo(SX1, zm); g.stroke();
  g.setLineDash([0.12, 0.1]); g.beginPath(); g.moveTo(SX0 + 0.1, zm); g.lineTo(EX0, zm); g.stroke();
  T(g, '←', SX0 - 0.05, zm, 0.16);
  // side branch
  const p0 = [X(mn), zm]; let prev = p0; g.lineWidth = 0.012;
  side.sort((a, b) => b.modelPos.x - a.modelPos.x).forEach((s, i) => {
    const q = [X(mn) - 0.26 * (i + 1), zm - 0.065 * (i + 1)];
    g.beginPath(); g.moveTo(...prev); g.lineTo(...q); g.stroke();
    g.setLineDash([]); g.fillStyle = '#c9a25a'; g.beginPath(); g.arc(q[0], q[1], 0.032, 0, 7); g.fill(); g.lineWidth = 0.012; g.stroke(); g.setLineDash([0.04, 0.035]);
    prev = q;
  });
  g.setLineDash([]);
  T(g, 'dry side channel (not connected)', prev[0] - 0.05, prev[1] - 0.06, 0.055, 500, 'right');
  for (const s of main) { const me = s.id === ctx.shaftId; g.fillStyle = me ? '#9a3a26' : '#2a1d0c'; g.beginPath(); g.arc(X(s.modelPos.x), zm, me ? 0.065 : 0.034, 0, 7); g.fill(); }
  const cur = main.find((s) => s.id === ctx.shaftId); if (cur) T(g, `${ctx.shaftId}: you are here`, X(cur.modelPos.x), zm - 0.1, 0.085);
  T(g, 'The tunnel is about 720 m long. Only the 310 m shown with dots has been explored.', 4.3, 0.36, 0.095);
  T(g, 'Water flows ← west, probably to a Roman villa below.', 4.3, 0.48, 0.095);
  const TXT_M = { plumb: 'No compass: two plumb lines hung down the shaft to set the tunnel\u2019s direction.',
    rings: `Rock rings narrow the shaft every few metres; they perhaps held resting landings (${ctx.cfg.platforms.plaqueSource}).`,
    colours: 'Colours as on the trail panel: blue is the sandstone, not water. The dark-blue line shows where the water seeped out while digging.' };
  const NUM = ['①', '②', '③'], ys = ctx.markers.length === 3 ? [0.62, 0.76, 0.9] : [0.66, 0.84];
  ctx.markers.forEach((k, i) => T(g, `${NUM[i]} ${TXT_M[k]}`, 4.3, ys[i], k === 'colours' || k === 'rings' ? 0.072 : 0.085));
}

// ---------------- section shader from STRATA (single config) ----------------
export function sectionGLSL(ctx) {
  const f = (v) => Number(v).toFixed(3), mid = ctx.C_TOP + (ctx.C_BOT - ctx.C_TOP) / ctx.K;
  const hex = (h) => { const c = new THREE.Color(h); return `vec3(${f(c.r)},${f(c.g)},${f(c.b)})`; };
  const sc = ctx.cfg.terrain.scarp[ctx.shaftId];
  const layers = ctx.strata.filter((L) => L.relativeTo !== 'surface');
  const body = layers.map((L) => {
    let e;
    if (L.pattern === 'sandstone') e = 'sand';
    else if (L.pattern === 'layered') e = `layered(zif, w, nA, nB, ${L.limestoneBedsM.length ? 'true' : 'false'})`;
    else if (L.pattern === 'marlbed') e = 'vec3(0.50,0.66,0.62)';
    else if (L.pattern === 'limestone') e = `mix(lime, vec3(0.55,0.70,0.88), 0.5*smoothstep(${f(L.baseM - 1.0)}, ${f(L.baseM - 0.15)}, dr))`;
    else e = 'marl';
    return `if (dr >= ${f(L.topM)}) c = ${e};`;
  }).join('\n    ');
  const L2 = layers.find((L) => L.pattern === 'layered');
  const beds = L2 ? [...L2.limestoneBedsM.map((d) => `li1 = mix(li1, vec3(0.93,0.90,0.80), bed(z, ${f(d)}, 0.05));`),
    ...L2.marlBedsM.map((d) => `li1 = mix(li1, vec3(0.50,0.66,0.62), bed(z, ${f(d)}, 0.10));`)].join('\n      ') : '';
  const soil = ctx.strata.find((L) => L.relativeTo === 'surface');
  return /* glsl */`
  float zdg(float d){ return d <= ${f(ctx.C_TOP)} ? -d : d <= ${f(ctx.C_BOT)} ? ${f(-ctx.C_TOP)} - (d - ${f(ctx.C_TOP)}) / ${f(ctx.K)} : ${f(-mid)} - (d - ${f(ctx.C_BOT)}); }
  float realDepth(float z){ float m = -z; return m <= ${f(ctx.C_TOP)} ? m : m <= ${f(mid)} ? ${f(ctx.C_TOP)} + (m - ${f(ctx.C_TOP)}) * ${f(ctx.K)} : ${f(ctx.C_BOT)} + (m - ${f(mid)}); }
  float bed(float z, float dc, float h){ return 1.0 - smoothstep(h * 0.7, h, abs(z - zdg(dc))); }
  vec3 layered(float z, vec3 w, float nA, float nB, bool b){
      vec3 li1 = mix(vec3(0.70,0.87,0.85), vec3(0.79,0.92,0.89), nA*0.4+nB*0.6);
      li1 = mix(li1, vec3(0.92,0.97,0.97), cellDot(w*vec3(4.0,22.0,4.0),0.14));
      ${beds}
      return li1; }
  vec3 sectionColor(vec3 w){
    float bx=w.x, by=-w.z, bz=w.y;
    float hs = ${f(ctx.cfg.terrain.slopeX)}*bx + ${f(ctx.cfg.terrain.slopeY)}*by ${sc ? `- ${f(sc.h)}*smoothstep(${f(sc.x0)}, ${f(sc.x1)}, bx)` : ''};
    float wob = (fbm(w*0.9)-0.5)*0.5;
    float drip = pow(abs(sin((bx+by)*1.4)),6.0)*0.45;
    float d = hs - bz + wob;
    float zif = bz + wob*0.25;
    float nA = fbm(w*0.7), nB = fbm(w*4.0);
    vec3 sand = mix(vec3(0.70,0.83,0.93), vec3(0.79,0.88,0.96), nA*0.4+nB*0.6);
    sand = mix(sand, vec3(0.52,0.68,0.84), 0.22*pow(0.5+0.5*sin(bz*8.0+nB*6.0),3.0)*nA);
    sand = mix(sand, vec3(0.97), max(cellDot(w*18.0,0.11), cellDot(w*7.0,0.08)));
    vec3 marl = mix(vec3(0.68,0.86,0.80), vec3(0.78,0.92,0.87), nA*0.4+nB*0.6);
    marl = mix(marl, vec3(0.95,0.98,0.96), cellDot(w*vec3(3.2,19.0,3.2),0.16));
    vec3 cov = mix(${hex(soil.color)}*0.98, vec3(0.98,0.92,0.82), nA*0.4+nB*0.6);
    cov = mix(cov, vec3(0.55,0.45,0.33), cellDot(w*6.0,0.12));
    vec3 hum = mix(vec3(0.16,0.10,0.05), vec3(0.32,0.21,0.12), nB);
    float fis = 1.0 - (1.0-smoothstep(0.004,0.009,abs(fbm(vec3(w.x*1.2, w.y*0.3, w.z*1.2)+vec3(5.0))-0.5)))*0.28;
    vec3 lime = vec3(0.93,0.90,0.81) * fis * (0.96 + 0.06*nB);
    float dr = realDepth(zif);
    vec3 c = sand;
    ${body}
    if (abs(zif-(${f(ctx.Z_IF)})) < 0.05) c = vec3(0.10,0.45,0.88);
    if (d - drip < ${f(soil.baseM)}) c = cov;
    if (d < 0.32) c = hum;
    c = pow(c, vec3(1.18)) * 0.97;
    c *= 0.94 + 0.12*nA;
    c *= 0.97 + 0.06*vnoise(w*150.0);
    float crk = abs(fbm(w*1.5+vec3(3.1))-0.5); float gate = smoothstep(0.63,0.68,fbm(w*0.45+vec3(9.0)));
    c *= 1.0 - 0.28*gate*(1.0-smoothstep(0.003,0.007,crk));
    return c;
  }`;
}
export { h13 };

// ---------------- is a point inside the dug cavity (shaft + galleries)? used by the figure wall test ----------------
export function cavityContains(ctx, x, y, z, tol = 0.03) {
  const [sw, se] = ctx.G.septum;
  if (z > ctx.Z_FLOOR + 1.0 && Math.hypot(x, y) < shaftR(ctx, z, Math.atan2(Math.max(y, 0), x)) + tol) return true;
  if (ctx.hasBreakthrough && x > sw - tol && x < se + tol) return inHole(ctx, y, z, tol);
  if (x > ctx.G.eastEndX + 0.25 || x < ctx.X0 + (ctx.G.westEndInsetM ?? 0.3) - 0.1) return false;
  if (y < -tol) return true;   // in front of the cut plane: open air
  const pr = profile(ctx, x, ctx.hasBreakthrough && x < sw);
  let wallY = -1, zmax = -1e9;
  for (let i = 0; i < pr.length - 1; i++) {
    const [y0, z0] = pr[i], [y1, z1] = pr[i + 1]; zmax = Math.max(zmax, z0, z1);
    const lo = Math.min(z0, z1), hi = Math.max(z0, z1);
    if (z >= lo - 1e-6 && z <= hi + 1e-6) wallY = Math.max(wallY, hi - lo < 1e-6 ? Math.max(y0, y1) : y0 + (y1 - y0) * (z - z0) / (z1 - z0));
  }
  if (z < ctx.Z_FLOOR - tol || z > zmax + tol) return false;
  if (wallY < 0) wallY = Math.max(...pr.map((p) => p[0]));
  return y <= wallY + tol;
}
