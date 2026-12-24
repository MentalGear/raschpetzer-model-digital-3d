# build_diorama.py -- procedural miniature diorama of shaft P5, Raschpetzer qanat (Walferdange, LU),
# shown during its Roman construction (c. AD 131-140). Blender 4.5 LTS, Cycles CPU.
#
#   blender -b -P build_diorama.py -- [--views hero,cut,close] [--samples 192] [--scale 1.0]
#                                     [--turntable] [--tt-samples 24] [--glb] [--save] [--out DIR]
#
# Everything is built from code (no external assets). Units: 1 Blender unit = 1 prototype metre;
# the scene unit scale is set to 1:87 (H0) so the physical camera (focal length, f-stop) behaves
# like a real macro lens photographing a ~21 cm model. See NOTES.md for data sources & assumptions.

import bpy, bmesh, math, random, sys, os, time
from mathutils import Vector, Matrix, Euler, Quaternion, noise

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
def arg(name, default=None, flag=False):
    if flag: return name in argv
    if name in argv: return argv[argv.index(name) + 1]
    return default

OUT = arg("--out", os.path.dirname(os.path.abspath(__file__)))
VIEWS = [v for v in arg("--views", "").split(",") if v]
SAMPLES = int(arg("--samples", "192"))
RSCALE = float(arg("--scale", "1.0"))
DO_TT = arg("--turntable", flag=True)
DO_GLB = arg("--glb", flag=True)
DO_SAVE = arg("--save", flag=True)
LITE = arg("--lite", flag=True)          # fewer hair strands (quick previews)

random.seed(5)
T0 = time.time()

# ------------------------------------------------------------------------------------------
# DATA (from the repo; see NOTES.md)
# ------------------------------------------------------------------------------------------
P5_DEPTH = 36.0             # data/shafts.json P5.depthM (brochure2018 p.9; fig.6-7)
P5_DIAM = 1.2               # data/shafts.json P5.diameterM [0.85, 1.2] -> 1.2 m nominal
GAL_H = 1.9                 # science review S5: excavated height ~1.9 m (0.5-2.3 m is above the channel covers)
GAL_W = 1.1                 # S5: flat-topped, rounded corners, ~1.1 m (B fig.5-15)
SOIL = 1.5                  # S11: solid rock below 1.5 m at P5 (B p.18, p.31)
NICHE_X = (3.25,)
SEPT_X0 = -0.97              # west end of the rock septum (P4 heading stops here)
NICHE_Z = None  # set after Z_FLOOR
IFACE = 35.6                # sandstone/marl interface just above the gallery floor (fig.5-24: floor follows it)
BLOCK_D = 38.6              # section bottom (real depth)

# depth compression: top 2.5 m and bottom zone true scale, middle compressed 5x
C_TOP, C_BOT, C_K = 2.5, 33.0, 5.0
def zd(d):
    if d <= C_TOP: return -d
    if d <= C_BOT: return -C_TOP - (d - C_TOP) / C_K
    return -C_TOP - (C_BOT - C_TOP) / C_K - (d - C_BOT)
Z_FLOOR = zd(P5_DEPTH)      # -11.6
Z_ROOF = zd(P5_DEPTH - GAL_H)
Z_IF = zd(IFACE)
NICHE_Z = Z_FLOOR + 1.15
Z_BOT = zd(BLOCK_D)

# block extents (prototype metres)
# r4: single source of truth = data/diorama.json (also read by the engine, diorama-build.js)
import json as _json0
CFG = _json0.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "data", "diorama.json")))
_B, _T, _H = CFG["block"], CFG["terrain"], CFG["heap"]
X0, X1, Y0, Y1 = _B["x0"], _B["x1"], _B["y0"], _B["y1"]
SEPT_X0 = CFG["gallery"]["septum"][0]   # r5: from data (septum widened to 0.35 m)
_sc = _T["scarp"]["P5"]
SCARP_X0, SCARP_X1, SCARP_H = _sc["x0"], _sc["x1"], _sc["h"]   # LiDAR P5->P6: flat to ~+6 m, then -2.5 m at +8 m, -3.4 m at +10 m
SLOPE_X, SLOPE_Y = _T["slopeX"], _T["slopeY"]   # plateau edge falling gently to the east (towards P6 / Haedchen)
def _fr(v): return v - math.floor(v)
def _h13(x, y, z):
    x = _fr(x * 0.3183099 + 0.1) * 17.0; y = _fr(y * 0.3183099 + 0.1) * 17.0; z = _fr(z * 0.3183099 + 0.1) * 17.0
    return _fr(x * y * z * (x + y + z))
def vn(x, y, z):
    """value noise in [0,1]; same hash/interpolation as vnoise() in diorama-build.js and the GLSL"""
    ix, iy, iz = math.floor(x), math.floor(y), math.floor(z); fx, fy, fz = x - ix, y - iy, z - iz
    fx, fy, fz = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy), fz * fz * (3 - 2 * fz)
    def L(a, b, t): return a + (b - a) * t
    c = [[[_h13(ix + i, iy + j, iz + k) for i in (0, 1)] for j in (0, 1)] for k in (0, 1)]
    return L(L(L(c[0][0][0], c[0][0][1], fx), L(c[0][1][0], c[0][1][1], fx), fy),
             L(L(c[1][0][0], c[1][0][1], fx), L(c[1][1][0], c[1][1][1], fx), fy), fz)
def sn(x, y, z): return 2.0 * vn(x, y, z) - 1.0
def surf(x, y):
    h = SLOPE_X * x + SLOPE_Y * y
    t = max(0.0, min(1.0, (x - SCARP_X0) / (SCARP_X1 - SCARP_X0))); h -= SCARP_H * t * t * (3 - 2 * t)   # S3: plateau scarp towards P6
    for a_, f_, o_ in _T["noise"]: h += a_ * sn(x * f_, y * f_, o_)
    r = math.hypot(x, y)
    k = max(0.0, min(1.0, (r - _T["mouthFlatR"][0]) / (_T["mouthFlatR"][1] - _T["mouthFlatR"][0])))   # flattened working floor round the mouth
    return h * k + (0.0) * (1 - k)
H0 = surf(0, 0)

# ------------------------------------------------------------------------------------------
# helpers
# ------------------------------------------------------------------------------------------
def clean():
    bpy.ops.wm.read_factory_settings(use_empty=True)
clean()
scene = bpy.context.scene
COLL = scene.collection

def link(obj, coll=None):
    (coll or COLL).objects.link(obj)
    return obj

def new_coll(name):
    c = bpy.data.collections.new(name); COLL.children.link(c); return c

C_SITE = new_coll("diorama")
C_STAGE = new_coll("studio")
C_PROTO = new_coll("protos"); C_PROTO.hide_render = True; C_PROTO.hide_viewport = True

def mesh_obj(name, bm_or_mesh, coll=None, mat=None, smooth=False):
    if isinstance(bm_or_mesh, bmesh.types.BMesh):
        me = bpy.data.meshes.new(name); bm_or_mesh.to_mesh(me); bm_or_mesh.free()
    else:
        me = bm_or_mesh
    ob = bpy.data.objects.new(name, me)
    link(ob, coll or C_SITE)
    if mat:
        me.materials.append(mat)
    if smooth:
        for p in me.polygons: p.use_smooth = True
    return ob

def sock(node, ident, out=False):
    for s in (node.outputs if out else node.inputs):
        if s.identifier == ident or s.name == ident: return s
    raise KeyError(ident)

class MB:
    """tiny node-building helper for a material"""
    def __init__(self, name):
        self.m = bpy.data.materials.new(name); self.m.use_nodes = True
        self.nt = self.m.node_tree; self.nt.nodes.clear()
        self.out = self.n("ShaderNodeOutputMaterial")
        self.bsdf = self.n("ShaderNodeBsdfPrincipled")
        self.l(self.bsdf.outputs[0], self.out.inputs[0])
    def n(self, t, **kw):
        nd = self.nt.nodes.new(t)
        for k, v in kw.items(): setattr(nd, k, v)
        return nd
    def l(self, a, b): self.nt.links.new(a, b)
    def val(self, sock_, v):
        if hasattr(v, "bl_idname") or isinstance(v, bpy.types.NodeSocket): self.l(v, sock_)
        else: sock_.default_value = v
    def tex_coord(self, kind="Object"):
        tc = self.n("ShaderNodeTexCoord"); return tc.outputs[kind]
    def noise(self, vec=None, scale=5.0, detail=4.0, rough=0.55, out="Fac"):
        nd = self.n("ShaderNodeTexNoise"); nd.inputs["Scale"].default_value = scale
        nd.inputs["Detail"].default_value = detail; nd.inputs["Roughness"].default_value = rough
        if vec is not None: self.l(vec, nd.inputs["Vector"])
        return nd.outputs[out]
    def voronoi(self, vec=None, scale=5.0, out="Distance", feature="F1", rand=1.0):
        nd = self.n("ShaderNodeTexVoronoi"); nd.feature = feature
        nd.inputs["Scale"].default_value = scale; nd.inputs["Randomness"].default_value = rand
        if vec is not None: self.l(vec, nd.inputs["Vector"])
        return nd.outputs[out]
    def wave(self, vec=None, scale=5.0, dist=8.0, detail=3.0, wtype="BANDS", direction="X", profile="SIN"):
        nd = self.n("ShaderNodeTexWave"); nd.wave_type = wtype
        if wtype == "BANDS": nd.bands_direction = direction
        else: nd.rings_direction = direction
        nd.wave_profile = profile
        nd.inputs["Scale"].default_value = scale; nd.inputs["Distortion"].default_value = dist
        nd.inputs["Detail"].default_value = detail
        if vec is not None: self.l(vec, nd.inputs["Vector"])
        return nd.outputs["Fac"]
    def ramp(self, fac, stops, interp="LINEAR"):
        nd = self.n("ShaderNodeValToRGB"); cr = nd.color_ramp; cr.interpolation = interp
        while len(cr.elements) > 1: cr.elements.remove(cr.elements[-1])
        for i, (p, c) in enumerate(stops):
            e = cr.elements[0] if i == 0 else cr.elements.new(p)
            e.position = p; e.color = (*c, 1.0) if len(c) == 3 else c
        self.l(fac, nd.inputs[0]); return nd.outputs[0]
    def math(self, op, a, b=0.0, clamp=False):
        nd = self.n("ShaderNodeMath"); nd.operation = op; nd.use_clamp = clamp
        self.val(nd.inputs[0], a); self.val(nd.inputs[1], b); return nd.outputs[0]
    def mix(self, f, a, b, blend="MIX"):
        nd = self.n("ShaderNodeMix"); nd.data_type = "RGBA"; nd.blend_type = blend
        self.val(sock(nd, "Factor_Float"), f); self.val(sock(nd, "A_Color"), a); self.val(sock(nd, "B_Color"), b)
        return sock(nd, "Result_Color", True)
    def vmath(self, op, a, b=(0, 0, 0)):
        nd = self.n("ShaderNodeVectorMath"); nd.operation = op
        self.val(nd.inputs[0], a); self.val(nd.inputs[1], b); return nd.outputs[0]
    def mapping(self, vec, scale=(1, 1, 1), loc=(0, 0, 0), rot=(0, 0, 0)):
        nd = self.n("ShaderNodeMapping"); self.l(vec, nd.inputs["Vector"])
        nd.inputs["Scale"].default_value = scale; nd.inputs["Location"].default_value = loc
        nd.inputs["Rotation"].default_value = rot; return nd.outputs[0]
    def sepxyz(self, vec):
        nd = self.n("ShaderNodeSeparateXYZ"); self.l(vec, nd.inputs[0]); return nd.outputs
    def bump(self, height, strength=0.3, dist=0.05, normal=None):
        nd = self.n("ShaderNodeBump"); self.l(height, nd.inputs["Height"])
        nd.inputs["Strength"].default_value = strength; nd.inputs["Distance"].default_value = dist
        if normal is not None: self.l(normal, nd.inputs["Normal"])
        return nd.outputs["Normal"]
    def set(self, color=None, rough=None, metal=None, normal=None, sss=None, sheen=None, coat=None,
            emit=None, emit_strength=None, transmission=None, ior=None, alpha=None):
        b = self.bsdf
        if color is not None: self.val(b.inputs["Base Color"], color if not isinstance(color, tuple) or len(color) == 4 else (*color, 1))
        if rough is not None: self.val(b.inputs["Roughness"], rough)
        if metal is not None: self.val(b.inputs["Metallic"], metal)
        if normal is not None: self.l(normal, b.inputs["Normal"])
        if sss is not None:
            b.inputs["Subsurface Weight"].default_value = sss
            b.inputs["Subsurface Radius"].default_value = (0.05, 0.02, 0.012)
        if sheen is not None: b.inputs["Sheen Weight"].default_value = sheen
        if coat is not None: b.inputs["Coat Weight"].default_value = coat
        if emit is not None:
            self.val(b.inputs["Emission Color"], emit if not isinstance(emit, tuple) or len(emit) == 4 else (*emit, 1))
            b.inputs["Emission Strength"].default_value = emit_strength or 1.0
        if transmission is not None: b.inputs["Transmission Weight"].default_value = transmission
        if ior is not None: b.inputs["IOR"].default_value = ior
        if alpha is not None: b.inputs["Alpha"].default_value = alpha
        return self.m

def hexc(h, s=1.0):
    """sRGB hex -> linear tuple; s = saturation multiplier"""
    r, g, b = ((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255
    if s != 1.0:
        m = (r + g + b) / 3; r, g, b = [max(0, min(1, m + (c - m) * s)) for c in (r, g, b)]
    f = lambda c: c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return (f(r), f(g), f(b))

def simple_mat(name, color, rough=0.7, var=0.12, scale=20.0, bump=0.15, metal=0.0, sss=None, sheen=None):
    """matte painted-resin material: base colour with low-frequency paint variation + fine bump"""
    mb = MB(name)
    co = mb.tex_coord("Object")
    n = mb.noise(co, scale=scale, detail=3)
    c = mb.mix(mb.math("MULTIPLY", n, var * 2), color + (1,), tuple(x * (1 - var) for x in color) + (1,))
    mb.set(color=c, rough=rough, metal=metal, normal=mb.bump(mb.noise(co, scale=scale * 6, detail=2), bump, 0.02),
           sss=sss, sheen=sheen)
    mb.m.diffuse_color = (*color, 1)
    return mb.m

# ------------------------------------------------------------------------------------------
# MATERIALS
# ------------------------------------------------------------------------------------------
def mat_grass_ground():
    mb = MB("ground_flock")
    co = mb.tex_coord("Object")
    n1 = mb.noise(co, 0.35, 4); n2 = mb.noise(co, 2.2, 6); n3 = mb.noise(co, 14.0, 3)
    base = mb.ramp(n1, [(0.30, hexc(0x4f6b26)), (0.5, hexc(0x6a7f2e)), (0.68, hexc(0x8a8a3a))])
    fine = mb.ramp(n2, [(0.35, hexc(0x3c5420)), (0.6, hexc(0x7a8c36)), (0.75, hexc(0xa09456))])
    c = mb.mix(0.45, base, fine)
    c = mb.mix(mb.math("MULTIPLY", n3, 0.25), c, hexc(0x5e4a2c) + (1,))
    # path wear / trampled dirt from vertex attribute "wear"
    at = mb.n("ShaderNodeAttribute", attribute_name="wear")
    wear = mb.math("MULTIPLY", mb.math("POWER", at.outputs["Fac"], 0.7), mb.math("ADD", mb.math("MULTIPLY", n2, 0.8), 0.6), clamp=True)
    dirt = mb.ramp(n3, [(0.3, hexc(0x6e5636)), (0.7, hexc(0x8f7650))])
    c = mb.mix(wear, c, dirt)
    mb.set(color=c, rough=0.95, normal=mb.bump(mb.math("ADD", n3, mb.voronoi(co, 40.0)), 0.6, 0.03))
    mb.m.diffuse_color = (*hexc(0x60782c), 1)
    return mb.m

def mat_static_grass():
    mb = MB("static_grass")
    hi = mb.n("ShaderNodeHairInfo")
    c = mb.ramp(hi.outputs["Random"], [(0.0, hexc(0x4d6a22)), (0.35, hexc(0x6f8a2c)), (0.6, hexc(0x8f9a3c)),
                                         (0.8, hexc(0xb3a456)), (1.0, hexc(0x9a8a4e))])
    grad = mb.math("POWER", hi.outputs["Intercept"], 0.6)
    c = mb.mix(mb.math("SUBTRACT", 1.0, grad), c, hexc(0x2e3a16) + (1,))
    mb.set(color=c, rough=0.55, sss=0.0)
    return mb.m

BOARD = dict(dry=0xf6e4c8, wet=0xbfdcf2, marl=0xc0e5da)   # index.html BOARD palette (info-board look)
def mat_section():
    """the painted cut faces: info-board palette (index.html BOARD), a little more saturated, with the
    board's patterns (sandstone speckles, marl dashes) worked as a modeller would: textured plaster,
    pebbles, bedding, cracks, tool scratches. Bands keyed on world Z + depth below the local surface."""
    mb = MB("section_paint")
    pos = mb.n("ShaderNodeNewGeometry").outputs["Position"]
    x, y, z = mb.sepxyz(pos)
    hs = mb.math("ADD", mb.math("MULTIPLY", x, SLOPE_X), mb.math("MULTIPLY", y, SLOPE_Y))
    dsurf = mb.math("SUBTRACT", hs, z)
    wob = mb.math("MULTIPLY", mb.math("SUBTRACT", mb.noise(pos, 0.9, 3), 0.5), 0.5)
    drip = mb.math("MULTIPLY", mb.math("POWER", mb.math("ABSOLUTE", mb.math("SINE", mb.math("MULTIPLY", mb.math("ADD", x, y), 1.4))), 6.0), 0.45)
    d_soil = mb.math("ADD", dsurf, wob)
    humus = mb.math("LESS_THAN", d_soil, 0.32)
    cover = mb.math("LESS_THAN", mb.math("SUBTRACT", d_soil, drip), SOIL)
    zif = mb.math("ADD", z, mb.math("MULTIPLY", wob, 0.25))
    marl = mb.math("LESS_THAN", zif, Z_IF)
    wetz = mb.math("LESS_THAN", zif, Z_IF + 0.9)
    nA = mb.noise(pos, 0.7, 5, 0.6); nB = mb.noise(pos, 4.0, 6, 0.65); nC = mb.noise(pos, 22.0, 4)
    cr_ = mb.n("ShaderNodeTexVoronoi"); cr_.feature = "DISTANCE_TO_EDGE"; cr_.inputs["Scale"].default_value = 0.55
    mb.l(mb.vmath("ADD", mb.mapping(pos, (1.0, 1.0, 1.4)), mb.noise(pos, 1.5, 3, 0.5, out="Color")), cr_.inputs["Vector"])
    crack = mb.math("MULTIPLY", mb.math("LESS_THAN", cr_.outputs["Distance"], 0.018), mb.math("GREATER_THAN", mb.noise(pos, 0.5, 2), 0.55))
    # sandstone: board light blue, speckled white, darker bedding + cross-bedding, wetter at the base
    sand = mb.ramp(mb.math("ADD", mb.math("MULTIPLY", nA, 0.6), mb.math("MULTIPLY", nB, 0.4)),
                   [(0.25, hexc(0x8fbfe6, 1.3)), (0.5, hexc(BOARD["wet"], 1.4)), (0.75, hexc(0xd2e6f4, 1.2))])
    bed = mb.wave(mb.mapping(pos, (0.25, 0.25, 1.0)), 1.3, 14.0, 3.0, "BANDS", "Z")
    xbed = mb.wave(mb.mapping(pos, (1.0, 1.0, 1.0), rot=(0.0, 0.35, 0.0)), 3.0, 2.0, 2.0, "BANDS", "Z")
    sand = mb.mix(mb.math("MULTIPLY", mb.math("MULTIPLY", mb.math("POWER", bed, 3.0), nA), 0.3), sand, hexc(0x5d8fbf) + (1,))
    sand = mb.mix(mb.math("MULTIPLY", mb.math("POWER", xbed, 4.0), 0.15), sand, hexc(0x6f9ccc) + (1,))
    sand = mb.mix(mb.math("MULTIPLY", wetz, 0.45), sand, hexc(0x4f86c4) + (1,))
    spk = mb.math("LESS_THAN", mb.voronoi(pos, 18.0), 0.10)
    spk2 = mb.math("LESS_THAN", mb.voronoi(pos, 7.0), 0.07)
    sand = mb.mix(mb.math("MAXIMUM", spk, spk2), sand, hexc(0xf8fbff) + (1,))
    # marl: board teal + white dashes + pale limestone beds
    dsh = mb.math("LESS_THAN", mb.voronoi(mb.mapping(pos, (1.0, 1.0, 6.0)), 3.2), 0.13)
    m_c = mb.ramp(mb.math("ADD", mb.math("MULTIPLY", nA, 0.6), mb.math("MULTIPLY", nB, 0.4)),
                  [(0.25, hexc(0x6fb8a2, 1.2)), (0.55, hexc(BOARD["marl"], 1.5)), (0.8, hexc(0xd4efe6, 1.2))])
    mbed = mb.wave(mb.mapping(pos, (0.25, 0.25, 1.0)), 2.6, 10.0, 2.0, "BANDS", "Z")
    m_c = mb.mix(mb.math("MULTIPLY", mb.math("POWER", mbed, 3.0), 0.3), m_c, hexc(0x3f8a78) + (1,))
    lime = mb.math("LESS_THAN", mb.math("ABSOLUTE", mb.math("SUBTRACT", zif, Z_IF - 1.5)), 0.09)
    lime2 = mb.math("LESS_THAN", mb.math("ABSOLUTE", mb.math("SUBTRACT", zif, Z_IF - 2.3)), 0.06)
    m_c = mb.mix(dsh, m_c, hexc(0xf4fbf6) + (1,))
    m_c = mb.mix(mb.math("MAXIMUM", lime, lime2), m_c, hexc(0xe9e2cc) + (1,))
    wl = mb.math("LESS_THAN", mb.math("ABSOLUTE", mb.math("SUBTRACT", zif, Z_IF)), 0.045)
    # weathered cover: board beige with pebbles; humus: dark with roots
    cov = mb.ramp(mb.math("ADD", mb.math("MULTIPLY", nA, 0.5), mb.math("MULTIPLY", nB, 0.5)),
                  [(0.25, hexc(0xd9b98a, 1.3)), (0.5, hexc(BOARD["dry"], 1.4)), (0.8, hexc(0xf2dcb8, 1.2))])
    peb = mb.voronoi(pos, 6.0, "Distance"); pebc = mb.voronoi(pos, 6.0, "Color")
    pebm = mb.math("LESS_THAN", mb.math("ADD", peb, mb.math("MULTIPLY", nC, 0.08)), 0.11)
    pebcol = mb.ramp(sock(pebc.node, "Color", True) if False else mb.sepxyz(pebc)[0], [(0.0, hexc(0x8a7458)), (0.5, hexc(0xb8a080)), (1.0, hexc(0x6e6252))])
    cov = mb.mix(pebm, cov, pebcol)
    root = mb.math("LESS_THAN", mb.math("ABSOLUTE", mb.math("SUBTRACT", mb.noise(mb.mapping(pos, (1.0, 1.0, 0.25)), 5.0, 2), 0.5)), 0.006)
    hum = mb.ramp(nB, [(0.3, hexc(0x3a2818)), (0.7, hexc(0x62452a))])
    hum = mb.mix(mb.math("MULTIPLY", root, 0.8), hum, hexc(0x9a7a52) + (1,))
    c = mb.mix(marl, sand, m_c)
    c = mb.mix(wl, c, hexc(0x1a73e0) + (1,))
    c = mb.mix(cover, c, cov)
    c = mb.mix(humus, c, hum)
    c = mb.mix(mb.math("MULTIPLY", crack, 0.3), c, hexc(0x3a3a40) + (1,))
    # painter's grime: darker in hollows (low-frequency), slight wash
    c = mb.mix(mb.math("MULTIPLY", mb.math("POWER", nA, 2.0), 0.35), c, hexc(0x5a5048) + (1,), "MULTIPLY")
    scratch = mb.noise(mb.mapping(pos, (3.0, 3.0, 0.15)), 4.0, 2)
    hbump = mb.math("ADD", mb.math("MULTIPLY", nC, 0.5), mb.math("MULTIPLY", scratch, 0.6))
    hbump = mb.math("ADD", hbump, mb.math("MULTIPLY", mb.math("ADD", crack, mb.math("MULTIPLY", pebm, -1.0)), -0.5))
    relief = mb.math("ADD", mb.math("MULTIPLY", mb.noise(pos, 0.8, 3), 1.0), mb.math("MULTIPLY", mb.noise(pos, 3.5, 4), 0.5))
    nrm = mb.bump(relief, 0.5, 0.25)
    mb.set(color=c, rough=0.85, normal=mb.bump(hbump, 0.6, 0.05, normal=nrm))
    mb.m.diffuse_color = (*hexc(BOARD["wet"]), 1)
    return mb.m

def mat_rockwall():
    """shaft / gallery walls: the real buff-ochre Luxembourg sandstone (grey-green marl at the
    bottom), with pick marks."""
    mb = MB("rock_hewn")
    pos = mb.n("ShaderNodeNewGeometry").outputs["Position"]
    x, y, z = mb.sepxyz(pos)
    n = mb.noise(pos, 2.0, 5)
    sand = mb.ramp(n, [(0.25, hexc(0x9c8255)), (0.55, hexc(0xc2a46c)), (0.8, hexc(0xd6bf8e))])
    marl = mb.ramp(n, [(0.3, hexc(0x6f7c68)), (0.7, hexc(0x8d9a80))])
    c = mb.mix(mb.math("LESS_THAN", z, Z_IF), sand, marl)
    bed = mb.wave(mb.mapping(pos, (0.3, 0.3, 1.0)), 1.6, 8.0, 2.0, "BANDS", "Z")
    c = mb.mix(mb.math("MULTIPLY", bed, 0.12), c, hexc(0x6a5536) + (1,))
    damp = mb.math("LESS_THAN", z, Z_FLOOR + 0.35)
    c = mb.mix(mb.math("MULTIPLY", damp, 0.5), c, hexc(0x3c3424) + (1,))
    # pick marks: elongated cells
    pm = mb.voronoi(pos, 6.0, "Distance")
    h = mb.math("ADD", mb.math("MULTIPLY", pm, 0.8), mb.math("MULTIPLY", mb.noise(pos, 25.0, 3), 0.3))
    mb.set(color=c, rough=0.9, normal=mb.bump(h, 0.7, 0.05))
    mb.m.diffuse_color = (*hexc(0xb09566), 1)
    return mb.m

def mat_spoil():
    mb = MB("spoil_sandstone")
    co = mb.tex_coord("Object")
    n = mb.noise(co, 1.2, 5); v = mb.voronoi(co, 9.0)
    c = mb.ramp(n, [(0.25, hexc(0x8a6a3c)), (0.5, hexc(0xb08a4e)), (0.75, hexc(0xc9a86c))])
    c = mb.mix(mb.math("MULTIPLY", mb.math("LESS_THAN", v, 0.12), 0.6), c, hexc(0x8e6d3c) + (1,))
    at = mb.n("ShaderNodeAttribute", attribute_name="fresh")
    c = mb.mix(mb.math("MULTIPLY", at.outputs["Fac"], 0.5), c, hexc(0x7d8a48) + (1,))   # old, grown-over toe
    v2 = mb.voronoi(co, 28.0); v3 = mb.voronoi(co, 70.0)
    c = mb.mix(mb.math("MULTIPLY", mb.math("LESS_THAN", v3, 0.18), 0.45), c, hexc(0x6a5030) + (1,))
    c = mb.mix(mb.math("MULTIPLY", mb.math("GREATER_THAN", mb.noise(co, 50.0, 2), 0.62), 0.5), c, hexc(0xe0cc9c) + (1,))
    hb = mb.math("ADD", mb.math("ADD", mb.math("MULTIPLY", v, 0.6), mb.math("MULTIPLY", v2, 0.5)), mb.math("MULTIPLY", v3, 0.35))
    mb.set(color=c, rough=0.95, normal=mb.bump(mb.math("SUBTRACT", 0.0, hb), 1.0, 0.04))
    mb.m.diffuse_color = (*hexc(0xc4a26a), 1)
    return mb.m

def mat_wood(name, c1, c2, scale=3.0, rough=0.7, axis="Z"):
    """long-grain wood: streaks run along the object's local axis (cylinders are built along local Z)"""
    mb = MB(name)
    co = mb.tex_coord("Object")
    st = {"Z": (7, 7, 0.35), "X": (0.35, 7, 7), "Y": (7, 0.35, 7)}[axis]
    g = mb.noise(mb.mapping(co, tuple(v * scale / 3.0 for v in st)), 6.0, 8.0, 0.7)
    fine = mb.noise(mb.mapping(co, tuple(v * scale * 4 / 3.0 for v in st)), 8.0, 4.0, 0.6)
    n = mb.noise(co, scale * 2, 4)
    h = mb.math("ADD", mb.math("MULTIPLY", g, 0.6), mb.math("MULTIPLY", fine, 0.4))
    c = mb.ramp(mb.math("ADD", mb.math("MULTIPLY", h, 0.8), mb.math("MULTIPLY", n, 0.25)), [(0.4, c2), (0.55, c1), (0.68, tuple(min(1, x * 1.35) for x in c1))])
    lines = mb.wave(mb.mapping(co, tuple(v * scale / 3.0 for v in st)), 9.0, 7.0, 3.0, "BANDS", "X" if axis != "X" else "Y", "SAW")
    ln = mb.math("GREATER_THAN", lines, 0.9)
    c = mb.mix(mb.math("MULTIPLY", ln, 0.5), c, tuple(x * 0.4 for x in c2) + (1,))
    chk = mb.math("LESS_THAN", mb.noise(mb.mapping(co, tuple(v * scale * 2 / 3.0 for v in st)), 4.0, 2.0), 0.28)
    c = mb.mix(mb.math("MULTIPLY", chk, 0.6), c, (0.03, 0.02, 0.01, 1))
    hb = mb.math("SUBTRACT", mb.math("ADD", fine, mb.math("MULTIPLY", ln, 0.3)), mb.math("MULTIPLY", chk, 0.8))
    mb.set(color=c, rough=rough, normal=mb.bump(hb, 0.7, 0.02))
    mb.m.diffuse_color = (*c1, 1)
    return mb.m

def mat_rope():
    mb = MB("rope_hemp")
    co = mb.tex_coord("UV")
    w = mb.wave(co, 6.0, 1.5, 1.0, "BANDS", "DIAGONAL")
    c = mb.ramp(w, [(0.2, hexc(0x8c7448)), (0.8, hexc(0xcdb27a))])
    mb.set(color=c, rough=0.85, normal=mb.bump(w, 0.9, 0.02))
    mb.m.diffuse_color = (*hexc(0xb59a68), 1)
    return mb.m

def mat_wicker():
    mb = MB("wicker")
    co = mb.tex_coord("Object")
    a = mb.wave(mb.mapping(co, (1, 1, 1)), 22.0, 0.5, 0.0, "BANDS", "Z")
    b = mb.wave(mb.mapping(co, (1, 1, 1), rot=(0, 0, 0)), 30.0, 0.5, 0.0, "RINGS", "Z")
    h = mb.math("MULTIPLY", a, b)
    c = mb.ramp(mb.math("ADD", h, mb.math("MULTIPLY", mb.noise(co, 20, 2), 0.3)), [(0.1, hexc(0x6e5228)), (0.6, hexc(0xb08a4c)), (0.9, hexc(0xcaa86a))])
    mb.set(color=c, rough=0.8, normal=mb.bump(h, 0.8, 0.02))
    mb.m.diffuse_color = (*hexc(0xa8834a), 1)
    return mb.m

def mat_foliage(name, c1, c2):
    mb = MB(name)
    co = mb.tex_coord("Object")
    oi = mb.n("ShaderNodeObjectInfo")
    v = mb.voronoi(co, 16.0); n = mb.noise(co, 3.0, 4)
    c = mb.ramp(mb.math("ADD", mb.math("MULTIPLY", n, 0.7), mb.math("MULTIPLY", oi.outputs["Random"], 0.4)),
                [(0.25, c2), (0.65, c1), (0.95, tuple(min(1, x * 1.6) for x in c1))])
    c = mb.mix(mb.math("MULTIPLY", mb.math("LESS_THAN", v, 0.25), 0.55), c, tuple(x * 0.35 for x in c2) + (1,))
    h = mb.math("ADD", mb.voronoi(co, 16.0, "Distance"), mb.math("MULTIPLY", mb.noise(co, 40, 3), 0.4))
    mb.set(color=c, rough=0.75, normal=mb.bump(h, 1.0, 0.08), sss=0.15)
    mb.m.diffuse_color = (*c1, 1)
    return mb.m

def mat_skin(name, c):
    """matte enamel-painted skin: slight blush/shadow variation, no plastic sheen"""
    mb = MB(name)
    co = mb.tex_coord("Object")
    n = mb.noise(co, 25.0, 3)
    cc = mb.mix(mb.math("MULTIPLY", n, 0.35), c + (1,), (c[0] * 1.15, c[1] * 0.8, c[2] * 0.75, 1))
    mb.set(color=cc, rough=0.78, sss=0.04, normal=mb.bump(mb.noise(co, 120.0, 2), 0.15, 0.003))
    mb.m.diffuse_color = (*c, 1)
    return mb.m

def mat_cloth(name, c):
    """painted wool tunic: vertical folds (bump + shaded recesses), mottled dye, dust at the hem"""
    mb = MB(name)
    co = mb.tex_coord("Object")
    x, y, z = mb.sepxyz(co)
    fold = mb.noise(mb.mapping(co, (9.0, 9.0, 0.8)), 3.0, 3.0, 0.5)
    fold2 = mb.wave(mb.mapping(co, (1.0, 1.0, 0.1)), 12.0, 6.0, 2.0, "RINGS", "Z")
    folds = mb.math("ADD", mb.math("MULTIPLY", fold, 0.7), mb.math("MULTIPLY", fold2, 0.3))
    n = mb.noise(co, 14.0, 4)
    cc = mb.mix(mb.math("MULTIPLY", n, 0.3), c + (1,), (c[0] * 1.2, c[1] * 1.15, c[2] * 1.1, 1))
    cc = mb.mix(mb.math("MULTIPLY", mb.math("SUBTRACT", 1.0, folds), 0.45), cc, tuple(v * 0.45 for v in c) + (1,))
    hem = mb.math("LESS_THAN", z, 0.62)
    cc = mb.mix(mb.math("MULTIPLY", hem, 0.35), cc, hexc(0x7a6448) + (1,))
    weave = mb.wave(co, 260.0, 0.0, 0.0, "BANDS", "X")
    h = mb.math("ADD", mb.math("MULTIPLY", folds, 1.0), mb.math("MULTIPLY", weave, 0.05))
    mb.set(color=cc, rough=0.9, sheen=0.25, normal=mb.bump(h, 0.6, 0.02))
    mb.m.diffuse_color = (*c, 1)
    return mb.m

M = {}
M["ground"] = mat_grass_ground()
M["grass"] = mat_static_grass()
M["section"] = mat_section()
M["rock"] = mat_rockwall()
M["spoil"] = mat_spoil()
M["wood"] = mat_wood("wood_oak", hexc(0x9a7448), hexc(0x5c4128), 2.0, 0.65)
M["wood_old"] = mat_wood("wood_weathered", hexc(0x7a5f45), hexc(0x4a3826), 2.0, 0.8)   # N2: warm weathered oak, not grey
M["wood_x"] = mat_wood("wood_oak_x", hexc(0x9a7448), hexc(0x5c4128), 2.0, 0.65, axis="X")
M["walnut"] = mat_wood("base_walnut", hexc(0x5a3a22), hexc(0x2e1d10), 0.6, 0.35, axis="X")
def add_edge_wear(m, col, amount=0.9):
    nt = m.node_tree; b = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    src = b.inputs["Base Color"].links[0].from_socket
    geo = nt.nodes.new("ShaderNodeNewGeometry")
    rp = nt.nodes.new("ShaderNodeValToRGB"); rp.color_ramp.elements[0].position = 0.53; rp.color_ramp.elements[1].position = 0.6
    nt.links.new(geo.outputs["Pointiness"], rp.inputs[0])
    nz = nt.nodes.new("ShaderNodeTexNoise"); nz.inputs["Scale"].default_value = 40.0
    mul = nt.nodes.new("ShaderNodeMath"); mul.operation = "MULTIPLY"
    nt.links.new(rp.outputs[0], mul.inputs[0]); nt.links.new(nz.outputs["Fac"], mul.inputs[1])
    mx = nt.nodes.new("ShaderNodeMix"); mx.data_type = "RGBA"
    nt.links.new(mul.outputs[0], sock(mx, "Factor_Float")); nt.links.new(src, sock(mx, "A_Color"))
    sock(mx, "B_Color").default_value = col + (1,)
    nt.links.new(sock(mx, "Result_Color", True), b.inputs["Base Color"])
# (pointiness edge wear dropped: too coarse on the low-poly plinth; a 4-segment bevel catches the light instead)
def mat_bark(name, c1, c2):
    mb = MB(name)
    co = mb.tex_coord("Object")
    fis = mb.voronoi(mb.mapping(co, (9.0, 9.0, 1.6)), 1.0, "Distance")
    nd = mb.n("ShaderNodeTexVoronoi"); nd.feature = "DISTANCE_TO_EDGE"; nd.inputs["Scale"].default_value = 1.0
    mb.l(mb.mapping(co, (9.0, 9.0, 1.4)), nd.inputs["Vector"])
    edge = nd.outputs["Distance"]
    n = mb.noise(co, 20.0, 4)
    c = mb.ramp(mb.math("ADD", mb.math("MULTIPLY", n, 0.6), mb.math("MULTIPLY", fis, 0.4)), [(0.3, c2), (0.7, c1)])
    c = mb.mix(mb.math("MULTIPLY", mb.math("LESS_THAN", edge, 0.08), 0.7), c, (0.02, 0.016, 0.012, 1))
    lich = mb.math("GREATER_THAN", mb.noise(co, 6.0, 3), 0.74)
    c = mb.mix(mb.math("MULTIPLY", lich, 0.25), c, hexc(0x8e9a6a) + (1,))
    mb.set(color=c, rough=0.92, normal=mb.bump(mb.math("ADD", edge, mb.math("MULTIPLY", n, 0.3)), 1.0, 0.04))
    mb.m.diffuse_color = (*c1, 1)
    return mb.m
M["bark"] = mat_bark("bark", hexc(0x4e3a28), hexc(0x241a12))
M["birch"] = simple_mat("birch_bark", hexc(0xd8d3c4), 0.8, 0.25, 25, 0.4)
M["rope"] = mat_rope()
M["wicker"] = mat_wicker()
M["iron"] = simple_mat("iron", hexc(0x3b3936), 0.45, 0.2, 40, 0.2, metal=0.7)
M["leather"] = simple_mat("leather", hexc(0x5a3a20), 0.6, 0.15, 20, 0.15)
M["stone"] = simple_mat("stone_grey", hexc(0x9a9284), 0.9, 0.25, 6, 0.6)
M["terracotta"] = simple_mat("terracotta", hexc(0xb0603a), 0.7, 0.15, 10, 0.2)
M["thatch"] = mat_wood("thatch", hexc(0xc8ab62), hexc(0x7d6634), 6.0, 0.9, axis="Y")
M["brass"] = simple_mat("brass", hexc(0xc9a04a), 0.32, 0.05, 30, 0.02, metal=1.0)
M["black"] = simple_mat("enamel_black", hexc(0x161412), 0.5, 0.0, 10, 0.0)
M["label_cut"] = simple_mat("label_cut", hexc(0x161412), 0.5, 0.0, 10, 0.0)
M["card"] = simple_mat("label_card", hexc(0xf4ecdc), 0.8, 0.02, 10, 0.0)
M["card_cut"] = simple_mat("card_cut", hexc(0xf4ecdc), 0.8, 0.02, 10, 0.0)
M["label_small"] = simple_mat("label_small", hexc(0x161412), 0.5, 0.0, 10, 0.0)
M["card_small"] = simple_mat("card_small", hexc(0xf4ecdc), 0.8, 0.02, 10, 0.0)
M["madder"] = simple_mat("pole_red", hexc(0xa0402e), 0.7, 0.05, 10, 0.0)
M["eye"] = simple_mat("eye_paint", hexc(0x1c140e), 0.3, 0.0, 10, 0.0)
M["felt"] = simple_mat("table_felt", hexc(0x8a8478), 0.95, 0.06, 3, 0.25)
M["backdrop"] = simple_mat("backdrop", hexc(0xcfc8bc), 0.95, 0.04, 0.5, 0.0)
M["ember"] = MB("ember").set(color=(0.1, 0.03, 0.01, 1), emit=hexc(0xff6a1a), emit_strength=6.0, rough=0.8)
M["flame"] = MB("flame").set(color=(1, 0.6, 0.2, 1), emit=hexc(0xffa64a), emit_strength=60.0)
M["water"] = MB("water").set(color=hexc(0x4a7fa8) + (1,), rough=0.05, transmission=0.6, ior=1.33, coat=1.0)
M["foliage"] = [mat_foliage("foliage_a", hexc(0x557a2a), hexc(0x2c4416)), mat_foliage("foliage_b", hexc(0x6b8a30), hexc(0x34501a)),
                mat_foliage("foliage_c", hexc(0x7c8c34), hexc(0x3e4e1c)), mat_foliage("foliage_d", hexc(0x47702e), hexc(0x24401a))]
M["leaf"] = simple_mat("leaf_litter", hexc(0x9a6a2e), 0.8, 0.5, 4, 0.1)
def mat_chunk():
    mb = MB("sandstone_chunk")
    co = mb.tex_coord("Object"); oi = mb.n("ShaderNodeObjectInfo")
    base = mb.ramp(oi.outputs["Random"], [(0.0, hexc(0x7a5e36)), (0.4, hexc(0xa8844c)), (0.75, hexc(0xc4a26a)), (1.0, hexc(0x9a8a6a))])
    n = mb.noise(co, 30.0, 4)
    c = mb.mix(mb.math("MULTIPLY", n, 0.35), base, hexc(0x4a3a24) + (1,))
    mb.set(color=c, rough=0.92, normal=mb.bump(mb.math("ADD", n, mb.voronoi(co, 25.0)), 0.9, 0.03))
    mb.m.diffuse_color = (*hexc(0xa8844c), 1)
    return mb.m
M["chunk"] = mat_chunk()

# ------------------------------------------------------------------------------------------
# GROUND BLOCK: terrain + 4 painted section faces, shaft and gallery cut by boolean
# ------------------------------------------------------------------------------------------
def build_block():
    bm = bmesh.new()
    nx, ny = 144, 96
    grid = []
    for j in range(ny + 1):
        row = []
        for i in range(nx + 1):
            x = X0 + (X1 - X0) * i / nx; y = Y0 + (Y1 - Y0) * j / ny
            row.append(bm.verts.new((x, y, surf(x, y))))
        grid.append(row)
    for j in range(ny):
        for i in range(nx):
            bm.faces.new((grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]))
    # walls: extrude boundary down; give the walls horizontal rows (for clean booleans/shading)
    ring = [grid[0][i] for i in range(nx + 1)] + [grid[j][nx] for j in range(1, ny + 1)] + \
           [grid[ny][i] for i in range(nx - 1, -1, -1)] + [grid[j][0] for j in range(ny - 1, 0, -1)]
    zs = [None] + [zd(d) for d in (0.6, 1.5, 2.5)] + [Z_BOT + (zd(2.5) - Z_BOT) * t for t in (0.75, 0.5, 0.25)] + [Z_BOT]
    prev = ring
    for k in range(1, len(zs)):
        cur = [bm.verts.new((v.co.x, v.co.y, min(zs[k], v.co.z - 0.05))) for v in ring]
        for a in range(len(ring)):
            b = (a + 1) % len(ring)
            bm.faces.new((prev[a], prev[b], cur[b], cur[a]))
        prev = cur
    bm.faces.new(list(reversed(prev)))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = mesh_obj("ground_block", bm)
    for m in (M["ground"], M["section"], M["rock"]): ob.data.materials.append(m)

    # cutters
    def cutter_cyl(name, r, z0, z1, seg=48):
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r, depth=z1 - z0)
        bmesh.ops.translate(bm, verts=bm.verts, vec=(0, 0, (z0 + z1) / 2))
        # irregular hand-dug wall
        for v in bm.verts:
            a = math.atan2(v.co.y, v.co.x)
            k = 1 + 0.035 * noise.noise(Vector((math.cos(a) * 2, math.sin(a) * 2, v.co.z * 0.7)))
            v.co.x *= k; v.co.y *= k
        return bm
    # N1: the torus narrowings are part of the rock - pinch the cutter from r 0.6 to 0.425 over ~0.3 m at each ring
    RINGS = [zd(d) for d in (3, 8, 13, 18, 23, 28, 33)]
    def shaft_r(z):
        r = P5_DIAM / 2
        for zr in RINGS:
            t = abs(z - zr) / 0.17
            depth = 0.175 if zr in (RINGS[0], RINGS[-1]) else 0.06      # critic r2: avoid the 'bamboo' read
            if t < 1: r = min(r, P5_DIAM / 2 - depth * 0.5 * (1 + math.cos(math.pi * t)))
        return r
    Z_SB = Z_FLOOR + 0.6   # shaft cutter ends inside the gallery void (coplanar floors left a hole in the boolean)
    zs = sorted(set([Z_SB + i * (H0 + 3.0 - Z_SB) / 120 for i in range(121)] + [zr + k * 0.034 for zr in RINGS for k in range(-6, 7)]))
    bm = bmesh.new(); seg = 48; rows = []
    for z in zs:
        r = shaft_r(z); row = []
        for i in range(seg):
            a = 2 * math.pi * i / seg; ca_, sa_ = math.cos(a), math.sin(a)
            k = (1 + 0.06 * noise.noise(Vector((ca_ * 2, sa_ * 2, z * 0.7))) + 0.05 * noise.noise(Vector((ca_ * 3, sa_ * 3, z * 2.6)))
                 + 0.025 * noise.noise(Vector((ca_ * 7, sa_ * 7, z * 9.0))))   # hand-dug: bulges + pick marks
            row.append(bm.verts.new((r * k * math.cos(a), r * k * math.sin(a), z)))
        rows.append(row)
    for r0, r1 in zip(rows, rows[1:]):
        for i in range(seg): bm.faces.new((r0[i], r0[(i + 1) % seg], r1[(i + 1) % seg], r1[i]))
    bm.faces.new(list(reversed(rows[0]))); bm.faces.new(rows[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    # add loop rows so the wobble shows (subdivide via bisect planes)
    me = bpy.data.meshes.new("cut_shaft"); bm.to_mesh(me); bm.free()
    shaft_c = bpy.data.objects.new("cut_shaft", me); link(shaft_c, C_PROTO)
    sub = shaft_c.modifiers.new("sub", "SUBSURF"); sub.levels = 0
    # gallery (S5: flat crown, rounded corners). M2: teams dug EASTWARDS. P5 heading = shaft foot -> east face;
    # P4 heading arrives from the west and is breaking through a thin rock septum into P5's shaft foot.
    def gal_box(name, gx0, gx1, seed=0.0, ragged_x0=True, ragged_x1=True, wide=0.0, blocky=0.0):
        """organic hand-hewn gallery: flat-ish crown with rounded corners, ~1.1-1.3 m wide, ~1.9 m high,
        walls wander and bulge, pick marks; floor stays level at Z_FLOOR; working faces ragged."""
        nz = lambda *c: noise.noise(Vector(c))
        nx = max(8, int((gx1 - gx0) / 0.06)); NP = 36
        bm = bmesh.new(); rings = []
        for i in range(nx + 1):
            x = gx0 + (gx1 - gx0) * i / nx
            foot = math.exp(-(x / 0.75) ** 2)                      # shaft-foot chamber: a little wider
            wf = 1.26 + wide + 0.07 * nz(x * 0.6, seed, 1.1) + 0.14 * foot   # floor width (trapezoid: floor > crown)
            wc = 1.02 + wide + 0.08 * nz(x * 0.5, seed, 2.3) + 0.12 * foot   # crown width
            hh = GAL_H + 0.13 * nz(x * 0.45, seed, 3.7) + 0.09 * nz(x * 1.7, seed, 4.1) + 0.05 * nz(x * 6.0, seed, 4.6)
            yc = 0.05 * nz(x * 0.25, seed, 5.3)                    # slight wander of the axis
            rc = 0.2
            ring = []
            for j in range(NP):
                t = j / NP                                         # around the profile, starting at floor-right
                # parametrise: 0..0.15 floor (right->left mirrored below), walls, corners, crown
                ang = 2 * math.pi * t
                # superellipse-ish rounded rectangle in (y, z) with flat floor
                cy, sz_ = math.cos(ang), math.sin(ang)
                ex = 6.0
                yy = math.copysign(abs(cy) ** (2 / ex), cy); zz = math.copysign(abs(sz_) ** (2 / ex), sz_)
                zrel = (zz + 1) / 2                                # 0 floor .. 1 crown
                half = (wf + (wc - wf) * zrel) / 2
                y = yc + yy * half
                z = Z_FLOOR + max(0.0, zrel) * hh
                if zz < -0.98: z = Z_FLOOR                         # flat floor
                elif zrel > 0.02:                                  # pick marks + bulges on walls and crown
                    d = 0.03 * nz(x * 5.0, j * 0.35, seed + 7) + 0.014 * nz(x * 14.0, j * 0.9, seed + 9) + 0.02 * nz(x * 1.2, zrel * 2, seed + 11)
                    amp = 0.06 if zz > 0.85 else 0.022
                    if blocky:   # whole limestone blocks broken out: stepped, flat-faced recesses
                        cell = nz(math.floor(x / 0.45) * 1.7, math.floor(zrel * 3) * 1.3, seed + 31)
                        d += blocky * max(0.0, cell)
                    d += amp * (abs(math.sin(math.pi * (x + 0.6 * zrel * (1 if yy > 0 else -1)) / 0.3 + 3.0 * nz(x * 0.9, zrel * 2.5, seed + 21))) ** 0.5 - 0.5)   # pick bites: scalloped crown, diagonal on walls
                    y += d * (1 if yy > 0 else -1) * min(1.0, abs(yy) * 1.5)
                    z += d * max(0.0, zz)
                ring.append(bm.verts.new((x, y, z)))
            rings.append(ring)
        for r0, r1 in zip(rings, rings[1:]):
            for j in range(NP): bm.faces.new((r0[j], r0[(j + 1) % NP], r1[(j + 1) % NP], r1[j]))
        for ring, sgn, rag in ((rings[0], -1, ragged_x0), (rings[-1], 1, ragged_x1)):   # ragged working faces
            c = sum((v.co for v in ring), Vector()) / NP
            if rag:
                for v in ring: v.co.x += sgn * (0.09 * nz(v.co.y * 2.5, v.co.z * 2.5, seed + 13) + 0.04 * nz(v.co.y * 8, v.co.z * 8, seed + 15) + 0.05)
            prev = ring
            for si, sc_ in enumerate((0.75, 0.5, 0.25)):
                inner = []
                for v in ring:
                    q = c + (v.co - c) * sc_
                    q.x = c.x + sgn * ((0.16 if rag else 0.03) * (1 - sc_ * sc_) + (0.06 * nz(q.y * 3, q.z * 3, seed + 17 + si) if rag else 0))
                    inner.append(bm.verts.new(q))
                for j in range(NP):
                    f = (prev[j], prev[(j + 1) % NP], inner[(j + 1) % NP], inner[j])
                    bm.faces.new(f if sgn > 0 else tuple(reversed(f)))
                prev = inner
            cv = bm.verts.new(c + Vector((sgn * (0.17 if rag else 0.03), 0, 0)))
            for j in range(NP):
                f = (prev[j], prev[(j + 1) % NP], cv)
                bm.faces.new(f if sgn > 0 else tuple(reversed(f)))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
        o = bpy.data.objects.new(name, me); link(o, C_PROTO); return o
    gal_c = gal_box("cut_gal", -0.75, 4.0, 0.0, ragged_x0=False)
    arch_c = gal_box("cut_gal_p4", -3.2, SEPT_X0, 5.0, wide=0.15, blocky=0.22)
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=2, radius=0.16)
    for v in bm.verts: v.co += Vector((noise.noise(v.co * 9) * 0.04, noise.noise(v.co * 9 + Vector((3, 0, 0))) * 0.04, 0))
    bmesh.ops.scale(bm, vec=(2.6, 1.1, 0.95), verts=bm.verts)
    bmesh.ops.translate(bm, vec=((SEPT_X0 - 0.62) / 2, 0.05, Z_FLOOR + 0.9), verts=bm.verts)
    me = bpy.data.meshes.new("cut_hole"); bm.to_mesh(me); bm.free()
    hole_c = bpy.data.objects.new("cut_hole", me); link(hole_c, C_PROTO)
    # S7 / critic: lamp niches with real depth in the north wall (B p.29)
    niche_cs = []
    for nx in NICHE_X:
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
        bmesh.ops.scale(bm, vec=(0.24, 0.36, 0.22), verts=bm.verts)
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=0.04, segments=2, affect="EDGES")
        bmesh.ops.translate(bm, vec=(nx, GAL_W / 2 + 0.0, NICHE_Z), verts=bm.verts)
        me = bpy.data.meshes.new("cut_niche"); bm.to_mesh(me); bm.free()
        o = bpy.data.objects.new("cut_niche", me); link(o, C_PROTO); niche_cs.append(o)
    # rough working faces at both gallery ends
    for c in [shaft_c, gal_c, arch_c, hole_c] + niche_cs:
        c.data.materials.append(M["rock"])
        bo = ob.modifiers.new("bool_" + c.name, "BOOLEAN"); bo.operation = "DIFFERENCE"; bo.solver = "EXACT"
        bo.object = c
    dg = bpy.context.evaluated_depsgraph_get()
    newme = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    ob.modifiers.clear(); old = ob.data; ob.data = newme; bpy.data.meshes.remove(old)
    me = ob.data
    # material slots: 0 ground, 1 section, 2 rock (boolean faces keep cutter material index -> remap)
    if len(me.materials) < 3:
        pass
    def on_outer(c):
        e = 1e-3
        return abs(c.y - Y0) < e or abs(c.y - Y1) < e or abs(c.x - X0) < e or abs(c.x - X1) < e or abs(c.z - Z_BOT) < e
    for p in me.polygons:
        c = p.center
        if on_outer(c) and not (abs(c.y) < 1e-3 and False):
            p.material_index = 1
        elif p.normal.z > 0.5 and c.z > -3.0 and math.hypot(c.x, c.y) > P5_DIAM / 2 + 0.02:
            p.material_index = 0
        else:
            p.material_index = 2
    # vertex attributes: wear (paths, work floor) and grass density group
    wear = me.color_attributes.new("wear", "FLOAT_COLOR", "POINT") if False else None
    attr = me.attributes.new("wear", "FLOAT", "POINT")
    vg = ob.vertex_groups.new(name="grass")
    vgl = ob.vertex_groups.new(name="litter")
    vdata = [(v.index, v.co.copy(), v.normal.z) for v in me.vertices]
    gw, lw = [], []
    for vi, co, nz in vdata:
        x, y, z = co
        w = 0.0
        r = math.hypot(x, y)
        w = max(w, 1.0 - max(0.0, (r - 1.6)) / 1.2)           # trampled work floor round the mouth
        w = max(w, path_wear(x, y))
        w = min(1.0, max(0.0, w + 0.25 * noise.noise(Vector((x * 1.3, y * 1.3, 4.0)))))
        attr.data[vi].value = w
        edge = min(abs(x - X0), abs(x - X1), abs(y - Y0), abs(y - Y1)) < 0.02
        if z > -3.0 and nz > 0.3 and not edge:
            gw.append((vi, max(0.0, 1.0 - 1.3 * w))); lw.append((vi, max(0.0, min(1.0, (y - 3.0) / 4.0)) * (1 - w)))
    for vi, w in gw: vg.add([vi], w, "REPLACE")
    for vi, w in lw: vgl.add([vi], w, "REPLACE")
    for p in me.polygons: p.use_smooth = False
    return ob

PATHS = [  # polylines of trodden paths (x, y)
    [(0.9, 1.0), (2.2, 2.4), (3.3, 4.2), (4.2, 5.8), (5.2, 7.4)],             # to the shelter (through heap gap)
    [(-1.0, 0.9), (-2.0, 1.5), (-2.9, 2.2)],                                    # onto the spoil heap
    [(-1.2, 0.6), (-3.0, 0.7), (-5.6, 0.9), (-8.8, 1.2)],                      # along the survey line to the west
]
def seg_dist(px, py, a, b):
    ax, ay = a; bx, by = b; dx, dy = bx - ax, by - ay
    t = max(0, min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)))
    return math.hypot(px - ax - t * dx, py - ay - t * dy)
def path_wear(x, y):
    w = 0.0
    for pl in PATHS:
        for a, b in zip(pl, pl[1:]):
            d = seg_dist(x, y, a, b)
            w = max(w, 1.0 - d / 0.55)
    return max(0.0, w)

ground = build_block()

# ------------------------------------------------------------------------------------------
# SPOIL HEAP: half ring round the mouth (back half), gap for the path, closed by the cut face
# ------------------------------------------------------------------------------------------
HEAP_R0, HEAP_R1 = _H["r0"], _H["r1"]   # S2: ~70 m3 loose for the full ring (shaft + start of gallery)
# round 3: figures need cleared footing. Working platform (rounded box round the windlass) + standing pads.
PLATFORM = tuple(_H["platform"])        # cx, cy, half-x, half-y, falloff
HEAP_PADS = [tuple(p_) for p_ in _H["pads"]]
REPOSE = math.tan(math.radians(_H["reposeDeg"]))             # (x, y, radius) flattened standing spots on the heap (tipper)
def _sstep(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a))); return t * t * (3 - 2 * t)
def heap_h(r, phi):
    h = _heap_raw(r, phi)
    x, y = r * math.cos(phi), r * math.sin(phi)
    cx, cy, hx, hy, fo = PLATFORM
    dx, dy = max(0.0, abs(x - cx) - hx), max(0.0, abs(y - cy) - hy)
    dpl = math.hypot(dx, dy)
    h = min(h * _sstep(0.0, fo, dpl), REPOSE * dpl)                 # cut edge of the platform also at repose
    for px, py, pr in HEAP_PADS:
        hp = _heap_raw(math.hypot(px, py), math.atan2(py, px)) * 0.92
        h = hp + (h - hp) * _sstep(pr, pr + 0.45, math.hypot(x - px, y - py))
    return h
def _heap_raw(r, phi):
    t = (r - HEAP_R0) / (HEAP_R1 - HEAP_R0)
    if t <= 0 or t >= 1: return 0.0
    prof = math.sin(math.pi * t) ** 1.3 * (1.0 - 0.35 * t)
    gap = 1.0
    for gc, gw in ((_H["gapPhi"][0] * math.pi, _H["gapPhi"][1] * math.pi),):
        dd = abs(phi - gc) / gw
        gap = min(gap, max(0.0, min(1.0, (dd - 0.55) * 2.0)))
    x, y = r * math.cos(phi), r * math.sin(phi)
    n = sn(x * 0.7, y * 0.7, 1.7) * 0.25 + sn(x * 2.5, y * 2.5, 3.1) * 0.08
    n += 0.05 * sn(x * 7.0, y * 7.0, 5.3) + 0.04 * max(0.0, vn(x * 4.0, y * 4.0, 0.5) - 0.5)
    h = max(0.0, (_H["height"] * prof) * (0.85 + n) * gap)
    return min(h, REPOSE * min(r - HEAP_R0, HEAP_R1 - r))      # critic r3: 35 deg angle of repose at the toes

def build_heap():
    bm = bmesh.new()
    nr, nphi = 90, 360
    rows = []
    for j in range(nphi + 1):
        phi = math.pi * j / nphi
        row = []
        for i in range(nr + 1):
            r = HEAP_R0 + (HEAP_R1 - HEAP_R0) * i / nr
            x, y = r * math.cos(phi), r * math.sin(phi)
            y = max(y, 0.0)
            hh = heap_h(r, phi)
            z = surf(x, y) + hh - (0.06 if hh < 0.02 else 0.0)
            row.append(bm.verts.new((x, y, z)))
        rows.append(row)
    for j in range(nphi):
        for i in range(nr):
            bm.faces.new((rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j + 1][i]))
    # caps on the section plane (phi = 0 and pi): profile + a base line 0.3 below ground
    for j, flip in ((0, False), (nphi, True)):
        prof = rows[j]
        base = [bm.verts.new((v.co.x, 0.0, min(v.co.z, surf(v.co.x, 0.0) + 0.005))) for v in prof]
        for i in range(nr):
            f = (prof[i], base[i], base[i + 1], prof[i + 1])
            bm.faces.new(f if not flip else tuple(reversed(f)))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.normal_update()
    for f in bm.faces:
        c = f.calc_center_median()
        if abs(c.y) < 1e-4 and abs(f.normal.y) > 0.5 and f.normal.y > 0: f.normal_flip()
    ob = mesh_obj("spoil_heap", bm, mat=M["spoil"], smooth=True)
    ob.data.materials.append(M["section"])
    me = ob.data
    at = me.attributes.new("fresh", "FLOAT", "POINT")
    for v in me.vertices:
        r = math.hypot(v.co.x, v.co.y)
        at.data[v.index].value = max(0.0, min(1.0, (r - 4.0) / 0.8))
    for p in me.polygons:
        if abs(p.center.y) < 1e-3 and abs(p.normal.y) > 0.9:
            p.material_index = 0; p.use_smooth = False
    return ob
heap = build_heap()

def ground_z(x, y):
    """surface incl. heap (for placing props)"""
    z = surf(x, y)
    r = math.hypot(x, y)
    if y > 0 and HEAP_R0 < r < HEAP_R1:
        z += heap_h(r, math.atan2(y, x))
    return z

# ------------------------------------------------------------------------------------------
# primitives
# ------------------------------------------------------------------------------------------
def cyl_between(name, a, b, r1, r2=None, mat=None, seg=12, coll=None, cap=True):
    a, b = Vector(a), Vector(b); r2 = r1 if r2 is None else r2
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=cap, segments=seg, radius1=r1, radius2=r2, depth=(b - a).length)
    ob = mesh_obj(name, bm, coll, mat, smooth=True)
    d = (b - a).normalized()
    ob.matrix_world = Matrix.Translation((a + b) / 2) @ d.to_track_quat("Z", "Y").to_matrix().to_4x4()
    return ob

def ico(name, loc, r, mat=None, sub=2, scale=(1, 1, 1), jitter=0.0, coll=None, seed=0):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r)
    if jitter:
        for v in bm.verts:
            v.co += v.co.normalized() * r * jitter * noise.noise(v.co * (3.0 / r) + Vector((seed, seed * 2, 0)))
    for v in bm.verts:
        v.co.x *= scale[0]; v.co.y *= scale[1]; v.co.z *= scale[2]
    ob = mesh_obj(name, bm, coll, mat, smooth=True)
    ob.location = loc
    return ob

def box(name, loc, size, mat=None, rot=(0, 0, 0), coll=None, bevel=0.0):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    if bevel:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=4, affect="EDGES")
        for f in bm.faces: f.smooth = True
    ob = mesh_obj(name, bm, coll, mat)
    ob.location = loc; ob.rotation_euler = rot
    return ob

def curve_obj(name, pts, radius, mat, coll=None, res=6, bevel_res=3):
    cu = bpy.data.curves.new(name, "CURVE"); cu.dimensions = "3D"
    cu.bevel_depth = radius; cu.bevel_resolution = bevel_res; cu.resolution_u = res
    cu.use_fill_caps = True
    sp = cu.splines.new("POLY" if len(pts) < 3 else "NURBS")
    sp.points.add(len(pts) - 1)
    for p, c in zip(sp.points, pts): p.co = (*c, 1)
    if sp.type == "NURBS":
        sp.use_endpoint_u = True; sp.order_u = min(4, len(pts))
    ob = bpy.data.objects.new(name, cu); link(ob, coll or C_SITE)
    cu.materials.append(mat)
    return ob

def rope_obj(name, pts, radius=0.025, coll=None):
    """three twisted strands (visible lay) along a path"""
    obs = []
    P = [Vector(p) for p in pts]
    # resample
    dense = []
    for a, b in zip(P, P[1:]):
        n = max(2, int((b - a).length / 0.03))
        for k in range(n): dense.append(a.lerp(b, k / n))
    dense.append(P[-1])
    for s in range(3):
        sp = []
        for k, p in enumerate(dense):
            if k < len(dense) - 1: t = (dense[k + 1] - p).normalized()
            u = t.orthogonal().normalized(); w = t.cross(u)
            ang = s * 2 * math.pi / 3 + k * 0.03 / (radius * 5.0)
            sp.append(p + (u * math.cos(ang) + w * math.sin(ang)) * radius * 0.55)
        cu = bpy.data.curves.new(name, "CURVE"); cu.dimensions = "3D"
        cu.bevel_depth = radius * 0.55; cu.bevel_resolution = 1; cu.use_fill_caps = True
        spl = cu.splines.new("POLY"); spl.points.add(len(sp) - 1)
        for pp, c in zip(spl.points, sp): pp.co = (*c, 1)
        ob = bpy.data.objects.new(f"{name}_s{s}", cu); link(ob, coll or C_SITE)
        cu.materials.append(M["rope"]); obs.append(ob)
    return obs

# ------------------------------------------------------------------------------------------
# FIGURES (metaball sculpt -> mesh): proper proportions, posed by simple forward kinematics
# ------------------------------------------------------------------------------------------
SKINS = [hexc(0xd9a384), hexc(0xc08566), hexc(0xa87050), hexc(0xcf9878), hexc(0x8f5f45)]
HAIRS = [hexc(0x2a1d14), hexc(0x3d2a1a), hexc(0x1a1410), hexc(0x6a3c1c), hexc(0x5a4a3a)]
TUNICS = {"undyed": hexc(0xbdb196), "offwhite": hexc(0xd6cdb8), "madder": hexc(0x8e4a3b), "ochre": hexc(0xa8894f),
          "woad": hexc(0x5a6b82), "olive": hexc(0x75704a), "brown": hexc(0x6a5038), "grey": hexc(0x8a8478)}   # muted wool (S9)
MSKIN = [mat_skin(f"skin_{i}", c) for i, c in enumerate(SKINS)]
MHAIR = [simple_mat(f"hair_{i}", c, 0.6, 0.15, 60, 0.4) for i, c in enumerate(HAIRS)]
MTUN = {k: mat_cloth("tunic_" + k, c) for k, c in TUNICS.items()}

MB_K = 0.70
# r5: CC0 MakeHuman head (dl/makehuman/mh_head.json, extracted by scratchpad/mh/extract_head.py from base.obj; read as data only)
_MHP = os.path.join(os.path.dirname(os.path.abspath(__file__)), "dl", "makehuman", "mh_head.json")
MHH = _json0.load(open(_MHP)) if os.path.exists(_MHP) and "--no-mh" not in sys.argv else None
MH_SC, MH_OFF = 0.92, Vector((0, 0, 0.035))
FIG_SPOTS, FIG_NAMES, GRIP_ERR, FIG_SUPPORT, GRIP_PTS, FIG_BONES = [], [], {}, {}, {}, {}
def clear_of_figs(x, y, pad=0.0):
    return all(math.hypot(x - fx, y - fy) > fr + pad for fx, fy, fr in FIG_SPOTS)      # visible radius / metaball radius (stiffness 2, threshold 0.6)

def limb_dir(fwd, side, twist=0.0):
    # local frame: figure faces -Y, up +Z, its right hand side is -X
    v = Vector((0, 0, -1))
    v.rotate(Euler((-fwd, 0, 0)))     # positive fwd swings the limb forward (-Y)
    v.rotate(Euler((0, side, 0)))
    v.rotate(Euler((0, 0, twist)))
    return v

def figure(name, loc, yaw, skin=0, hair=0, tunic="undyed", pose=None, scale=1.0, beard=False, cap=None,
           coll=None, hold=None, hood=False, braccae=None, support=None):
    """pose keys: lean, twist, armL/armR=(fwd, side, elbow), legL/legR=(hip_fwd, side, knee), crouch"""
    p = dict(lean=0.0, twist=0.0, armL=(0.1, 0.12, 0.2), armR=(0.1, -0.12, 0.2),
             legL=(0.0, 0.04, 0.0), legR=(0.0, -0.04, 0.0), drop=0.0, headpitch=0.0, headyaw=0.0)
    p.update(pose or {})
    fam = {}
    def fam_obj(key, res=0.018):
        if key in fam: return fam[key]
        if key == "skin": res = 0.0085   # r5: finer head so the painted face has enough vertices
        mb = bpy.data.metaballs.new(f"{name}_{key}"); mb.resolution = res; mb.render_resolution = min(res, 0.012)
        mb.threshold = 0.6
        ob = bpy.data.objects.new(f"{name}_{key}", mb); link(ob, COLL)
        fam[key] = ob
        return ob
    def cap_el(key, a, b, r, stiff=2.0):
        a, b = Vector(a), Vector(b)
        el = fam_obj(key).data.elements.new(); el.type = "CAPSULE"
        el.co = (a + b) / 2; el.size_x = max(0.001, (b - a).length / 2); el.radius = r / MB_K; el.stiffness = stiff
        el.rotation = (b - a).normalized().to_track_quat("X", "Z")
        return el
    def ell_el(key, c, size, r, rot=None, stiff=2.0):
        el = fam_obj(key).data.elements.new(); el.type = "ELLIPSOID"
        el.co = c; el.radius = r / MB_K; el.size_x, el.size_y, el.size_z = size; el.stiffness = stiff
        if rot is not None: el.rotation = rot
        return el
    def ball(key, c, r, stiff=2.0):
        el = fam_obj(key).data.elements.new(); el.type = "BALL"; el.co = c; el.radius = r / MB_K; el.stiffness = stiff
        return el

    # skeleton (metres, local, standing on z=0)
    drop = p["drop"]
    pelvis = Vector((0, 0, 0.93 - drop))
    body = Euler((p["lean"], 0, p["twist"])).to_matrix()      # r4: +lean tips the torso FORWARD (front = local -y)
    # legs (not leaned)
    legs = {}
    for side, sx, key in ((+1, 0.095, "legL"), (-1, -0.095, "legR")):
        hf, hs, kn = p[key]
        hip = pelvis + Vector((sx, 0, -0.04))
        d1 = limb_dir(hf, hs)
        knee = hip + d1 * 0.44
        d2 = limb_dir(hf - kn, hs)
        ankle = knee + d2 * 0.42
        fwd = limb_dir(hf - kn + math.pi / 2, hs * 0.3)
        toe = ankle + Vector((fwd.x * 0.6, fwd.y, min(0.0, fwd.z) * 0.3)).normalized() * 0.17
        legs[key] = (hip, knee, ankle, toe)
    lowest = min(min(v.z for v in legs[k]) for k in legs)
    lift = -lowest + 0.035
    # r4 auto-reach: slide the figure (horizontally) toward its IK grips until they are within arm's reach
    iks = [(k_, Vector(p[k_ + "_ik"])) for k_ in ("armL", "armR") if p.get(k_ + "_ik") is not None]
    if iks and support != "fixed":
        for _it in range(6):
            Ry = Matrix.Rotation(yaw, 3, "Z"); zz = loc[2]
            if support == "ground":
                zz = max(ground_z((Vector(loc) + Ry @ (pt * scale)).x, (Vector(loc) + Ry @ (pt * scale)).y) - (pt.z + lift - 0.035) * scale
                         for k_ in legs for pt in legs[k_][2:]) + 0.003
            mv = Vector((0, 0, 0))
            for k_, tgt in iks:
                shl = pelvis + body @ Vector((0.175 if k_ == "armL" else -0.175, 0.0, 0.47)) + Vector((0, 0, lift))
                shw = Vector((loc[0], loc[1], zz)) + Ry @ (shl * scale)
                dv = tgt - shw; short = dv.length - 0.56 * scale
                if short > 0:
                    hdir = Vector((dv.x, dv.y, 0)); hl = hdir.length
                    if hl > 1e-4: mv += hdir / hl * min(short / max(hl / dv.length, 0.3), 0.4) / len(iks)
            if mv.length < 0.003: break
            loc = (loc[0] + mv.x, loc[1] + mv.y, zz)
    if support == "ground":      # r4: stand on the terrain/heap under the feet (before the IK, so grips stay exact)
        Ry = Matrix.Rotation(yaw, 3, "Z"); need = -1e9
        for k_ in legs:
            for pt in legs[k_][2:]:
                w = Vector(loc) + Ry @ (pt * scale)
                need = max(need, ground_z(w.x, w.y) - (pt.z + lift - 0.035) * scale)
        loc = (loc[0], loc[1], need + 0.003)
    chest = pelvis + body @ Vector((0, 0, 0.40))
    neck = pelvis + body @ Vector((0, 0, 0.53))
    hpitch = Euler((p["lean"] * 0.4 + p["headpitch"], 0, p["twist"] + p["headyaw"])).to_matrix()
    head = neck + hpitch @ Vector((0, -0.008, 0.112))
    shoulders = {"armL": pelvis + body @ Vector((0.175, 0.0, 0.47)), "armR": pelvis + body @ Vector((-0.175, 0.0, 0.47))}
    arms = {}
    for key, sgn in (("armL", 1), ("armR", -1)):
        sh = shoulders[key]
        ik = (pose or {}).get(key + "_ik")
        if ik is not None:
            # world target -> figure-local (undo yaw/scale/lift), then 2-bone IK with a down/out/back pole
            T = Matrix.Rotation(-yaw, 3, "Z") @ ((Vector(ik) - Vector(loc)) / scale) - Vector((0, 0, lift))
            a_, b_ = 0.29, 0.31
            dv = T - sh; dd = min(max(dv.length, 0.08), a_ + b_ - 0.015); u = dv.normalized()
            pole = Vector((sgn * 0.6, 0.35, -1.0)); pole = (pole - u * pole.dot(u)).normalized()
            ca = (a_ * a_ + dd * dd - b_ * b_) / (2 * a_ * dd); sa = math.sqrt(max(0.0, 1 - ca * ca))
            elbow = sh + (u * ca + pole * sa) * a_
            hand = sh + u * dd
            GRIP_ERR.setdefault(name, {})[key] = round(max(0.0, dv.length - dd) * scale, 3)
            wrist = elbow + (hand - elbow) * (0.25 / 0.31)
            arms[key] = (sh, elbow, wrist, hand)
            continue
        fwd, side, elb = p[key]
        d1 = body @ limb_dir(fwd, side * 1.0)
        elbow = sh + d1 * 0.29
        d2 = body @ limb_dir(fwd + elb, side * 0.8)
        wrist = elbow + d2 * 0.25
        hand = wrist + d2 * 0.07
        arms[key] = (sh, elbow, wrist, hand)

    S = "skin"
    if MHH is None:   # head: cranium + jaw + nose + ears (metaballs; r5 default is the CC0 MakeHuman head, below)
        ell_el(S, head, (0.92, 1.05, 1.2), 0.08)
        ell_el(S, head + hpitch @ Vector((0, -0.03, -0.055)), (0.8, 0.9, 0.7), 0.048)
        ell_el(S, head + hpitch @ Vector((0, -0.082, -0.015)), (0.7, 1.0, 1.3), 0.02, stiff=1.6)   # nose wedge, catches light at 2 cm
        for ex in (-0.074, 0.074): ball(S, head + hpitch @ Vector((ex, 0.0, -0.005)), 0.013, 1.2)
    # ---- body: edge skeleton + Skin modifier (critic appendix A); limbs taper, real neck
    def skin_body(nm, pts, edges, radii, mat):
        me = bpy.data.meshes.new(nm); me.from_pydata([tuple(p) for p in pts], edges, []); me.update()
        ob = bpy.data.objects.new(nm, me); link(ob, COLL)
        ob.modifiers.new("skin", "SKIN"); sb = ob.modifiers.new("sub", "SUBSURF"); sb.levels = 1; sb.render_levels = 1
        sv = me.skin_vertices[0].data
        for i, r in enumerate(radii): sv[i].radius = r
        sv[0].use_root = True
        return ob, mat
    P, E, RAD = [], [], []
    def V(p, r):
        P.append(Vector(p)); RAD.append(r); return len(P) - 1
    i_pel = V(pelvis + body @ Vector((0, 0, 0.0)), (0.15, 0.105))
    i_wst = V(pelvis + body @ Vector((0, 0, 0.14)), (0.13, 0.095)); E.append((i_pel, i_wst))
    i_chs = V(pelvis + body @ Vector((0, 0, 0.33)), (0.15, 0.108)); E.append((i_wst, i_chs))
    i_nb = V(pelvis + body @ Vector((0, 0, 0.5)), (0.058, 0.058)); E.append((i_chs, i_nb))
    i_nt = V(head - hpitch @ Vector((0, -0.01, 0.07)), (0.05, 0.052)); E.append((i_nb, i_nt))
    for key in legs:
        hip, kn, an, toe = legs[key]
        ih = V(hip + Vector((0, 0, 0.02)), (0.085, 0.085)); E.append((i_pel, ih))
        im = V(hip.lerp(kn, 0.45), (0.072, 0.078)); E.append((ih, im))
        ik_ = V(kn, (0.05, 0.05)); E.append((im, ik_))
        ic = V(kn.lerp(an, 0.35) + Vector((0, 0.012, 0)), (0.052, 0.056)); E.append((ik_, ic))
        ia = V(an, (0.034, 0.034)); E.append((ic, ia))
    for key in arms:
        sh, el, wr, ha = arms[key]
        ish = V(sh, (0.052, 0.052)); E.append((i_chs, ish))
        ib = V(sh.lerp(el, 0.45), (0.047, 0.049)); E.append((ish, ib))
        ie = V(el, (0.038, 0.038)); E.append((ib, ie))
        iff = V(el.lerp(wr, 0.45), (0.039, 0.035)); E.append((ie, iff))
        iw = V(wr, (0.027, 0.021)); E.append((iff, iw))
        dh = (ha - wr).normalized(); sideh = dh.cross(Vector((0, 0, 1)))
        if sideh.length < 1e-3: sideh = Vector((1, 0, 0))
        sideh = sideh.normalized() * (1 if key == "armL" else -1)
        ipm = V(wr + dh * 0.045, (0.04, 0.017)); E.append((iw, ipm))                              # r5: palm (flat, wider than the wrist)
        ifg = V(ha + dh * 0.025 - Vector((0, 0, 0.012)), (0.034, 0.013)); E.append((ipm, ifg))   # fingers, curled down round the grip
        ith = V(wr + dh * 0.04 + sideh * 0.028 - Vector((0, 0, 0.006)), (0.013, 0.012)); E.append((iw, ith))   # thumb
    skin_objs = [skin_body(f"{name}_body", P, E, RAD, None)]
    for key in legs:   # feet / sandals
        hip, kn, an, toe = legs[key]
        cap_el("shoe", an + Vector((0, 0, -0.012)), toe, 0.038)
    if braccae:   # Gallic trousers: a slightly wider leg sleeve to the ankle
        P2, E2, R2 = [], [], []
        def V2(p, r):
            P2.append(Vector(p)); R2.append(r); return len(P2) - 1
        j0 = V2(pelvis + body @ Vector((0, 0, 0.03)), (0.16, 0.115))
        for key in legs:
            hip, kn, an, toe = legs[key]
            j1 = V2(hip + Vector((0, 0, 0.02)), (0.095, 0.095)); E2.append((j0, j1))
            j2 = V2(kn, (0.064, 0.064)); E2.append((j1, j2))
            j3 = V2(an + Vector((0, 0, 0.03)), (0.048, 0.048)); E2.append((j2, j3))
        skin_objs.append(skin_body(f"{name}_braccae", P2, E2, R2, "braccae"))
    # ---- tunic: lathe mesh with folds, hitched above the knee; skirt hangs plumb and is pushed off the thighs
    tw = Euler((p["lean"] * 0.7, 0, p["twist"])).to_matrix()   # skirt rotates with the pelvis (no bare backside when bending)
    belt_c = pelvis + body @ Vector((0, 0, 0.12))
    PROF = [(1.47, 0.07), (1.43, 0.17), (1.39, 0.205), (1.25, 0.175), (1.08, 0.17), (1.04, 0.15), (0.9, 0.18), (0.72, 0.19), (0.58, 0.2)]
    nth = 72; tb = bmesh.new(); rows = []
    phis = [random.uniform(0, 6.28) for _ in range(3)]
    thighs = [(legs[k][0], legs[k][1], 0.114) for k in legs] + [(legs[k][1], legs[k][2], 0.088) for k in legs]   # r5: shins too (kneeling)
    for hgt, r0 in PROF:
        row = []
        for i in range(nth):
            th = 2 * math.pi * i / nth
            A = max(0.0, min(1.0, (1.04 - hgt) / 0.48)) * 0.026
            pleat = abs(math.sin(4.5 * th + phis[0] + 0.6 * math.sin(2 * th + phis[1]))) ** 0.55 - 0.62   # r5: sharp pleats (creases are cusps)
            r = r0 + A * pleat + 0.25 * A * math.sin(13 * th + phis[1]) + (0.006 * (abs(math.sin(9 * th + phis[1])) ** 0.5 - 0.6) if 0.95 < hgt < 1.04 else 0)
            hh = hgt + (0.012 * math.sin(5 * th + phis[2]) if hgt < 0.6 else 0)
            loc_ = Vector((r * math.cos(th), r * 0.74 * math.sin(th), 0))
            if hgt >= 1.04:
                v = pelvis + body @ (loc_ + Vector((0, 0, hgt - 0.93)))
            else:   # below the belt: hang from the belt, plumb
                v = belt_c + tw @ (loc_ * (1.0 + 0.25 * min(1.0, p['lean'] * 1.5) * (1.04 - hgt) / 0.46) + Vector((0, 0, hgt - 1.04)))
                for (h0, k0, rr) in thighs:   # r5: limb radius + cloth clearance (cloth check)
                    d = k0 - h0; t = max(0.0, min(1.0, (v - h0).dot(d) / d.length_squared)); c = h0 + d * t
                    off = v - c
                    if off.length < rr: v = c + off.normalized() * rr
            row.append(tb.verts.new(v))
        rows.append(row)
    for r0_, r1_ in zip(rows, rows[1:]):
        for i in range(nth): tb.faces.new((r0_[i], r0_[(i + 1) % nth], r1_[(i + 1) % nth], r1_[i]))
    tun_ob = mesh_obj(f"{name}_tunic_m", tb, coll, MTUN[tunic], smooth=True)
    sol = tun_ob.modifiers.new("sol", "SOLIDIFY"); sol.thickness = 0.012; sol.offset = 1
    for key in (arms if not hood else []):   # short T-sleeves (hidden under a cape)
        sh, el, wr, ha = arms[key]
        cyl_between(f"{name}_sleeve", sh + (sh - el).normalized() * 0.03, sh.lerp(el, 0.42), 0.068, 0.062, MTUN[tunic], 18, cap=False).parent = tun_ob
    if hood:   # cucullus: shoulder cape + hood. r5 (critic r4 issue 5): snug to the body, folds, hood on the back
        # radius per vertex = outermost body surface along that direction (ray from outside in) + 1.8 cm, so the cape
        # drapes OVER shoulders and arms (nothing can pierce it), smoothed round the ring, flaring towards the hem.
        from mathutils.bvhtree import BVHTree
        dgw = bpy.context.evaluated_depsgraph_get(); dgw.update()
        bvbs = [BVHTree.FromObject(skin_objs[0][0], dgw), BVHTree.FromObject(tun_ob, dgw)]   # over the body AND the tunic
        bvbs += [BVHTree.FromObject(ch, dgw) for ch in tun_ob.children if ch.type == "MESH"]
        CROWS = [(1.52, 0.075), (1.47, 0.13), (1.42, 0.2), (1.36, 0.25), (1.29, 0.27), (1.21, 0.27), (1.13, 0.265)]
        cb = bmesh.new(); crow = []; prev = None
        for k, (hgt, r0) in enumerate(CROWS):
            A = pelvis + body @ Vector((0, 0, hgt - 0.93)); rads = []
            for i in range(nth):
                th = 2 * math.pi * i / nth; d = (body @ Vector((math.cos(th), 0.78 * math.sin(th), 0))).normalized()
                hd_ = [h[3] for h in (bv.ray_cast(A + d * 0.7, -d, 0.7) for bv in bvbs) if h[0] is not None]
                rads.append(max(r0 * (0.55 if k else 1.0), (0.7 - min(hd_)) if hd_ else 0.0) + (0.018 if k else 0.012))
            rads = [max(rads[(i + j) % nth] for j in (-2, -1, 0, 1, 2)) for i in range(nth)]
            rads = [sum(rads[(i + j) % nth] for j in (-2, -1, 0, 1, 2)) / 5 for i in range(nth)]
            if prev is not None: rads = [max(r, pr - 0.005) for r, pr in zip(rads, prev)]
            prev = rads; row = []
            for i in range(nth):
                th = 2 * math.pi * i / nth; d = (body @ Vector((math.cos(th), 0.78 * math.sin(th), 0))).normalized()
                fold = (abs(math.sin(5.5 * th + 1.3 + 0.5 * math.sin(3 * th))) ** 0.6 - 0.55) * 0.016 * (k / (len(CROWS) - 1)) ** 1.3
                v = A + d * (rads[i] + max(0.0, fold + 0.008))
                if k == len(CROWS) - 1: v.z += 0.012 * math.sin(7 * th + 0.4)          # uneven hem
                row.append(cb.verts.new(v))
            crow.append(row)
        for r0_, r1_ in zip(crow, crow[1:]):
            for i in range(nth): cb.faces.new((r0_[i], r0_[(i + 1) % nth], r1_[(i + 1) % nth], r1_[i]))
        cape = mesh_obj(f"{name}_cape_m", cb, coll, MTUN["brown" if tunic != "brown" else "undyed"], smooth=True)
        cs = cape.modifiers.new("sol", "SOLIDIFY"); cs.thickness = 0.012; cs.offset = 1
        hd = ico(f"{name}_hood", pelvis + body @ Vector((0, 0.115, 0.47)), 0.085, cape.data.materials[0], 2, scale=(0.95, 0.5, 1.3), coll=coll)
        hd.rotation_euler = body.to_euler(); hd.rotation_euler.x += 0.3; hd.parent = cape; cape.parent = tun_ob
    # hair (+ beard / cap)
    Hh = "hair"
    if MHH is None: ell_el(Hh, head + hpitch @ Vector((0, 0.018, 0.034)), (0.97, 1.02, 0.92), 0.083)
    # (beard is painted as stubble in the face-paint vertex colours)
    # assemble meshes
    root = bpy.data.objects.new(name, None); link(root, coll or C_SITE)
    dg = bpy.context.evaluated_depsgraph_get()
    mats = {"skin": MSKIN[skin % len(MSKIN)], "tunic": MTUN[tunic], "hair": MHAIR[hair % len(MHAIR)], "shoe": M["leather"]}
    for key, ob in fam.items():
        dg = bpy.context.evaluated_depsgraph_get(); dg.update()
        me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
        mo = bpy.data.objects.new(f"{name}_{key}_m", me); link(mo, coll or C_SITE)
        me.materials.append(mats[key])
        for pp in me.polygons: pp.use_smooth = True
        mo.parent = root; mo.location.z = lift
        bpy.data.objects.remove(ob); bpy.data.metaballs.remove(bpy.data.metaballs[f"{name}_{key}"]) if f"{name}_{key}" in bpy.data.metaballs else None
    for ob, kind in skin_objs:
        dg = bpy.context.evaluated_depsgraph_get(); dg.update()
        me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
        mo = bpy.data.objects.new(f"{name}_{'body' if kind is None else kind}_m", me); link(mo, coll or C_SITE)
        me.materials.append(mats["skin"] if kind is None else MTUN[braccae])
        for pp in me.polygons: pp.use_smooth = True
        mo.parent = root; mo.location.z = lift
        bpy.data.objects.remove(ob)
    if MHH is not None:   # r5: MakeHuman head (+ eyeballs) and a hair cap lifted off its scalp
        tr = lambda v: head + hpitch @ (Vector(v) * MH_SC + MH_OFF)
        hv = [tr(v) for v in MHH["head"]["v"]]; ev_ = [tr(v) for v in MHH["eyes"]["v"]]; nh = len(hv)
        me = bpy.data.meshes.new(f"{name}_skin_m")
        me.from_pydata(hv + ev_, [], MHH["head"]["f"] + [[i + nh for i in f] for f in MHH["eyes"]["f"]]); me.update()
        mo = bpy.data.objects.new(f"{name}_skin_m", me); link(mo, coll or C_SITE); me.materials.append(mats["skin"])
        for pp in me.polygons: pp.use_smooth = True
        mo.parent = root; mo.location.z = lift; mo["n_head"] = nh
        q_ = [Vector(v) * MH_SC + MH_OFF for v in MHH["head"]["v"]]
        def scalp(c):
            return c.z > -0.02 + 0.058 or (c.y > -0.012 and c.z > -0.083) or (abs(c.x) > 0.066 and c.y > -0.045 and c.z > -0.03)
        hf = [f for f in MHH["head"]["f"] if scalp(sum((q_[i] for i in f), Vector()) / len(f))]
        ids = sorted({i for f in hf for i in f}); mp = {i: k for k, i in enumerate(ids)}
        hvs = [me.vertices[i].co + me.vertices[i].normal * 0.0065 for i in ids]
        mh = bpy.data.meshes.new(f"{name}_hair_m"); mh.from_pydata(hvs, [], [[mp[i] for i in f] for f in hf]); mh.update()
        ho = bpy.data.objects.new(f"{name}_hair_m", mh); link(ho, coll or C_SITE); mh.materials.append(mats["hair"])
        for pp in mh.polygons: pp.use_smooth = True
        ho.parent = root; ho.location.z = lift
    tun_ob.parent = root; tun_ob.location.z = lift
    # ---- paint: cavity wash (convexity from neighbours) + face paint mask on the head, baked to vertex colours
    hp_inv = hpitch.inverted()
    for c in [o for o in root.children_recursive if o.type == "MESH"]:
        if c.name.endswith(("_shoe_m",)) or "sleeve" in c.name: continue
        dgc = bpy.context.evaluated_depsgraph_get()
        if c.modifiers:   # apply solidify so the colours survive
            me2 = bpy.data.meshes.new_from_object(c.evaluated_get(dgc)); c.modifiers.clear(); c.data = me2
        me = c.data
        bmc = bmesh.new(); bmc.from_mesh(me); bmc.verts.ensure_lookup_table(); bmc.normal_update()
        conv = []
        for v in bmc.verts:
            if not v.link_edges: conv.append(0.0); continue
            acc = 0.0
            for e in v.link_edges:
                o_ = e.other_vert(v); d = o_.co - v.co; acc += d.dot(v.normal) / max(d.length, 1e-5)
            conv.append(acc / len(v.link_edges))          # >0 concave (crease), <0 convex
        bmc.free()
        ca = me.color_attributes.new("Col", "FLOAT_COLOR", "POINT")
        is_head = c.name.endswith("_skin_m")
        for i, v in enumerate(me.vertices):
            k = 1.0 - 1.6 * max(0.0, conv[i]) + 0.35 * max(0.0, -conv[i])
            k = max(0.5, min(1.12, k)); col = [k, k, k]
            if is_head and c.get("n_head") is not None:   # r5: paint on the MakeHuman head (landmarks from mh_head.json)
                q = (hp_inv @ (v.co - head) - MH_OFF) / MH_SC; L_ = MHH["landmarks"]; ez, mz = L_["eye_l"][2], L_["mouth"][2]
                ax_ = abs(q.x); front = q.y < -0.045
                if i >= c["n_head"]: col = [0.13, 0.1, 0.09] if q.y < L_["eye_l"][1] - 0.006 else [0.42, 0.37, 0.33]   # iris / eyeball
                else:
                    if front and abs(q.z - (ez + 0.024 - 0.006 * max(0.0, ax_ - 0.03) / 0.02)) < 0.0065 and 0.009 < ax_ < 0.052:
                        col = [c_ * 0.3 for c_ in HAIRS[hair % len(HAIRS)]]                                   # brows
                    elif front and abs(q.z - (mz - 0.004)) < 0.0075 and ax_ < 0.025: col = [col[0] * 0.82, col[1] * 0.6, col[2] * 0.56]   # lips
                    elif front and ez - 0.045 < q.z < ez - 0.012 and 0.028 < ax_ < 0.06: col = [col[0] * 1.04, col[1] * 0.9, col[2] * 0.86]   # cheeks
                    if beard and q.z < mz + 0.014 and q.y < 0.02 and q.z > mz - 0.09 and not (abs(q.z - (mz - 0.004)) < 0.0075 and ax_ < 0.025):
                        col = [c_ * 0.62 for c_ in col]                                                          # stubble
            elif is_head:   # r5 painted face (critic r4 issue 5): sockets, eyes, brows, nose shadow, cheeks, lips, stubble
                q = hp_inv @ (v.co - head)                     # head-local: -y = face
                front = q.y < -0.03; ax_ = abs(q.x)
                if front and abs(q.z - 0.012) < 0.016 and ax_ < 0.058: col = [c_ * 0.8 for c_ in col]           # eye-socket shading
                e = ((ax_ - 0.03) / 0.0125) ** 2 + ((q.z - 0.011) / 0.0065) ** 2
                if front and e < 1.0: col = [0.2, 0.15, 0.12]                                                     # eyes (dark almond, no white)
                if front and abs(q.z - 0.031 + 0.006 * (ax_ - 0.03) / 0.02) < 0.0065 and 0.009 < ax_ < 0.05:
                    col = [c_ * 0.3 for c_ in HAIRS[hair % len(HAIRS)]]                                           # brows in the hair colour
                if front and -0.036 < q.z < -0.022 and ax_ < 0.016: col = [c_ * 0.78 for c_ in col]              # shadow under the nose
                if front and -0.035 < q.z < 0.0 and 0.03 < ax_ < 0.062: col = [col[0] * 1.04, col[1] * 0.9, col[2] * 0.86]   # cheeks
                if front and abs(q.z + 0.05) < 0.0075 and ax_ < 0.023: col = [col[0] * 0.82, col[1] * 0.58, col[2] * 0.55]   # lips
                if beard and q.y < 0.0 and q.z < -0.028 and not (abs(q.z + 0.05) < 0.0075 and ax_ < 0.023):
                    col = [c_ * 0.6 for c_ in col]                                                               # stubble
            ca.data[i].color = (*col, 1.0)
        me.color_attributes.active_color = ca
    # painted eyes + belt
    # (no dot eyes: at H0 they read as cartoon - critic appendix C)
    bt = bmesh.new(); bmesh.ops.create_cone(bt, cap_ends=False, segments=24, radius1=0.148, radius2=0.144, depth=0.035)
    belt = mesh_obj(f"{name}_belt", bt, coll, M["leather"], smooth=True)
    belt.matrix_world = Matrix.Translation(pelvis + body @ Vector((0, 0, 0.12)) + Vector((0, 0, lift))) @ body.to_4x4()
    belt.scale = (1.05, 0.88, 1.0); belt.parent = root
    if cap == "pilos":
        c = ico(f"{name}_cap", head + hpitch @ Vector((0, 0.01, 0.05)) + Vector((0, 0, lift)), 0.083, MTUN["brown"], 2, scale=(1, 1, 0.9), coll=coll)
        c.parent = root
    elif cap == "straw":
        bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=24, radius1=0.18, radius2=0.06, depth=0.075)
        c = mesh_obj(f"{name}_hat", bm, coll, M["thatch"], smooth=True)
        c.location = head + hpitch @ Vector((0, 0.0, 0.1)) + Vector((0, 0, lift)); c.parent = root
    root.location = loc; root.rotation_euler = (0, 0, yaw); root.scale = (scale,) * 3
    FIG_SPOTS.append((loc[0], loc[1], 0.55)); FIG_NAMES.append(name); FIG_SUPPORT[name] = support or "floor"
    root["fig"] = name; root["support"] = support or "floor"
    FIG_BONES[name] = dict(lift=lift, arm=[(a_, b_) for k_ in arms for a_, b_ in zip(arms[k_], arms[k_][1:])],
                           core=[(pelvis, chest), (chest, neck)] + [(a_, b_) for k_ in legs for a_, b_ in zip(legs[k_], legs[k_][1:])])
    hands = {k: (root.matrix_world @ (arms[k][3] + Vector((0, 0, lift)))) for k in arms}
    bpy.context.view_layer.update()
    hands = {k: root.matrix_world @ (arms[k][3] + Vector((0, 0, lift))) for k in arms}
    return root, hands

def basket(name, loc, r=0.22, h=0.28, rot=(0, 0, 0), parent=None, full=True):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=20, radius1=r * 0.7, radius2=r, depth=h)
    bmesh.ops.translate(bm, vec=(0, 0, h / 2), verts=bm.verts)
    ob = mesh_obj(name, bm, None, M["wicker"], smooth=True)
    ob.location = loc; ob.rotation_euler = rot
    # rim + content
    rim = bmesh.new(); bmesh.ops.create_cone(rim, cap_ends=False, segments=20, radius1=r * 1.02, radius2=r * 1.02, depth=0.03)
    rr = mesh_obj(name + "_rim", rim, None, M["wicker"], smooth=True); rr.parent = ob; rr.location = (0, 0, h)
    if full:
        f = ico(name + "_fill", (0, 0, h * 0.95), r * 0.92, M["spoil"], 2, scale=(1, 1, 0.35), jitter=0.3)
        f.parent = ob
    return ob

def pick(name, loc, rot):
    root = bpy.data.objects.new(name, None); link(root, C_SITE)
    h = cyl_between(name + "_haft", (0, 0, 0), (0, 0, 0.85), 0.022, 0.02, M["wood_old"], 10); h.parent = root
    hd = cyl_between(name + "_head", (-0.26, 0, 0.8), (0.24, 0, 0.82), 0.025, 0.012, M["iron"], 8); hd.parent = root
    root.location = loc; root.rotation_euler = rot
    return root

def spade(name, loc, rot):
    root = bpy.data.objects.new(name, None); link(root, C_SITE)
    h = cyl_between(name + "_haft", (0, 0, 0.25), (0, 0, 1.15), 0.02, 0.02, M["wood_old"], 10); h.parent = root
    b = box(name + "_blade", (0, 0, 0.13), (0.2, 0.025, 0.27), M["wood"], bevel=0.005); b.parent = root
    e = box(name + "_shoe", (0, 0, 0.005), (0.21, 0.03, 0.03), M["iron"]); e.parent = root
    root.location = loc; root.rotation_euler = rot
    return root

def rope_coil(name, loc, r=0.25, turns=5):
    pts = []
    for k in range(turns * 24):
        a = k / 24 * 2 * math.pi; rr = r * (0.75 + 0.25 * (k / (turns * 24)))
        pts.append((loc[0] + rr * math.cos(a), loc[1] + rr * math.sin(a), loc[2] + 0.025 + 0.012 * (k % 24 == 0) + 0.03 * (k / (turns * 24))))
    return rope_obj(name, pts, 0.022)

def rock(name, loc, r, mat=None, seed=0, flat=0.7):
    o = ico(name, loc, r, mat or M["chunk"], 1, scale=(1, 0.85, flat), jitter=0.55, seed=seed)
    o.rotation_euler = (random.uniform(-0.3, 0.3), random.uniform(-0.3, 0.3), random.uniform(0, 6.3))
    for p in o.data.polygons: p.use_smooth = False
    return o

# ------------------------------------------------------------------------------------------
# SHAFT MOUTH: timber collar + windlass
# ------------------------------------------------------------------------------------------
def build_windlass():
    z0 = H0
    # collar logs (left, right, back) + plank platform at the back
    for i, (a, b) in enumerate((((-0.82, 0.0), (-0.82, 1.05)), ((0.82, 0.0), (0.82, 1.05)), ((-1.05, 0.85), (1.05, 0.85)))):
        cyl_between(f"collar_{i}", (a[0], a[1], z0 + 0.08), (b[0], b[1], z0 + 0.08), 0.11, 0.1, M["bark"], 16)
    for k in range(5):
        box(f"plank_{k}", (-0.9 + 0.36 * k + random.uniform(-0.02, 0.02), 1.35, z0 + 0.04), (0.32, 0.8, 0.05), M["wood_old"],
            rot=(0, 0, random.uniform(-0.04, 0.04)), bevel=0.01)
    # forked posts + braces
    for sx in (-1.22, 1.22):
        cyl_between(f"post_{sx}", (sx, 0.18, z0 - 0.3), (sx, 0.18, z0 + 0.98), 0.085, 0.07, M["wood"], 14)
        for dz in (0.0,):
            cyl_between(f"fork_a{sx}", (sx, 0.18, z0 + 0.95), (sx, 0.18 - 0.1, z0 + 1.18), 0.04, 0.03, M["wood"], 10)
            cyl_between(f"fork_b{sx}", (sx, 0.18, z0 + 0.95), (sx, 0.18 + 0.1, z0 + 1.18), 0.04, 0.03, M["wood"], 10)
        cyl_between(f"brace_{sx}", (sx, 0.2, z0 + 0.75), (sx * 1.05, 1.35, z0 - 0.05), 0.05, 0.05, M["wood_old"], 10)
        # pegs
        cyl_between(f"peg_{sx}", (sx * 1.07, 1.4, z0 - 0.1), (sx * 1.07, 1.45, z0 + 0.12), 0.03, 0.02, M["wood_old"], 8)
    # drum
    zc = z0 + 1.08
    cyl_between("drum", (-1.32, 0.18, zc), (1.32, 0.18, zc), 0.13, 0.13, M["wood_x"], 24)
    cyl_between("axle", (-1.62, 0.18, zc), (1.62, 0.18, zc), 0.035, 0.035, M["wood"], 10)
    # cranks (opposite phase)
    cranks = {}
    for sx, ang in ((-1.55, 0.9), (1.55, -0.5)):   # r4: both handles behind the section plane, ~80 deg apart
        d = Vector((0, math.cos(ang), math.sin(ang)))
        a = Vector((sx, 0.18, zc)); b = a + d * 0.38
        cyl_between(f"crank_arm{sx}", a, b, 0.032, 0.028, M["wood"], 10)
        hb = b + Vector((math.copysign(0.3, sx), 0, 0))
        cyl_between(f"crank_handle{sx}", b, hb, 0.026, 0.026, M["wood_old"], 10)
        cranks[sx] = (b + hb) / 2
    # rope: wraps on drum + hanging line down the shaft to a basket at mid-depth
    wr = []
    for k in range(9 * 24):
        a = k / 24 * 2 * math.pi
        wr.append((-0.55 + k * 0.0019, 0.18 + 0.15 * math.cos(a), zc + 0.15 * math.sin(a)))
    rope_obj("rope_wrap", wr, 0.022)
    bz = zd(17.0)
    cyl_between("plumb_rod", (-0.75, 0.2, H0 + 0.24), (0.75, 0.2, H0 + 0.24), 0.02, 0.02, M["wood_old"], 8)
    for px in (-0.35, 0.35):
        cyl_between("plumb_cord", (px, 0.2, H0 + 0.24), (px, 0.2, Z_FLOOR + 0.2), 0.014, 0.014, M["rope"], 5)
        ico("plumb_bob", (px, 0.2, Z_FLOOR + 0.16), 0.05, M["iron"], 1, scale=(1, 1, 1.6))
    rope_obj("rope_line", [(0.05, 0.18 - 0.155, zc), (0.05, 0.03, zc - 1.0), (0.05, 0.03, bz + 0.42)], 0.022)
    # hanging basket (with bail) mid-shaft, visible through the section
    b = basket("hoist_basket", (0.05, 0.05, bz - 0.1), 0.24, 0.32)
    curve_obj("hoist_bail", [(0.05 - 0.24, 0.05, bz + 0.22), (0.05, 0.05, bz + 0.48), (0.05 + 0.24, 0.05, bz + 0.22)], 0.012, M["rope"])
    return cranks
cranks = build_windlass()

# ------------------------------------------------------------------------------------------
# GALLERY: floor water trickle, lamp, spoil, second basket at the shaft foot
# ------------------------------------------------------------------------------------------
def build_gallery():
    # water trickle meandering along the floor towards the shaft foot (from the east face)
    bm = bmesh.new(); prev = None
    for k in range(60):
        x = 3.9 - k * (4.2 / 59); yc = 0.14 + 0.05 * math.sin(k * 0.7); w = 0.045 + 0.02 * math.sin(k * 1.9)
        a = bm.verts.new((x, yc - w, Z_FLOOR + 0.008)); b = bm.verts.new((x, yc + w, Z_FLOOR + 0.008))
        if prev: bm.faces.new((prev[0], prev[1], b, a))
        prev = (a, b)
    mesh_obj("trickle", bm, mat=M["water"], smooth=True)
    # puddle at the shaft foot
    ico("puddle", (0.0, 0.18, Z_FLOOR + 0.004), 0.45, M["water"], 2, scale=(1.0, 0.55, 0.02))
    # oil lamp on a niche ledge near the east face + glow
    lx, ly, lz = NICHE_X[0], GAL_W / 2 + 0.07, NICHE_Z - 0.11 + 0.025
    box("lamp_shelf", (lx, 0.64, lz - 0.045), (0.3, 0.34, 0.05), M["chunk"] if "chunk" in M else M["rock"], bevel=0.01)
    lamp = ico("oil_lamp", (lx, ly, lz), 0.06, M["terracotta"], 2, scale=(1.4, 0.9, 0.45))
    fl = ico("lamp_flame", (lx + 0.07, ly, lz + 0.05), 0.018, M["flame"], 2, scale=(0.7, 0.7, 1.6))
    L = bpy.data.lights.new("lamp_glow", "POINT"); L.energy = 18.0; L.color = (1.0, 0.62, 0.3); L.shadow_soft_size = 0.03
    lo = bpy.data.objects.new("lamp_glow", L); link(lo); lo.location = (lx + 0.07, ly - 0.05, lz + 0.1)
    # loose spoil at both working faces + a full basket at the shaft foot
    for k in range(40):
        if k % 2: x, y_ = 3.55 + random.uniform(-0.35, 0.25), random.uniform(0.05, 0.45)
        else: x, y_ = SEPT_X0 - 0.06 - random.uniform(0, 0.22) ** 1.5, random.uniform(0.02, 0.55)   # P4 side: heap at the wall foot
        rock(f"gal_chunk{k}", (x, y_, Z_FLOOR + 0.03), random.uniform(0.04, 0.1), seed=k)
    ico("oil_lamp_p4", (-4.3, 0.42, Z_FLOOR + 0.05), 0.06, M["terracotta"], 2, scale=(1.4, 0.9, 0.45))
    ico("lamp_flame_p4", (-4.23, 0.42, Z_FLOOR + 0.1), 0.018, M["flame"], 2, scale=(0.7, 0.7, 1.6))
    basket("foot_basket", (-0.25, 0.22, Z_FLOOR), 0.22, 0.3)
    basket("foot_basket2", (0.55, 0.25, Z_FLOOR), 0.2, 0.26, full=False)
    pick("gal_pick", (1.0, 0.42, Z_FLOOR + 0.02), (1.3, 0.0, 0.4))
    for k in range(7):   # chips knocked through onto the shaft-foot side
        rock(f"hole_chip{k}", (-0.55 + random.uniform(0, 0.25), random.uniform(0.06, 0.3), Z_FLOOR + 0.02), random.uniform(0.03, 0.06), seed=900 + k)
    # S1: torus-shaped narrowings (dia 0.85 m) every 5 m (spacing = assumption), drawn at TRUE size; ladder + ledge at the foot
    def half_ring(name, zc):
        bm = bmesh.new(); prof = [(0.66 - 0.235 * math.sin(math.pi * t / 8), zc - 0.16 + 0.32 * t / 8) for t in range(9)]
        rings = []
        for i in range(25):
            a = math.pi * i / 24
            rings.append([bm.verts.new((r * math.cos(a), r * math.sin(a), z)) for r, z in prof])
        for r0, r1 in zip(rings, rings[1:]):
            for j in range(8): bm.faces.new((r0[j], r0[j + 1], r1[j + 1], r1[j]))
        for rr in (rings[0], rings[-1]): bm.faces.new(rr)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        mesh_obj(name, bm, mat=M["rock"], smooth=True)
    # (N1: rings are now cut into the rock by the shaft cutter, see build_block)
    def ladder(name, x0, x1, y, z0, z1):
        for x in (x0, x1): cyl_between(name + "_rail", (x, y, z0), (x, y + 0.04, z1), 0.028, 0.026, M["wood_old"], 6)
        n = int((z1 - z0) / 0.3)
        for k in range(1, n + 1):
            z = z0 + k * (z1 - z0) / (n + 1); cyl_between(name + "_rung", (x0, y + 0.04 * (z - z0) / (z1 - z0), z), (x1, y + 0.04 * (z - z0) / (z1 - z0), z), 0.018, 0.018, M["wood_old"], 6)
    ladder("ladder_foot", -0.45, -0.12, 0.3, Z_FLOOR, zd(33) - 0.1)
    box("ledge33", (-0.28, 0.36, zd(33) - 0.13), (0.62, 0.32, 0.05), M["wood_old"])
    ladder("ladder_top", -0.45, -0.12, 0.3, zd(3) + 0.18, H0 - 0.2)
build_gallery()

# ------------------------------------------------------------------------------------------
# FIGURES
# ------------------------------------------------------------------------------------------
def L2W(loc, yaw, v):
    return Vector(loc) + Matrix.Rotation(yaw, 3, "Z") @ Vector(v)

def pick_along(name, a, b):
    a, b = Vector(a), Vector(b); hd = (b - a).normalized()
    up = Vector((0, 0, 1)); hdir = (up - hd * up.dot(hd)).normalized()
    cyl_between(name + "_haft", a, b, 0.021, 0.019, M["wood_old"], 10)
    cyl_between(name + "_head", b - hdir * 0.24 - hd * 0.03, b + hdir * 0.26 - hd * 0.03, 0.026, 0.012, M["iron"], 8)

def place_figs():
    # windlass crew: both hands on the crank handles (2-bone IK)
    for i, (sx, tun, sk, hr) in enumerate(((-1.55, "undyed", 0, 0), (1.55, "brown", 2, 1))):
        hpos = cranks[sx]
        side = -1 if sx < 0 else 1
        loc = (hpos.x + side * 0.6, max(0.3, hpos.y + 0.08), 0.0)
        yaw = math.pi / 2 if sx < 0 else -math.pi / 2
        hl = hpos + Vector((-side * 0.07, 0, 0)); hr_ = hpos + Vector((side * 0.07, 0, 0))
        pose = dict(lean=0.3 if i == 0 else 0.18, armL_ik=hl, armR_ik=hr_, headpitch=-0.15,
                    legL=(0.35, 0.05, 0.3), legR=(-0.3, -0.05, 0.1))
        figure(f"crank_{i}", loc, yaw, sk, hr, tun, pose, beard=(i == 1), cap="pilos" if i == 0 else None, hood=(i == 1), support="ground")
    # basket carrier on the path, basket on the left shoulder
    cl, cyaw = (2.55, 3.1, ground_z(2.55, 3.1)), math.radians(150)
    bpos = L2W(cl, cyaw, (0.2, 0.02, 1.5))
    figure("carrier", cl, cyaw, 1, 2, "offwhite", braccae="brown", support="ground",
           pose=dict(lean=0.12, twist=0.1, armL_ik=L2W(cl, cyaw, (0.2, 0.0, 1.62)), armR=(0.45, -0.1, 0.3),
                legL=(0.4, 0.04, 0.2), legR=(-0.35, -0.04, 0.35), headpitch=-0.1))
    basket("carrier_basket", bpos, 0.2, 0.26, rot=(0.0, -0.45, cyaw))
    # worker tipping a basket onto the heap crest
    hx, hy = HEAP_PADS[0][0], HEAP_PADS[0][1]
    tl, tyaw = (hx, hy, ground_z(hx, hy)), math.radians(200)
    figure("tipper", tl, tyaw, 3, 3, "grey", support="ground", pose=
           dict(lean=0.3, armL_ik=L2W(tl, tyaw, (0.2, -0.42, 1.12)), armR_ik=L2W(tl, tyaw, (-0.2, -0.42, 1.12)),
                legL=(0.3, 0.05, 0.2), legR=(-0.2, -0.05, 0.1), headpitch=0.3))
    basket("tipper_basket", L2W(tl, tyaw, (0.0, -0.45, 1.0)), 0.21, 0.26, rot=(1.9, 0, tyaw))
    for k in range(14):
        p_ = L2W(tl, tyaw, (random.uniform(-0.3, 0.3), -0.75 - random.uniform(0, 0.4), 0))
        rock(f"tip_spill{k}", (p_.x, p_.y, ground_z(p_.x, p_.y) + 0.03 + 0.25 * random.random() * (k < 5)), random.uniform(0.03, 0.06), seed=k + 70)
    # receiver at the back of the mouth, holding an empty basket ready for the swap
    rl, ryaw = (0.25, 1.25, H0 + 0.04), math.radians(10)
    figure("receiver", rl, ryaw, 4, 1, "undyed", hood=True, support="ground",
           pose=dict(lean=0.25, armL_ik=L2W(rl, ryaw, (0.2, -0.38, 0.86)), armR_ik=L2W(rl, ryaw, (-0.2, -0.38, 0.86)),
                legL=(0.2, 0.08, 0.15), legR=(-0.1, -0.08, 0.05), headpitch=0.35), beard=True)
    basket("receiver_basket", L2W(rl, ryaw, (0.0, -0.4, 0.68)), 0.2, 0.26, rot=(0, 0, ryaw), full=False)
    # surveyor at the groma, sighting west along the line; foreman pointing
    sl, syaw = (-6.3, 1.12, surf(-6.3, 1.12)), math.radians(80)
    figure("surveyor", sl, syaw, 3, 4, "undyed", support="ground", pose=
           dict(lean=0.08, headpitch=-0.05, armL_ik=(-6.58, 0.8, surf(-6.6, 0.75) + 1.62), armR=(0.2, -0.1, 0.6)), cap="straw")
    figure("foreman", (-5.2, 2.35, surf(-5.2, 2.35)), math.radians(150), 0, 0, "madder", support="ground", pose=
           dict(lean=0.0, armL=(0.3, 0.2, 1.4), armR=(1.55, -0.35, 0.05), headyaw=-0.3), beard=True)
    # water carrier near the shelter
    wl, wyaw = (4.3, 5.6, surf(4.3, 5.6)), math.radians(230)
    figure("water_boy", wl, wyaw, 4, 3, "grey", support="ground", pose=
           dict(lean=0.08, armL_ik=L2W(wl, wyaw, (0.21, -0.05, 0.72)), armR=(0.25, -0.3, 0.1),
                legL=(0.3, 0.04, 0.1), legR=(-0.3, -0.04, 0.3)), scale=0.85)
    amph("water_jug", L2W(wl, wyaw, (0.21, -0.05, 0.72 - 0.4)), 0.75)   # jug hangs from the hand (grip = handle top)
    # shaft-foot worker crouched filling a basket
    ll, lyaw = (0.14, 0.2, Z_FLOOR), -math.pi / 2
    figure("loader", ll, lyaw, 1, 0, "ochre",
           dict(lean=0.8, armL_ik=(-0.14, 0.1, Z_FLOOR + 0.47), armR_ik=(-0.3, 0.33, Z_FLOOR + 0.45),
                legL=(1.2, 0.15, 1.9), legR=(0.9, -0.15, 1.6), drop=0.3, headpitch=0.3))
    # digger at the east working face, pick raised (gallery roof 1.7 m)
    dl, dyaw = (3.0, 0.2, Z_FLOOR), math.pi / 2
    h1 = L2W(dl, dyaw, (0.03, -0.28, 1.0)); h2 = L2W(dl, dyaw, (-0.02, -0.12, 1.12))
    figure("digger", dl, dyaw, 2, 2, "brown",
           dict(lean=0.3, armL_ik=h1, armR_ik=h2, legL=(0.45, 0.06, 0.5), legR=(-0.15, -0.06, 0.2), drop=0.08, headpitch=0.1))
    pick_along("digger_pick", L2W(dl, dyaw, (0.0, 0.05, 1.2)), L2W(dl, dyaw, (0.02, -0.62, 1.45)))
    # M2: the team from P4 (digging EASTWARDS) breaking through the rock septum into P5; hammer + chisel (S8)
    wl2, wyaw2 = (SEPT_X0 - 0.66, 0.3, Z_FLOOR), math.pi / 2
    tip = Vector((SEPT_X0 - 0.02, 0.26, Z_FLOOR + 0.88))           # chisel point on the rock, at the hole's rim
    butt = tip + Vector((-0.24, 0.03, -0.04))
    hamH = butt + Vector((-0.12, 0.05, 0.3))                        # hammer hand, raised above/behind the chisel
    figure("digger_w", wl2, wyaw2, 3, 1, "undyed",
           dict(lean=0.42, armL_ik=butt, armR_ik=hamH, legL=(1.3, 0.1, 2.1), legR=(0.3, -0.1, 1.9), drop=0.35, headpitch=0.15))
    cyl_between("digger_w_chisel", butt, tip, 0.012, 0.006, M["iron"], 6)
    hd = (butt - hamH).normalized()
    ht = hamH + Vector((0, 0, 0.2)) + hd * 0.05
    cyl_between("digger_w_hammer", hamH - Vector((0, 0, 0.04)), ht, 0.013, 0.012, M["wood_old"], 6)
    cyl_between("digger_w_hammerhead", ht - hd * 0.06, ht + hd * 0.07, 0.03, 0.03, M["iron"], 8)
    GRIP_PTS["digger_w"] = {"armL": butt, "armR": hamH}

def amph(name, loc, s=1.0):
    bm = bmesh.new()
    prof = [(0.0, 0.0), (0.06, 0.02), (0.12, 0.12), (0.14, 0.25), (0.11, 0.38), (0.05, 0.45), (0.045, 0.52), (0.06, 0.54)]
    verts = []
    seg = 18
    rings = []
    for r, z in prof:
        ring = [bm.verts.new((r * s * math.cos(2 * math.pi * k / seg), r * s * math.sin(2 * math.pi * k / seg), z * s)) for k in range(seg)]
        rings.append(ring)
    for a, b in zip(rings, rings[1:]):
        for k in range(seg):
            bm.faces.new((a[k], a[(k + 1) % seg], b[(k + 1) % seg], b[k]))
    ob = mesh_obj(name, bm, None, M["terracotta"], smooth=True); ob.location = loc
    return ob

place_figs()

# ------------------------------------------------------------------------------------------
# SITE PROPS: groma, survey pegs+cord, shelter, timber, stumps, tools, fire, rocks
# ------------------------------------------------------------------------------------------
def build_props():
    # groma
    gx, gy = -6.6, 0.75; gz = surf(gx, gy)
    cyl_between("groma_staff", (gx, gy, gz - 0.1), (gx, gy, gz + 2.0), 0.025, 0.022, M["wood"], 10)
    cyl_between("groma_iron", (gx, gy, gz - 0.12), (gx, gy, gz + 0.05), 0.03, 0.005, M["iron"], 8)
    ax = Vector((gx + 0.22, gy, gz + 1.98))
    cyl_between("groma_arm", (gx, gy, gz + 1.98), ax, 0.018, 0.018, M["wood"], 8)
    for k in range(2):
        a = k * math.pi / 2 + 0.3
        d = Vector((math.cos(a), math.sin(a), 0)) * 0.45
        cyl_between(f"groma_cross{k}", ax - d, ax + d, 0.015, 0.015, M["wood"], 8)
        for s in (-1, 1):
            p = ax + d * s
            cyl_between(f"groma_line{k}{s}", p, p - Vector((0, 0, 0.9)), 0.004, 0.004, M["rope"], 4)
            ico(f"groma_bob{k}{s}", p - Vector((0, 0, 0.95)), 0.03, M["brass"], 1, scale=(1, 1, 1.5))
    # survey pegs + cord along the qanat line (the gallery runs below it, W-E)
    pegs = []
    for x in (-8.6, -7.4, -5.3, -3.4, 2.4, 4.4, 6.4, 8.5):
        y = 0.22; z = surf(x, y)
        cyl_between(f"peg{x}", (x, y, z - 0.1), (x, y, z + 0.45), 0.03, 0.022, M["wood_old"], 8)
        pegs.append((x, y, z + 0.4))
    for seg_ in (pegs[:4], pegs[4:]):
        rope_obj("survey_cord", [(p[0], p[1], p[2]) for p in seg_], 0.008)
    # ranging poles at both ends of the line, with signs (teaching: the line of shafts continues)
    for x, sgn, txt in ((CFG["signs"]["westX"], -1, "← to shaft P4 · 32 m"), (CFG["signs"]["eastX"], 1, "shaft P6 · 24 m →")):   # r6: positions from data
        y = 0.55; z = surf(x, y)
        for k in range(6):
            cyl_between("pole_band", (x, y, z - 0.1 + k * 0.42), (x, y, z + 0.32 + k * 0.42), 0.045, 0.045, M["madder"] if k % 2 else M["card"], 10)
        bx = x - sgn * 1.05
        box("pole_sign", (bx, y - 0.06, z + 2.05), (2.3, 0.05, 0.42), M["card"], bevel=0.02)
        t = bpy.data.curves.new("txt", "FONT"); t.body = txt; t.size = 0.24; t.extrude = 0.006; t.resolution_u = 2; t.align_x = "CENTER"; t.align_y = "CENTER"
        to = bpy.data.objects.new("pole_txt", t); link(to); to.location = (bx, y - 0.095, z + 2.05); to.rotation_euler = (math.pi / 2, 0, 0); t.materials.append(M["black"])
    # lean-to shelter
    sx, sy = 3.4, 8.6; sz = surf(sx, sy)
    for dx, dy, hgt in ((-1.3, -0.9, 2.0), (1.3, -0.9, 2.0), (-1.3, 0.9, 1.3), (1.3, 0.9, 1.3)):
        cyl_between("sh_post", (sx + dx, sy + dy, sz - 0.2), (sx + dx, sy + dy, sz + hgt), 0.07, 0.06, M["wood_old"], 10)
    roof = box("sh_roof", (sx, sy, sz + 1.72), (3.1, 2.3, 0.12), M["thatch"], rot=(-0.33, 0, 0), bevel=0.03)
    for k in range(9):
        cyl_between("sh_batten", (sx - 1.5, sy - 1.1 + k * 0.27, sz + 2.08 - k * 0.093), (sx + 1.5, sy - 1.1 + k * 0.27, sz + 2.08 - k * 0.093), 0.025, 0.025, M["wood_old"], 6)
    for k in range(1):
        amph(f"sh_amph{k}", (sx - 0.9 + k * 0.32, sy + 0.5, sz), 0.95 + 0.1 * (k % 2))
    for k in range(3):
        basket(f"sh_basket{k}", (sx + 0.4 + k * 0.42, sy + 0.45, sz), 0.2, 0.26, full=False)
    box("sh_bench", (sx, sy - 0.4, sz + 0.4), (1.6, 0.35, 0.07), M["wood"], bevel=0.01)
    for dx in (-0.65, 0.65): box("sh_bench_leg", (sx + dx, sy - 0.4, sz + 0.18), (0.08, 0.3, 0.4), M["wood"])
    # timber stack (shaft lining / windlass spares) and fresh stumps (the slope was cleared)
    tx, ty = -6.3, 6.2
    for k in range(5):
        row = k // 4 if k < 8 else 2
        xo = (k % 4) * 0.28 - 0.42 + row * 0.14
        z = surf(tx, ty) + 0.13 + row * 0.24
        log = cyl_between(f"log{k}", (tx + xo, ty - 1.5, z), (tx + xo + random.uniform(-0.05, 0.05), ty + 1.5, z), 0.13, 0.12, M["bark"], 14)
        for e in (-1.5, 1.5):
            ico(f"logend{k}{e}", (tx + xo, ty + e, z), 0.115, M["wood"], 2, scale=(1, 0.08, 1))
    for k, (x, y) in enumerate(((-3.8, 6.8), (7.6, 3.6))):
        z = surf(x, y)
        cyl_between(f"stump{k}", (x, y, z - 0.1), (x, y, z + 0.32), 0.24, 0.2, M["bark"], 14)
        ico(f"stump_top{k}", (x, y, z + 0.33), 0.2, M["wood"], 2, scale=(1, 1, 0.08))
    # tools lying about
    pick("pick_a", (-1.7, 1.75, H0 + 0.05), (1.45, 0.0, 0.5))
    pick("pick_b", (1.15, 1.95, H0 + 0.05), (1.5, 0.2, 2.2))
    spade("spade_a", (1.42, 0.9, H0 + 0.0), (0.25, 0.1, 0.3))
    spade("spade_b", (-4.8, 2.8, surf(-4.8, 2.8)), (1.5, 0.0, 1.1))
    rope_coil("coil_a", (-1.75, 1.15, H0))
    rope_coil("coil_b", (4.9, 7.6, surf(4.9, 7.6)), 0.22, 4)
    for k, (x, y) in enumerate(((-1.25, 2.1), (-0.85, 2.25), (1.7, 1.55), (2.0, 1.75))):
        basket(f"basket_site{k}", (x, y, ground_z(x, y)), 0.2, 0.26, rot=(0, 0, random.uniform(0, 6)), full=(k % 2 == 0))
    # (S12: fire pit removed - low story value)
    # sandstone chunks: heap surface + toe + scattered on the work floor
    n = 0
    for k in range(420):
        r = random.uniform(HEAP_R0 - 0.2, HEAP_R1 + 0.6); phi = random.uniform(0.02, math.pi - 0.02)
        x, y = r * math.cos(phi), r * math.sin(phi)
        if y < 0.15 or not clear_of_figs(x, y): continue
        rock(f"chunk{k}", (x, y, ground_z(x, y) + 0.02), random.uniform(0.04, 0.16) * (1.3 if r > HEAP_R1 - 0.5 else 1.0), seed=k)
        n += 1
    for k in range(90):
        x, y = random.uniform(-2.2, 2.2), random.uniform(0.2, 2.4)
        if math.hypot(x, y) < 0.95 or not clear_of_figs(x, y): continue
        rock(f"floor_chip{k}", (x, y, ground_z(x, y) + 0.01), random.uniform(0.025, 0.06), seed=k + 500)
    # grey stones in the wood
    for k in range(8):
        x, y = random.uniform(X0 + 0.3, X1 - 0.3), random.uniform(6.0, Y1 - 0.3)
        rock(f"field_stone{k}", (x, y, surf(x, y) + 0.02), random.uniform(0.08, 0.22), M["stone"], seed=k + 800, flat=0.55)
build_props()

# ------------------------------------------------------------------------------------------
# TREES & BUSHES (model-railway style: armature + foam-clump foliage)
# ------------------------------------------------------------------------------------------
def tree(name, x, y, h=5.5, birch=False, seed=0):
    """model-railway tree: tapered trunk, main branches + twigs (visible armature), small foam clumps
    on the twig tips with gaps between them"""
    rnd = random.Random(seed)
    z = surf(x, y)
    bark = M["birch"] if birch else M["bark"]
    top = Vector((x + rnd.uniform(-0.2, 0.2), y + rnd.uniform(-0.2, 0.2), z + h * 0.8))
    cyl_between(name + "_trunk", (x, y, z - 0.2), top, 0.15 * h / 5.5, 0.04, bark, 12)
    fol = M["foliage"][seed % len(M["foliage"])]
    base0 = Vector((x, y, z))
    nb = rnd.randint(7, 10); ci = 0
    def clump(p, r):
        nonlocal ci
        ico(f"{name}_cl{ci}", p, r, fol, 2, scale=(1.15, 1.15, 0.75), jitter=0.65, seed=seed * 50 + ci); ci += 1
    for k in range(nb):
        t = rnd.uniform(0.4, 0.95)
        b0 = base0.lerp(top, t)
        a = k * 2.39996 + rnd.uniform(-0.3, 0.3); L = h * rnd.uniform(0.22, 0.36) * (1.15 - t * 0.55)
        d = Vector((math.cos(a), math.sin(a), rnd.uniform(0.45, 1.0))).normalized()
        tip = b0 + d * L
        cyl_between(f"{name}_br{k}", b0, tip, 0.04 * h / 5.5, 0.012, bark, 7)
        for j in range(rnd.randint(2, 3)):
            s0 = b0.lerp(tip, rnd.uniform(0.45, 0.85))
            a2 = a + rnd.uniform(-1.0, 1.0)
            d2 = Vector((math.cos(a2), math.sin(a2), rnd.uniform(0.3, 1.0))).normalized()
            t2 = s0 + d2 * L * rnd.uniform(0.35, 0.55)
            cyl_between(f"{name}_tw{k}{j}", s0, t2, 0.018 * h / 5.5, 0.006, bark, 5)
            clump(t2, h * rnd.uniform(0.08, 0.12))
        clump(tip, h * rnd.uniform(0.1, 0.14))
    for k in range(4):
        a = rnd.uniform(0, 6.3); rr = h * rnd.uniform(0.0, 0.12)
        clump(top + Vector((math.cos(a) * rr, math.sin(a) * rr, h * rnd.uniform(0.0, 0.08))), h * rnd.uniform(0.09, 0.12))

TREES = [(-7.6, 10.3, 6.5, False), (-4.3, 10.9, 5.8, False), (-1.0, 10.6, 6.8, False), (2.4, 11.2, 5.6, True),
         (6.1, 10.9, 6.2, False), (8.1, 8.2, 5.4, False), (-8.2, 6.8, 5.0, True), (8.2, 5.4, 4.6, False),
         (-8.3, 3.4, 4.2, False), (4.0, 10.0, 4.0, True)]
rt = random.Random(77)
for k in range(18):
    x, y = rt.uniform(X0 + 0.5, X1 - 0.5), rt.uniform(8.5, Y1 - 0.4)
    if any(math.hypot(x - t[0], y - t[1]) < 1.6 for t in TREES): continue
    if abs(x - 5.6) < 2.0 and y < 9.8: continue
    TREES.append((x, y, rt.uniform(3.0, 5.0), rt.random() < 0.2))
for i, (x, y, h, b) in enumerate(TREES):
    tree(f"tree{i}", x, y, h, b, seed=i + 1)
for k in range(120):
    x, y = random.uniform(X0 + 0.4, X1 - 0.4), random.uniform(4.5, Y1 - 0.4)
    if abs(x - 5.6) < 1.8 and abs(y - 8.3) < 1.4: continue
    if abs(x + 6.3) < 1.0 and abs(y - 6.2) < 1.8: continue
    if abs(x - 3.5) < 0.8 and abs(y - 7.9) < 0.8: continue
    if k > 30 and (x < -4.5 and y < 4.5): continue
    rr = random.uniform(0.15, 0.5) * (0.7 if k > 60 else 1.0)
    for q in range(random.randint(1, 3)):
        ico(f"bush{k}_{q}", (x + random.uniform(-0.3, 0.3), y + random.uniform(-0.3, 0.3), surf(x, y) + rr * 0.4), rr * random.uniform(0.6, 1.0),
            M["foliage"][(k + q) % 4], 2, scale=(1.2, 1.1, 0.7), jitter=0.7, seed=900 + k * 3 + q)

# ------------------------------------------------------------------------------------------
# STATIC GRASS (hair) + LEAF LITTER (instanced particles) on the ground block
# ------------------------------------------------------------------------------------------
def add_grass():
    ps_mod = ground.modifiers.new("static_grass", "PARTICLE_SYSTEM")
    ps = ground.particle_systems[-1]; st = ps.settings; st.name = "static_grass"
    st.type = "HAIR"; st.count = 9000 if LITE else 60000
    st.hair_length = 0.2; st.emit_from = "FACE"; st.use_emit_random = True; st.use_even_distribution = True
    st.use_advanced_hair = False
    st.hair_step = 3; st.display_step = 2; st.render_step = 3
    st.length_random = 0.6
    st.root_radius = 1.0; st.tip_radius = 0.0; st.radius_scale = 0.012; st.use_close_tip = True
    st.material = 2 if False else 1
    ps.vertex_group_density = "grass"
    ground.data.materials.append(M["grass"]); st.material_slot = M["grass"].name
    st.child_type = "INTERPOLATED" if not LITE else "NONE"; st.rendered_child_count = 4; st.child_percent = 1
    st.clump_factor = 0.0; st.roughness_1 = 0.05; st.roughness_1_size = 2.0; st.roughness_endpoint = 0.04; st.child_radius = 0.06
    # taller clumped tufts
    ground.modifiers.new("tufts", "PARTICLE_SYSTEM")
    pt = ground.particle_systems[-1]; t = pt.settings; t.name = "tufts"
    t.type = "HAIR"; t.count = 300 if LITE else 2200; t.hair_length = 0.42; t.length_random = 0.5
    t.emit_from = "FACE"; t.hair_step = 4; t.root_radius = 1.0; t.tip_radius = 0.0; t.radius_scale = 0.014
    t.child_type = "SIMPLE"; t.rendered_child_count = 14; t.child_percent = 3; t.child_radius = 0.09
    t.clump_factor = 0.9; t.clump_shape = -0.4; t.roughness_1 = 0.03; t.roughness_endpoint = 0.12
    t.material_slot = M["grass"].name
    pt.vertex_group_density = "grass"; pt.seed = 3
    # leaf litter: instance a few small leaf shapes
    leaf_protos = []
    for k in range(3):
        bm = bmesh.new(); bmesh.ops.create_circle(bm, cap_ends=True, segments=8, radius=0.05)
        for v in bm.verts: v.co.x *= 1.6; v.co.z += 0.01 * math.sin(v.co.x * 40)
        o = mesh_obj(f"leaf_proto{k}", bm, C_PROTO, M["leaf"])
        leaf_protos.append(o)
    lc = bpy.data.collections.new("leaf_protos")
    for o in leaf_protos: lc.objects.link(o)
    ground.modifiers.new("leaf_litter", "PARTICLE_SYSTEM")
    ps2 = ground.particle_systems[-1]; s2 = ps2.settings; s2.name = "leaf_litter"
    s2.type = "HAIR"; s2.count = 800 if LITE else 5000; s2.hair_length = 0.05; s2.emit_from = "FACE"
    s2.use_advanced_hair = True; s2.use_rotations = True; s2.rotation_mode = "NOR"; s2.rotation_factor_random = 0.25
    s2.phase_factor_random = 2.0
    s2.render_type = "COLLECTION"; s2.instance_collection = lc; s2.use_collection_pick_random = True
    s2.particle_size = 1.0; s2.size_random = 0.6
    ps2.vertex_group_density = "litter"
add_grass()

def add_scatter():
    """fine sandstone chips/gravel on the heap and the trodden work floor, grass tufts on the heap toe,
    and low scrub (clumped long hair) under the trees"""
    protos = []
    for k in range(5):
        bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=1, radius=1.0)
        rr = random.Random(400 + k)
        for v in bm.verts: v.co *= 1.0 + 0.45 * rr.uniform(-1, 1)
        for v in bm.verts: v.co.z *= 0.6
        o = mesh_obj(f"chip_proto{k}", bm, C_PROTO, M["chunk"])
        protos.append(o)
    cc = bpy.data.collections.new("chip_protos")
    for o in protos: cc.objects.link(o)
    def chips(ob, name, count, size, group=None, seed=0):
        ob.modifiers.new(name, "PARTICLE_SYSTEM")
        ps = ob.particle_systems[-1]; st = ps.settings; st.name = name
        st.type = "HAIR"; st.count = count; st.hair_length = 0.05; st.emit_from = "FACE"
        st.use_advanced_hair = True; st.use_rotations = True; st.rotation_mode = "NOR"
        st.rotation_factor_random = 1.0; st.phase_factor_random = 2.0
        st.render_type = "COLLECTION"; st.instance_collection = cc; st.use_collection_pick_random = True
        st.particle_size = size; st.size_random = 0.75
        ps.seed = seed
        if group: ps.vertex_group_density = group
    # heap: vertex groups "all" and "toe"
    me = heap.data
    g_all = heap.vertex_groups.new(name="all"); g_toe = heap.vertex_groups.new(name="toe")
    vals = [(v.index, math.hypot(v.co.x, v.co.y), v.normal.z) for v in me.vertices]
    for vi, r, nz in vals:
        if nz > 0.2: g_all.add([vi], 1.0, "REPLACE")
        g_toe.add([vi], max(0.0, min(1.0, (r - 3.9) / 0.8)) if nz > 0.2 else 0.0, "REPLACE")
    chips(heap, "gravel", 900 if LITE else 12000, 0.03, "all", 1)
    chips(heap, "chips", 200 if LITE else 2000, 0.06, "all", 2)
    # trodden floor round the mouth: wear group from the ground's "wear" attribute
    gw = ground.vertex_groups.new(name="chips")
    wv = [(i, a.value) for i, a in enumerate(ground.data.attributes["wear"].data)]
    vz = [v.co.z for v in ground.data.vertices]
    for i, w in wv:
        if vz[i] > -3.0 and w > 0.05: gw.add([i], min(1.0, w * 1.2), "REPLACE")
    chips(ground, "floor_gravel", 500 if LITE else 6000, 0.025, "chips", 3)
    # tufts on the old heap toe
    heap.data.materials.append(M["grass"])
    heap.modifiers.new("toe_tufts", "PARTICLE_SYSTEM")
    pt = heap.particle_systems[-1]; t = pt.settings; t.name = "toe_tufts"
    t.type = "HAIR"; t.count = 150 if LITE else 1400; t.hair_length = 0.3; t.length_random = 0.5
    t.emit_from = "FACE"; t.hair_step = 4; t.root_radius = 1.0; t.tip_radius = 0.0; t.radius_scale = 0.013
    t.child_type = "SIMPLE"; t.rendered_child_count = 12; t.child_percent = 3; t.child_radius = 0.07
    t.clump_factor = 0.9; t.roughness_1 = 0.03; t.roughness_endpoint = 0.1
    t.material_slot = M["grass"].name; pt.vertex_group_density = "toe"
    # scrub / ferny underbrush under the trees
    mfern = mat_static_grass(); mfern.name = "scrub"
    ground.data.materials.append(mfern)
    ground.modifiers.new("scrub", "PARTICLE_SYSTEM")
    pu = ground.particle_systems[-1]; u = pu.settings; u.name = "scrub"
    u.type = "HAIR"; u.count = 200 if LITE else 1800; u.hair_length = 0.55; u.length_random = 0.6
    u.emit_from = "FACE"; u.hair_step = 5; u.root_radius = 1.0; u.tip_radius = 0.1; u.radius_scale = 0.02
    u.child_type = "SIMPLE"; u.rendered_child_count = 16; u.child_percent = 3; u.child_radius = 0.16
    u.clump_factor = 0.7; u.clump_shape = 0.3; u.roughness_1 = 0.08; u.roughness_endpoint = 0.25; u.kink = "NO"
    u.material_slot = M["grass"].name; pu.vertex_group_density = "litter"; pu.seed = 9
add_scatter()

# ------------------------------------------------------------------------------------------
# MODEL BASE, PLAQUE, DEPTH RULER; STUDIO (table, backdrop sweep, softbox lights)
# ------------------------------------------------------------------------------------------
def build_base():
    pz0, pz1 = Z_BOT - 1.4, Z_BOT
    box("base_plinth", (0, 6.0, (pz0 + pz1) / 2), (X1 - X0 + 0.7, Y1 - Y0 + 0.7, pz1 - pz0), M["walnut"], bevel=0.16)
    box("base_lip", (0, 6.0, pz1 + 0.02), (X1 - X0 + 0.3, Y1 - Y0 + 0.3, 0.06), M["black"], bevel=0.02)
    # text helper; labels sit on cream cards so they read at hero distance (C)
    def text(s, size, loc, mat, align="CENTER"):
        cu = bpy.data.curves.new("txt", "FONT"); cu.body = s; cu.size = size; cu.extrude = 0.006; cu.resolution_u = 2
        cu.align_x = align; cu.align_y = "CENTER"
        ob = bpy.data.objects.new("txt", cu); link(ob); ob.location = loc; ob.rotation_euler = (math.pi / 2, 0, 0)
        cu.materials.append(mat)
        return ob
    def label(s, size, x, z, align="LEFT", tmat=None, cmat=None):
        t = text(s, size, (x, -0.03, z), tmat or M["black"], align)
        bpy.context.view_layer.update(); w = t.dimensions.x + size * 0.8; h = size * 1.45
        cx = x + (w / 2 - size * 0.4 if align == "LEFT" else -w / 2 + size * 0.4 if align == "RIGHT" else 0)
        box("label_card", (cx, -0.012, z + size * 0.02), (w, 0.02, h), cmat or M["card"], bevel=0.01)
        return t
    def marker(n, x, z, size=0.42):
        text(n, size, (x, -0.03, z), M["black"])
        cyl_between("marker_disc", (x, -0.002, z), (x, -0.022, z), size * 0.62, size * 0.62, M["card"], 24)
    # main plaque (left) and key plaque (right), advisor's final wording (round-1 science review section 5)
    zc = (pz0 + pz1) / 2
    box("plaque", (-4.7, -0.37, zc), (8.6, 0.05, 1.05), M["brass"], bevel=0.03)
    text("RASCHPËTZER  ·  SHAFT P5", 0.28, (-4.7, -0.41, zc + 0.3), M["black"])
    text("A Roman water tunnel being dug, around AD 131–140: almost 1,900 years ago", 0.13, (-4.7, -0.41, zc + 0.0), M["black"])
    text("36 m deep, dug by hand: about 40 m³ of rock, more than 2,000 baskets, hauled up by rope", 0.13, (-4.7, -0.41, zc - 0.25), M["black"])
    box("plaque_key", (4.7, -0.37, zc), (8.6, 0.05, 1.05), M["brass"], bevel=0.03)
    # strip map: shafts along the route (modelPos x from data/shafts.json), P5 = you are here
    # science r2: only ~310 m explored (dots) = ~40 % of the strip; dashed line west to the villa (unexplored);
    # P-7A / P-5A are a separate dry side channel, never connected (brochure p.21-22): hollow dots on a side branch.
    SH = [("P-5", -15), ("P-4", -12), ("P-1", -5), ("P0", -2), ("P1", 1), ("P2", 4), ("P3", 8),
          ("P4", 13), ("P5", 18), ("P6", 21), ("P7", 23), ("P8", 25), ("P9", 27)]          # 13 main-line shafts
    SIDE = [("P-5A", -16.5), ("P-7A", -18)]
    SX0, SX1 = 1.0, 8.4; EX0 = SX1 - 0.4 * (SX1 - SX0)
    mx = lambda v: EX0 + (v + 15) / 42 * (SX1 - EX0)
    zm_ = zc + 0.36
    box("strip_line", ((EX0 + SX1) / 2, -0.405, zm_), (SX1 - EX0, 0.01, 0.025), M["black"])
    xx = EX0 - 0.1
    while xx > SX0 + 0.1:                                     # dashed: unexplored part towards the villa
        box("strip_dash", (xx - 0.06, -0.405, zm_), (0.12, 0.01, 0.02), M["black"]); xx -= 0.22
    text("←", 0.16, (SX0 - 0.12, -0.41, zm_), M["black"])
    for nm, v in SH:
        big = nm == "P5"
        cyl_between("strip_dot", (mx(v), -0.39, zm_), (mx(v), -0.415, zm_), 0.07 if big else 0.035, 0.07 if big else 0.035, M["madder"] if big else M["black"], 12)
    p0 = (mx(-15), zm_); prev_ = p0
    for i, (nm, v) in enumerate(SIDE):                        # side branch, drawn below the line, westwards
        q = (mx(-15) - 0.26 * (i + 1), zm_ + 0.055 * (i + 1))
        cyl_between("strip_branch", (prev_[0], -0.407, prev_[1]), (q[0], -0.407, q[1]), 0.007, 0.007, M["black"], 6)
        cyl_between("strip_hollow", (q[0], -0.39, q[1]), (q[0], -0.412, q[1]), 0.035, 0.035, M["black"], 12)
        cyl_between("strip_hollow_in", (q[0], -0.4, q[1]), (q[0], -0.416, q[1]), 0.021, 0.021, M["brass"], 12)
        prev_ = q
    text("dry side channel", 0.065, (prev_[0] - 0.42, -0.41, prev_[1] - 0.02), M["black"])
    text("P5: you are here", 0.1, (mx(18), -0.41, zm_ + 0.13), M["black"])
    text("The tunnel is about 720 m long. Only the 310 m shown with dots has been explored.", 0.095, (4.7, -0.41, zc + 0.17), M["black"])
    text("Water flows ← west, probably to a Roman villa below.", 0.095, (4.7, -0.41, zc + 0.05), M["black"])
    text("① No compass: two plumb lines hung down the shaft to set the tunnel's direction.", 0.085, (4.7, -0.41, zc - 0.09), M["black"])
    text("② Rock rings narrow the shaft every few metres; they perhaps held ladder platforms.", 0.085, (4.7, -0.41, zc - 0.23), M["black"])
    text("③ Colours as on the trail panel: blue is the sandstone, not water. The dark-blue line shows where the water collects.", 0.075, (4.7, -0.41, zc - 0.37), M["black"])
    # Tier 1 labels on the section face
    label("Luxembourg sandstone", 0.36, X1 - 0.35, zd(12), "RIGHT")
    label("Layers of marl, sandstone and limestone", 0.34, X1 - 0.35, zd(27.5), "RIGHT")
    label("Watertight marl: the water can't sink further", 0.3, X1 - 0.35, zd(37.4), "RIGHT")
    label("Water seeps out here →", 0.24, -3.5, Z_IF + 0.25, "RIGHT", M["label_small"], M["card_small"])
    # story caption: cut view only (own materials, hidden by the engine in other views)
    label("First all the shafts were dug. Then each team tunnelled east → to the next shaft.", 0.19, -0.85, Z_FLOOR + GAL_H + 0.8, "RIGHT", M["label_cut"], M["card_cut"])
    label("Here the team from shaft P4 breaks through.", 0.19, -0.85, Z_FLOOR + GAL_H + 0.45, "RIGHT", M["label_cut"], M["card_cut"])
    # Tier 2 numbered markers (text on the key plaque)
    marker("①", 0.95, zd(6))
    marker("②", 0.95, zd(23))
    marker("③", X1 - 0.6, zd(17))
    # painted depth ruler on the section's west edge: ticks at real depths through the compression
    for d in (0, 5, 10, 15, 20, 25, 30, 36):
        z = H0 - 0 + zd(d) if d else surf(X0, 0)
        box(f"tick{d}", (X0 + 0.35, -0.01, zd(d) + (surf(X0, 0) if d == 0 else 0)), (0.5 if d % 10 == 0 or d == 36 else 0.3, 0.012, 0.035), M["black"])
        if d: text(f"{d} m", 0.24, (X0 + 0.68, -0.03, zd(d) - 0.08), M["black"], "LEFT")
    # honest-simplification label between the scale breaks
    zm = (zd(C_TOP) + zd(C_BOT)) / 2
    label("NOT TO SCALE", 0.4, -0.85, zm + 0.45, "RIGHT")
    label("The middle 30 m are drawn 5× shorter. People and tools are true size.", 0.2, -0.85, zm - 0.05, "RIGHT", M["label_small"], M["card_small"])
    box("ruler_strip", (X0 + 0.68, -0.011, (zd(0.3) + zd(36.6)) / 2), (1.16, 0.02, zd(0.6) - zd(36.6)), M["card"], bevel=0.01)
    # compression marks (scale-break zigzag) on the ruler
    for zz in (zd(C_TOP) - 0.15, zd(C_BOT) + 0.15):
        for k in range(4):
            box("break", (X0 + 0.35 + (k - 1.5) * 0.12, -0.012, zz + 0.04 * (k % 2)), (0.13, 0.012, 0.025), M["black"], rot=(0, 0.6 * (1 if k % 2 else -1), 0))
_PRE_BASE = set(o.name for o in bpy.data.objects)
build_base()

def build_studio():
    tz = Z_BOT - 1.4
    # tabletop: large felt/linen surface
    t = box("table", (0, 40, tz - 0.05), (400, 300, 0.1), M["felt"])
    C_SITE.objects.unlink(t); C_STAGE.objects.link(t)
    # backdrop sweep (curved)
    bm = bmesh.new()
    R = 30.0; W = 500.0; yb = 80.0
    prof = [(yb - 60, tz)] + [(yb + R * math.sin(a), tz + R - R * math.cos(a)) for a in [i * math.pi / 2 / 12 for i in range(13)]] + [(yb + R, tz + 120)]
    rows = []
    for (py, pz) in prof:
        rows.append((bm.verts.new((-W / 2, py, pz + 0.01)), bm.verts.new((W / 2, py, pz + 0.01))))
    for a, b in zip(rows, rows[1:]):
        bm.faces.new((a[0], a[1], b[1], b[0]))
    sw = mesh_obj("backdrop", bm, C_STAGE, M["backdrop"], smooth=True)
build_studio()
_BASE_OBJS = set(o.name for o in bpy.data.objects) - _PRE_BASE

def lights():
    w = bpy.data.worlds.new("studio"); scene.world = w; w.use_nodes = True
    bg = w.node_tree.nodes["Background"]; bg.inputs[0].default_value = (*hexc(0xb8b0a4), 1); bg.inputs[1].default_value = 0.35
    def area(name, loc, target, size, energy, color, shape="RECTANGLE", sy=None):
        L = bpy.data.lights.new(name, "AREA"); L.shape = shape; L.size = size; L.size_y = sy or size
        L.energy = energy; L.color = color
        o = bpy.data.objects.new(name, L); link(o, C_STAGE); o.location = loc; o.visible_camera = False
        d = (Vector(target) - Vector(loc)).normalized(); o.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
        return o
    # big warm softbox key, front-right-above; cool-ish broad fill from the left; rim/top from behind
    area("softbox_key", (34, -30, 42), (0, 4, -2), 26, 1.6e5, (1.0, 0.86, 0.70), sy=18)
    area("fill_left", (-45, -20, 12), (0, 4, -4), 30, 0.35e5, (0.88, 0.92, 1.0))
    area("rim_top", (-6, 40, 40), (0, 4, 0), 20, 0.45e5, (1.0, 0.93, 0.82))
lights()

# ------------------------------------------------------------------------------------------
# CAMERA, RENDER SETTINGS
# ------------------------------------------------------------------------------------------
scene.unit_settings.system = "METRIC"
scene.unit_settings.scale_length = 1.0 / 87.0      # H0: the camera/lens behave like a real macro shot of the model

cam_data = bpy.data.cameras.new("cam"); cam = bpy.data.objects.new("cam", cam_data); link(cam, C_STAGE)
scene.camera = cam
focus = bpy.data.objects.new("focus", None); link(focus, C_STAGE)
cam_data.dof.use_dof = True; cam_data.dof.focus_object = focus
cam_data.sensor_width = 36.0

VIEWSPEC = {
    # name: (camera location, look-at, focus point, lens mm, f-stop)
    "hero":  ((28.0, -34.0, 22.0), (0.0, 4.0, -5.6), (0.0, 0.5, H0 + 0.7), 44, 8.0),
    "site":  ((12.5, -15.5, 8.0), (0.0, 3.2, -1.6), (0.0, 0.5, H0 + 0.7), 50, 8.0),
    "cut":   ((3.0, -33.0, -4.0), (0.4, 2.0, -6.2), (0.6, 0.0, -6.0), 45, 32.0),
    "dbg":   ((2.6, -6.0, 0.6), (2.6, 0.0, 0.0), (2.6, 0.0, 0.0), 50, 22.0),
    "plaque": ((4.7, -10.5, Z_BOT - 0.7), (4.7, 0.0, Z_BOT - 0.7), (4.7, -0.4, Z_BOT - 0.7), 50, 22.0),
    "close": ((4.2, -5.6, 5.2), (-0.4, 1.4, 0.9), (-0.6, 0.3, H0 + 1.0), 60, 16.0),
}
def set_view(name):
    loc, tgt, foc, lens, fst = VIEWSPEC[name]
    cam.location = loc
    cam.rotation_euler = (Vector(tgt) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    # fst = the real f-number of a macro lens shooting the 1:87 model; Cycles sizes the aperture in
    # scene units without the unit scale, so the equivalent f-number in prototype metres is fst/87.
    focus.location = foc; cam_data.lens = lens; cam_data.dof.aperture_fstop = fst / 87.0
    cam_data.dof.aperture_blades = 7; cam_data.dof.aperture_rotation = 0.3

r = scene.render
r.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.samples = SAMPLES
scene.cycles.use_adaptive_sampling = True; scene.cycles.adaptive_threshold = 0.015
scene.cycles.use_denoising = True; scene.cycles.denoiser = "OPENIMAGEDENOISE"
try: scene.cycles.denoising_input_passes = "RGB_ALBEDO_NORMAL"
except Exception: pass
scene.cycles.max_bounces = 6; scene.cycles.diffuse_bounces = 3; scene.cycles.glossy_bounces = 2
scene.cycles.transmission_bounces = 4; scene.cycles.transparent_max_bounces = 4
scene.cycles.blur_glossy = 1.0; scene.cycles.sample_clamp_indirect = 4.0
r.threads_mode = "AUTO"
r.resolution_x = int(1600 * RSCALE); r.resolution_y = int(1000 * RSCALE); r.resolution_percentage = 100
r.film_transparent = False
scene.view_settings.view_transform = "AgX"
try: scene.view_settings.look = "AgX - Medium High Contrast"
except Exception: pass
scene.view_settings.exposure = -0.5
r.image_settings.file_format = "PNG"

# compositor: saturation lift, warm balance, vignette
def compositor():
    scene.use_nodes = True
    nt = scene.node_tree; nt.nodes.clear()
    rl = nt.nodes.new("CompositorNodeRLayers"); comp = nt.nodes.new("CompositorNodeComposite")
    hs = nt.nodes.new("CompositorNodeHueSat")
    def setin(node, name, v):
        for s in node.inputs:
            if s.name == name: s.default_value = v; return True
        return False
    setin(hs, "Saturation", 1.12)
    cb = nt.nodes.new("CompositorNodeColorBalance")
    try:
        cb.correction_method = "LIFT_GAMMA_GAIN"; cb.gain = (1.03, 1.0, 0.95)
    except Exception:
        pass
    em = nt.nodes.new("CompositorNodeEllipseMask")
    try:
        em.width = 1.15; em.height = 1.25
    except Exception:
        setin(em, "Size", (1.15, 1.25))
    bl = nt.nodes.new("CompositorNodeBlur")
    try:
        bl.size_x = 300; bl.size_y = 300; bl.filter_type = "GAUSS"; bl.use_relative = False
    except Exception:
        setin(bl, "Size", (300, 300))
    mr = nt.nodes.new("CompositorNodeMapRange")
    setin(mr, "From Min", 0.0); setin(mr, "From Max", 1.0); setin(mr, "To Min", 0.72); setin(mr, "To Max", 1.0)
    mx = nt.nodes.new("CompositorNodeMixRGB"); mx.blend_type = "MULTIPLY"
    L = nt.links.new
    L(rl.outputs["Image"], hs.inputs["Image"]); L(hs.outputs[0], cb.inputs["Image"])
    L(em.outputs[0], bl.inputs[0]); L(bl.outputs[0], mr.inputs[0])
    L(cb.outputs[0], mx.inputs[1]); L(mr.outputs[0], mx.inputs[2])
    setin(mx, "Fac", 1.0)
    L(mx.outputs[0], comp.inputs[0])
try:
    compositor()
except Exception as e:
    print("COMPOSITOR FAILED:", e)

print(f"[build] scene built in {time.time() - T0:.1f}s")

# ------------------------------------------------------------------------------------------
# OUTPUTS
# ------------------------------------------------------------------------------------------
def count_tris():
    dg = bpy.context.evaluated_depsgraph_get(); n = 0
    for o in scene.objects:
        if o.type in ("MESH", "CURVE", "FONT") and not o.hide_render and o.users_collection[0] != C_PROTO:
            try:
                me = o.evaluated_get(dg).to_mesh(); me.calc_loop_triangles(); n += len(me.loop_triangles); o.evaluated_get(dg).to_mesh_clear()
            except Exception: pass
    return n

def settle_figs():
    """put every surface figure's lowest foot exactly on the ground/heap below it (corrects slope errors of a few cm)"""
    dg = bpy.context.evaluated_depsgraph_get(); log = {}
    for nm in FIG_NAMES:
        root = bpy.data.objects[nm]
        if root.location.z < Z_FLOOR + 1.0: continue
        worst = -1e9
        for c in root.children_recursive:
            if c.type == "MESH" and c.name.endswith("_shoe_m"):
                me = c.evaluated_get(dg).to_mesh(); mw = c.matrix_world
                for v in me.vertices:
                    w = mw @ v.co; worst = max(worst, ground_z(w.x, w.y) - w.z)
                c.evaluated_get(dg).to_mesh_clear()
        if abs(worst) > 0.004 and worst > -0.08:
            root.location.z += worst + 0.004; log[nm] = round(worst, 3)
    bpy.context.view_layer.update(); print("[settle]", log)
    return log
SETTLE = settle_figs()
def check_cloth():
    """r5 [K] check (critic r4 issue 5): no body vertex may poke out through the clothes. A skin vertex is a visible
    poke when a ray from it INTO the body meets a tunic or cape surface within 5 cm (the cloth runs inside the body,
    i.e. the body pierces it) and a ray OUT along its normal meets no tunic, cape or sleeve within 5 cm."""
    from mathutils.bvhtree import BVHTree
    dg = bpy.context.evaluated_depsgraph_get(); res = {}
    for nm in FIG_NAMES:
        root = bpy.data.objects[nm]; cloth, skin = [], []
        for c in root.children_recursive:
            if c.type != "MESH": continue
            if c.name.endswith(("_tunic_m", "_cape_m")) or "sleeve" in c.name: cloth.append(c)
            elif c.name.endswith("_body_m"): skin.append(c)
        trees = []
        for c in cloth:
            ev = c.evaluated_get(dg); me = ev.to_mesh(); mw = c.matrix_world
            vs = [mw @ v.co for v in me.vertices]; fs = [tuple(p.vertices) for p in me.polygons]; ev.to_mesh_clear()
            trees.append((BVHTree.FromPolygons(vs, fs), c.name))
        pokes, contacts = {}, {}
        for c in skin:
            ev = c.evaluated_get(dg); me = ev.to_mesh(); mw = c.matrix_world
            nm3 = mw.to_3x3()
            for v in me.vertices:   # visible poke = the cloth surface runs INSIDE the body here and nothing covers the vertex
                p = mw @ v.co; vn_ = (nm3 @ v.normal).normalized()
                hit = None
                for t, cn in trees:
                    if "sleeve" in cn: continue
                    if t.ray_cast(p - vn_ * 0.001, -vn_, 0.05)[0] is not None: hit = cn; break
                if hit is None: continue
                if any(t.ray_cast(p + vn_ * 0.001, vn_, 0.05)[0] is not None for t, _ in trees): continue
                k_ = hit.replace(nm + "_", ""); FB = FIG_BONES[nm]; pl = root.matrix_world.inverted() @ p - Vector((0, 0, FB["lift"])); zl = pl.z
                def sd(a_, b_):
                    d_ = b_ - a_; t_ = max(0.0, min(1.0, (pl - a_).dot(d_) / max(d_.length_squared, 1e-9))); return (pl - (a_ + d_ * t_)).length
                if min(sd(*sg) for sg in FB["arm"]) < min(sd(*sg) for sg in FB["core"]):
                    contacts[k_] = contacts.get(k_, 0) + 1; continue      # an arm pressed against the body: not a poke-through
                zone = "legs" if zl < 0.62 else "hips/thighs" if zl < 1.06 else "torso" if zl < 1.36 else "shoulders/neck"
                pokes[k_ + ":" + zone] = pokes.get(k_ + ":" + zone, 0) + 1
            ev.to_mesh_clear()
        res[nm] = dict(pokes=pokes, arm_contacts=contacts, ok=not pokes)
        print(f"[cloth] {nm:10s} {'OK' if not pokes else 'POKES ' + str(pokes)} | arm-against-cloth contacts {contacts}")
    return res

def check_figs():
    """Round 3 automated check: raycast every figure against the terrain block and the spoil heap.
    feet: lowest shoe point vs. the support surface straight below it (sunk < -2 cm, floating > 6 cm);
    body: sample skin/tunic/cape vertices; a vertex is 'inside' if a ray cast UP from it hits the top of the
    ground or heap (hit normal pointing up) more than 2 cm above it."""
    from mathutils.bvhtree import BVHTree
    import json
    dg = bpy.context.evaluated_depsgraph_get()
    bvhs = [BVHTree.FromObject(o, dg) for o in (ground, heap)]
    mws = [o.matrix_world for o in (ground, heap)]
    def cast(p, d):
        best = None
        for bv, mw in zip(bvhs, mws):
            inv = mw.inverted(); lo, hn, idx, dist = bv.ray_cast(inv @ p, (inv.to_3x3() @ d).normalized())
            if lo is not None:
                w = mw @ lo; n = (mw.to_3x3() @ hn).normalized(); dd = (w - p).length
                if best is None or dd < best[2]: best = (w, n, dd)
        return best
    res = {}
    for nm in FIG_NAMES:
        root = bpy.data.objects[nm]
        feet, body = [], []
        for c in root.children_recursive:
            if c.type != "MESH": continue
            ev = c.evaluated_get(dg); me = ev.to_mesh(); mw = c.matrix_world
            pts = [mw @ v.co for v in me.vertices]; ev.to_mesh_clear()
            (feet if c.name.endswith("_shoe_m") else body).extend(pts)
        low = min(feet, key=lambda v: v.z)
        hit = cast(low + Vector((0, 0, 0.3)), Vector((0, 0, -1)))
        gap = (low.z - hit[0].z) if hit else None
        if nm == "loader" and os.environ.get("FIGDBG"):
            for pt in (low, max(body, key=lambda v: v.z), body[len(body)//2]):
                print("[dbg]", nm, tuple(round(c, 3) for c in pt), "down", cast(pt + Vector((0, 0, 0.3)), Vector((0, 0, -1))), "up", cast(pt, Vector((0, 0, 1))))
        sunk_feet = sum(1 for v in feet if (h := cast(v, Vector((0, 0, 1)))) and h[1].z > 0.2 and h[2] > 0.02)
        samp = body[::7]
        inside = sum(1 for v in samp if (h := cast(v, Vector((0, 0, 1)))) and h[1].z > 0.2 and h[2] > 0.02)
        ok = gap is not None and -0.02 <= gap <= 0.06 and sunk_feet <= 0.03 * len(feet) and inside == 0
        res[nm] = dict(foot_gap_m=round(gap, 3) if gap is not None else None, feet_verts_sunk=f"{sunk_feet}/{len(feet)}",
                       body_samples_inside=f"{inside}/{len(samp)}", ok=ok)
        print(f"[check] {nm:10s} foot gap {res[nm]['foot_gap_m']} | sunk feet {res[nm]['feet_verts_sunk']} | body inside {res[nm]['body_samples_inside']} | {'OK' if ok else 'FLAG'}")
    json.dump(res, open(os.path.join(OUT, "check_figs.json"), "w"), indent=1)
    return res
FIG_CHECK = check_figs()
CLOTH_CHECK = check_cloth()
GRIP_BAD = {f: {k: e for k, e in d.items() if e > 0.02} for f, d in GRIP_ERR.items()}
print("[grips] max hand-to-grip error (m):", {f: max(d.values()) for f, d in GRIP_ERR.items()}, "| >2cm:", {f: d for f, d in GRIP_BAD.items() if d})

if "--kit" in sys.argv:
    # ---- r4 ARCHITECTURE: Blender exports only the hand-made kit; the engine builds block, faces, shaft, gallery,
    # heap, ladders/platforms, rope, plumb cords and all text from data (diorama-build.js). Anchors tell the engine
    # how to re-seat each top-level piece: surface (as is, shared terrain function), floor (relative to the gallery
    # floor), hoist (relative to the hoist-basket depth).
    import json as _json
    ENGINE_BUILT = {"ground_block", heap.name} | _BASE_OBJS
    ENGINE_PREFIX = ("plumb_cord", "rope_line", "ladder_foot", "ladder_top", "ledge33", "drum_rope_line", "pole_txt")   # r5: sign text is per shaft (engine)
    for o in list(bpy.data.objects):
        if o.name in ENGINE_BUILT or o.name.startswith(ENGINE_PREFIX) or o.type in ("LIGHT", "CAMERA"):
            bpy.data.objects.remove(o, do_unlink=True)
    for o in bpy.data.objects:
        if o.parent is not None: continue
        if o.name.startswith(("hoist_basket", "hoist_bail")): o["anchor"] = "hoist"
        else:
            z = o.matrix_world.translation.z
            if o.type == "MESH" and o.data.vertices:
                z = max((o.matrix_world @ v.co).z for v in list(o.data.vertices)[:: max(1, len(o.data.vertices) // 50)])
            o["anchor"] = "floor" if z < Z_FLOOR + 3.0 else "surface"
        if o["anchor"] == "floor" and o.matrix_world.translation.x < SEPT_X0 + 0.05:
            o["story"] = "breakthrough"   # r5: P4-team scene; the engine drops it where the shaft has no breakthrough story
    kit_meta = dict(kit_version=5, built_for_shaft="P5", Z_FLOOR=Z_FLOOR, H0=H0, hoist_z=zd(17.0), hoist_depth_m=17.0,
                    grips=GRIP_ERR, figure_check=FIG_CHECK, cloth_check=CLOTH_CHECK, cranks={str(k): list(v) for k, v in cranks.items()})
    _json.dump(kit_meta, open(os.path.join(OUT, "kit_meta.json"), "w"), indent=1)
    print("[kit] objects:", len(bpy.data.objects))

if DO_SAVE:
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, "p5_diorama.blend"), compress=True)
    print("[save] p5_diorama.blend")

times = {}
for v in VIEWS:
    set_view(v)
    r.filepath = os.path.join(OUT, f"render_{v}.png")
    t = time.time(); bpy.ops.render.render(write_still=True); times[v] = time.time() - t
    print(f"[render] {v}: {times[v]:.1f}s -> {r.filepath}")

if DO_TT:
    # turntable: orbit the camera round the block centre, 6 s @ 24 fps, 960x600
    scene.cycles.samples = int(arg("--tt-samples", "24")); scene.cycles.adaptive_threshold = 0.05
    r.resolution_x, r.resolution_y = 960, 600
    r.use_persistent_data = True
    ttdir = os.path.join(OUT, "tt"); os.makedirs(ttdir, exist_ok=True)
    nfr = int(arg("--tt-frames", "144")); start = int(arg("--tt-start", "0"))
    centre = Vector((0, 5.5, -5.6)); rad = 46.0; hgt = 13.0
    cam_data.lens = 40; cam_data.dof.aperture_fstop = 22.0 / 87.0
    t = time.time()
    for f in range(start, nfr):
        a = math.radians(-60) + 2 * math.pi * f / nfr
        cam.location = centre + Vector((math.sin(a) * rad, -math.cos(a) * rad, hgt))
        cam.rotation_euler = (centre + Vector((0, 0, -1.0)) - cam.location).to_track_quat("-Z", "Y").to_euler()
        focus.location = (0, 2.0, H0)
        r.filepath = os.path.join(ttdir, f"f{f:04d}.png")
        bpy.ops.render.render(write_still=True)
        print(f"[tt] frame {f} {time.time() - t:.0f}s", flush=True)
    times["turntable"] = time.time() - t

if DO_GLB:
    # realise particles? no: export the modelled geometry; hair/leaf particles are render-only
    for o in C_PROTO.objects: o.hide_set(True)
    bpy.ops.object.select_all(action="DESELECT")
    for o in C_SITE.all_objects:
        try: o.select_set(True)
        except Exception: pass
    print("[glb] triangles (site, evaluated):", count_tris())
    # glTF can't carry Cycles procedural node graphs: flatten every material to its painted base
    # colour + roughness (+ emission / transmission) so the export is a clean PBR set for three.js.
    for m in bpy.data.materials:
        if not m.use_nodes: continue
        b = next((n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
        if b is None: continue
        for name in ("Base Color", "Roughness", "Normal"):
            for l in list(b.inputs[name].links): m.node_tree.links.remove(l)
        if b.inputs["Base Color"].default_value[:3] == (0.8, 0.8, 0.8) or True:
            b.inputs["Base Color"].default_value = m.diffuse_color
    # metaball figures are dense (render res 1.2 cm): decimate for real-time use
    for o in C_SITE.all_objects:
        if o.type == "MESH" and any(o.name.endswith(k) for k in ("_skin_m", "_hair_m", "_shoe_m", "_body_m", "_braccae_m")):
            dm = o.modifiers.new("dec", "DECIMATE"); dm.ratio = 0.35 if o.name.endswith(("_body_m", "_braccae_m")) else 0.25
        if o.type == "MESH" and o.name.startswith("spoil"):
            dm = o.modifiers.new("dec", "DECIMATE"); dm.ratio = 0.45
    # font objects (plaque, ruler) -> meshes so they survive glTF
    dg = bpy.context.evaluated_depsgraph_get()
    for o in list(scene.objects):
        if o.type == "FONT":
            me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
            mo = bpy.data.objects.new(o.name + "_mesh", me); C_SITE.objects.link(mo); mo.matrix_world = o.matrix_world
            for m in o.data.materials: me.materials.append(m)
            mo.select_set(True); bpy.data.objects.remove(o)
    # drop render-only particle systems from the export
    if "--kit" not in sys.argv:
        for mod in list(ground.modifiers):
            if mod.type == "PARTICLE_SYSTEM": ground.modifiers.remove(mod)
    for o in bpy.data.objects:      # re-select after the kit pruning (some selections were on removed objects)
        try: o.select_set(o.type in ("MESH", "EMPTY", "CURVE"))
        except Exception: pass
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, "p5_kit.glb" if "--kit" in sys.argv else "p5_diorama.glb"), export_format="GLB", use_selection=True,
                              export_apply=True, export_yup=True, export_lights=False, export_cameras=False,
                              export_materials="EXPORT", export_image_format="JPEG", export_texcoords=True,
                              export_normals=True, export_vertex_color="ACTIVE", export_extras=True)
    print("[glb] written")

print("[times]", times)
