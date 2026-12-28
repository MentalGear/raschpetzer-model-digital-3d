// Real-time "miniature diorama" look for the P5 model (three.js r187, same build as the app).
// Loads the Blender-exported p5_diorama.glb and adds, in the engine:
//   * painted-section shader for the cut faces (info-board palette, speckles/dashes, world-Y bands)
//   * matte "painted resin" variation on every material (world-space noise, slight saturation)
//   * warm key light with soft PCF shadows + hemisphere fill, model base table / backdrop
//   * post: physically-motivated depth-of-field (thin-lens CoC from the depth buffer, golden-angle
//     gather) focused on the shaft mouth = tilt-shift; saturation lift, warm grade, vignette.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/GLTFLoader.js';
import { OrbitControls } from 'three/addons/OrbitControls.js';
import { mergeGeometries, mergeVertices } from './vendor/utils/BufferGeometryUtils.js';
import { RoomEnvironment } from './vendor/jsm/environments/RoomEnvironment.js';
import { GTAOPass } from './vendor/jsm/postprocessing/GTAOPass.js';
import { MeshSurfaceSampler } from './vendor/jsm/math/MeshSurfaceSampler.js';
import * as DB from './diorama-build.js';

const Q = new URLSearchParams(location.search);
if (Q.has('headless')) document.body.classList.add('headless');
if (window.dioramaNoWebGL2) await new Promise(() => {});   // index.html already shows the "needs WebGL2" message
const MOBILE = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && matchMedia('(pointer: coarse)').matches);
const loadMsg = document.getElementById('loading-msg');
async function getJSON(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error('could not load ' + url + ' (HTTP ' + r.status + ')');
  return r.json();
}

// --- r4: everything below comes from data (data/diorama.json + data/shafts.json); Blender Z-up -> three Y-up: (x, y, z)b = (x, -z, y)t ---
// shafts.json is the app's own file (one source): ../data/shafts.json, also in the built site (scripts/build.mjs)
const [CFG, SHAFTS, KIT] = await Promise.all([getJSON('./data/diorama.json'), getJSON('../data/shafts.json'), getJSON('./kit_meta.json')]);
const PLAT = (Q.get('platforms') || 'auto').toLowerCase();
const ctx = DB.makeContext(CFG, SHAFTS, Q.get('shaft') || CFG.defaultShaft, PLAT, (Q.get('channel') || '').toLowerCase());   // ?channel=faint|on|off (default in diorama.json)
const FAINT = CFG.channel?.laid?.display?.faint;
ctx.faceTop = Math.max(...Array.from({ length: 181 }, (_, i) => ctx.surf(-9 + i * 0.1, 0))) + 0.6;
const C_TOP = ctx.C_TOP, C_BOT = ctx.C_BOT, C_K = ctx.K, zd = ctx.zd;
const STR = (p) => ctx.strata.find((L) => L.pattern === p);
const LI2_BASE = STR('sandstone').baseM, MARL_BEDS = STR('layered').marlBedsM, LIME_BEDS = STR('layered').limestoneBedsM;
const LIME_BAND = [STR('limestone').topM, STR('limestone').baseM];
const Z_FLOOR = ctx.Z_FLOOR, Z_IF = ctx.Z_IF, Z_BOT = ctx.Z_BOT, SOIL = 1.5, G_EAST = ctx.G.eastEndX;
{ const f = new FontFace('Inter', 'url(./fonts/Inter.woff2)'); await f.load(); document.fonts.add(f); }

const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.autoUpdate = false;   // the scene is static: the shadow map is drawn once and kept (invalidateShadows() on build, view, tier change)
let shadowsDirty = true;
const invalidateShadows = () => { shadowsDirty = true; };
renderer.shadowMap.type = THREE.VSMShadowMap;   // soft, wide penumbra (r187 PCF is a 5-tap kernel: noisy at large radii)
renderer.toneMapping = Q.get('tm') === 'aces' ? THREE.ACESFilmicToneMapping : THREE.AgXToneMapping;   // AgX: filmic roll-off, as the Cycles stills
renderer.toneMappingExposure = 0.95;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xcfc8bc);
const camera = new THREE.PerspectiveCamera(25, innerWidth / innerHeight, 0.5, 600);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = false;

// ---------------- lights ----------------
{ const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.2; }
const hemi = new THREE.HemisphereLight(0xf3ecdf, 0x5b4a36, 0.45);
scene.add(hemi);
const key = new THREE.DirectionalLight(0xffe2bf, 2.4);
key.position.set(34, 42, 30); key.target.position.set(0, -4, -4);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);   // per tier: applyTier()
Object.assign(key.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 10, far: 120 });
key.shadow.radius = 14; key.shadow.blurSamples = 16; key.shadow.bias = -0.0006; key.shadow.normalBias = 0.02;
scene.add(key, key.target);
const fill = new THREE.DirectionalLight(0xdde6ff, 0.6); fill.position.set(-45, 12, 20); scene.add(fill);
const rim = new THREE.DirectionalLight(0xfff0dc, 0.8); rim.position.set(-6, 40, -40); scene.add(rim);

// studio: table + backdrop sweep (not part of the glb)
const tableY = Z_BOT - 1.4;
{ // profile in (z, y): table from the front edge back to the tangent line, quarter circle, then wall
  const Rr = 30, zt = -50, prof = [];
  for (let z = 160; z > zt; z -= 15) prof.push([z, 0]);
  for (let i = 0; i <= 24; i++) { const a = (i / 24) * Math.PI / 2; prof.push([zt - Math.sin(a) * Rr, Rr - Math.cos(a) * Rr]); }
  for (let y = Rr + 15; y <= 240; y += 15) prof.push([zt - Rr, y]);
  const pos = [], col = [], idx = [], c0 = new THREE.Color(0x7c766b), c1 = new THREE.Color(0x9a9488), c2 = new THREE.Color(0x5e5a52), c = new THREE.Color();
  prof.forEach(([z, y], i) => {
    const t = Math.min(1, y / 150); c.copy(y < 1 ? c0.clone().lerp(c1, Math.max(0, Math.min(1, (40 - z) / 90))) : c1.clone().lerp(c2, t));
    for (const x of [-260, 260]) { pos.push(x, tableY - 0.05 + y, z); col.push(c.r, c.g, c.b); }
    if (i) { const a = 2 * i - 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  const studio = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.97, side: THREE.DoubleSide, envMapIntensity: 0.5 }));
  studio.receiveShadow = true; scene.add(studio);
}

// ---------------- shader snippets ----------------
const NOISE_GLSL = /* glsl */`
  float h13(vec3 p){ p = fract(p*0.3183099+0.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
  float vnoise(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.0-2.0*f);
    return mix(mix(mix(h13(i),h13(i+vec3(1,0,0)),f.x),mix(h13(i+vec3(0,1,0)),h13(i+vec3(1,1,0)),f.x),f.y),
               mix(mix(h13(i+vec3(0,0,1)),h13(i+vec3(1,0,1)),f.x),mix(h13(i+vec3(0,1,1)),h13(i+vec3(1,1,1)),f.x),f.y),f.z); }
  float fbm(vec3 p){ float a=0.5, s=0.0; for(int i=0;i<4;i++){ s+=a*vnoise(p); p*=2.03; a*=0.5; } return s; }
  float cellDot(vec3 p, float r){ vec3 i=floor(p); vec3 c=i+0.2+0.6*vec3(h13(i),h13(i+7.1),h13(i+3.3)); return step(length(p-c), r); }
  vec3 sat(vec3 c, float s){ float l=dot(c,vec3(0.2126,0.7152,0.0722)); return mix(vec3(l),c,s); }
`;
const ZD_GLSL = '';
const SECTION_GLSL = DB.sectionGLSL(ctx);   // strata from the single STRATA config

const DETAIL_GLSL = /* glsl */`
  varying vec3 vGrain;
  float vor(vec3 p){ vec3 i=floor(p), f=fract(p); float d=1.0;
    for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){ vec3 o=vec3(x,y,z);
      vec3 c=o+vec3(h13(i+o),h13(i+o+7.1),h13(i+o+3.3)); d=min(d,length(c-f)); } return d; }
  vec3 grainUV(vec3 w){ vec3 g=normalize(vGrain+1e-5); float al=dot(w,g); vec3 ac=w-g*al; return vec3(ac.x+ac.y*0.37, ac.z+ac.y*0.71, al); }
  // returns (height, colour multiplier) for the material kind
  vec2 detail(int kind, vec3 w){
    if (kind==1){ vec3 q=grainUV(w); float n=fbm(vec3(q.xy*35.0,q.z*2.0)); float l=smoothstep(0.62,0.7,fbm(vec3(q.xy*60.0,q.z*3.0)));
                  float crk = 1.0 - smoothstep(0.004, 0.012, abs(vnoise(vec3(q.xy*7.0, q.z*0.6)) - 0.5));
                  return vec2(n*0.7+l*0.3-crk*0.6, (0.8+0.4*n-0.3*l) * (1.0 - 0.55*crk)); }   // grain in the albedo + checks                                    // wood
    if (kind==2){ vec3 q=grainUV(w); float e=vor(vec3(q.xy*14.0,q.z*2.2)); float f=smoothstep(0.05,0.25,e);
                  return vec2(f+0.3*fbm(w*30.0), 0.45+0.65*f); }                                     // bark
    if (kind==3){ float c=vor(w*9.0), c2=vor(w*26.0); float h=0.6*c+0.4*c2+0.2*fbm(w*50.0);
                  return vec2(-h, 0.8+0.35*smoothstep(0.2,0.6,c2)-0.15*step(0.85,fbm(w*7.0))); }   // spoil crumbs
    if (kind==4){ float h=1.4*fbm(w*0.8)+0.45*fbm(vec3(w.x*0.33,w.y*3.0,w.z*0.33)*3.0)+0.3*fbm(w*3.5)+0.06*fbm(w*14.0);
                  return vec2(h, 0.95 + 0.1*fbm(vec3(w.x*0.33,w.y*3.0,w.z*0.33)*2.0)); }   // sculpted plaster + brush streaks along the bedding
    if (kind==5){ float h=vor(w*10.0)+0.5*fbm(w*60.0)+0.3*vnoise(w*150.0); return vec2(h, 0.55+0.5*smoothstep(0.2,0.9,h)); } // foam foliage, cavities dark
    if (kind==9){ vec3 q=grainUV(w); float ang=atan(q.y,q.x); float l=0.5+0.5*sin(q.z*90.0+ang*3.0); return vec2(l, 0.75+0.35*l); } // rope/wicker lay
    if (kind==6){ float f=fbm(vec3(w.x*16.0,w.y*1.8,w.z*16.0)); return vec2(f, 0.65+0.55*f); }      // cloth folds
    if (kind==7){ float h=fbm(w*9.0)+0.5*vor(w*5.0)+0.3*fbm(w*60.0); return vec2(h, 0.85+0.25*h); } // hewn rock
    if (kind==8){ float h=fbm(w*40.0); return vec2(h, 0.9+0.2*h); }                                   // flock ground
    return vec2(0.0, 1.0);
  }
  vec3 perturbN(vec3 sp, vec3 n, vec2 dH, float fd){
    vec3 sx=normalize(dFdx(sp)), sy=normalize(dFdy(sp)); vec3 r1=cross(sy,n), r2=cross(n,sx);
    float det=dot(sx,r1)*fd; vec3 g=sign(det)*(dH.x*r1+dH.y*r2); return normalize(abs(det)*n-g); }
`;
const KIND = { wood_oak: 1, wood_oak_x: 1, wood_weathered: 1, base_walnut: 1, thatch: 1, bark: 2, birch_bark: 2,
  spoil_sandstone: 3, sandstone_chunk: 3, section_paint: 4, rock_hewn: 7, ground_flock: 8, wicker: 9, rope_hemp: 9, floor_marl: 10, channel_ballast: 3, channel_ballast_faint: 3 };
const BUMP = { 1: 1.2, 2: 2.5, 3: 3.0, 4: 2.4, 5: 3.0, 6: 1.6, 7: 2.5, 8: 1.0, 9: 1.5 };

function paintify(mat, opts = {}) {
  // matte painted-resin: world-space paint variation + optional section/flock colour
  mat.roughness = Math.max(mat.roughness ?? 0.8, 0.6);
  mat.metalness = Math.min(mat.metalness ?? 0, 0.3);
  mat.onBeforeCompile = (sh) => {
    const kind = opts.kind || 0;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;\nvarying vec3 vGrain;\nattribute vec3 grain;\nvarying float vWear;' + (opts.flock ? '\nattribute float wear;' : ''))
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (opts.flock ? 'vWear = wear;' : 'vWear = 0.0;'))
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n{ vec4 wp = vec4(transformed,1.0);\n#ifdef USE_INSTANCING\n wp = instanceMatrix * wp;\n#endif\n vW = (modelMatrix * wp).xyz; }\nvGrain = grain;');
    if (opts.mask) sh.uniforms.tFaceMask = { value: FACE.tex };
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;\nvarying float vWear;\nuniform sampler2D tFaceMask;\nfloat holeGlow = 0.0;\nfloat wetK = 0.0;\nfloat inkK = 0.0;\n' + NOISE_GLSL + ZD_GLSL + SECTION_GLSL + DETAIL_GLSL)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        ${opts.faint ? `diffuseColor.rgb *= 1.0 - ${FAINT.outline.toFixed(2)} * smoothstep(0.55, 0.92, 1.0 - abs(dot(normal, normalize(vViewPosition))));   // graphite outline at the silhouettes` : ''}
        ${kind === 7 ? 'totalEmissiveRadiance += vec3(1.0, 0.55, 0.22) * 0.6 * holeGlow;   // r6: lamp light from the P5 side spills through the hole' : ''}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        ${kind === 7 ? 'roughnessFactor = mix(roughnessFactor, 0.3, wetK);' : ''}
        ${kind === 10 ? '#ifdef USE_COLOR\n roughnessFactor = mix(0.22, 0.88, smoothstep(0.06, 0.17, dot(vColor.rgb, vec3(0.3, 0.59, 0.11))));\n#endif' : ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec2 dd = detail(${kind}, vW); float fp = length(fwidth(vW)); float hb = dd.x * ${(BUMP[kind] || 0).toFixed(2)} * 0.05 * (1.0 - smoothstep(0.006, 0.03, fp));
          ${kind === 7 ? `{ float fx = vW.x - (${G_EAST.toFixed(3)} + 0.249*(vW.y - (${(Z_FLOOR + ctx.G.heightM / 2).toFixed(3)}))); float fr = smoothstep(-0.16, -0.04, fx) * step(vW.y, ${(Z_FLOOR + ctx.G.heightM + 0.3).toFixed(2)}) * step(${(Z_FLOOR - 0.1).toFixed(2)}, vW.y);
            float pk = smoothstep(0.0, 0.45, vor(vec3(vW.y*22.0, -vW.z*16.0, vW.x*3.0)));   // rows of 3-5 cm pick cups
            hb += fr * pk * 0.09 * (1.0 - smoothstep(0.006, 0.03, fp));
            float gw = step(${(Z_FLOOR - 0.1).toFixed(2)}, vW.y) * step(vW.y, ${(Z_FLOOR + ctx.G.heightM + 0.4).toFixed(2)}) * (1.0 - fr);
            hb += gw * 0.06 * smoothstep(0.05, 0.5, vor(vec3(vW.x*7.0 - vW.y*3.5, vW.y*11.0, -vW.z*7.0))) * (1.0 - smoothstep(0.006, 0.03, fp)); }` : ''}
          ${kind === 10 ? `{ float sc = vor(vec3(vW.x*5.5 - vW.z*3.0, -vW.z*9.0 + vW.x*1.5, vW.y*2.0));   // pick scars in the marl floor, trodden lumps
            hb += (0.07 * smoothstep(0.08, 0.55, sc) + 0.03 * fbm(vW*38.0)) * (1.0 - smoothstep(0.006, 0.03, fp)); }` : ''}
          normal = perturbN(-vViewPosition, normal, vec2(dFdx(hb), dFdy(hb)) * 20.0, faceDirection); }
        ${kind === 5 ? `{ float rim = 1.0 - abs(dot(normal, normalize(vViewPosition)));
          if (vnoise(vW * 22.0) < rim * 0.85 - 0.1) discard;                          // foam fringe
          vec3 wn = (vec4(normal, 0.0) * viewMatrix).xyz;
          diffuseColor.rgb *= 1.0 + 0.12 * smoothstep(0.4, 0.8, wn.y); }` : ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        ${opts.section ? 'diffuseColor.rgb = pow(sectionColor(vW), vec3(2.2));' : ''}
        ${opts.mask ? `{ vec4 mk = texture2D(tFaceMask, vec2((vW.x - (${ctx.X0.toFixed(2)})) / ${FACE.W.toFixed(3)}, (vW.y - (${Z_BOT.toFixed(3)})) / ${FACE.H.toFixed(3)}));
            float dr0 = realDepth(vW.y);
            vec3 rockC = (dr0 < ${LI2_BASE.toFixed(1)} ? vec3(0.40,0.31,0.19) : vec3(0.50,0.47,0.40)) * (0.8 + 0.4*fbm(vW*7.0)) * (0.85 + 0.3*fbm(vW*31.0));
            float rz = smoothstep(0.3, 0.4, mk.r), crev = smoothstep(0.6, 0.68, mk.r) * (1.0 - smoothstep(0.86, 0.94, mk.r)), lip = smoothstep(0.9, 0.97, mk.r);
            vec2 uv0 = vec2((vW.x - (${ctx.X0.toFixed(2)})) / ${FACE.W.toFixed(3)}, (vW.y - (${Z_BOT.toFixed(3)})) / ${FACE.H.toFixed(3)}), tx = vec2(${FACE.texel[0].toExponential(4)}, ${FACE.texel[1].toExponential(4)}) * 4.0;
            vec2 gO = -vec2(texture2D(tFaceMask, uv0 + vec2(tx.x, 0.0)).g - texture2D(tFaceMask, uv0 - vec2(tx.x, 0.0)).g,
                            texture2D(tFaceMask, uv0 + vec2(0.0, tx.y)).g - texture2D(tFaceMask, uv0 - vec2(0.0, tx.y)).g);   // towards the opening
            float lit = length(gO) > 1e-3 ? max(0.0, dot(normalize(gO), vec2(0.63, 0.78))) : 0.0;
            diffuseColor.rgb = mix(diffuseColor.rgb, rockC, rz);                 // hewn rock for ~8 cm along every opening
            diffuseColor.rgb *= 1.0 - 0.3*crev;                                  // 1-px crevice (>= 0.7 x wall)
            diffuseColor.rgb *= mix(1.0, 0.92 + 0.55*lit, lip);                  // lit bevel lip on edges facing the key light
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012,0.010,0.008), mk.b * 0.92); inkK = mk.b; }` : ''}
        ${opts.flock ? `diffuseColor.rgb *= mix(vec3(0.85,0.85,0.7), vec3(1.05,1.0,0.9), fbm(vW*2.2)) * (0.85+0.3*vnoise(vW*30.0));
          { float wr = clamp(pow(vWear,0.7)*(0.6+0.8*fbm(vW*2.2)),0.0,1.0);
            vec3 dirt = mix(vec3(0.16,0.10,0.05), vec3(0.30,0.22,0.12), fbm(vW*14.0));
            diffuseColor.rgb = mix(diffuseColor.rgb, dirt, wr); }` : ''}
        diffuseColor.rgb *= detail(${kind}, vW).y;
        ${kind === 7 ? `{ // hewn walls follow the same geology: marl beds, limestone band at gallery level, marl floor, wet seep line
          float zj = vW.y + (fbm(vW*3.0)-0.5)*0.06; float dr = realDepth(zj);
          if (dr < ${LI2_BASE.toFixed(1)}) diffuseColor.rgb = vec3(0.45,0.36,0.22) * (0.85 + 0.3*fbm(vW*5.0)) * mix(vec3(1.0), vec3(0.88,0.9,0.95), smoothstep(0.55,0.75,fbm(vW*2.0)))
                                           * (0.84 + 0.32*fbm(vec3(vW.x*14.0, vW.y*9.0, vW.z*14.0)));   // #b49a6c sandstone, pick marks (no regular bands)
          vec3 marlC = vec3(0.21,0.25,0.19) * (0.85+0.3*fbm(vW*12.0));
          ${MARL_BEDS.map((d) => `diffuseColor.rgb = mix(diffuseColor.rgb, marlC*1.3, bed(zj, ${d.toFixed(1)}, 0.10));`).join(' ')}
          if (dr >= ${LIME_BAND[0].toFixed(2)}) diffuseColor.rgb = vec3(0.50,0.47,0.40) * (0.8 + 0.4*fbm(vW*7.0)) * (0.95 + 0.1*smoothstep(0.3, 0.7, fract(vW.x*4.0 + vW.y*2.5 + 1.5*fbm(vW*3.0))));   // buff-grey limestone with oblique chisel bands
          diffuseColor.rgb *= mix(1.0, 0.55, smoothstep(${(LIME_BAND[1] - 0.5).toFixed(2)}, ${LIME_BAND[1].toFixed(2)}, dr));
          if (dr >= ${LIME_BAND[1].toFixed(2)}) diffuseColor.rgb = marlC;
          float fx = vW.x - (${G_EAST.toFixed(3)} + 0.249*(vW.y - (${(Z_FLOOR + ctx.G.heightM / 2).toFixed(3)}))), fresh = smoothstep(-0.16, -0.04, fx);   // the working face
          if (dr >= ${LIME_BAND[0].toFixed(2)} && fresh < 0.99) {   // r6 (critic r5): no masonry; 3 broken bedding planes with a slight dip + pick scars
            float jj = 1.0;
            for (int k = 0; k < 3; k++) {
              float zb = ${Z_FLOOR.toFixed(3)} + 0.52 + 0.5*float(k) + 0.08*h13(vec3(float(k), 3.0, 1.0)) + 0.025*vW.x + 0.03*(vnoise(vec3(vW.x*0.6, float(k)*5.0, -vW.z*0.6)) - 0.5)*2.0;
              float on = smoothstep(0.38, 0.5, vnoise(vec3(vW.x*0.45 + float(k)*7.3, float(k)*2.1, -vW.z*0.45)));     // breaks every 1-3 m
              float w = 0.012 + 0.008*vnoise(vec3(vW.x*3.0, float(k), 2.0));
              jj = min(jj, 1.0 - on * (1.0 - smoothstep(w*0.5, w, abs(vW.y - zb))) * (0.35 + 0.3*h13(vec3(float(k), floor(vW.x*0.7), 4.0))));
            }
            float sc = vor(vec3(vW.x*7.0 - vW.y*3.5, vW.y*11.0, -vW.z*7.0));                                         // diagonal pick scars
            diffuseColor.rgb *= mix(1.0, jj * (0.9 + 0.14*smoothstep(0.05, 0.45, sc)), 1.0 - fresh);
          }
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.43,0.40,0.33) * (0.85 + 0.3*fbm(vW*11.0)), fresh * step(${(LIME_BAND[0] - 0.3).toFixed(2)}, dr) * step(dr, ${(LIME_BAND[1] + 0.25).toFixed(2)}));   // fresh, greyer rock #b0a891
          { float sx = vW.x - 3.32, sz = vW.y - (${(Z_FLOOR + 1.1).toFixed(3)});   // lamp soot (B p.29)
            if (sz > 0.0 && sz < 0.55) diffuseColor.rgb *= 1.0 - 0.75*exp(-pow(sx/(0.06+0.16*sz), 2.0))*(1.0 - sz/0.55)*smoothstep(-0.3, -0.5, vW.z); }
          { float hy = (-vW.z - ${ctx.G.hole.y.toFixed(2)}) / ${ctx.G.hole.ry.toFixed(2)}, hz = (vW.y - (${(Z_FLOOR + ctx.G.hole.z).toFixed(3)})) / ${ctx.G.hole.rz.toFixed(2)};
            if (${ctx.hasBreakthrough ? 'true' : 'false'} && vW.x > ${(ctx.G.septum[0] - 0.06).toFixed(2)} && vW.x < ${(ctx.G.septum[1] + 0.06).toFixed(2)} && hy*hy + hz*hz < 1.5) { diffuseColor.rgb *= 0.45; holeGlow = smoothstep(${ctx.G.septum[0].toFixed(2)}, ${(ctx.G.septum[1] + 0.05).toFixed(2)}, vW.x); } }
          { float zr = vW.y - (${Z_FLOOR.toFixed(3)}), zs = vW.y - (${Z_IF.toFixed(3)});   // seepage (B p.28): wet fissure line on both walls, runs down to the floor
            float sl = 0.08 + 0.42 * vnoise(vec3(vW.x*9.0, 2.0, vW.z*9.0));   // each wet streak runs a different way down
            float st = smoothstep(0.5, 0.78, vnoise(vec3(vW.x*13.0, vW.y*0.9, vW.z*13.0))) * (1.0 - smoothstep(-0.02, 0.06, zs)) * smoothstep(-sl - 0.06, -sl + 0.04, zs);
            wetK = step(-0.05, zr) * clamp(max(st * 0.85, max(0.85*exp(-zs*zs/0.0016) * smoothstep(0.35, 0.6, vnoise(vec3(vW.x*4.0, 1.0, vW.z*4.0))), 0.8*(1.0 - smoothstep(0.02, 0.14, zr)))), 0.0, 1.0);
            diffuseColor.rgb *= mix(1.0, 0.52, wetK); }
          diffuseColor.rgb *= mix(0.05, 1.0, smoothstep(${(ctx.X0 + 0.3).toFixed(2)}, ${(ctx.X0 + ctx.G.westFadeM).toFixed(2)}, vW.x));   // P4 tunnel fades into the dark
        }` : ''}
        ${opts.section ? 'diffuseColor.rgb *= detail(4, vW).y;' : `diffuseColor.rgb *= 0.9 + 0.2*fbm(vW*${opts.scale || '3.0'});`}
        ${opts.faint ? `{ // hypothetical channel, 'faint' setting: a pencil reconstruction, desaturated and washed toward pale paper grey
          float fl = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(fl), ${FAINT.desaturate.toFixed(2)});
          diffuseColor.rgb = mix(diffuseColor.rgb, pow(vec3(${new THREE.Color(FAINT.paper).toArray().map((c) => c.toFixed(3)).join(', ')}), vec3(2.2)) * (${FAINT.toneLow.toFixed(2)} + ${FAINT.toneGain.toFixed(2)} * fl), ${FAINT.wash.toFixed(2)}); }` : ''}
        ${opts.fade ? `diffuseColor.rgb *= mix(0.05, 1.0, smoothstep(${(ctx.X0 + 0.3).toFixed(2)}, ${(ctx.X0 + ctx.G.westFadeM).toFixed(2)}, vW.x));   // fades into the dark with the P4 tunnel` : ''}`);
  };
  if (opts.mask) { mat.alphaMap = FACE.tex; mat.alphaTest = 0.5; }
  mat.customProgramCacheKey = () => JSON.stringify(opts);
  mat.needsUpdate = true;
}

// ---------------- load + merge by material ----------------
const stat = document.getElementById('stat');
let modelReady = false;
const glbURL = Q.get('glb') || './p5_kit.glb';
// ---- engine-built, data-driven geometry (diorama-build.js) ----
const ENG = new THREE.Group(); ENG.rotation.x = -Math.PI / 2;
const T0 = performance.now();
const terrainMesh = DB.buildTerrain(ctx), heapMesh = DB.buildHeap(ctx), shaftMesh = DB.buildShaft(ctx), galMeshes = DB.buildGalleries(ctx);
const FLOOR = DB.buildFloor(ctx), STOCK = DB.buildStockpile(ctx) || [], CHAN = DB.buildChannel(ctx);   // construction-time floor: wet marl skin + seepage water; channel stones
const FACES = DB.buildFaces(ctx), FIT = DB.buildShaftFittings(ctx, KIT), TXT = DB.buildBaseAndText(ctx);
const FACE = DB.faceMask(ctx);
[terrainMesh, heapMesh, shaftMesh, ...galMeshes, ...(FLOOR ? [FLOOR.skin] : []), ...STOCK, ...(CHAN ? CHAN.meshes : []), ...FACES.sides, ...FIT.meshes, ...TXT.merged, DB.buildBackstop(ctx)].forEach((m) => ENG.add(m));
const WATER_T = { value: 0 };
if (FLOOR) { FLOOR.water.material = waterMaterial(); FLOOR.water.receiveShadow = true; FLOOR.water.renderOrder = 2;
  const wg = new THREE.Group(); wg.rotation.x = -Math.PI / 2; wg.add(FLOOR.water); scene.add(wg); }
// seepage water as miniature resin: dark, glossy (clear coat), slightly see-through, with ripples that stream west and
// chevrons pointing downstream (uv.x = metres downstream, uv.y = across the runnel); pools only shimmer
function waterMaterial() {
  const m = new THREE.MeshPhysicalMaterial({ color: 0x45473a, roughness: 0.05, metalness: 0.0, clearcoat: 1.0, clearcoatRoughness: 0.02,
    transparent: true, opacity: 0.72, envMapIntensity: 14.0, depthWrite: true });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = WATER_T;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float flow;\nvarying float vFlow;\nvarying vec2 vFu;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFlow = flow; vFu = uv;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTime;\nvarying float vFlow;\nvarying vec2 vFu;\nfloat wSheen = 0.0;\n' + NOISE_GLSL +
      `vec3 perturbW(vec3 sp, vec3 n, vec2 dH, float fd){ vec3 sx=normalize(dFdx(sp)), sy=normalize(dFdy(sp)); vec3 r1=cross(sy,n), r2=cross(n,sx);
        float det=dot(sx,r1)*fd; vec3 g=sign(det)*(dH.x*r1+dH.y*r2); return normalize(abs(det)*n-g); }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { float u = vFu.x, v = vFu.y, t = uTime;
          float streak = vnoise(vec3((u - t*0.35)*5.0, v*9.0, 1.3)) + 0.5*vnoise(vec3((u - t*0.5)*11.0, v*21.0, 4.1));
          float run = smoothstep(0.5, 0.9, vFlow);
          float chev = sin((u + abs(v)*0.07)*(70.0 + 25.0*vnoise(vec3(u*2.0, 0.0, 3.0))) - t*7.0) * smoothstep(1.0, 0.25, abs(v)) * 0.5 * smoothstep(0.35, 0.75, vnoise(vec3(u*3.0 - t, v*2.0, 8.0))) * run;   // broken V ripples pointing downstream
          float still = vnoise(vec3(vFu*14.0, t*0.2)) * 0.6;
          float h = mix(still, streak*0.6 + chev*0.35, clamp(vFlow, 0.0, 1.0)) * 0.006;
          normal = perturbW(-vViewPosition, normal, vec2(dFdx(h), dFdy(h)) * 60.0, faceDirection);
          diffuseColor.rgb *= (0.9 + 0.25*vnoise(vec3(vFu*6.0, 2.0))) * mix(0.55, 1.0, run);   // standing water reads darker (deeper, clear over dark mud)
          diffuseColor.rgb += vec3(0.10, 0.10, 0.085) * smoothstep(0.95, 1.3, streak) * clamp(vFlow, 0.0, 1.0) * smoothstep(1.0, 0.4, abs(v));   // pale drift lines along the flow
          wSheen = (0.25 + 0.75 * pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 3.0)) * mix(0.12 + 1.4 * smoothstep(0.62, 0.9, vnoise(vec3(vFu*7.0, 6.0 + t*0.15))), 0.7 + 0.6 * smoothstep(0.6, 1.2, streak), run)   // pools: dark mirror with a few bright reflections
                 + 1.2 * smoothstep(0.8, 0.95, vnoise(vec3((u - t*0.6)*26.0, v*7.0, 5.0))) * run * smoothstep(1.0, 0.3, abs(v)); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += vec3(0.30, 0.29, 0.26) * wSheen;   // resin sheen: the lit tunnel mirrored in the wet surface (stays readable without a light above it)`);
  };
  return m;
}
const TXTG = new THREE.Group(); TXTG.rotation.x = -Math.PI / 2; TXTG.add(TXT.group); scene.add(TXTG);
if (CHAN) TXTG.add(CHAN.section);   // cut faces of the laid channel, in the cut plane
{ const fm = new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(0.521, 0.716, 0.888), roughness: 0.55 });
  paintify(fm, { section: true, kind: 4, mask: true }); FACES.front.material = fm; FACES.front.castShadow = FACES.front.receiveShadow = true;
  FACES.front.userData.label = 'ink';   // the painted ruler and bracket are labels (inkK: the mask's ink channel)
  const fg = new THREE.Group(); fg.rotation.x = -Math.PI / 2; fg.add(FACES.front); scene.add(fg); }
const buildMs = performance.now() - T0;
// ---- figure contact check against the engine's own terrain / heap / gallery floor (analytic, same functions as the meshes) ----
const FEET = []; let KITROOT = null;
// diorama.json figures: names as in the kit (Blender); three's loader drops '.', ':', '/', '[' and ']' from node names
const kitName = (s) => s.replace(/\s/g, '_').replace(/[\[\]\.:\/]/g, '');
const nameIn = (name, list) => (list || []).some((s) => name.startsWith(kitName(s)));
const carried = (root, id, figCfg) => root.children.filter((n) => !n.userData.fig && nameIn(n.name, figCfg?.holds?.[id]));
// figure / prop placement fixes (diorama.json figures.adjust, round 3 overlap audit): move in the engine frame (x east, y into
// the block, z up), turn figures about the vertical through their origin (held props go along), swing a held prop about the
// top of its bounding box so its bottom moves away from the holder. Surface props are re-seated on the terrain.
function applyAdjust(root, figCfg) {
  const A = figCfg?.adjust || {}, bb = new THREE.Box3(), up = new THREE.Vector3(0, 1, 0);
  for (const [nm, a] of Object.entries(A)) {
    if (nm.startsWith('_') || (a.shafts && !a.shafts.includes(ctx.shaftId))) continue;
    const n = root.children.find((c) => c.name === kitName(nm)); if (!n) continue;
    const group = [n, ...(n.userData.fig ? carried(root, n.userData.fig, figCfg) : []), ...root.children.filter((c) => nameIn(c.name, a.with))];
    if (a.rotDeg) { const q = new THREE.Quaternion().setFromAxisAngle(up, THREE.MathUtils.degToRad(a.rotDeg)), o = n.position.clone();
      group.forEach((g) => { g.position.sub(o).applyQuaternion(q).add(o); g.quaternion.premultiply(q); }); }
    if (a.swingOutDeg && a.from) {   // pivot 'top' (default): the bottom swings away from the holder; 'bottom': the top does
      const f = root.children.find((c) => c.userData.fig === a.from), top = a.pivot !== 'bottom'; bb.makeEmpty(); group.forEach((g) => { g.updateMatrixWorld(true); bb.expandByObject(g); });
      const piv = new THREE.Vector3((bb.min.x + bb.max.x) / 2, top ? bb.max.y : bb.min.y, (bb.min.z + bb.max.z) / 2), d = piv.clone().sub(f.position); d.y = 0;
      const q = new THREE.Quaternion().setFromAxisAngle(up.clone().cross(d).normalize(), THREE.MathUtils.degToRad(top ? -a.swingOutDeg : a.swingOutDeg));
      group.forEach((g) => { g.position.sub(piv).applyQuaternion(q).add(piv); g.quaternion.premultiply(q); }); }
    if (a.slide) { n.updateMatrixWorld(true); let g = null; n.traverse((o) => { if (o.isMesh && !g) g = o.geometry; }); g.computeBoundingBox();
      const sz = g.boundingBox.getSize(new THREE.Vector3()), ax = sz.x >= sz.y && sz.x >= sz.z ? 0 : sz.y >= sz.z ? 1 : 2;
      const dir = new THREE.Vector3().setFromMatrixColumn(n.matrixWorld, ax).normalize().multiplyScalar(a.slide);   // along the haft: the grip stays on it
      n.position.add(dir); }
    if (a.rotAbout) {   // turn about an engine-frame axis through a point [x, y, height above the gallery floor] (a held tool brought into the hand)
      const R = a.rotAbout, B = ([x, y, z]) => new THREE.Vector3(x, z, -y), piv = B([R.pivot[0], R.pivot[1], Z_FLOOR + R.pivot[2]]);
      const q = new THREE.Quaternion().setFromAxisAngle(B(R.axis).normalize(), THREE.MathUtils.degToRad(R.deg));
      group.forEach((o) => { o.position.sub(piv).applyQuaternion(q).add(piv); o.quaternion.premultiply(q); }); }
    if (a.layFlat) {   // a tool set down: its long axis turned horizontal (heading from east, toward +y), rolled about that axis, resting on the floor at [x, y]
      n.updateMatrixWorld(true); let g = null; n.traverse((o) => { if (o.isMesh && !g) g = o.geometry; }); g.computeBoundingBox();
      const sz = g.boundingBox.getSize(new THREE.Vector3()), ax = sz.x >= sz.y && sz.x >= sz.z ? 0 : sz.y >= sz.z ? 1 : 2;
      const L = a.layFlat, hd = THREE.MathUtils.degToRad(L.headingDeg || 0), from = new THREE.Vector3().setFromMatrixColumn(n.matrixWorld, ax).normalize();
      const to = new THREE.Vector3(Math.cos(hd), 0, -Math.sin(hd));
      const q = new THREE.Quaternion().setFromUnitVectors(from, to).premultiply(new THREE.Quaternion().setFromAxisAngle(to, THREE.MathUtils.degToRad(L.rollDeg || 0)));
      bb.makeEmpty(); group.forEach((o) => { o.updateMatrixWorld(true); bb.expandByObject(o); }); const c = bb.getCenter(new THREE.Vector3());
      group.forEach((o) => { o.position.sub(c).applyQuaternion(q).add(c); o.quaternion.premultiply(q); o.updateMatrixWorld(true); });
      bb.makeEmpty(); group.forEach((o) => bb.expandByObject(o)); const c2 = bb.getCenter(new THREE.Vector3()), [tx, ty] = L.at;
      const zf = Z_FLOOR + DB.floorH(ctx, tx, ty) - (L.sinkM ?? 0.01);
      group.forEach((o) => { o.position.x += tx - c2.x; o.position.z += -ty - c2.z; o.position.y += zf - bb.min.y; }); }
    if (a.move) { const [dx, dy, dz = 0] = a.move, x0 = n.position.x, y0 = -n.position.z;
      const dg = n.userData.anchor === 'surface' && !n.userData.fig ? ctx.groundZ(x0 + dx, y0 + dy) - ctx.groundZ(x0, y0) : 0;
      group.forEach((g) => { g.position.x += dx; g.position.z -= dy; g.position.y += dz + dg; }); }
    group.forEach((g) => g.updateMatrixWorld(true));
  }
}
// loose stones and chips (diorama.json figures.pushAside: name prefixes) that a figure stands in are pushed aside, horizontally
// away from the figure, in 2 cm steps until clear (at most 40 cm); surface stones are re-seated on the terrain
function pushAside(root, figCfg) {
  const list = figCfg?.pushAside; if (!list) return [];
  const figs = root.children.filter((n) => n.userData.fig).map((n) => { const pts = figPoints(n, 2); return { n, pts, box: new THREE.Box3().setFromPoints(pts) }; });
  const moved = [], inv = new THREE.Matrix4(), lp = new THREE.Vector3();
  const hits = (o, F) => { const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox(); o.updateMatrixWorld(true);
    if (!g.boundingBox.clone().applyMatrix4(o.matrixWorld).intersectsBox(F.box)) return false;
    const c = g.boundingBox.getCenter(new THREE.Vector3()), h = g.boundingBox.getSize(new THREE.Vector3()).multiplyScalar(0.5).addScalar(0.005); inv.copy(o.matrixWorld).invert();
    return F.pts.some((p) => { lp.copy(p).applyMatrix4(inv).sub(c); return (lp.x / h.x) ** 4 + (lp.y / h.y) ** 4 + (lp.z / h.z) ** 4 < 1; }); };
  for (const n of root.children) { if (n.userData.fig || !nameIn(n.name, list)) continue;
    const meshes = []; n.traverse((o) => { if (o.isMesh) meshes.push(o); });
    for (const F of figs) { if (!meshes.some((o) => hits(o, F))) continue;
      const d = new THREE.Vector3(n.position.x - F.n.position.x, 0, n.position.z - F.n.position.z); if (d.lengthSq() < 1e-6) d.set(1, 0, 0); d.normalize().multiplyScalar(0.02);
      const x0 = n.position.x, y0 = -n.position.z; let k = 0;
      while (k++ < 20 && meshes.some((o) => hits(o, F))) { n.position.add(d); n.updateMatrixWorld(true); }
      if (n.userData.anchor === 'surface') { n.position.y += ctx.groundZ(n.position.x, -n.position.z) - ctx.groundZ(x0, y0); n.updateMatrixWorld(true); }
      moved.push(n.name); }
  }
  return moved;
}
function checkFigures(root, figCfg) {
  const res = {}, v = new THREE.Vector3(), bb = new THREE.Box3();
  // what a figure stands on besides the terrain (planks at the mouth): their top faces count as ground under the feet
  // standsOn: exact kit node names, never a prefix
  const decks = (id) => root.children.filter((c) => (figCfg?.standsOn?.[id]?.nodes || []).some((s) => c.name === kitName(s))).map((c) => { c.updateMatrixWorld(true); return new THREE.Box3().setFromObject(c); });
  root.children.filter((n) => n.userData.fig).forEach((n) => {
    n.updateMatrixWorld(true);
    const feet = [], body = [];
    n.traverse((o) => { if (!o.isMesh) return; const P = o.geometry.attributes.position, step = /_shoe_m/.test(o.name) ? 1 : 7;
      for (let i = 0; i < P.count; i += step) { v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); (/_shoe_m/.test(o.name) ? feet : body).push(v.clone()); } });
    const onGround = n.userData.support === 'ground', D = decks(n.userData.fig);
    const deck = (p) => Math.max(-1e9, ...D.filter((b) => p.x > b.min.x && p.x < b.max.x && p.z > b.min.z && p.z < b.max.z).map((b) => b.max.y));
    const sup = (p) => onGround ? Math.max(ctx.groundZ(p.x, -p.z), deck(p)) : Z_FLOOR;            // floor: rock floor under the trodden mud
    let low = feet.reduce((a, b) => (b.y - sup(b) < a.y - sup(a) ? b : a));
    let gap = low.y - sup(low), moved = 0;
    const lift = (dy) => { [n, ...carried(root, n.userData.fig, figCfg)].forEach((g) => { g.position.y += dy; g.updateMatrixWorld(true); });
      feet.forEach((p) => p.y += dy); body.forEach((p) => p.y += dy); };
    if (onGround && Math.abs(gap) > 0.004) { moved = -gap + 0.003; lift(moved); gap = 0.003; }
    if (!onGround && figCfg?.mudOkM !== undefined) {   // floor figures stand in the trodden mud (2-6 cm on the rock): at most mudOkM deep
      const deep = Math.max(...feet.map((p) => Z_FLOOR + DB.floorH(ctx, p.x, -p.z) - p.y));
      if (deep > figCfg.mudOkM) { moved = deep - figCfg.mudOkM; lift(moved); gap += moved; } }
    const sunk = feet.filter((p) => p.y < sup(p) - 0.02).length;
    const inside = body.filter((p) => p.y < sup(p) - 0.02).length;
    let walls = 0;
    if (!onGround) for (const p of body) if (!DB.cavityContains(ctx, p.x, -p.z, p.y, 0.03)) walls++;
    const ok = gap >= -0.02 && gap <= 0.06 && sunk <= 0.03 * feet.length && inside === 0 && walls === 0;
    res[n.userData.fig] = { support: n.userData.support, foot_gap_m: +gap.toFixed(3), settled_m: +moved.toFixed(3), feet_sunk: `${sunk}/${feet.length}`,
      body_in_ground: `${inside}/${body.length}`, body_through_walls: onGround ? '-' : `${walls}/${body.length}`, ok };
    const c = feet.reduce((a, b) => a.add(b), new THREE.Vector3()).multiplyScalar(1 / feet.length); FEET.push(c);
  });
  return res;
}
// ---- overlap check (round 3): figure vs figure and figure vs prop, as bounding volumes ----
// Figure vs figure: any vertex of one figure closer than FIG_CLEAR to a vertex of another (both full meshes, spatial hash).
// Figure vs prop: figure vertices inside a prop's rounded local box (superellipsoid |x/a|^4+|y/b|^4+|z/c|^4 < 1, so cylinders
// and rocks are not over-reported at the box corners). Props = every other kit node plus the engine-built ladders, landing,
// ropes, plumb cords and channel / stockpile stones. A figure's own held props (diorama.json figures.holds) and what it stands
// on are exempt. Floor figures: feet sunk deeper than MUD_SINK into the trodden-mud skin are reported too.
const FIG_CLEAR = 0.02, MUD_SINK = 0.035, CUT_TOL = 0.01;
function figPoints(n, step = 1) {
  const pts = [], v = new THREE.Vector3(); n.updateMatrixWorld(true);
  n.traverse((o) => { if (!o.isMesh) return; const P = o.geometry.attributes.position, part = o.name.replace(/^.*?_(?=[a-z]+_m)/, '');
    for (let i = 0; i < P.count; i += step) { const q = v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld).clone(); q.part = part; pts.push(q); } });
  return pts;
}
function overlapCheck(root, engProps, figCfg) {
  const holds = figCfg?.holds || {}, grips = figCfg?.grips || {};
  const figs = root.children.filter((n) => n.userData.fig).map((n) => {
    const pts = figPoints(n), box = new THREE.Box3().setFromPoints(pts);
    return { n, id: n.userData.fig, pts, box };
  });
  const out = { figure_figure: [], figure_prop: [], mud_sink: [] };
  // figure vs figure
  for (let i = 0; i < figs.length; i++) for (let j = i + 1; j < figs.length; j++) {
    const A = figs[i], Bf = figs[j]; if (!A.box.clone().expandByScalar(FIG_CLEAR).intersectsBox(Bf.box)) continue;
    const grid = new Map(), cs = FIG_CLEAR, key = (x, y, z) => `${x},${y},${z}`;
    for (const p of Bf.pts) { const k = key(Math.floor(p.x / cs), Math.floor(p.y / cs), Math.floor(p.z / cs)); (grid.get(k) || grid.set(k, []).get(k)).push(p); }
    let hits = 0, minD = 1e9;
    for (const p of A.pts) { const gx = Math.floor(p.x / cs), gy = Math.floor(p.y / cs), gz = Math.floor(p.z / cs);
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
        const L = grid.get(key(gx + dx, gy + dy, gz + dz)); if (L) for (const q of L) { const d = p.distanceTo(q); if (d < minD) minD = d; if (d < FIG_CLEAR) hits++; } } }
    if (hits) out.figure_figure.push({ a: A.id, b: Bf.id, verts_within_2cm: hits, min_gap_m: +minD.toFixed(3) });
  }
  // figure vs prop
  const props = [];
  root.children.forEach((n) => { if (n.userData.fig || !n.name) return; n.traverse((o) => { if (o.isMesh) props.push({ name: n.name, o }); }); });
  engProps.forEach((o) => o.traverse((m) => { if (m.isMesh) props.push({ name: m.name || o.name || 'engine', o: m }); }));
  const inv = new THREE.Matrix4(), lp = new THREE.Vector3();
  for (const P of props) {
    const g = P.o.geometry; if (!g.boundingBox) g.computeBoundingBox(); P.o.updateMatrixWorld(true);
    const wb = g.boundingBox.clone().applyMatrix4(P.o.matrixWorld), c = g.boundingBox.getCenter(new THREE.Vector3()), h = g.boundingBox.getSize(new THREE.Vector3()).multiplyScalar(0.5);
    if (Math.min(h.x, h.y, h.z) < 1e-4) continue;
    inv.copy(P.o.matrixWorld).invert();
    for (const F of figs) {
      const held = nameIn(P.name, holds[F.id]) || nameIn(P.name, grips[F.id]), okParts = held ? (figCfg?.holdContact?.[F.id] || figCfg?.holdContact?.default || ['body_m']) : [];
      if (!wb.intersectsBox(F.box)) continue;
      let k = 0; const parts = {};
      for (const p of F.pts) { if (okParts.includes(p.part)) continue; lp.copy(p).applyMatrix4(inv).sub(c);
        if ((lp.x / h.x) ** 4 + (lp.y / h.y) ** 4 + (lp.z / h.z) ** 4 < 1) { k++; parts[p.part] = (parts[p.part] || 0) + 1; } }
      if (k) { const e = out.figure_prop.find((q) => q.fig === F.id && q.prop === P.name);
        if (e) { e.verts_inside += k; for (const [a, b] of Object.entries(parts)) e.parts[a] = (e.parts[a] || 0) + b; } else out.figure_prop.push({ fig: F.id, prop: P.name, verts_inside: k, parts }); }
    }
  }
  // floor figures: feet sunk into the trodden-mud skin
  for (const F of figs) if (F.n.userData.support === 'floor') {
    const feet = []; F.n.traverse((o) => { if (o.isMesh && /_shoe_m/.test(o.name)) { const P = o.geometry.attributes.position, v = new THREE.Vector3();
      for (let i = 0; i < P.count; i++) feet.push(v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld).clone()); } });
    const sunk = feet.filter((p) => p.y < Z_FLOOR + DB.floorH(ctx, p.x, -p.z) - MUD_SINK).length;
    const deep = Math.max(0, ...feet.map((p) => Z_FLOOR + DB.floorH(ctx, p.x, -p.z) - p.y));
    if (sunk) out.mud_sink.push({ fig: F.id, feet_sunk: `${sunk}/${feet.length}`, deepest_m: +deep.toFixed(3) });
  }
  // gallery figures: nothing may stick out through the cut plane (y = 0) into the open front of the section
  out.cut_plane = [];
  for (const F of figs) if (F.n.userData.support === 'floor') { const parts = {}; let k = 0, far = 0;
    for (const p of F.pts) if (-p.z < -CUT_TOL) { k++; far = Math.max(far, p.z); parts[p.part] = (parts[p.part] || 0) + 1; }
    if (k) out.cut_plane.push({ fig: F.id, verts_in_front: k, furthest_m: +far.toFixed(3), parts }); }
  out.ok = !out.figure_figure.length && !out.figure_prop.length && !out.mud_sink.length && !out.cut_plane.length;
  out.boxes = Object.fromEntries(figs.map((F) => [F.id, [F.box.min.x, -F.box.max.z, F.box.min.y, F.box.max.x, -F.box.min.z, F.box.max.y].map((t) => +t.toFixed(2))]));   // engine frame [x0, y0, z0, x1, y1, z1]
  FIGPTS = figs.map((F) => ({ id: F.id, nodes: [F.n, ...carried(root, F.id, figCfg)] }));   // a figure with what it carries
  return out;
}
// screen-space check for the current view: how much of each figure is covered by another figure in front of it, and by
// a visible card or label (cards sit on the cut face, so a card over a gallery figure hides it). The figures' triangles are
// rasterised into 4 px cells (1600 px wide frame), nearest depth per cell; a card counts where its face quad covers a cell
// and lies in front of the figure there.
let FIGPTS = [];
function screenCheck() {
  const W = 1600, H = Math.round(1600 / camera.aspect), CS = 4, v = new THREE.Vector3(), nx = Math.ceil(W / CS);
  camera.updateMatrixWorld(); scene.updateMatrixWorld(true);
  const proj = (p) => { v.copy(p).project(camera); return [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H, v.z]; };
  const figs = FIGPTS.map((F) => { const cells = new Map(), a = new THREE.Vector3(), w = [];
    F.nodes.forEach((nd) => nd.traverse((o) => { if (!o.isMesh) return; const P = o.geometry.attributes.position, I = o.geometry.index, S = [];
      for (let i = 0; i < P.count; i++) S.push(proj(a.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld)));
      const nt = I ? I.count / 3 : P.count / 3;
      for (let t = 0; t < nt; t++) { const [p0, p1, p2] = [0, 1, 2].map((k) => S[I ? I.getX(3 * t + k) : 3 * t + k]);
        if (p0[2] > 1 || p1[2] > 1 || p2[2] > 1) continue;
        const x0 = Math.max(0, Math.floor(Math.min(p0[0], p1[0], p2[0]) / CS)), x1 = Math.min(nx - 1, Math.floor(Math.max(p0[0], p1[0], p2[0]) / CS));
        const y0 = Math.max(0, Math.floor(Math.min(p0[1], p1[1], p2[1]) / CS)), y1 = Math.floor(Math.min(H - 1, Math.max(p0[1], p1[1], p2[1])) / CS);
        const d = (p1[1] - p2[1]) * (p0[0] - p2[0]) + (p2[0] - p1[0]) * (p0[1] - p2[1]); if (Math.abs(d) < 1e-9) continue;
        for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) { const px = (cx + 0.5) * CS, py = (cy + 0.5) * CS;
          const l0 = ((p1[1] - p2[1]) * (px - p2[0]) + (p2[0] - p1[0]) * (py - p2[1])) / d, l1 = ((p2[1] - p0[1]) * (px - p2[0]) + (p0[0] - p2[0]) * (py - p2[1])) / d, l2 = 1 - l0 - l1;
          if (l0 < 0 || l1 < 0 || l2 < 0) continue; const z = l0 * p0[2] + l1 * p1[2] + l2 * p2[2], k = cy * nx + cx; if (!(cells.get(k) <= z)) cells.set(k, z); } } }));
    return { id: F.id, cells }; }).filter((f) => f.cells.size >= 4);
  const out = { figure_figure: [], figure_card: [], figure_cells: Object.fromEntries(figs.map((f) => [f.id, f.cells.size])) };
  for (let i = 0; i < figs.length; i++) for (let j = i + 1; j < figs.length; j++) {
    const A = figs[i], Bf = figs[j]; let n = 0; for (const k of A.cells.keys()) if (Bf.cells.has(k)) n++;
    if (n) out.figure_figure.push({ a: A.id, b: Bf.id, shared_cells: n, frac_of_smaller: +(n / Math.min(A.cells.size, Bf.cells.size)).toFixed(3) });
  }
  const cards = []; TXT.group.traverse((c) => { if (c.name !== 'card') return; let vis = true; for (let q = c; q; q = q.parent) if (!q.visible) vis = false; if (!vis) return;
    const b = c.children[0]; b.geometry.computeBoundingBox(); const bb = b.geometry.boundingBox, P = [];
    for (const [x, z] of [[bb.min.x, bb.min.z], [bb.max.x, bb.min.z], [bb.max.x, bb.max.z], [bb.min.x, bb.max.z]]) P.push(proj(v.set(x, bb.min.y, z).applyMatrix4(b.matrixWorld).clone()));
    cards.push({ text: c.userData.text, P }); });
  const inQuad = (P, x, y) => { let s = 0; for (let i = 0; i < 4; i++) { const [ax, ay] = P[i], [bx, by] = P[(i + 1) % 4], c = (bx - ax) * (y - ay) - (by - ay) * (x - ax); if (c !== 0) { if (s && Math.sign(c) !== s) return false; s = Math.sign(c); } } return true; };
  for (const F of figs) for (const C of cards) { let n = 0; const zc = Math.min(...C.P.map((q) => q[2]));
    for (const [k, z] of F.cells) { const cx = (k % nx + 0.5) * CS, cy = (Math.floor(k / nx) + 0.5) * CS; if (zc < z && inQuad(C.P, cx, cy)) n++; }
    if (n) out.figure_card.push({ fig: F.id, card: C.text, frac_covered: +(n / F.cells.size).toFixed(3) }); }
  return out;
}
new GLTFLoader().load(glbURL, (gltf) => {
  if (loadMsg) loadMsg.textContent = 'Building the scene…';
  const root = gltf.scene;
  // kit anchors: re-seat floor / hoist pieces on this shaft's gallery floor and hoist depth
  if (!ctx.hasBreakthrough) root.children.filter((n) => n.userData.story === 'breakthrough').forEach((n) => root.remove(n));   // r5: no P4-team scene without story data
  if (FLOOR) root.children.filter((n) => n.name === 'trickle' || n.name === 'puddle').forEach((n) => root.remove(n));   // the engine's floor water replaces the kit's (it sat under the mud)
  const dFloor = Z_FLOOR - KIT.Z_FLOOR, dHoist = ctx.hoistZ - KIT.hoist_z;
  if (ctx.channelLamp) {   // the P4 team's lamp would stand in the runnel: set it on the laid channel wall instead
    const [lx, ly, lz] = ctx.channelLamp, L0 = root.children.find((n) => n.name === 'oil_lamp_p4');
    if (L0) { const dx = lx - L0.position.x, dy = (lz + 0.03 - dFloor) - L0.position.y, dz = -ly - L0.position.z;
      root.children.filter((n) => n.name === 'oil_lamp_p4' || n.name === 'lamp_flame_p4').forEach((n) => { n.position.x += dx; n.position.y += dy; n.position.z += dz; }); } }
  root.children.forEach((n) => { if (n.userData.anchor === 'floor') n.position.y += dFloor; else if (n.userData.anchor === 'hoist') n.position.y += dHoist; });
  root.updateMatrixWorld(true);
  applyAdjust(root, CFG.figures); KITROOT = root;
  window.__figcheck = checkFigures(root, CFG.figures);
  window.__pushed = pushAside(root, CFG.figures);
  ENG.updateMatrixWorld(true);
  window.__overlaps = overlapCheck(root, [...FIT.meshes, ...(CHAN ? CHAN.meshes : []), ...STOCK], CFG.figures);
  root.add(ENG);
  root.updateMatrixWorld(true);
  const groups = new Map();
  let tris = 0, meshes = 0;
  root.traverse((o) => {
    if (!o.isMesh) return;
    meshes++;
    const g = o.geometry.clone(); g.applyMatrix4(o.matrixWorld);
    let vcol = null;
    if (g.attributes.color) { const c = g.attributes.color, a = new Float32Array(c.count * 3);
      for (let i = 0; i < c.count; i++) { a[3 * i] = c.getX(i); a[3 * i + 1] = c.getY(i); a[3 * i + 2] = c.getZ(i); } vcol = new THREE.BufferAttribute(a, 3); }
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    if (vcol) g.setAttribute('color', vcol);
    if (o.material.name === 'sandstone_chunk' || o.material.name === 'stone_grey' || o.material.name.startsWith('channel_stone')) { g.deleteAttribute('normal'); const mv = mergeVertices(g, 1e-3); mv.computeVertexNormals(); g.copy(mv); }
    if (o.material.name === 'sandstone_chunk') {
      const wx = o.matrixWorld.elements[12], wy = o.matrixWorld.elements[13], wz = o.matrixWorld.elements[14];
      const h = Math.abs(Math.sin(wx * 12.9898 + wz * 78.233) * 43758.5453) % 1;
      const grey = greyProb(wx, wy, wz) > h;
      const tint = grey ? new THREE.Color(0.6, 0.6, 0.56) : new THREE.Color(0xffffff).multiplyScalar(0.85 + 0.3 * ((h * 7.13) % 1));
      if (grey) tint.multiplyScalar(0.8 + 0.5 * ((h * 13.7) % 1));
      const ca = new Float32Array(g.attributes.position.count * 3);
      for (let i = 0; i < ca.length; i += 3) { ca[i] = tint.r; ca[i + 1] = tint.g; ca[i + 2] = tint.b; }
      g.setAttribute('color', new THREE.BufferAttribute(ca, 3));
    }
    if (o.material.name.startsWith('foliage')) {   // per-tree hue / value variation
      const wx = o.matrixWorld.elements[12], wz = o.matrixWorld.elements[14];
      const hh = Math.abs(Math.sin(Math.round(wx * 0.7) * 3.7 + Math.round(wz * 0.7) * 9.1) * 4375.85) % 1;
      const v = 0.82 + 0.36 * ((hh * 7.7) % 1), wv = hh - 0.5;
      const tint = new THREE.Color(v * (1 + 0.28 * wv), v, v * (1 - 0.3 * wv));   // yellower or bluer greens per tree
      const ca = new Float32Array(g.attributes.position.count * 3);
      for (let i = 0; i < ca.length; i += 3) { ca[i] = tint.r; ca[i + 1] = tint.g; ca[i + 2] = tint.b; }
      g.setAttribute('color', new THREE.BufferAttribute(ca, 3));
    }
    const ax = new THREE.Vector3().setFromMatrixColumn(o.matrixWorld, 1).normalize();
    if (o.material.name === 'base_walnut') ax.set(1, 0, 0);
    const ga = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < ga.length; i += 3) { ga[i] = ax.x; ga[i + 1] = ax.y; ga[i + 2] = ax.z; }
    g.setAttribute('grain', new THREE.BufferAttribute(ga, 3));
    if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]);
    const m = o.material; const key = m.name;
    if (!groups.has(key)) groups.set(key, { m, gs: [] });
    groups.get(key).gs.push(g);
    tris += g.index.count / 3;
  });
  const model = new THREE.Group();
  for (const [name, { m, gs }] of groups) {
    if (gs.some((g) => g.attributes.color)) {   // fill white where a part has no paint
      for (const g of gs) if (!g.attributes.color) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3));
    }
    const geo = mergeGeometries(gs, false);
    if (name === 'ground_flock') {   // trodden work floor + paths (same polylines as build_diorama.py)
      const P = geo.attributes.position, wa = new Float32Array(P.count);
      for (let i = 0; i < P.count; i++) wa[i] = wearAt(P.getX(i), -P.getZ(i));
      geo.setAttribute('wear', new THREE.BufferAttribute(wa, 1));
    }
    const mat = new THREE.MeshStandardMaterial({ color: m.color, roughness: m.roughness, metalness: m.metalness,
      emissive: m.emissive, emissiveIntensity: m.emissiveIntensity ?? 1, side: THREE.DoubleSide });
    if (name === 'water') { mat.color.set(0x3f6f96); mat.roughness = 0.08; }
    if (geo.attributes.color) mat.vertexColors = true;
    if (name === 'section_paint') mat.roughness = 0.55;   // satin varnish
    if (name === 'wood_oak_x') mat.color.set(0x7a5634);   // dark oak drum + beams: separates the windlass from the heap
    if (name.startsWith('foliage')) mat.vertexColors = true;
    if (name === 'sandstone_chunk') { mat.flatShading = true; mat.vertexColors = true; mat.color.set(0xb8945e); }
    if (name.startsWith('channel_stone')) mat.vertexColors = true;   // rounded, smooth-shaded blocks
    if (name === 'spoil_sandstone') mat.color.set(0xb89055);   // ochre sand base
    if (name.startsWith('foliage') || name === 'ground_flock') {   // olive, less saturated (refs: H ~58 deg, S 0.5-0.6)
      const hsl = {}; mat.color.getHSL(hsl, THREE.SRGBColorSpace);
      mat.color.setHSL(0.165 + (hsl.h - 0.22) * 0.45, hsl.s * 0.38, hsl.l * 0.97, THREE.SRGBColorSpace);   // critic r3: greens S 0.50-0.62
    }
    if (name === 'backdrop' || name === 'table_felt') continue;
    const kind = KIND[name] ?? (name.startsWith('foliage') ? 5 : name.startsWith('tunic') ? 6 : 0);
    paintify(mat, { section: name === 'section_paint', flock: name === 'ground_flock', scale: name.startsWith('foliage') ? '6.0' : '3.0', kind, fade: name.startsWith('channel_'), faint: name.endsWith('_faint') });
    if (name.startsWith('skin')) { mat.roughness = 0.8; }
    if (name.startsWith('foliage')) mat.envMapIntensity = 0.5;
    mat.userData.name = name;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true; mesh.receiveShadow = true;
    model.add(mesh);
  }
  scene.add(model);
  addScatter(model);
  // lamp glow in the gallery (point light, no shadow)
  const lamp = new THREE.PointLight(0xffa04a, 1.6, 3, 2); lamp.position.set(3.32, Z_FLOOR + 1.15, -0.45); scene.add(lamp);
  if (ctx.hasBreakthrough) { const se = ctx.G.septum[1]; const seep = new THREE.PointLight(0xffa04a, 2.2, 1.8, 2); seep.position.set(se + 0.12, Z_FLOOR + 0.92, 0.05); scene.add(seep); }   // P5 side: warm light shows through the hole   // P5 side: light shows through the hole
  if (ctx.hasBreakthrough) { const lampP4 = new THREE.PointLight(0xff9a40, 0.8, 3.2, 2); lampP4.position.set(-4.2, Z_FLOOR + 0.25, -0.42);
    if (ctx.channelLamp) { const [lx, ly, lz] = ctx.channelLamp; lampP4.position.set(lx, lz + 0.22, -(ly - 0.04)); lampP4.intensity = 0.55; }   // on the floor by the channel front, dimmer: no blow-out on the stones
    scene.add(lampP4); }   // P4 team's lamp back in the tunnel
  TXT.group.children.forEach((c) => { if (c.userData.tag === 'cut') cutOnly.push(c); else if (c.userData.tag === 'small') smallOnly.push(c); });
  window.__stats = { meshes, drawCallsAfterMerge: groups.size, tris: Math.round(tris), materials: groups.size, engineBuildMs: Math.round(buildMs),
    shaft: ctx.shaftId, channel: ctx.channelMode, channelShown: !!ctx.CH, depth: ctx.depth, depthEstimated: ctx.depthEstimated, platforms: PLAT, platformsShown: ctx.showPlatforms, platformNotes: FIT.notes, landingCheck: ctx.landingCheck ?? null, compressedBandM: [ctx.C_TOP, ctx.C_BOT], zFloor: Z_FLOOR,
    rings: ctx.rings, figcheck: window.__figcheck, overlaps: window.__overlaps, pushedAside: window.__pushed, gripErrors: KIT.grips };
  modelReady = true;
  scene.traverse((o) => { if (o.isMesh && o.userData.label) markLabel(o); });
  applyScatterTier(); applyLabelTier(); invalidateShadows();
  setView(Q.get('view') || 'hero');
  if (qualityChoice === 'auto' && PRIOR.tier !== 'low' && !Q.has('headless')) applyTier(autoDetect());   // timed frames; headless keeps the prior
  updateQualityUI();
  document.getElementById('loading')?.remove();
}, (e) => {   // progress: the kit glb is ~5.4 MB
  if (loadMsg && e.total) loadMsg.textContent = `Loading the miniature model… ${Math.round(100 * e.loaded / e.total)}%`;
}, (err) => window.dioramaFail?.('Could not load the model (' + glbURL + '): ' + (err?.message || err)));

// ---------------- scatter: gravel/chips on the spoil, static-grass tufts, scrub ----------------
const PATHS = [[[0.9, 1.0], [2.2, 2.4], [3.3, 4.2], [4.2, 5.8], [5.2, 7.4]], [[-1.0, 0.9], [-2.0, 1.5], [-2.9, 2.2]],
  [[-1.2, 0.6], [-3.0, 0.7], [-5.6, 0.9], [-8.8, 1.2]]];
function wearAt(bx, by) {
  let w = Math.max(0, 1 - Math.max(0, Math.hypot(bx, by) - 1.6) / 1.2);
  for (const pl of PATHS) for (let i = 0; i < pl.length - 1; i++) {
    const [ax, ay] = pl[i], [cx, cy] = pl[i + 1], dx = cx - ax, dy = cy - ay;
    const t = Math.max(0, Math.min(1, ((bx - ax) * dx + (by - ay) * dy) / (dx * dx + dy * dy)));
    w = Math.max(w, 1 - Math.hypot(bx - ax - t * dx, by - ay - t * dy) / 0.55);
  }
  return Math.max(0, Math.min(1, w));
}
// last rock out (grey marl / limestone from the bottom of the shaft) lies on top, near the mouth
function greyProb(x, y, z) { const r = Math.hypot(x, z); return Math.max(0, Math.min(1, (y - 0.85) / 0.4)) * Math.max(0, Math.min(1, (3.4 - r) / 1.0)) * 0.8; }
function rnd(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function addScatter(model) {
  const byName = {}; model.children.forEach((m) => byName[m.material.userData.name] = m);
  let samplerSeed = 101;
  const R = rnd(7), p = new THREE.Vector3(), n = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), M4 = new THREE.Matrix4();
  const up = new THREE.Vector3(0, 1, 0), e = new THREE.Euler();
  // chip geometry: jittered low-poly icosahedron
  let chipGeo = new THREE.IcosahedronGeometry(1, 1); chipGeo.deleteAttribute('uv'); chipGeo.deleteAttribute('normal'); chipGeo = mergeVertices(chipGeo); { const a = chipGeo.attributes.position; const r2 = rnd(3);
    for (let i = 0; i < a.count; i++) a.setXYZ(i, a.getX(i) * (0.7 + 0.6 * r2()), a.getY(i) * (0.45 + 0.3 * r2()), a.getZ(i) * (0.7 + 0.6 * r2())); chipGeo.computeVertexNormals(); }
  chipGeo.setAttribute('grain', new THREE.BufferAttribute(new Float32Array(chipGeo.attributes.position.count * 3), 3));
  const chipMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 });
  let angGeo = new THREE.IcosahedronGeometry(1, 0); { const a = angGeo.attributes.position; const r3 = rnd(5);
    for (let i = 0; i < a.count; i++) a.setXYZ(i, a.getX(i) * (0.6 + 0.7 * r3()), a.getY(i) * (0.35 + 0.35 * r3()), a.getZ(i) * (0.6 + 0.7 * r3())); }
  angGeo.deleteAttribute('uv'); angGeo.computeVertexNormals();
  angGeo.setAttribute('grain', new THREE.BufferAttribute(new Float32Array(angGeo.attributes.position.count * 3), 3));
  const angMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, flatShading: true }); paintify(angMat, { kind: 7 });
  paintify(chipMat, { kind: 3 });
  const CH = [0x5e4628, 0x7d6038, 0x96784a, 0x76684e, 0x4e3c24, 0xa88a58, 0x9a9080, 0xb4a890, 0x7c7468].map((c) => new THREE.Color(c));
  function scatter(cat, src, count, sizeA, sizeB, accept, geo, mat, colors, tilt = 1.0, sink = 0.3, pw = 2, colorFn = null) {
    if (!src) return;
    const sampler = new MeshSurfaceSampler(src).setRandomGenerator(rnd(samplerSeed++)).build();   // seeded: the same scatter on every load (reproducible stills)
    const im = new THREE.InstancedMesh(geo, mat, count); let k = 0, guard = 0;
    while (k < count && guard++ < count * 20) {
      sampler.sample(p, n);
      if (!accept(p, n)) continue;
      if (FEET.some((f) => Math.hypot(f.x - p.x, f.z - p.z) < 0.25 && Math.abs(f.y - p.y) < 0.6)) continue;   // critic r3: no scatter on feet
      const s = sizeA + (sizeB - sizeA) * Math.pow(R(), pw);
      e.set((R() - 0.5) * tilt * 3, R() * 6.28, (R() - 0.5) * tilt * 3); q.setFromEuler(e);
      const qn = new THREE.Quaternion().setFromUnitVectors(up, n); if (tilt < 1) q.premultiply(qn);
      sc.set(s, s, s); M4.compose(p.clone().addScaledVector(n, -s * sink), q, sc); im.setMatrixAt(k, M4);
      im.setColorAt(k, (colorFn ? colorFn(p) : colors[Math.floor(R() * colors.length)]).clone().multiplyScalar(0.8 + 0.4 * R())); k++;
    }
    im.count = k; im.castShadow = true; im.receiveShadow = true; model.add(im); SCATTER.push({ im, cat, n: k }); return k;   // casting / density per tier: applyScatterTier()
  }
  const heap = byName.spoil_sandstone, ground = byName.ground_flock;
  const top = (p, n) => n.y > 0.35 && p.y > -3;
  const SAND = [0x9a7a44, 0xb08a50, 0xc49e62, 0x8a6a3a, 0xd0ac70].map((c) => new THREE.Color(c));
  const MARL = [0x8a8a7e, 0x9c9a8c, 0x6e6e66, 0xb2ae9c].map((c) => new THREE.Color(c));
  const heapCol = (q) => (R() < greyProb(q.x, q.y, q.z) ? MARL : SAND)[Math.floor(R() * 4)];
  const nGravel = scatter('gravel', heap, 3500, 0.02, 0.14, top, angGeo, angMat, SAND, 1.0, 0.35, 3.2, heapCol)
    + scatter('gravel', heap, 5000, 0.01, 0.03, top, angGeo, angMat, SAND, 1.0, 0.3, 1.5, heapCol);
  const nFloor = scatter('floor', ground, 6000, 0.015, 0.05, (p, n) => top(p, n) && R() < wearAt(p.x, -p.z), chipGeo, chipMat, CH);
  // gallery floor: marl rubble and pick chips, denser at the wall feet and the working faces, never in the water
  const RUB = [0x6f6b5e, 0x84806f, 0x5a584e, 0x9a9584, 0x7a6a4c].map((c) => new THREE.Color(c).multiplyScalar(0.55));
  const nRubble = byName.floor_marl ? scatter('rubble', byName.floor_marl, 3200, 0.01, 0.05, (p, n) => { if (n.y < 0.5) return false;
    const x = p.x, y = -p.z; if (DB.waterAt(ctx, x, y) !== null || DB.inChannel(ctx, x, y)) return false;
    const near = Math.max(Math.min(1, Math.max(0, (y - 0.38) / 0.25)), Math.exp(-((x - G_EAST + 0.4) ** 2) / 0.3), ctx.hasBreakthrough ? Math.exp(-((x - ctx.G.septum[0] + 0.25) ** 2) / 0.2) : 0);
    return R() < 0.15 + 0.85 * near; }, chipGeo, chipMat, RUB, 1.0, 0.35, 2.2) : 0;
  // static-grass tuft: 7 thin tapered blades
  const blades = []; const rb = rnd(11);
  for (let i = 0; i < 7; i++) { const b = new THREE.ConeGeometry(0.06, 1, 3, 1, true); b.translate(0, 0.5, 0);
    b.rotateZ((rb() - 0.5) * 0.7); b.rotateX((rb() - 0.5) * 0.7); b.scale(1, 0.6 + 0.6 * rb(), 1); b.translate((rb() - 0.5) * 0.25, 0, (rb() - 0.5) * 0.25); blades.push(b); }
  const tuftGeo = mergeGeometries(blades); tuftGeo.deleteAttribute('uv');
  tuftGeo.setAttribute('grain', new THREE.BufferAttribute(new Float32Array(tuftGeo.attributes.position.count * 3), 3));
  const tuftMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7, side: THREE.DoubleSide }); paintify(tuftMat, { kind: 0 });
  { const pc = tuftMat.onBeforeCompile;   // root gradient (tiers without GTAO: FILL.rootDark < 1 darkens the blade bases; 1 = unchanged)
    tuftMat.onBeforeCompile = (sh, r) => { pc(sh, r); sh.uniforms.rootDark = FILL.rootDark;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vRootH;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRootH = position.y;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vRootH;\nuniform float rootDark;')
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 1.0 - (1.0 - rootDark) * (1.0 - smoothstep(0.0, 0.45, vRootH));'); }; }
  const desat = (c, k) => { const hsl = {}; c.getHSL(hsl); return c.setHSL(hsl.h, hsl.s * k, hsl.l); };
  const GR = [0x4d6a22, 0x6f8a2c, 0x8f9a3c, 0xb3a456, 0x5e7a2a, 0x9a8a4e].map((c) => desat(new THREE.Color(c), 0.36));   // r5: x0.8 (close-up S <= 0.62)
  const nTuft = scatter('tuft', ground, 26000, 0.16, 0.42, (p, n) => top(p, n) && R() > wearAt(p.x, -p.z) * 1.3, tuftGeo, tuftMat, GR, 0.2, 0.1);
  const nToe = scatter('toe', heap, 1500, 0.15, 0.35, (p, n) => top(p, n) && Math.hypot(p.x, p.z) > 4.9, tuftGeo, tuftMat, GR, 0.2, 0.1);
  // scrub / underbrush in the wood (back half)
  const SC = [0x3c5a22, 0x4f6e2a, 0x2f4a1c, 0x5d7a30].map((c) => desat(new THREE.Color(c), 0.45));
  const nScrub = scatter('scrub', ground, 2500, 0.35, 0.8, (p, n) => top(p, n) && -p.z > 4.5 && R() > wearAt(p.x, -p.z), tuftGeo, tuftMat, SC, 0.35, 0.05);
  // foam crumbs on the tree crowns (porous, fuzzy model-tree silhouette)
  const crumbMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, flatShading: true, vertexColors: false }); paintify(crumbMat, { kind: 0 });
  let nCrumb = 0;
  for (const [nm, m] of Object.entries(byName)) if (nm.startsWith('foliage')) {
    const base = m.material.color.clone();
    const cols = [0.8, 0.9, 1.0, 1.1].map((k) => base.clone().multiplyScalar(k));
    nCrumb += scatter('crumb', m, 6500, 0.08, 0.16, () => true, angGeo, crumbMat, cols, 1.0, 0.35, 1.5) || 0;
  }
  window.__scatter = { nGravel, nFloor, nRubble, nTuft, nToe, nScrub, nCrumb };
}

// ---------------- quality tiers ----------------
// Four tiers, all in data (diorama.json quality.tiers) and all switchable at run time (no reload):
//   ultra  : the full chain at the native pixel ratio: 4x MSAA HalfFloat target, GTAO (16 samples + denoise), 80-tap lens depth
//            of field at half size, grade, grain; 2048 VSM shadows (radius 14, 16 samples), every scatter instance casts.
//            The still scripts use it (?quality=high or ultra). Its settled frame is the image of the pre-tier engine.
//   high   : pixel ratio <= 2, GTAO at half size, 48 taps.
//   medium : pixel ratio 1.25, 2x MSAA, no GTAO (the depth of field reads the scene depth), 32 taps, 1024 shadow map.
//   low    : pixel ratio 1, no MSAA, 16 taps, 1024 shadow map with a short blur, half the grass tufts and tree
//            crumbs (only rubble and gravel cast shadows), still water, +5 % saturation and contrast.
//   medium and low (no GTAO): a darker hemisphere ground colour and darker grass roots (fill); labels kept out of the blur.
// Every tier draws cheap 'draft' frames while the view moves (quality.draft) and one full frame when it settles.
// Choice: ?quality= / ?tier= (url) > the menu choice saved in localStorage (saved) > auto (a GPU/device prior, then timed frames).
const QCFG = CFG.quality, TIERS = QCFG.tiers, ORDER = QCFG.order;
const QALIAS = { high: 'ultra', ultra: 'ultra', low: 'low', medium: 'medium', auto: 'auto' };   // ?quality=high keeps meaning the full chain
const urlQ = (Q.get('tier') && TIERS[Q.get('tier')] ? Q.get('tier') : null) || QALIAS[(Q.get('quality') || '').toLowerCase()] || null;
let savedQ = null; try { savedQ = localStorage.getItem('diorama.quality'); } catch (e) { /* storage blocked */ }
if (savedQ && savedQ !== 'auto' && !TIERS[savedQ]) savedQ = null;
let qualityChoice = urlQ || savedQ || QCFG.default;   // 'auto' or a tier name
let qualitySource = urlQ ? 'url' : savedQ && savedQ !== 'auto' ? 'saved' : 'auto';
const GPU = (() => { const gl = renderer.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info');
  return String(x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)); })();
// prior: the highest tier this device is allowed to try (deterministic: GPU name, memory, cores, Save-Data, phone/tablet)
function priorTier() {
  const A = QCFG.auto, g = GPU.toLowerCase(), has = (list) => list.some((w) => g.includes(w)), why = [];
  if (has(A.weakGpu)) return { tier: 'low', why: ['weak or software GPU'] };
  if (navigator.connection?.saveData) return { tier: 'low', why: ['Save-Data'] };
  let cap = has(A.discreteGpu) ? 'ultra' : has(A.integratedGpu) ? 'medium' : 'high';
  why.push(has(A.discreteGpu) ? 'discrete GPU' : has(A.integratedGpu) ? 'integrated GPU' : 'unknown GPU');
  const lower = (t, r) => { if (ORDER.indexOf(t) < ORDER.indexOf(cap)) { cap = t; why.push(r); } };
  if (navigator.deviceMemory && navigator.deviceMemory <= 4) lower('medium', 'deviceMemory ' + navigator.deviceMemory);
  if (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4) lower('medium', 'cores ' + navigator.hardwareConcurrency);
  if (MOBILE) lower('medium', 'phone or tablet');
  if (devicePixelRatio > 2) lower('high', 'devicePixelRatio ' + devicePixelRatio);
  return { tier: cap, why };
}
const PRIOR = priorTier();
let autoTier = PRIOR.tier, autoTimed = false, TIER = qualityChoice === 'auto' ? autoTier : qualityChoice, T = TIERS[TIER];
const TIMINGS = { prior: PRIOR, perTier: {}, timerQuery: !!renderer.getContext().getExtension('EXT_disjoint_timer_query_webgl2') };
let draftScaleIdx = 0;
const draftScale = () => QCFG.draft.scales[draftScaleIdx];
const tierDPR = (t) => t.dprMax ? Math.min(devicePixelRatio, t.dprMax) : devicePixelRatio;
let SCATTER = [];   // [{im, cat, n}] filled by addScatter
function applyScatterTier() {
  for (const S of SCATTER) { S.im.count = Math.round(S.n * (T.scatterDensity?.[S.cat] ?? 1));
    S.im.castShadow = T.scatterCast === 'all' || T.scatterCast.includes(S.cat); }
}
// tiers without GTAO: a darker hemisphere ground colour and darker grass roots stand in for the missing ambient occlusion
// (quality.tiers.*.fill); Ultra/High keep the exact original values
const FILL = { rootDark: { value: 1.0 } }, HEMI_GROUND = hemi.groundColor.clone();
function applyFillTier() { hemi.groundColor.copy(HEMI_GROUND); if (T.fill?.hemiGround) hemi.groundColor.multiplyScalar(T.fill.hemiGround);
  FILL.rootDark.value = T.fill?.rootDark ?? 1.0; }
// labels kept out of the blur (tiers with keepLabelsSharp): label materials write alpha = 2 into the scene target and the post
// pass uses the sharp image wherever alpha > 1.5. Other tiers write 1 (unchanged). Transparent plaques render alpha-tested.
const LABEL_MARK = { value: 1.0 }, LABELS = [];
function markLabel(m) { const mat = m.material, pc = mat.onBeforeCompile, pk = mat.customProgramCacheKey.bind(mat);
  if (m.userData.labelMaskCanvas) m.userData.labelMask = new THREE.CanvasTexture(m.userData.labelMaskCanvas);   // made here, after the build: a texture uuid draws on Math.random, which the card speckles also use
  mat.onBeforeCompile = (sh, r) => { pc?.call(mat, sh, r); sh.uniforms.labelMark = LABEL_MARK;
    const lm = m.userData.labelMask;   // only the texels this mask marks are labels (tags painted on a larger plate)
    if (lm) sh.uniforms.labelMaskTex = { value: lm };
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'uniform float labelMark;' + (lm ? '\nuniform sampler2D labelMaskTex;' : '') + '\nvoid main() {')
      .replace(/}\s*$/, lm ? '\tgl_FragColor.a *= mix(1.0, labelMark, step(0.5, texture2D(labelMaskTex, vMapUv).r));\n}'
        : m.userData.label === 'ink' ? '\tgl_FragColor.a *= mix(1.0, labelMark, step(0.5, inkK));\n}' : '\tgl_FragColor.a *= labelMark;\n}'); };
  mat.customProgramCacheKey = () => 'label|' + (m.userData.labelMask ? 'mask|' : '') + (m.userData.label === 'ink' ? 'ink|' : '') + pk(); mat.userData.wasTransparent = mat.transparent; mat.needsUpdate = true; LABELS.push(m); }
function applyLabelTier() { const on = !!T.keepLabelsSharp; LABEL_MARK.value = on ? 2.0 : 1.0; post.uniforms.markSharp.value = on ? 1 : 0;
  for (const m of LABELS) { const tr = m.material.userData.wasTransparent && !on; if (m.material.transparent !== tr) { m.material.transparent = tr; m.material.needsUpdate = true; } } }
function applyTier(name) {
  TIER = name; T = TIERS[name];
  renderer.setPixelRatio(tierDPR(T)); renderer.setSize(innerWidth, innerHeight);
  const sh = T.shadow;
  if (key.shadow.mapSize.x !== sh.map) { key.shadow.mapSize.set(sh.map, sh.map); key.shadow.map?.dispose(); key.shadow.map = null; key.shadow.mapPass?.dispose(); key.shadow.mapPass = null; }
  key.shadow.radius = sh.radius; key.shadow.blurSamples = sh.blur;
  applyScatterTier(); applyFillTier(); applyLabelTier(); makeRT(); invalidateShadows(); dirty = true; updateQualityUI();
  const u = post.uniforms; u.gradeSat.value = T.grade?.saturation ?? 1.0; u.gradeCon.value = T.grade?.contrast ?? 1.0;
}
function updateQualityUI() {
  const sel = document.getElementById('quality'); if (!sel) return;
  const o = sel.querySelector('option[value="auto"]'); if (o) o.textContent = `Auto (${TIERS[autoTier].label})`;
  sel.value = qualityChoice;
}

// ---------------- post: AO + DOF + grade + grain ----------------
let rt, rtHalf, rtD, rtDHalf, gtao;
const noAO = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);   // no GTAO: AO factor 1 everywhere
noAO.needsUpdate = true;
function makeRT() {
  const w = Math.floor(innerWidth * renderer.getPixelRatio()), h = Math.floor(innerHeight * renderer.getPixelRatio());
  for (const t of [rt, rtD]) { t?.depthTexture?.dispose(); t?.dispose(); } rtHalf?.dispose(); rtDHalf?.dispose();
  // without GTAO the depth of field reads the scene's own depth
  rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: Q.has('nomsaa') ? 0 : T.msaa,
    ...(T.ao ? {} : { depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) }) });
  rtHalf = new THREE.WebGLRenderTarget(Math.ceil(w / 2), Math.ceil(h / 2), { type: THREE.HalfFloatType });
  // draft targets (moving view): scaled down, no MSAA, own depth
  const dw = Math.max(2, Math.floor(w * draftScale())), dh = Math.max(2, Math.floor(h * draftScale()));
  rtD = new THREE.WebGLRenderTarget(dw, dh, { type: THREE.HalfFloatType, samples: 0, depthTexture: new THREE.DepthTexture(dw, dh, THREE.UnsignedIntType) });
  rtDHalf = new THREE.WebGLRenderTarget(Math.ceil(dw / 2), Math.ceil(dh / 2), { type: THREE.HalfFloatType });
  if (!T.ao) return;
  const aw = Math.floor(w * (T.aoScale || 1)), ah = Math.floor(h * (T.aoScale || 1));
  if (!gtao) {   // AO radius ~ a figure's foot (prototype metres); thickness 0.6 (was 1.0): an occluder more than 0.6 m in front
    // (the windlass roller before the carrier's basket) no longer casts a false dark halo on what is behind it
    { const mr = Math.random; Math.random = rnd(4242); gtao = new GTAOPass(scene, camera, aw, ah, undefined, { radius: 0.45, distanceExponent: 1.2, thickness: 0.6, scale: 1.5, samples: 16 }, { radius: 6, rings: 2, samples: 16 }); Math.random = mr; }   // seeded denoise noise (GTAOPass uses Math.random): reproducible stills
    gtao.output = GTAOPass.OUTPUT.Off; gtaoMaterialAwareGBuffer(gtao);
  } else gtao.setSize(aw, ah);
}
// GTAO's normal/depth pre-pass draws the whole scene with one MeshNormalMaterial (front faces only, no alpha test). That
// fills the alpha-tested openings of the cut face (shaft, gallery: their AO and, on Ultra/High, the depth of field read the
// face plane instead of the gallery behind it) and drops the back faces of double-sided meshes (basket and bucket insides,
// grass tufts, cloth). Instead, each mesh gets a normal material with its own side and alpha test; every other mesh keeps
// GTAO's own material, so its depth and normals are unchanged.
function gtaoMaterialAwareGBuffer(pass) {
  const base = pass.normalMaterial, variants = new Map();
  const variant = (m) => {
    const alpha = m.alphaTest > 0 && (m.alphaMap || m.map);
    if (m.side === THREE.FrontSide && !alpha) return base;
    const key = m.side + '|' + (alpha ? (m.alphaMap?.uuid || '') + '|' + (m.map?.uuid || '') + '|' + m.alphaTest : '');
    let v = variants.get(key); if (v) return v;
    v = new THREE.MeshNormalMaterial({ side: m.side }); v.blending = THREE.NoBlending;
    if (alpha) { v.alphaTest = m.alphaTest; v.alphaMap = m.alphaMap || null; v.map = m.map || null;
      v.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader
        .replace('void main() {', '#include <map_pars_fragment>\n#include <alphamap_pars_fragment>\n#include <alphatest_pars_fragment>\nvoid main() {')
        .replace('\tgl_FragColor = vec4( normalize( normal )', '\t#include <map_fragment>\n\t#include <alphamap_fragment>\n\t#include <alphatest_fragment>\n\tgl_FragColor = vec4( normalize( normal )'); }; }
    variants.set(key, v); return v; };
  const render = pass._renderOverride.bind(pass), cc = new THREE.Color();
  pass._renderOverride = (renderer, overrideMaterial, target, clearColor, clearAlpha) => {
    if (overrideMaterial !== base) return render(renderer, overrideMaterial, target, clearColor, clearAlpha);
    const swapped = [];
    scene.traverse((o) => { if (!o.isMesh) return; const m = o.material; if (Array.isArray(m) ? false : m.visible === false) return;
      swapped.push([o, m]); o.material = Array.isArray(m) ? m.map(variant) : variant(m); });
    renderer.getClearColor(cc); const ca = renderer.getClearAlpha(), ac = renderer.autoClear;
    try { renderer.setRenderTarget(target); renderer.autoClear = false; renderer.setClearColor(clearColor); renderer.setClearAlpha(clearAlpha || 0); renderer.clear();
      renderer.render(scene, pass.camera); }
    finally { for (const [o, m] of swapped) o.material = m; renderer.autoClear = ac; renderer.setClearColor(cc); renderer.setClearAlpha(ca); }
  };
}
const COMMON = /* glsl */`
  #include <packing>
  varying vec2 vUv;
  uniform sampler2D tColor, tDepth, tAO; uniform float near, far, focus, aperture, maxCoC, aoK; uniform vec2 texel;
  vec3 colAO(vec2 uv){ return texture2D(tColor, uv).rgb * mix(1.0, texture2D(tAO, uv).r, aoK); }
  float lin(vec2 uv){ return -perspectiveDepthToViewZ(texture2D(tDepth, uv).x, near, far); }
  float coc(float z){ return min(maxCoC, aperture * abs(z - focus) / z); }   // thin lens, in full-res pixels
`;
const U = () => ({ tColor: { value: null }, tDepth: { value: null }, tAO: { value: null }, near: { value: camera.near }, far: { value: camera.far },
  focus: { value: 40 }, aperture: { value: 18 }, maxCoC: { value: 14 }, texel: { value: new THREE.Vector2() }, aoK: { value: 1.0 } });
const VS = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }';
// pass 1 (half res): scatter-as-gather disc blur; alpha = how much of the blurred result to use. DOF_N taps (per tier and for
// draft frames)
const DOF = {};
const dofMat = (n) => DOF[n] ||= new THREE.ShaderMaterial({ uniforms: U(), defines: { DOF_N: n }, vertexShader: VS, depthTest: false, depthWrite: false,
  fragmentShader: COMMON + /* glsl */`
  void main(){
    float zc = lin(vUv), cc = coc(zc);
    vec3 acc = colAO(vUv); float ws = 1.0, nearW = 0.0;
    float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831;
    const int N = DOF_N;
    for (int i = 0; i < N; i++) {
      float r = sqrt((float(i) + 0.5) / float(N)) * maxCoC;
      float a = float(i) * 2.39996323 + jit;
      vec2 uv = vUv + vec2(cos(a), sin(a)) * r * texel;
      float zs = lin(uv), cs = coc(zs);
      if (zs > zc) cs = min(cs, cc * 2.0);                 // background may not bleed over a sharper foreground
      float w = smoothstep(r - 1.5, r + 1.5, cs) * smoothstep(r - 1.5, r + 1.5, cc + 2.0 + cs);
      acc += colAO(uv) * w; ws += w;
      if (zs < zc - 0.05) nearW += w;
    }
    gl_FragColor = vec4(acc / ws, max(smoothstep(0.8, 2.5, cc), clamp(nearW / ws * 2.5, 0.0, 1.0)));
  }` });
// pass 2 (full res): 9-tap tent upsample of the blur, composite over the sharp image, grade, tone map, grain + dither
const post = new THREE.ShaderMaterial({ uniforms: { ...U(), tBlur: { value: null }, halfTexel: { value: new THREE.Vector2() }, mini: { value: 1 }, seed: { value: 0 },
    markSharp: { value: 0 }, gradeSat: { value: 1 }, gradeCon: { value: 1 } },   // per tier (applyTier); 0/1/1 = the original pass
  vertexShader: VS, depthTest: false, depthWrite: false, fragmentShader: COMMON + /* glsl */`
  uniform sampler2D tBlur; uniform vec2 halfTexel; uniform float mini, seed, markSharp, gradeSat, gradeCon;
  float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  void main(){
    bool lab = markSharp > 0.5 && texture2D(tColor, vUv).a > 1.5;   // a label pixel: no blur, no extra grade (text stays crisp)
    vec3 col = colAO(vUv);
    if (mini > 0.5) {
      vec4 b = vec4(0.0); float tw = 0.0;
      for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { float w = (2.0 - abs(float(x))) * (2.0 - abs(float(y)));
        b += texture2D(tBlur, vUv + vec2(x, y) * halfTexel) * w; tw += w; }
      b /= tw;
      if (lab) b.a = 0.0;   // labels stay sharp
      col = mix(col, b.rgb, b.a);
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      float mx = max(col.r, max(col.g, col.b)), sv = mx > 1e-4 ? (mx - min(col.r, min(col.g, col.b))) / mx : 0.0;
      col = mix(vec3(l), col, (1.0 + 0.25 * (1.0 - sv)) * (lab ? 1.0 : gradeSat)) * vec3(1.03, 1.0, 0.96);   // vibrance: boosts only dull colours
      col = 0.18 * pow(max(col, 0.0) / 0.18, vec3(1.35 * (lab ? 1.0 : gradeCon)));   // 'medium-high contrast' look, as the Cycles AgX grade
      vec2 q = vUv - 0.5; col *= 1.0 - 0.5 * dot(q, q) * 1.6;
    }
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    if (mini > 0.5) {   // film grain (luminance-weighted) + dither, in display space
      float l = dot(gl_FragColor.rgb, vec3(0.333));
      float g = (hash(gl_FragCoord.xy + seed) + hash(gl_FragCoord.yx * 1.37 + seed) - 1.0);
      gl_FragColor.rgb += g * (3.2 / 255.0) * (0.5 + 0.8 * l * (1.0 - l) * 4.0) + (hash(gl_FragCoord.xy * 0.71 - seed) - 0.5) / 255.0;
    }
  }` });
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), post);
const postScene = new THREE.Scene(); postScene.add(quad);
const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

// ---------------- views (match the Cycles cameras) ----------------
// ap / max = CoC radius scale / clamp in pixels at 1600 px width, calibrated to the Cycles thin-lens
// cameras (f-number/87 at 1:87): r_px = (lens/(2N)) * f_px / S * |z-S|/z.
let apPx = 13, maxPx = 16;
const B = (x, y, z) => new THREE.Vector3(x, z, -y);
const VIEWS = {
  hero:  { pos: B(28, -34, 22), tgt: B(0, 4, -6.6), foc: B(1.0, 0, -5.0), lens: 41, ap: 7, max: 14 },   // r6: focus on the middle of the cut face (all face labels sharp)   // r4: 1 m lower aim + 41 mm: tree tops in frame   // wider than round 1 so the plaques fit
  cut:   { pos: B(3, -33, -4), tgt: B(0.4, 2, -6.2), foc: B(0.6, 0, -6), lens: 45, ap: 4, max: 8 },
  close: { pos: B(4.2, -5.6, 5.2), tgt: B(-0.4, 1.4, 0.9), foc: B(-0.6, 0.3, 1.0), lens: 60, ap: 58, max: 60, ev: 0.2 },   // r5: +0.2 EV
  floor: { pos: B(-3.4, -5.0, Z_FLOOR + 1.9), tgt: B(-3.9, 0.25, Z_FLOOR - 0.05), foc: B(-3.3, 0.2, Z_FLOOR + 0.35), lens: 24, ap: 7, max: 22, ev: 0.35 },   // focus in the gallery (5.2-5.9 m deep: stone-cutter, channel, back wall), aperture halved so all of it stays sharp   // low close-up of the gallery floor (seepage, channel stones)
};
let focusPoint = new THREE.Vector3(), cutOnly = [], smallOnly = [];
function setLens(mm) { camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan((18 / camera.aspect) / mm)); camera.updateProjectionMatrix(); }
function setView(name) {
  const v = VIEWS[name]; camera.position.copy(v.pos); controls.target.copy(v.tgt); camera.lookAt(v.tgt);
  setLens(v.lens); focusPoint.copy(v.foc); apPx = v.ap; maxPx = v.max; renderer.toneMappingExposure = 0.95 * Math.pow(2, v.ev || 0);
  cutOnly.forEach((m) => m.visible = name === 'cut');
  smallOnly.forEach((m) => m.visible = name !== 'hero');   // too small to read at hero distance (x-height ~3 px)   // story caption only in the cut-face view
  controls.update(); lastChange = -1e9; invalidateShadows(); dirty = true;   // cards toggled per view cast shadows
}
function setTurntable(f, n = 144) {
  const a = THREE.MathUtils.degToRad(-60) + 2 * Math.PI * f / n, c = B(0, 5.5, -5.6);
  camera.position.set(c.x + Math.sin(a) * 46, c.y + 13, c.z + Math.cos(a) * 46);
  camera.lookAt(c.x, c.y - 1, c.z); controls.target.set(c.x, c.y - 1, c.z);
  setLens(40); focusPoint.copy(B(0, 2, 0)); apPx = 6; maxPx = 8; invalidateShadows();
}
document.querySelectorAll('#ui button').forEach((b) => b.onclick = () => setView(b.dataset.v));
for (const [id, val] of [['platforms', PLAT], ['channel', ctx.channelMode]]) {   // settings rebuild the scene: reload with the URL parameter
  const sel = document.getElementById(id); if (sel) { sel.value = val; sel.onchange = () => { const u = new URL(location.href); u.searchParams.set(id, sel.value); location.href = u; }; } }
document.getElementById('mini').onchange = (e) => post.uniforms.mini.value = e.target.checked ? 1 : 0;

// one frame. Settled (draft = false): the tier's full chain. Draft: scaled-down target, no MSAA, no GTAO, few blur taps.
function renderFrame(draft = false) {
  const R = draft ? rtD : rt, H = draft ? rtDHalf : rtHalf, useAO = !draft && !!T.ao;
  const dm = dofMat(draft ? Math.min(QCFG.draft.dofTaps, T.dofTaps) : T.dofTaps);
  const k = R.width / 1600;
  for (const m of [dm, post]) { const u = m.uniforms;
    u.focus.value = camera.position.distanceTo(focusPoint); u.aperture.value = apPx * k; u.maxCoC.value = maxPx * k;
    u.texel.value.set(1 / R.width, 1 / R.height); u.near.value = camera.near; u.far.value = camera.far; }
  if (shadowsDirty) { renderer.shadowMap.needsUpdate = true; shadowsDirty = false; }   // drawn in the next scene render, then kept
  renderer.setRenderTarget(R); renderer.render(scene, camera);
  if (useAO) gtao.render(renderer, null, R);
  for (const m of [dm, post]) { const u = m.uniforms; u.tColor.value = R.texture;
    u.tDepth.value = useAO ? gtao.depthTexture : R.depthTexture; u.tAO.value = useAO ? gtao.pdRenderTarget.texture : noAO; u.aoK.value = useAO ? 1 : 0; }
  const mini = post.uniforms.mini.value > 0.5;
  if (mini) { quad.material = dm; renderer.setRenderTarget(H); renderer.render(postScene, postCam); }
  post.uniforms.tBlur.value = H.texture; post.uniforms.halfTexel.value.set(1 / H.width, 1 / H.height);
  post.uniforms.seed.value = (post.uniforms.seed.value + 17.0) % 1000.0;
  quad.material = post; renderer.setRenderTarget(null); renderer.render(postScene, postCam);
}
// a frame timed to the end of the GPU work (readPixels forces a full sync); ms
function timedFrame(draft = false) { const gl = renderer.getContext(), px = new Uint8Array(4), t = performance.now(); renderFrame(draft);
  gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return performance.now() - t; }
// auto: from the prior down, the first tier whose settled and draft frames fit the budgets (after one warm-up frame each:
// shader compile, shadow map). Never above the prior; deterministic order; runs once, when the model is ready.
function autoDetect() {
  const A = QCFG.auto, med = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1];
  let pick = 'low';
  for (let i = ORDER.indexOf(PRIOR.tier); i >= 0; i--) {
    const t = ORDER[i]; if (t === 'low') { pick = 'low'; break; }
    applyTier(t); invalidateShadows();
    timedFrame(false); const st = Array.from({ length: A.timedFrames }, () => timedFrame(false));
    timedFrame(true); const dr = Array.from({ length: A.timedFrames }, () => timedFrame(true));
    TIMINGS.perTier[t] = { settledMs: +med(st).toFixed(1), draftMs: +med(dr).toFixed(1) };
    if (med(st) <= A.budgetSettledMs && med(dr) <= A.budgetDraftMs) { pick = t; break; }
  }
  autoTier = pick; autoTimed = true; return pick;
}
// run time: draft frames of one interaction (rAF intervals). Slow: step the draft scale down, then (auto only) the tier.
// Fast for 3 interactions in a row: step the draft scale back up; a dropped tier comes back at most once. Applied when the
// view settles, never inside a frame.
const ADAPT = { fast: 0, tierDrops: 0, tierRaised: false, scaleUps: 0, last: null };
function adaptAfterInteraction(dts) {
  if (dts.length < 4) return; const mean = dts.slice(1).reduce((a, b) => a + b, 0) / (dts.length - 1), B_ = QCFG.auto.budgetDraftMs;
  ADAPT.last = +mean.toFixed(1);
  if (mean > B_) { ADAPT.fast = 0;
    if (draftScaleIdx < QCFG.draft.scales.length - 1) { draftScaleIdx++; makeRT(); }
    else if (qualityChoice === 'auto' && ORDER.indexOf(TIER) > 0 && !ADAPT.tierRaised) { ADAPT.tierDrops++; autoTier = ORDER[ORDER.indexOf(TIER) - 1]; applyTier(autoTier); } }
  else if (mean < 0.5 * B_) {
    if (++ADAPT.fast < 3) return; ADAPT.fast = 0;
    if (draftScaleIdx > 0 && ADAPT.scaleUps < 2) { ADAPT.scaleUps++; draftScaleIdx--; makeRT(); }
    else if (ADAPT.tierDrops && !ADAPT.tierRaised && mean < 0.35 * B_) { ADAPT.tierRaised = true; autoTier = ORDER[ORDER.indexOf(TIER) + 1]; applyTier(autoTier); } }
  else ADAPT.fast = 0;
}
// why this tier (stats().qualityReason): the URL, the saved menu choice, or Auto's prior / frame times / run-time steps
function qualityReason() {
  if (qualitySource === 'url') return `URL parameter (${Q.has('tier') ? 'tier=' + Q.get('tier') : 'quality=' + Q.get('quality')})`;
  if (qualitySource === 'saved') return 'saved menu choice';
  const A = QCFG.auto, r = [`device prior ${PRIOR.tier}: ${PRIOR.why.join(', ')} (GPU: ${GPU})`];
  const tt = Object.entries(TIMINGS.perTier);
  if (tt.length) r.push('timed ' + tt.map(([t, v]) => `${t} ${v.settledMs}/${v.draftMs} ms`).join(', ') + ` (budget ${A.budgetSettledMs}/${A.budgetDraftMs} ms settled/draft)`);
  else if (autoTimed || PRIOR.tier === 'low' || Q.has('headless')) r.push(PRIOR.tier === 'low' ? 'no timing needed' : 'not timed (headless)');
  if (ADAPT.tierDrops) r.push(`lowered ${ADAPT.tierDrops}x while moving (draft ${ADAPT.last} ms)`);
  if (ADAPT.tierRaised) r.push('raised once (fast drafts)');
  return r.join('; ');
}
function setQuality(choice, save = true) {
  qualityChoice = choice; qualitySource = choice === 'auto' ? 'auto' : save ? 'saved' : qualitySource;
  if (save) { try { localStorage.setItem('diorama.quality', choice); } catch (e) { /* storage blocked */ }
    const u = new URL(location.href); if (u.searchParams.has('quality') || u.searchParams.has('tier')) { u.searchParams.delete('quality'); u.searchParams.delete('tier'); history.replaceState(null, '', u); } }
  if (choice === 'auto' && !autoTimed && modelReady && !Q.has('headless') && PRIOR.tier !== 'low') autoDetect();
  applyTier(choice === 'auto' ? autoTier : choice);
}
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; renderer.setSize(innerWidth, innerHeight); makeRT(); invalidateShadows(); });

// hooks for the headless renderer
window.diorama = {
  ready: () => modelReady,
  view: (n) => setView(n),
  turntable: (f, n) => setTurntable(f, n),
  frame: (mode) => timedFrame(mode === 'draft'),   // settled frame (stills, headless) unless 'draft'; ms with a full GPU sync
  setQuality: (choice, save = false) => setQuality(choice, save),   // 'auto' | tier name; save: as the menu does
  stats: () => ({ ...window.__stats, scatter: window.__scatter, quality: TIER, qualityChoice, qualitySource, qualityReason: qualityReason(), gpu: GPU, pixelRatio: renderer.getPixelRatio(),
    draftScale: draftScale(), tier: T, timings: TIMINGS, adapt: ADAPT, shadowCasters: [...new Set(SCATTER.filter((S) => S.im.castShadow).map((S) => S.cat))] }),
  screenCheck: () => screenCheck(),
  nodeBox: (name) => { const out = {}; KITROOT?.children.filter((c) => c.name.startsWith(name)).forEach((n) => n.traverse((o) => { if (!o.isMesh) return;   // developer aid: world boxes, engine frame [x0,y0,z0,x1,y1,z1]
    const b = new THREE.Box3().setFromObject(o); out[o.name] = [b.min.x, -b.max.z, b.min.y, b.max.x, -b.min.z, b.max.y].map((t) => +t.toFixed(3)); })); return out; },
  look: (pos, tgt, lens = 50) => { camera.position.copy(B(...pos)); controls.target.copy(B(...tgt)); camera.lookAt(controls.target); setLens(lens);
    focusPoint.copy(B(...tgt)); apPx = 2; maxPx = 3; controls.update(); lastChange = -1e9; dirty = true; },   // inspection camera (engine frame: x east, y into the block, z up)
};
// battery: draw only when something changed (camera, view, resize, toggle), never while the tab is hidden; the water animation
// redraws at most 30 times a second and only when the camera is close to the gallery (tiers with water). While the view moves
// (and quality.draft.settleMs after), draft frames; then one settled frame.
let dirty = true, lastDraw = -1e9, lastChange = -1e9, drafting = false, draftDts = [], lastDraftT = 0;
const markDirty = () => { dirty = true; };
controls.addEventListener('change', () => { lastChange = performance.now(); dirty = true; });
['resize', 'pointerup'].forEach((e) => addEventListener(e, markDirty));
document.addEventListener('visibilitychange', markDirty);
document.querySelectorAll('#ui button, #mini').forEach((el) => el.addEventListener('click', markDirty));
{ const sel = document.getElementById('quality'); if (sel) sel.onchange = () => setQuality(sel.value, true); }
applyTier(TIER);
const GAL_C = new THREE.Vector3(0, Z_FLOOR + 0.5, -0.4);
if (!Q.has('headless')) renderer.setAnimationLoop((t) => {
  if (!modelReady || document.hidden) return;
  if (performance.now() - lastChange < QCFG.draft.settleMs && !Q.has('nodraft')) {
    if (drafting) draftDts.push(t - lastDraftT); drafting = true; lastDraftT = t;
    renderFrame(true); return; }
  if (drafting) { drafting = false; adaptAfterInteraction(draftDts); draftDts = []; dirty = true; }
  if (FLOOR && T.water && t - lastDraw >= 33 && camera.position.distanceTo(GAL_C) < 16) { WATER_T.value = t / 1000; dirty = true; }
  if (!dirty && t - lastDraw < 2000) return;   // 0.5 fps idle refresh catches late-loading textures
  dirty = false; lastDraw = t; renderFrame();
});
