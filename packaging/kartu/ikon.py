# One small picture for each kind of gear, all in the same light.
import bpy, bmesh, sys, math, time, os, random
from mathutils import Vector, Matrix, noise
A = sys.argv[sys.argv.index("--") + 1:]; OUT, SIZE, SPP = A[0], int(A[1]), int(A[2]); ONLY = A[3].split(",") if len(A) > 3 else None; T0 = time.time(); random.seed(5); bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
def link(o): sc.collection.objects.link(o); return o
def mat(name, lo, hi, rough=0.4, metal=0.0, scale=14, bump=0.35, dist=0.02, coat=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True; n, l = m.node_tree.nodes, m.node_tree.links; b = n["Principled BSDF"]; b.inputs["Metallic"].default_value = metal; b.inputs["Coat Weight"].default_value = coat; co = n.new("ShaderNodeTexCoord"); t = n.new("ShaderNodeTexNoise"); t.inputs["Scale"].default_value = scale; t.inputs["Detail"].default_value = 9; l.new(co.outputs["Object"], t.inputs["Vector"]); r = n.new("ShaderNodeValToRGB"); r.color_ramp.elements[0].position = 0.32; r.color_ramp.elements[1].position = 0.70; r.color_ramp.elements[0].color = (*lo, 1); r.color_ramp.elements[1].color = (*hi, 1); l.new(t.outputs["Fac"], r.inputs["Fac"]); l.new(r.outputs["Color"], b.inputs["Base Color"]); mr = n.new("ShaderNodeMapRange"); mr.inputs[3].default_value = rough * 0.7; mr.inputs[4].default_value = rough * 1.35; l.new(t.outputs["Fac"], mr.inputs[0]); l.new(mr.outputs[0], b.inputs["Roughness"]); bp = n.new("ShaderNodeBump"); bp.inputs["Strength"].default_value = bump; bp.inputs["Distance"].default_value = dist; l.new(t.outputs["Fac"], bp.inputs["Height"]); l.new(bp.outputs["Normal"], b.inputs["Normal"]); return m
STEEL = mat("Baja", (0.20, 0.21, 0.24), (0.66, 0.68, 0.74), 0.30, 1, 16); GOLD = mat("Emas", (0.42, 0.23, 0.07), (0.95, 0.64, 0.27), 0.28, 1, 18); LEATHER = mat("Kulit", (0.045, 0.022, 0.012), (0.18, 0.090, 0.048), 0.5, 0, 22, 0.5, 0.02, 0.1); DARK = mat("Kulit gelap", (0.018, 0.016, 0.018), (0.075, 0.065, 0.066), 0.55, 0, 20, 0.5); WOOD = mat("Kayu", (0.035, 0.018, 0.010), (0.15, 0.080, 0.042), 0.5, 0, 9, 0.5); BONE = mat("Tulang", (0.33, 0.29, 0.24), (0.76, 0.72, 0.64), 0.36, 0, 5, 0.3, 0.02, 0.2); FUR = mat("Bulu", (0.05, 0.036, 0.026), (0.24, 0.18, 0.13), 0.9, 0, 30, 1.0, 0.06); LINEN = mat("Kain", (0.20, 0.17, 0.13), (0.42, 0.37, 0.30), 0.85, 0, 26, 0.5); VOID = mat("Hitam", (0.003, 0.003, 0.004), (0.006, 0.006, 0.008), 0.9)
def gemstone(name, c, e=0.5): m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes["Principled BSDF"]; b.inputs["Base Color"].default_value = (*c, 1); b.inputs["Transmission Weight"].default_value = 0.7; b.inputs["Roughness"].default_value = 0.04; b.inputs["IOR"].default_value = 1.6; b.inputs["Emission Color"].default_value = (*c, 1); b.inputs["Emission Strength"].default_value = e; return m
RED, BLUE, ICE = gemstone("Merah", (0.72, 0.008, 0.016), 0.10), gemstone("Biru", (0.02, 0.14, 0.85), 0.16), gemstone("Es", (0.45, 0.82, 1.0), 0.35); GROUP = []
def keep(o): GROUP.append(o); return o
def curve(pts, r, m, taper=None, closed=False, flat=None):
    c = bpy.data.curves.new("Garis", "CURVE"); c.dimensions = "3D"; c.bevel_depth = 1; c.bevel_resolution = 5; c.use_fill_caps = True; s = c.splines.new("NURBS"); s.points.add(len(pts) - 1); s.use_endpoint_u = not closed; s.use_cyclic_u = closed; s.order_u = 4; s.resolution_u = 8
    for i, p in enumerate(pts): s.points[i].co = (*p, 1); s.points[i].radius = r * (taper(i / (len(pts) - 1)) if taper else 1)
    c.materials.append(m); return keep(link(bpy.data.objects.new("Garis", c)))
def ball(p, r, m, s=(1, 1, 1), rot=(0, 0, 0), seg=40): me = bpy.data.meshes.new("Bola"); bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=seg // 2, radius=r); bm.to_mesh(me); bm.free(); me.materials.append(m); me.polygons.foreach_set("use_smooth", [True] * len(me.polygons)); o = link(bpy.data.objects.new("Bola", me)); o.location = p; o.scale = s; o.rotation_euler = rot; return keep(o)
def loft(rows, m, sub=2, thick=0.0, closed=True, cap=False):
    n = len(rows[0]); vs = [p for r in rows for p in r]; fs = [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(len(rows) - 1) for i in range(n if closed else n - 1)]
    if cap: fs += [tuple(range(n - 1, -1, -1)), tuple((len(rows) - 1) * n + i for i in range(n))]
    me = bpy.data.meshes.new("Kulit"); me.from_pydata(vs, [], fs); me.materials.append(m); me.polygons.foreach_set("use_smooth", [True] * len(me.polygons)); o = link(bpy.data.objects.new("Kulit", me))
    if thick: t = o.modifiers.new("Tebal", "SOLIDIFY"); t.thickness = thick; t.offset = -1
    if sub: s = o.modifiers.new("Halus", "SUBSURF"); s.render_levels = sub; s.levels = 0
    return keep(o)
def oval(cx, cy, z, a, b, n=28, wob=0.0, tilt=(0, 0)): return [(cx + a * math.cos(2 * math.pi * i / n), cy + b * math.sin(2 * math.pi * i / n), z + tilt[0] * math.cos(2 * math.pi * i / n) + tilt[1] * math.sin(2 * math.pi * i / n) + wob * math.sin(i * 2.4)) for i in range(n)]
def shard(at, d, L, r, m, spin=0.0): d = Vector(d).normalized(); u = d.to_track_quat("Z", "Y"); pr = [(0, 0.4), (0.3, 1), (0.62, 0.78), (1, 0)]; vs = [Vector(at) + u @ Vector((r * s * math.cos(2 * math.pi * i / 6 + spin), r * s * math.sin(2 * math.pi * i / 6 + spin), t * L)) for t, s in pr for i in range(6)]; me = bpy.data.meshes.new("Kristal"); me.from_pydata(vs, [], [(j * 6 + i, j * 6 + (i + 1) % 6, (j + 1) * 6 + (i + 1) % 6, (j + 1) * 6 + i) for j in range(3) for i in range(6)]); me.materials.append(m); return keep(link(bpy.data.objects.new("Kristal", me)))
circle = lambda c, r, ax, ay, n=40: [Vector(c) + Vector(ax) * r * math.cos(2 * math.pi * i / n) + Vector(ay) * r * math.sin(2 * math.pi * i / n) for i in range(n)]
# ---- the things. x to the right, z up, seen from -y; each about two units large
def quarterstaff():
    d = Vector((0.80, 0, 1.05)).normalized(); q = d.to_track_quat("Z", "Y"); curve([d * t for t in [-1.18 + 0.236 * i for i in range(11)]], 0.062, WOOD)
    for s in (-1, 1):
        for t in (0.66, 0.74, 1.02): curve([d * s * (t - 0.022), d * s * t, d * s * (t + 0.022)], 0.092, GOLD)
        curve([d * s * t for t in (0.76, 0.86, 0.96, 1.02)], 0.080, STEEL); shard(d * s * 1.03, d * s, 0.40, 0.115, ICE); [shard(d * s * 1.05, d * s + q @ Vector((0.6 * math.cos(a), 0.6 * math.sin(a), 0)), 0.20, 0.050, ICE, a) for a in (0.4, 2.5, 4.6)]
    for i in range(12): curve([d * (-0.26 + 0.045 * i + 0.0072 * a) + q @ Vector((0.068 * math.cos(a), 0.068 * math.sin(a), 0)) for a in [k * math.pi / 6 for k in range(13)]], 0.020, LEATHER)
def helmet():
    rows = []
    for j in range(15):
        t = j / 14; z = 1.02 - 1.72 * t; w = 0.70 * math.sin(min(1, t * 1.9) * math.pi / 2) ** 0.75 + 0.16 * t; dp = 0.78 * math.sin(min(1, t * 1.7) * math.pi / 2) ** 0.8 + 0.06 * t; r = []
        for i in range(33): a = math.radians(-58 + 296 * i / 32); r.append((w * math.cos(a), dp * math.sin(a) * 0.92 + 0.12 - 0.16 * (1 - t), z + 0.10 * math.cos(a) ** 2 * t))
        rows.append(r)
    loft(rows, LEATHER, 2, 0.07, False); edge = [r[0] for r in rows[::-1]] + [r[-1] for r in rows]; curve([Vector(p) for p in edge], 0.045, GOLD); g = lambda x, z, a, b, sx, sz: math.exp(-(((x - a) / sx) ** 2 + ((z - b) / sz) ** 2)); n, k = 60, 80; vs, fs, idx = [], [], {}
    for j in range(k + 1):
        for i in range(n + 1):
            x, z = -1 + 2 * i / n, -1 + 2 * j / k; w = 0.94 - 0.24 * max(0, -z) ** 1.7
            if (x / w) ** 2 + z * z > 1: continue
            e = ((abs(x) - 0.36) / 0.215) ** 2 + ((z - 0.235 - 0.16 * (abs(x) - 0.36)) / 0.075) ** 2
            if e < 1: continue
            dd = 0.74 * math.sqrt(max(0, 1 - (x / w) ** 2 * 0.86 - z * z * 0.62)) + 0.20 * g(x, z, 0, -0.03, 0.085, 0.19) + 0.10 * g(x, z, 0, 0.18, 0.06, 0.20) + 0.085 * (g(x, z, 0.36, 0.40, 0.26, 0.075) + g(x, z, -0.36, 0.40, 0.26, 0.075)) + 0.07 * (g(x, z, 0.46, -0.1, 0.2, 0.16) + g(x, z, -0.46, -0.1, 0.2, 0.16)) - 0.085 * (g(x, z, 0.36, 0.23, 0.25, 0.12) + g(x, z, -0.36, 0.23, 0.25, 0.12)); dd -= 0.06 * math.exp(-(((z + 0.47 - 0.34 * x * x) / 0.026) ** 2)) * (1 if abs(x) < 0.5 else math.exp(-((abs(x) - 0.5) / 0.05) ** 2)); idx[(i, j)] = len(vs); vs.append((0.52 * x, 0.02 - 0.62 * dd, 0.72 * z + 0.02))
    for j in range(k):
        for i in range(n):
            q = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]
            if all(p in idx for p in q): fs.append([idx[p] for p in q])
    me = bpy.data.meshes.new("Topeng"); me.from_pydata(vs, [], fs); me.materials.append(BONE); me.polygons.foreach_set("use_smooth", [True] * len(fs)); o = keep(link(bpy.data.objects.new("Topeng", me))); t = o.modifiers.new("Tebal", "SOLIDIFY"); t.thickness = 0.04; ball((0, 0.16, 0.02), 0.44, VOID, (1, 0.8, 1.3))
def body():
    prof = [(-0.92, 0.60, 0.36), (-0.80, 0.585, 0.37), (-0.52, 0.53, 0.35), (-0.22, 0.56, 0.38), (0.10, 0.66, 0.42), (0.38, 0.72, 0.41), (0.58, 0.68, 0.35), (0.72, 0.50, 0.28), (0.80, 0.34, 0.24)]; loft([oval(0, 0, z, a, b, 36) for z, a, b in prof], LEATHER, 2, 0.06)
    for s in (-1, 1):
        for i in range(3): c = Vector((s * (0.66 + 0.085 * i), 0, 0.55 - 0.13 * i)); ball(c, 0.30, STEEL, (0.92 - 0.06 * i, 1.12, 0.52), (0, s * (0.55 + 0.12 * i), 0)); curve([c + Vector((s * 0.28 * math.sin(a) * 0.9, -0.335 * math.cos(a), -0.075 - 0.12 * abs(math.sin(a)))) for a in [k * math.pi / 8 for k in range(9)]], 0.018, GOLD)
    for i in range(46): a = 2 * math.pi * i / 46; ball((0.43 * math.cos(a), 0.31 * math.sin(a) - 0.02, 0.76 + 0.05 * math.sin(i * 2.1)), 0.125, FUR, (1, 1, 1.25), (random.random(), random.random(), random.random()), 14)
    for j in range(3):
        z = 0.24 - 0.30 * j; w = 0.40 - 0.03 * j; pts = [(-w + 2 * w * i / 12, -0.445 + 0.20 * ((-w + 2 * w * i / 12) / 0.66) ** 2 + (0.035 if j == 2 else 0), z - 0.10 * (1 - abs(-1 + 2 * i / 12))) for i in range(13)]; curve(pts, 0.105, STEEL, lambda t: 0.62 + 0.38 * math.sin(t * math.pi)); curve([(p[0], p[1] - 0.085, p[2] - 0.075) for p in pts], 0.014, GOLD)
    curve(circle((0, 0, -0.66), 1, (0.60, 0, 0), (0, 0.415, 0)), 0.055, DARK, closed=True); ball((0, -0.44, -0.66), 0.12, GOLD, (1, 0.4, 1))
def gloves():
    c = Vector((0.06, 0, 0)); rows = [oval(-0.30, 0, -1.02, 0.52, 0.40), oval(-0.27, 0, -0.86, 0.47, 0.37), oval(-0.20, 0, -0.52, 0.355, 0.29), oval(-0.14, 0, -0.26, 0.31, 0.25), oval(-0.08, 0, -0.04, 0.36, 0.24), oval(-0.02, -0.01, 0.20, 0.42, 0.22), oval(0.03, -0.02, 0.38, 0.43, 0.20), oval(0.05, -0.02, 0.48, 0.38, 0.15)]; loft(rows, STEEL, 2, 0, True, True)
    for z, a, b, x in ((-1.02, 0.54, 0.42, -0.30), (-0.80, 0.46, 0.365, -0.26), (-0.28, 0.325, 0.265, -0.145)): curve(circle((x, 0, z), 1, (a, 0, 0), (0, b, 0)), 0.034, GOLD, closed=True)
    for i in range(4):
        b = Vector((-0.29 + 0.225 * i, -0.02, 0.50 - 0.030 * abs(i - 1.4))); L = (0.44, 0.54, 0.50, 0.38)[i]; dirx = -0.13 + 0.10 * i; pts = [b + Vector((dirx * t * L, -0.15 * t * t, t * L)) for t in (0, 0.25, 0.5, 0.75, 1.0)]; curve(pts, 0.098, STEEL, lambda t: 1.06 - 0.26 * t); ball(pts[-1], 0.074, STEEL)
        for t in (0.06, 0.46, 0.80): p = b + Vector((dirx * t * L, -0.15 * t * t, t * L)); curve([p - Vector((dirx * 0.03, 0, 0.018)), p, p + Vector((dirx * 0.03, 0, 0.018))], 0.106 - 0.022 * t, GOLD)
    th = [Vector(p) for p in ((0.32, -0.06, -0.10), (0.50, -0.12, 0.08), (0.62, -0.17, 0.26), (0.67, -0.20, 0.42))]; curve(th, 0.112, STEEL, lambda t: 1.05 - 0.25 * t); ball(th[-1], 0.082, STEEL); curve([th[1], th[1].lerp(th[2], 0.15), th[1].lerp(th[2], 0.3)], 0.118, GOLD)
    for i in range(4): ball((-0.27 + 0.215 * i, -0.205, 0.37 - 0.02 * abs(i - 1.4)), 0.070, GOLD, (1, 0.7, 1))
def boots():
    def boot(dx, dy, s, turn):
        R = Matrix.Rotation(turn, 4, "Z"); mv = lambda ps: [Vector((dx, dy, 0)) + (R @ Vector(p)) * s for p in ps]; rows = [oval(0, 0.20, 0.98, 0.36, 0.36), oval(0, 0.20, 0.74, 0.335, 0.34), oval(0, 0.20, 0.34, 0.27, 0.285), oval(0, 0.18, 0.02, 0.245, 0.27), oval(0, 0.10, -0.28, 0.27, 0.36), oval(0, -0.10, -0.52, 0.305, 0.60, tilt=(0, 0.05)), oval(0, -0.22, -0.72, 0.33, 0.76), oval(0, -0.24, -0.86, 0.33, 0.78), oval(0, -0.24, -0.92, 0.29, 0.72)]; loft([mv(r) for r in rows], LEATHER, 2, 0, True, True); loft([mv(oval(0, -0.24, z, a, b)) for z, a, b in ((-0.86, 0.36, 0.82), (-0.90, 0.375, 0.84), (-0.99, 0.37, 0.83), (-1.02, 0.34, 0.79))], DARK, 1, 0, True, True)
        for z, a, y, h in ((0.86, 0.375, 0.20, 0.05), (0.50, 0.325, 0.20, -0.04), (0.18, 0.285, 0.19, 0.05), (-0.12, 0.275, 0.15, -0.04)): curve(mv(circle((0, y, z), 1, (a, 0, h), (0, a * 1.06, 0.03))), 0.062 * s, LINEN, closed=True)
        curve(mv(circle((0, 0.20, 0.98), 1, (0.375, 0, 0), (0, 0.375, 0))), 0.05 * s, GOLD, closed=True); ball(mv([(0, 0.20, 0.965)])[0], 0.33 * s, VOID, (1, 1, 0.1))
    boot(0.40, 0.40, 0.92, -0.62); boot(-0.34, -0.10, 1.0, -0.62)
def amulet():
    n = 34
    for i in range(n): t = -1 + 2 * i / (n - 1); p = Vector((0.74 * math.sin(t * 1.75) / math.sin(1.75), 0.05, 0.98 - 1.10 * (1 - abs(t) ** 2.0) ** 0.80 + 0.02)); a = p; curve(circle(p, 0.066, (0.75, 0.66, 0) if i % 2 else (0.75, -0.66, 0), (0.2 * t, 0, 1), 14), 0.020, GOLD, closed=True)
    c = Vector((0, -0.05, -0.50)); ball(c, 0.30, RED, (0.86, 0.52, 1.10)); curve([c + Vector((0.285 * math.cos(a), -0.01, 0.36 * math.sin(a))) for a in [2 * math.pi * k / 36 for k in range(36)]], 0.050, GOLD, closed=True)
    for k in range(12): a = 2 * math.pi * k / 12; p = c + Vector((0.355 * math.cos(a), 0, 0.435 * math.sin(a))); L = 0.17 if k % 3 == 0 else 0.095; curve([p, p + Vector((math.cos(a), 0, math.sin(a))) * L], 0.040, GOLD, lambda t: 1 - 0.8 * t)
    curve(circle((0, 0.0, -0.02), 0.075, (1, 0, 0), (0, 0, 1), 16), 0.028, GOLD, closed=True)
def ringof(stone, band):
    def f():
        ax, ay = (1, 0, 0), (0, 0.42, 0.91); c = Vector((0, 0, -0.18)); curve(circle(c, 0.66, ax, ay, 48), 0.105, band, closed=True)
        for s in (-1, 1): curve([p + Vector((0, s * 0.075 * 0.91, -s * 0.075 * 0.42)) for p in circle(c, 0.695, ax, ay, 48)], 0.030, GOLD if band is STEEL else STEEL, closed=True)
        up = Vector((0, 0.42, 0.91)); t = c + up * 0.80
        if stone: ball(t + up * 0.10, 0.285, stone, (1, 1, 0.80), (-0.43, 0, 0), 10); curve(circle(t + up * 0.03, 0.27, ax, (0, 0.91, -0.42)), 0.058, GOLD, closed=True); [curve([t + (Vector(ax) * math.cos(a) + Vector((0, 0.91, -0.42)) * math.sin(a)) * 0.30, t + (Vector(ax) * math.cos(a) + Vector((0, 0.91, -0.42)) * math.sin(a)) * 0.29 + up * 0.17, t + (Vector(ax) * math.cos(a) + Vector((0, 0.91, -0.42)) * math.sin(a)) * 0.20 + up * 0.27], 0.040, GOLD) for a in [math.pi / 4 + k * math.pi / 2 for k in range(4)]]
        else: ball(t - up * 0.02, 0.30, band, (1.05, 0.85, 0.52), (-0.43, 0, 0)); curve(circle(t + up * 0.10, 0.16, ax, (0, 0.91, -0.42)), 0.030, GOLD, closed=True); ball(t + up * 0.13, 0.07, GOLD)
    return f
def belt():
    rows = [];
    for z in (-0.19, -0.17, 0.17, 0.19): rows.append([(0.98 * math.cos(a), 0.62 * math.sin(a), z * (1 if abs(z) == 0.17 else 1.0) + 0.16 * math.sin(a)) for a in [2 * math.pi * i / 60 for i in range(60)]])
    loft(rows, LEATHER, 1, 0.07)
    for z in (-0.20, 0.20): curve([(1.0 * math.cos(a), 0.64 * math.sin(a), z + 0.16 * math.sin(a)) for a in [2 * math.pi * i / 60 for i in range(60)]], 0.026, GOLD, closed=True)
    c = Vector((0, -0.70, -0.16)); curve([c + Vector(p) for p in ((-0.30, 0, -0.27), (0.30, 0, -0.27), (0.30, 0, 0.27), (-0.30, 0, 0.27))] , 0.060, STEEL, closed=True); curve([c + Vector(p) for p in ((-0.25, -0.03, -0.25), (0.25, -0.03, -0.25), (0.25, -0.03, 0.25), (-0.25, -0.03, 0.25))], 0.045, GOLD, closed=True); curve([c + Vector((-0.24, -0.06, 0)), c + Vector((0, -0.09, 0)), c + Vector((0.24, -0.06, 0))], 0.038, STEEL)
    for a in (-2.45, -2.15, -1.0, -0.70): ball((1.02 * math.cos(a), 0.66 * math.sin(a), 0.16 * math.sin(a)), 0.062, GOLD)
def gem():
    prof = [(-0.95, 0.02), (-0.30, 0.66), (0.02, 0.80), (0.20, 0.80), (0.52, 0.50), (0.56, 0.02)]; n = 8; vs = [(r * math.cos(2 * math.pi * (i + 0.5 * (j % 2)) / n), r * math.sin(2 * math.pi * (i + 0.5 * (j % 2)) / n), z) for j, (z, r) in enumerate(prof) for i in range(n)]; fs = []
    for j in range(len(prof) - 1):
        for i in range(n): a, b, c, d = j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i; fs += [(a, b, c), (a, c, d)]
    me = bpy.data.meshes.new("Gem"); me.from_pydata(vs, [], fs); me.materials.append(gemstone("Gem", (0.12, 0.52, 1.0), 0.45)); o = keep(link(bpy.data.objects.new("Gem", me))); b = o.modifiers.new("Tepi", "BEVEL"); b.width = 0.012; b.segments = 2
def along(d): d = Vector(d).normalized(); return d, d.to_track_quat("Z", "Y")
def rod(d, a, b, r, m, taper=None): curve([d * (a + (b - a) * i / 8) for i in range(9)], r, m, taper)
def grip(d, q, a, n, r, m): 
    for i in range(n): curve([d * (a + 0.045 * i + 0.0072 * k) + q @ Vector((r * math.cos(k * math.pi / 6), r * math.sin(k * math.pi / 6), 0)) for k in range(13)], 0.020, m)
def collar(d, t, r, m=None): curve([d * (t - 0.022), d * t, d * (t + 0.022)], r, m or GOLD)
def blade(d, q, a, L, w, thick, m, edge=(0, 0.92, 0.97, 0.9, 0.62, 0)):
    n = len(edge); vs = []; fs = []
    for j, e in enumerate(edge):
        t = a + L * j / (n - 1); c = d * t
        for p in ((-w * max(e, 0.02), 0), (0, -thick * max(e, 0.05)), (w * max(e, 0.02), 0), (0, thick * max(e, 0.05))): vs.append(c + q @ Vector((p[0], p[1], 0)))
    for j in range(n - 1):
        for i in range(4): fs.append((j * 4 + i, j * 4 + (i + 1) % 4, (j + 1) * 4 + (i + 1) % 4, (j + 1) * 4 + i))
    me = bpy.data.meshes.new("Bilah"); me.from_pydata([tuple(v) for v in vs], [], fs); me.materials.append(m); return keep(link(bpy.data.objects.new("Bilah", me)))
def flat(d):  # x across the picture, y towards the eye, z along d
    d = Vector(d).normalized(); y = Vector((0, 1, 0)); x = y.cross(d); m = Matrix((x, y, d)).transposed(); return d, m.to_quaternion()
def staff():
    d, q = flat((0.62, 0, 1.0)); rod(d, -1.25, 0.72, 0.062, WOOD); [collar(d, t, 0.095) for t in (-1.16, -0.30, 0.10, 0.66)]; grip(d, q, -0.24, 7, 0.068, LEATHER); c = d * 0.98
    for s in (-1, 1): curve([d * 0.68 + q @ Vector((s * x, 0, z)) for x, z in ((0.02, 0), (0.22, 0.10), (0.33, 0.30), (0.24, 0.52), (0.08, 0.60))], 0.055, GOLD, lambda t: 1 - 0.6 * t)
    ball(c, 0.20, BLUE, (1, 1, 1.15))
def bow():
    d, q = flat((0.30, 0, 1.0)); arc = lambda t: d * t + q @ Vector((0.62 * (1 - (t / 1.22) ** 2) - 0.30, 0, 0)); pts = [arc(-1.22 + 2.44 * i / 24) for i in range(25)]; ends = [pts[0] + q @ Vector((0.12, 0, -0.06)), pts[-1] + q @ Vector((0.12, 0, 0.06))]
    curve([ends[0]] + pts + [ends[1]], 0.075, WOOD, lambda t: 0.45 + 0.75 * math.sin(math.pi * t)); curve([pts[0], pts[-1]], 0.014, LINEN); [curve([arc(t - 0.03), arc(t), arc(t + 0.03)], 0.088, GOLD) for t in (-0.95, -0.62, 0.62, 0.95)]; curve([arc(t) for t in (-0.18, -0.09, 0, 0.09, 0.18)], 0.098, LEATHER)
def crossbow():
    d, q = flat((0.62, 0, 1.0)); rod(d, -1.05, 0.80, 0.105, WOOD, lambda t: 1.25 - 0.4 * t); rod(d, -0.35, 0.95, 0.045, STEEL); at = lambda x, y, z: d * z + q @ Vector((x, y, 0)); limb = [at(-0.92 + 1.84 * i / 16, -0.05, 0.72 - 0.34 * abs(-1 + 2 * i / 16) ** 1.8) for i in range(17)]
    curve(limb, 0.070, STEEL, lambda t: 0.5 + 0.8 * math.sin(math.pi * t)); curve([limb[0], at(0, -0.12, -0.02), limb[-1]], 0.014, LINEN); [collar(d, t, 0.135) for t in (0.62, 0.10)]; curve([at(0.05, 0, -0.42), at(0.20, 0, -0.52), at(0.24, 0, -0.70)], 0.035, STEEL); curve([at(-0.2, 0, 0.98), at(-0.16, 0, 1.14), at(0.16, 0, 1.14), at(0.2, 0, 0.98)], 0.035, GOLD); curve([at(0, -0.12, -0.02), at(0, -0.12, 0.98)], 0.022, WOOD); ball(at(0, -0.12, 1.02), 0.055, STEEL, (0.8, 0.8, 1.6))
def wand():
    d, q = flat((0.68, 0, 1.0)); rod(d, -1.0, 0.62, 0.075, BONE, lambda t: 0.75 + 0.35 * t); grip(d, q, -0.86, 9, 0.066, LEATHER); [collar(d, t, 0.100) for t in (-0.98, -0.42, 0.60)]; shard(d * 0.60, d, 0.58, 0.17, ICE); [shard(d * 0.62, d + q @ Vector((0.65 * math.cos(a), 0.65 * math.sin(a), 0)), 0.30, 0.07, ICE, a) for a in (0.0, 1.6, 3.1, 4.7)]
def sceptre():
    d, q = flat((0.62, 0, 1.0)); rod(d, -1.02, 0.35, 0.075, STEEL); grip(d, q, -0.88, 10, 0.072, LEATHER); [collar(d, t, 0.115) for t in (-1.0, -0.40, 0.12, 0.32)]; c = d * 0.72; ball(c, 0.23, RED)
    for k in range(6): a = k * math.pi / 3; e = q @ Vector((math.cos(a), math.sin(a), 0)); curve([d * 0.34 + e * 0.06, d * 0.48 + e * 0.29, d * 0.74 + e * 0.33, d * 0.98 + e * 0.15, d * 1.10 + e * 0.02], 0.042, GOLD)
    ball(d * 1.13, 0.075, GOLD)
def headmace(length, size, m):
    d, q = flat((0.62, 0, 1.0)); rod(d, -length, 0.55, 0.075, WOOD); grip(d, q, -length + 0.12, 9, 0.078, LEATHER); collar(d, -length + 0.03, 0.12); collar(d, 0.42, 0.13); c = d * 0.78; ball(c, size, m, (1, 1, 1.12))
    for k in range(7):
        a = k * 2 * math.pi / 7; e = q @ Vector((math.cos(a), math.sin(a), 0)); [shard(c + e * size * 0.80 + d * z, e + d * z * 1.4, 0.24, 0.072, STEEL, a) for z in (-0.13, 0.13)]
    shard(c + d * size * 0.95, d, 0.30, 0.09, STEEL)
def mace(): headmace(0.98, 0.27, STEEL)
def maul():
    d, q = flat((0.62, 0, 1.0)); at = lambda x, y, z: d * z + q @ Vector((x, y, 0)); rod(d, -1.22, 0.98, 0.075, WOOD); grip(d, q, -1.02, 10, 0.078, LEATHER); [collar(d, t, 0.115) for t in (-1.18, -0.5, 0.18, 1.02)]; ring = lambda x, r: [at(x, r * math.cos(a), 0.60 + r * math.sin(a)) for a in [math.pi / 8 + k * math.pi / 4 for k in range(8)]]
    loft([ring(-0.62, 0.26), ring(-0.56, 0.31), ring(-0.20, 0.30), ring(-0.16, 0.24), ring(0.16, 0.24), ring(0.20, 0.30), ring(0.56, 0.31), ring(0.62, 0.26)], STEEL, 0, 0, True, True); [curve([Vector(p) for p in ring(x, 0.315)], 0.032, GOLD, closed=True) for x in (-0.40, 0.40)]
def spear():
    d, q = flat((0.55, 0, 1.0)); rod(d, -1.35, 0.66, 0.052, WOOD); [collar(d, t, 0.085) for t in (-1.30, 0.44, 0.64)]; grip(d, q, -0.32, 8, 0.058, LEATHER); blade(d, q, 0.62, 0.74, 0.17, 0.050, STEEL, (0.30, 0.95, 1.0, 0.78, 0.42, 0)); ball(d * 0.62, 0.075, GOLD)
    for k in range(9): a = -0.9 + 0.22 * k; curve([d * 0.42 + q @ Vector((0.05 * math.sin(a), -0.05, 0)), d * 0.26 + q @ Vector((0.17 * math.sin(a), -0.07, 0)), d * 0.10 + q @ Vector((0.13 * math.sin(a), -0.06, 0))], 0.030, RED, lambda t: 1 - 0.6 * t)
def flail():
    d, q = flat((0.30, 0, 1.0)); o = d * -0.28 + Vector((-0.42, 0, 0)); [setattr(x, "location", x.location) for x in ()]; rod_ = [o + d * (-0.80 + 1.30 * i / 8) for i in range(9)]; curve(rod_, 0.080, WOOD); [curve([o + d * (t - 0.02), o + d * t, o + d * (t + 0.02)], 0.115, GOLD) for t in (-0.78, -0.30, 0.48)]; p0 = o + d * 0.54; path = [p0, p0 + Vector((0.22, 0, 0.16)), p0 + Vector((0.50, 0, 0.06)), p0 + Vector((0.68, 0, -0.20)), p0 + Vector((0.74, 0, -0.46))]
    for i in range(9): t = i / 8 * (len(path) - 1); a = min(int(t), len(path) - 2); p = path[a].lerp(path[a + 1], t - a); curve(circle(p, 0.072, (1, 0, 0) if i % 2 else (0.3, 0.9, 0), (0, 0, 1), 12), 0.024, STEEL, closed=True)
    c = path[-1] + Vector((0.02, 0, -0.36)); ball(c, 0.27, STEEL); [shard(c + Vector(e) * 0.22, e, 0.24, 0.075, STEEL, i) for i, e in enumerate(((1, 0, 0), (-1, 0, 0), (0, 0, -1), (0.7, -0.4, 0.6), (-0.7, -0.4, 0.6), (0.7, -0.4, -0.7), (-0.7, -0.4, -0.7), (0, -1, 0)))]
def sword():
    d, q = flat((0.68, 0, 1.0)); blade(d, q, -0.46, 1.72, 0.125, 0.040, STEEL, (0.95, 1.0, 0.96, 0.92, 0.88, 0.80, 0)); rod(d, -1.02, -0.50, 0.062, LEATHER); grip(d, q, -0.96, 9, 0.060, DARK); ball(d * -1.10, 0.105, GOLD); at = lambda x, z: d * z + q @ Vector((x, 0, 0)); curve([at(-0.40, -0.40), at(-0.22, -0.49), at(0, -0.50), at(0.22, -0.49), at(0.40, -0.40)], 0.066, GOLD, lambda t: 0.75 + 0.4 * math.sin(math.pi * t)); ball(at(0, -0.50) + Vector((0, -0.07, 0)), 0.07, RED)
def axe():
    d, q = flat((0.55, 0, 1.0)); rod(d, -1.18, 0.96, 0.070, WOOD); grip(d, q, -0.98, 9, 0.072, LEATHER); [collar(d, t, 0.105) for t in (-1.14, 0.30, 0.88)]; at = lambda x, y, z: d * z + q @ Vector((x, y, 0)); rim = [(0.05, 0.42), (0.30, 0.36), (0.62, 0.06), (0.74, 0.34), (0.78, 0.60), (0.74, 0.86), (0.60, 1.12), (0.30, 0.86), (0.05, 0.78)]
    for s, k in ((1, 1.0), (-1, 0.62)):
        vs = [tuple(at(s * x * k, y, 0.60 + (z - 0.60) * (1 if s == 1 else 0.7))) for y in (-0.045, 0.045) for x, z in rim]; n = len(rim); fs = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]; me = bpy.data.meshes.new("Kapak"); me.from_pydata(vs, [], fs); me.materials.append(STEEL); o = keep(link(bpy.data.objects.new("Kapak", me))); b = o.modifiers.new("Tepi", "BEVEL"); b.width = 0.03; b.segments = 2
    collar(d, 0.60, 0.12)
def dagger():
    d, q = flat((0.68, 0, 1.0)); blade(d, q, -0.22, 1.30, 0.16, 0.05, STEEL, (0.85, 1.0, 0.86, 0.70, 0.46, 0)); rod(d, -0.88, -0.26, 0.075, LEATHER); grip(d, q, -0.80, 9, 0.072, DARK); ball(d * -0.96, 0.125, GOLD); at = lambda x, z: d * z + q @ Vector((x, 0, 0)); curve([at(-0.34, -0.34), at(-0.18, -0.24), at(0, -0.24), at(0.18, -0.24), at(0.34, -0.34)], 0.072, GOLD)
def talisman():
    d, q = flat((0.40, 0, 1.0)); rod(d, -1.28, 0.10, 0.078, WOOD, lambda t: 0.85 + 0.3 * t); grip(d, q, -0.70, 9, 0.084, LEATHER); [collar(d, t, 0.115) for t in (-1.22, 0.02)]; c = d * 0.46; ball(c, 0.30, BONE, (0.92, 0.95, 1.12)); ball(c + Vector((0, -0.16, -0.22)), 0.19, BONE, (0.75, 1.15, 0.75)); [ball(c + Vector((s * 0.125, -0.245, 0.02)), 0.075, VOID, (1, 0.7, 1)) for s in (-1, 1)]; ball(c + Vector((0, -0.375, -0.17)), 0.038, VOID)
    for s in (-1, 1): curve([c + Vector(p) for p in ((s * 0.20, 0, 0.20), (s * 0.46, -0.02, 0.34), (s * 0.56, -0.04, 0.64), (s * 0.40, -0.05, 0.90))], 0.085, DARK, lambda t: 1.1 - 0.95 * t); [curve([d * 0.06 + Vector((s * 0.05, -0.10, 0)), d * 0.06 + Vector((s * (0.18 + 0.10 * k), -0.12, -0.24)), d * 0.06 + Vector((s * (0.22 + 0.14 * k), -0.10, -0.52 + 0.08 * k))], 0.040, (RED, FUR, LINEN)[k], lambda t: 1 - 0.55 * t) for k in range(3)]
def shield():
    out = [(-0.72, 0.86), (-0.40, 0.95), (0, 1.02), (0.40, 0.95), (0.72, 0.86), (0.76, 0.35), (0.66, -0.20), (0.40, -0.72), (0, -1.08), (-0.40, -0.72), (-0.66, -0.20), (-0.76, 0.35)]; bulge = lambda x, z, k=1: -0.30 * (1 - min(1, (x / 0.80) ** 2 * 0.8 + (z / 1.15) ** 2 * 0.5)) * k; loft([[(x * k, bulge(x * k, z * k), z * k) for x, z in out] for k in (1.0, 0.82, 0.6, 0.35, 0.08)], STEEL, 2, 0.05); curve([(x, -0.02 + bulge(x, z), z) for x, z in out], 0.062, GOLD, closed=True)
    curve([(0, bulge(0, z) - 0.035, z) for z in (0.94, 0.5, 0, -0.5, -0.98)], 0.045, GOLD); curve([(x, bulge(x, 0.28) - 0.035, 0.28) for x in (-0.70, -0.35, 0, 0.35, 0.70)], 0.045, GOLD); ball((0, bulge(0, 0.28) - 0.06, 0.28), 0.17, RED, (1, 0.7, 1)); [ball((x, bulge(x, z) - 0.03, z), 0.055, GOLD) for x, z in ((-0.42, 0.62), (0.42, 0.62), (-0.36, -0.18), (0.36, -0.18))]
def buckler():
    rows = [[(r * math.cos(a), -y, r * math.sin(a)) for a in [2 * math.pi * i / 40 for i in range(40)]] for r, y in ((0.92, 0), (0.80, 0.10), (0.55, 0.20), (0.34, 0.24))]; loft(rows, WOOD, 2, 0.05); curve(circle((0, -0.01, 0), 0.92, (1, 0, 0), (0, 0, 1), 48), 0.070, STEEL, closed=True); curve(circle((0, -0.20, 0), 0.58, (1, 0, 0), (0, 0, 1), 40), 0.034, GOLD, closed=True); ball((0, -0.20, 0), 0.34, STEEL, (1, 0.72, 1)); shard((0, -0.42, 0), (0, -1, 0.15), 0.26, 0.10, GOLD); [ball((0.76 * math.cos(a), -0.13, 0.76 * math.sin(a)), 0.058, GOLD) for a in [k * math.pi / 4 for k in range(8)]]
def focus():
    c = Vector((0, 0, 0.16)); ball(c, 0.44, BLUE); [curve(circle(c, 0.62, Vector((math.cos(t), math.sin(t) * 0.3, math.sin(t) * 0.95)), Vector((-math.sin(t) * 0.35, 0.9, 0.35)), 48), 0.040, GOLD, closed=True) for t in (0.35, 2.6)]; [ball(c + Vector(p), 0.085, RED) for p in ((0.62, -0.1, 0.10), (-0.55, -0.12, 0.30))]
    curve([(0, 0, -0.36), (0, 0, -0.62), (0, 0, -0.90)], 0.10, GOLD, lambda t: 0.7 + 0.9 * t); ball((0, 0, -0.96), 0.34, STEEL, (1, 1, 0.26)); [curve([Vector((0, 0, -0.46)), Vector((0.30 * math.cos(a), 0.30 * math.sin(a), -0.36)), c + Vector((0.42 * math.cos(a), 0.42 * math.sin(a), -0.16))], 0.036, GOLD) for a in (0.4, 2.5, 4.6)]
def quiver():
    d, q = flat((0.42, 0, 1.0)); at = lambda a, r, z: d * z + q @ Vector((r * math.cos(a), r * math.sin(a), 0)); loft([[tuple(at(2 * math.pi * i / 24, r, z)) for i in range(24)] for z, r in ((-1.05, 0.17), (-0.98, 0.215), (-0.3, 0.25), (0.42, 0.29), (0.50, 0.285))], LEATHER, 2, 0.03, True, False); [curve([at(2 * math.pi * i / 24, r, z) for i in range(24)], 0.036, GOLD, closed=True) for z, r in ((-0.96, 0.225), (-0.20, 0.265), (0.46, 0.300))]
    for k, (x, y) in enumerate(((-0.14, 0.02), (0.02, -0.10), (0.15, 0.04), (0.0, 0.14), (-0.10, -0.12), (0.12, -0.12))):
        z = 1.02 + 0.05 * (k % 3); o = q @ Vector((x, y, 0)); lean = q @ Vector((x * 0.6, 0, 0)); curve([d * 0.2 + o, d * z + o + lean], 0.017, WOOD)
        for a in (0, 2.1, 4.2): e = q @ Vector((math.cos(a + k), math.sin(a + k), 0)); vs = [d * (z - 0.30) + o + lean, d * (z - 0.24) + o + lean + e * 0.085, d * (z - 0.02) + o + lean + e * 0.085, d * (z - 0.04) + o + lean]; me = bpy.data.meshes.new("Bulu"); me.from_pydata([tuple(v) for v in vs], [], [(0, 1, 2, 3)]); me.materials.append(RED if k % 2 else LINEN); keep(link(bpy.data.objects.new("Bulu", me)))
THINGS = {"staff": (staff, 0, 0), "bow": (bow, 0, 0), "crossbow": (crossbow, 0, 0.12), "wand": (wand, 0, 0), "sceptre": (sceptre, 0, 0), "mace": (mace, 0, 0), "maul": (maul, 0.35, 0.1), "spear": (spear, 0, 0), "flail": (flail, 0, 0), "sword": (sword, 0.3, 0), "axe": (axe, 0.25, 0), "dagger": (dagger, 0.3, 0), "talisman": (talisman, 0, 0), "shield": (shield, -0.35, 0.05), "buckler": (buckler, -0.40, 0.10), "focus": (focus, 0, 0.1), "quiver": (quiver, 0, 0), "gem": (gem, 0.3, 0.30), "quarterstaff": (quarterstaff, 0, 0), "helmet": (helmet, -0.45, 0.10), "body-armour": (body, -0.38, 0.12), "gloves": (gloves, -0.25, 0), "boots": (boots, 0, 0.16), "amulet": (amulet, 0, 0), "ring-gem": (ringof(BLUE, STEEL), -0.45, 0), "ring": (ringof(None, STEEL), -0.45, 0), "belt": (belt, -0.30, 0.30)}
def area(where, size, power, color): li = bpy.data.lights.new("Lampu", "AREA"); li.shape = "DISK"; li.size = size; li.energy = power; li.color = color; o = link(bpy.data.objects.new("Lampu", li)); o.location = where; o.rotation_euler = (-Vector(where)).to_track_quat("-Z", "Y").to_euler()
area((-2.6, -3.0, 3.6), 1.6, 330, (1, 0.93, 0.83)); area((3.2, 1.6, 2.2), 1.2, 260, (0.55, 0.78, 1)); area((-2.8, 2.0, -0.4), 1.0, 120, (0.55, 0.75, 1)); area((1.8, -3.6, -1.8), 2.2, 60, (0.8, 0.86, 1)); w = bpy.data.worlds.new("Dunia"); sc.world = w; w.use_nodes = True; nt = w.node_tree; tc = nt.nodes.new("ShaderNodeTexCoord"); se = nt.nodes.new("ShaderNodeSeparateXYZ"); rp = nt.nodes.new("ShaderNodeValToRGB"); nt.links.new(tc.outputs["Generated"], se.inputs[0]); nt.links.new(se.outputs["Z"], rp.inputs["Fac"]); rp.color_ramp.elements[0].position = 0.35; rp.color_ramp.elements[0].color = (0.02, 0.025, 0.04, 1); rp.color_ramp.elements[1].position = 0.9; rp.color_ramp.elements[1].color = (0.55, 0.60, 0.70, 1); nt.links.new(rp.outputs["Color"], nt.nodes["Background"].inputs["Color"])
cam = link(bpy.data.objects.new("Kamera", bpy.data.cameras.new("Kamera"))); sc.camera = cam; cam.data.lens = 90; cam.location = (0, -7.6, 0.0); cam.rotation_euler = (math.pi / 2, 0, 0); sc.render.engine = "CYCLES"; pr = bpy.context.preferences.addons["cycles"].preferences; pr.compute_device_type = "OPTIX"; pr.get_devices(); [setattr(x, "use", x.type == "OPTIX") for x in pr.devices]; sc.cycles.device = "GPU"; sc.cycles.samples = SPP; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 6; sc.render.film_transparent = True; sc.render.resolution_x = sc.render.resolution_y = SIZE; sc.render.image_settings.file_format = "PNG"; sc.render.image_settings.color_mode = "RGBA"; sc.view_settings.view_transform = "AgX"; sc.view_settings.look = "AgX - Medium High Contrast"; sc.view_settings.exposure = 0.75
for name, (make, yaw, pitch) in THINGS.items():
    if ONLY and name not in ONLY: continue
    GROUP.clear(); make(); root = link(bpy.data.objects.new("Benda", None)); [setattr(o, "parent", root) for o in GROUP]; root.rotation_euler = (pitch, 0, yaw); bpy.context.view_layer.update(); sc.render.filepath = f"{OUT}/{name}.png"; bpy.ops.render.render(write_still=True)
    for o in GROUP + [root]: bpy.data.objects.remove(o)
print("render", round(time.time() - T0), "s", flush=True)
