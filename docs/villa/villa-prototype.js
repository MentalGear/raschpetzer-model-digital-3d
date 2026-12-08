/* buildVillaModel(opts) -> THREE.Group in METRES. Front (portico) faces +Z, ground y=0, centred on main block.
   Typology: Portikusvilla mit Eckrisaliten (Gallia Belgica, 2nd c. AD). Hypothetical reconstruction.
   opts: {ghost:true, opacity:0.55, edges:true, enclosure:true, outbuildings:true, bath:true, mainW:36, mainD:15} */
function buildVillaModel(opts) {
  opts = Object.assign({ ghost: true, opacity: 0.55, edges: true, enclosure: true, outbuildings: true, bath: true, mainW: 36, mainD: 15 }, opts || {});
  const g = new THREE.Group(); g.name = 'villaModel';
  const mats = {};
  function mat(c) {
    if (!mats[c]) mats[c] = new THREE.MeshLambertMaterial({ color: c, transparent: opts.ghost,
      opacity: opts.ghost ? opts.opacity : 1, depthWrite: !opts.ghost, side: THREE.DoubleSide });
    return mats[c];
  }
  const WALL = 0xe6dccb, ROOF = 0xb5502f, STONE = 0xa89f91, WOOD = 0x8a6a45;
  function add(geo, c, x, y, z) {
    const m = new THREE.Mesh(geo, mat(c)); m.position.set(x, y, z); g.add(m);
    if (opts.edges) {
      const e = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 25),
        new THREE.LineBasicMaterial({ color: 0x5a4328, transparent: true, opacity: 0.8 }));
      e.position.copy(m.position); g.add(e);
    }
    return m;
  }
  function box(w, h, d, x, z, c, y0) { return add(new THREE.BoxGeometry(w, h, d), c || WALL, x, (y0 || 0) + h / 2, z); }
  // hipped roof (ridge inset by min(w,d)/2 -> pyramid if square)
  function hip(w, d, rise, over) {
    over = over == null ? 0.6 : over; w += 2 * over; d += 2 * over;
    const hw = w / 2, hd = d / 2, r = Math.min(hw, hd), rl = hw - r, rd = hd - r;
    const A = [-hw, 0, -hd], B = [hw, 0, -hd], C = [hw, 0, hd], D = [-hw, 0, hd];
    const R1 = [-rl, rise, -rd], R2 = [rl, rise, -rd], R3 = [rl, rise, rd], R4 = [-rl, rise, rd];
    const T = [[A, B, R2], [A, R2, R1], [B, C, R3], [B, R3, R2], [C, D, R4], [C, R4, R3], [D, A, R1], [D, R1, R4]];
    const p = []; T.forEach(t => t.forEach(v => p.push(v[0], v[1], v[2])));
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geo.computeVertexNormals(); return geo;
  }
  function gable(w, d, rise, over) { // gabled roof, ridge along X
    over = over == null ? 0.5 : over; w += 2 * over; d += 2 * over; const hw = w / 2, hd = d / 2;
    const p = [-hw,0,-hd, hw,0,-hd, hw,rise,0,  -hw,0,-hd, hw,rise,0, -hw,rise,0,
               hw,0,hd, -hw,0,hd, -hw,rise,0,   hw,0,hd, -hw,rise,0, hw,rise,0,
               -hw,0,hd, -hw,0,-hd, -hw,rise,0,  hw,0,-hd, hw,0,hd, hw,rise,0];
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geo.computeVertexNormals(); return geo;
  }
  const W = opts.mainW, D = opts.mainD, H = 6.0;
  // main block (centre z=0), portico on +Z side
  box(W, H, D, 0, 0, WALL);
  add(hip(W, D, 3.2, 0.7), ROOF, 0, H, 0);
  // corner risalits projecting 4.5 m to front, 7 m wide
  const RW = 7, RP = 4.5, RH = 7.0;
  [-1, 1].forEach(s => {
    const x = s * (W / 2 - RW / 2), z = D / 2 + RP / 2 - 0.5;
    box(RW, RH, RP + 1, x, z, WALL);
    add(hip(RW, RP + 1, 3.0, 0.6), ROOF, x, RH, z);
  });
  // portico between risalits: floor, 12 columns, lean-to roof
  const px0 = -(W / 2 - RW), px1 = W / 2 - RW, pz = D / 2 + RP - 0.5 - 0.3;
  box(px1 - px0, 0.5, 3.4, 0, D / 2 + 1.2, STONE);
  const nCol = 10;
  for (let i = 0; i <= nCol; i++) {
    const x = px0 + (px1 - px0) * i / nCol;
    add(new THREE.CylinderGeometry(0.28, 0.32, 4.6, 8), STONE, x, 0.5 + 2.3, pz);
  }
  box(px1 - px0, 0.4, 3.4, 0, D / 2 + 1.2, WOOD, 5.1); // entablature/roof plate
  // lean-to roof over portico (sloped slab)
  const lean = new THREE.Mesh(new THREE.BoxGeometry(px1 - px0 + 0.8, 0.25, 4.0), mat(ROOF));
  lean.position.set(0, 5.9, D / 2 + 1.1); lean.rotation.x = Math.atan2(1.0, 4.0); g.add(lean);
  // bath wing at back-east (hypocaust block + apse)
  if (opts.bath) {
    const bx = W / 2 + 4.5, bz = -D / 2 + 3.5;
    box(9, 4.2, 7, bx, bz, WALL);
    add(gable(9, 7, 2.2, 0.4), ROOF, bx, 4.2, bz);
    const apse = add(new THREE.CylinderGeometry(2.6, 2.6, 3.6, 10, 1, false, 0, Math.PI), WALL, bx + 4.5, 1.8, bz);
    apse.rotation.y = -Math.PI / 2 * 0 ; apse.geometry.rotateY(Math.PI / 2 * 0);
    box(0.9, 4.8, 0.9, bx - 3, bz - 3.4, STONE); // chimney / praefurnium stack
  }
  // pars rustica: enclosure wall + 2 barns
  if (opts.enclosure) {
    const EW = 70, ED = 55, cz = 8, t = 0.6, h = 2.2;
    box(EW, h, t, 0, cz - ED / 2, STONE); box(EW, h, t, 0, cz + ED / 2, STONE);
    box(t, h, ED, -EW / 2, cz, STONE); box(t, h, ED, EW / 2, cz, STONE);
  }
  if (opts.outbuildings) {
    [[-22, -2], [26, 14]].forEach((p, i) => {
      const w = i ? 16 : 20, d = 8;
      box(w, 4.0, d, p[0] - 8, p[1] - 14, WALL);
      add(gable(w, d, 2.8, 0.5), ROOF, p[0] - 8, 4.0, p[1] - 14);
    });
  }
  g.userData.footprint = { x: 70, z: 55 };   // enclosure extent in metres
  return g;
}
if (typeof module !== 'undefined') module.exports = buildVillaModel;
