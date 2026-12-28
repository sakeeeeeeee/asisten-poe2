# The passive tree of the opening: an old disc of stone, inlaid with gold that lights up on its way to the name.
# blender -b -P pohon.py -- [width] [samples]   The name itself is carved by app/ui/tree.ts, so that it can be any name.
import os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dasar import *
R, N = 3.0, round(W * 1.77); px = 2 * R / N; ax = (np.arange(N) + .5) * px - R; X, Y = np.meshgrid(ax.astype(np.float32), ax.astype(np.float32)); r = np.hypot(X, Y); a = np.arctan2(Y, X)
def smooth(lo, hi, x): t = np.clip((x - lo) / (hi - lo), 0, 1); return t * t * (3 - 2 * t)
FAR = 9.0; dl, dd = np.full((N, N), FAR, np.float32), np.full((N, N), FAR, np.float32)  # distance to lines that are lit, and that are not
nl, nd = np.full((N, N), FAR, np.float32), np.full((N, N), FAR, np.float32)  # signed distance to the rim of the nodes
H = np.zeros((N, N), np.float32); PAD = .16
def window(x0, y0, x1, y1): f = lambda v: int(np.clip((v + R) / px, 0, N)); return slice(f(min(y0, y1) - PAD), f(max(y0, y1) + PAD)), slice(f(min(x0, x1) - PAD), f(max(x0, x1) + PAD))
def seg(p, q, lit):
    w = window(*p, *q); x, y = X[w] - p[0], Y[w] - p[1]; vx, vy = q[0] - p[0], q[1] - p[1]; t = np.clip((x * vx + y * vy) / (vx * vx + vy * vy + 1e-9), 0, 1); d = np.hypot(x - t * vx, y - t * vy); m = dl if lit else dd; m[w] = np.minimum(m[w], d)
def arc(rad, a0, a1, lit, steps=None):
    k = steps or max(4, int(abs(a1 - a0) * rad / .07)); pts = [(rad * math.cos(t), rad * math.sin(t)) for t in np.linspace(a0, a1, k + 1)]
    for p, q in zip(pts, pts[1:]): seg(p, q, lit)
nodes = []
def node(p, size, lit): w = window(p[0] - size, p[1] - size, p[0] + size, p[1] + size); d = np.hypot(X[w] - p[0], Y[w] - p[1]) - size; m = nl if lit else nd; m[w] = np.minimum(m[w], d); nodes.append((p, size, lit))
P = lambda rad, ang: (rad * math.cos(ang), rad * math.sin(ang)); D = math.radians
# Twelve gates around the name, joined by a ring; from each a branch to a cluster near the edge.
LIT = {0, 3, 4, 5, 7, 8, 10, 11}; gate = [D(15 + 30 * k) for k in range(12)]
for k, g in enumerate(gate):
    on = k in LIT; nxt = (k + 1) % 12 in LIT
    arc(1.66, g + (.062 if k % 3 == 0 else .035), g + D(30) - (.062 if k % 3 == 2 else .035), on and nxt); node(P(1.66, g), .112 if k % 3 == 0 else .078 if k % 2 else .058, on and k % 3 != 0)
    bend = D(7) * (1 if k % 2 else -1); mid = P(1.93, g + bend); seg(P(1.66 + (.115 if k % 3 == 0 else .07), g), mid, on); node(mid, .036, on)
    c = P(2.34, g); near = P(2.34 - .215, g); seg(mid, near, on)
    for j in range(6):
        t0 = g + math.pi + j * math.pi / 3; p, q = (c[0] + .215 * math.cos(t0), c[1] + .215 * math.sin(t0)), (c[0] + .215 * math.cos(t0 + math.pi / 3), c[1] + .215 * math.sin(t0 + math.pi / 3)); done = on and (j in (0, 1, 2) or k % 3 == 0)
        seg(p, q, done); node(p, .034, on and (j < 4 or k % 3 == 0))
    node(c, .092, on and k % 3 != 1); seg(near, (c[0] - .1 * math.cos(g), c[1] - .1 * math.sin(g)), on and k % 3 != 1)
    if k % 3 == 2:  # A way in: from the gate to the frame of the name.
        t0 = next(t for t in np.arange(1.6, .3, -.005) if (np.hypot(max(abs(t * math.cos(g)) - (1.42 - .5), 0), t * math.sin(g)) if abs(t * math.cos(g)) > .92 else abs(t * math.sin(g))) - .5 < .05); seg(P(1.66 - .07, g), P(t0, g), on)
# The cartouche for the name.
CW, CH = 1.42, .50; ex = np.abs(X) - (CW - CH); cart = np.where(ex > 0, np.hypot(np.maximum(ex, 0), Y), np.abs(Y)) - CH  # a long shape with round ends
for s in (-1, 1):
    seg((s * (CW + .02), 0), (s * 1.60, 0), True); node((s * 1.60, 0), .05, True)
dk = np.full((N, N), FAR, np.float32); keep, dd_ = dd, dd; rc = random.Random(21)
def crack(ang, turn, steps):
    global dd
    save, dd = dd, dk; p, h = P(2.99, ang), ang + math.pi + turn
    for i in range(steps):
        h += rc.uniform(-.55, .55); q_ = (p[0] + .085 * math.cos(h), p[1] + .085 * math.sin(h)); seg(p, q_, False)
        if i in (4, 9): h2, p2 = h + rc.choice((-1, 1)) * .9, q_
        if i in (4, 9):
            for _ in range(4): h2 += rc.uniform(-.5, .5); q2 = (p2[0] + .06 * math.cos(h2), p2[1] + .06 * math.sin(h2)); seg(p2, q2, False); p2 = q2
        p = q_
    dd = save
crack(D(-52), .25, 15); crack(D(118), -.2, 11); crack(D(201), .1, 9)
line = np.minimum(dl, dd); rimn = np.minimum(nl, nd); g_w = .0125
gold = np.maximum(1 - smooth(g_w, g_w + .006, line), 0) * (rimn > .012)
ring = (1 - smooth(.010, .015, np.abs(rimn + .004)))  # each node has a raised rim
bowl = smooth(.012, .022, -rimn)
def band(lo, hi): return smooth(lo - .006, lo, r) * (1 - smooth(hi, hi + .006, r))
cb = np.abs(np.abs(cart) - .035); cline = 1 - smooth(.009, .014, cb)
thin = np.maximum.reduce([1 - smooth(.006, .011, np.abs(r - q)) for q in (2.63, 2.885)])
# Braid and marks along the edge.
v = (r - 2.755) / .085; u = a * 66; braid = np.zeros_like(r)
for ph in (0, 2 * math.pi / 3, 4 * math.pi / 3):
    c = .56 * np.sin(u + ph); d = np.abs(v - c) / np.sqrt(1 + (.56 * np.cos(u + ph) * 66 / 2.755 * .085) ** 2); braid = np.maximum(braid, np.sqrt(np.clip(1 - (d / .3) ** 2, 0, 1)) * (.6 + .4 * (.5 + .5 * np.cos(2 * (u + ph)))))
braid *= np.abs(v) < 1.02
# Signs of a script that nobody can read any more, made of a few strokes each.
CELLS = 150; cu = (a / (2 * math.pi) % 1) * CELLS; ci = cu.astype(int) % CELLS; lx = (cu - np.floor(cu) - .5) * (2 * math.pi * 2.935 / CELLS); ly = r - 2.935; kinds = np.array([rc.randrange(12) for _ in range(CELLS)]); kd = kinds[ci]; tick = np.zeros_like(r, bool); zone = np.abs(ly) < .045
G = [(-.026, .034), (0, .034), (.026, .034), (-.026, 0), (0, 0), (.026, 0), (-.026, -.034), (0, -.034), (.026, -.034)]
for t_ in range(12):
    sel = zone & (kd == t_); strokes = [rc.sample(range(9), 2) for _ in range(rc.randrange(2, 5))] + [[1, 7]] * (t_ % 3 == 0) + [[0, 6]] * (t_ % 3 == 1)
    for i_, j_ in strokes:
        (x0, y0), (x1, y1) = G[i_], G[j_]; vx, vy = x1 - x0, y1 - y0; q1, q3 = lx[sel] - x0, ly[sel] - y0; tt = np.clip((q1 * vx + q3 * vy) / (vx * vx + vy * vy + 1e-9), 0, 1); tick[sel] |= np.hypot(q1 - tt * vx, q3 - tt * vy) < .0062
# Rays around the name, and a string of beads inside the ring.
dg = a * 180 / math.pi; ray = (np.abs((dg / 4) % 1 - .5) * 4 * math.pi / 180 * r < .0042) & (cart > .105) & (r < 1.475); long = (np.abs((dg / 12) % 1 - .5) * 12 * math.pi / 180 * r < .008) & (cart > .085) & (r < 1.475); rays = np.maximum(ray * .45, long * .8).astype(np.float32) * (np.minimum(nl, nd) > .02) * (np.minimum(dl, dd) > .03)
bead = np.sqrt(np.clip(1 - ((r - 1.515) / .0125) ** 2 - ((((a * 1.515 / .034) % 1 - .5) * .034) / .0125) ** 2, 0, 1)) * (np.minimum(dl, dd) > .028) * (np.minimum(nl, nd) > .02)
mend = 1 - smooth(.0055, .0095, dk + .0035 * np.sin(a * 90))
def blur(q, n):
    for _ in range(n): q = (q + np.roll(q, 1, 0) + np.roll(q, -1, 0) + np.roll(q, 1, 1) + np.roll(q, -1, 1)) / 5
    return q
def grain(cells, seed):
    g = np.random.default_rng(seed).random((cells + 3, cells + 3)).astype(np.float32); gx, gy = (X / R + 1) / 2 * cells, (Y / R + 1) / 2 * cells; i, j = gx.astype(int), gy.astype(int); fx, fy = smooth(0, 1, gx - i), smooth(0, 1, gy - j); return (g[j, i] * (1 - fx) + g[j, i + 1] * fx) * (1 - fy) + (g[j + 1, i] * (1 - fx) + g[j + 1, i + 1] * fx) * fy - .5
wear = grain(9, 1) + .5 * grain(31, 2) + .25 * grain(97, 3); rough = grain(260, 4) + .6 * grain(700, 5)
H = -.020 * (1 - smooth(0, .02, line - g_w)) * (rimn > .01) + .020 * ring - .030 * bowl - .035 * smooth(-.0, -.05, cart + .06) * 0 - .034 * smooth(.0, .03, -(cart + .055)) + .016 * cline + .012 * thin - .018 * band(2.67, 2.84) + .034 * braid - .012 * tick - .007 * rays + .020 * bead + .004 * mend + .012 * wear + .0030 * rough
H -= .05 * smooth(2.975, 3.0, r); rng = np.random.default_rng(8)
for _ in range(46):  # chips
    t0, rr, s = rng.uniform(0, 6.28), rng.choice((rng.uniform(1.3, 2.9), 2.99)), rng.uniform(.012, .05); cx, cy = P(rr, t0); w = window(cx - s, cy - s, cx + s, cy + s); H[w] -= rng.uniform(.006, .022) * np.exp(-(((X[w] - cx) / s) ** 2 + ((Y[w] - cy) / (s * rng.uniform(.5, 1.4))) ** 2))
inlay = np.clip(np.maximum.reduce([gold, ring, cline, thin, tick.astype(np.float32), .85 * (braid > .25), .75 * rays, (bead > .2).astype(np.float32), mend * 1.0]), 0, 1) * (1 - .55 * smooth(.12, .34, wear))
glow_l = np.maximum((1 - smooth(g_w * .7, g_w + .003, dl)) * (rimn > .012), smooth(.014, .03, -nl)); glow = glow_l; halo = np.exp(-np.clip(dl, 0, 1) / .05) * .5 + np.exp(-np.clip(nl, 0, 1) / .06) * .6
order = np.where(r > 1.7, .55 * np.clip((2.58 - r) / .88, 0, 1), .55 + .17 * np.clip((1.7 - r) / 1.1, 0, 1)); near_ring = np.abs(r - 1.66) < .05; order = np.where(near_ring, .55 + .10 * np.abs(((a * 180 / math.pi - 15) / 30) % 1 - .5 - 0) * 0 + .10 * (1 - 2 * np.abs(((a * 180 / math.pi - 15) / 30) % 1 - .5)), order)
def nearest(seed, val, step=3):
    sd, vl = seed[::step, ::step], val[::step, ::step]; K = sd.shape[0]; yy, xx = np.mgrid[0:K, 0:K]; by, bx = np.where(sd, yy, -9999).astype(np.int32), np.where(sd, xx, -9999).astype(np.int32); j = K // 2
    while j:
        for oy in (-j, 0, j):
            for ox in (-j, 0, j):
                cy_, cx_ = np.roll(by, (oy, ox), (0, 1)), np.roll(bx, (oy, ox), (0, 1)); better = (cy_ - yy) ** 2 + (cx_ - xx) ** 2 < (by - yy) ** 2 + (bx - xx) ** 2; by, bx = np.where(better, cy_, by), np.where(better, cx_, bx)
        j //= 2
    v_ = vl[np.clip(by, 0, K - 1), np.clip(bx, 0, K - 1)]
    for _ in range(4): v_ = (v_ + np.roll(v_, 1, 0) + np.roll(v_, -1, 0) + np.roll(v_, 1, 1) + np.roll(v_, -1, 1)) / 5
    return np.repeat(np.repeat(v_, step, 0), step, 1)[:N, :N]
field = nearest(glow_l > .5, order)
def picture(label, *ch):
    p = np.ones((N, N, 4), np.float32)
    for i, c in enumerate(ch): p[:, :, i] = c
    o = bpy.data.images.new(label, N, N, float_buffer=True, is_data=True); o.pixels.foreach_set(p.ravel()); o.pack(); return o
hmin, hmax = float(H.min()), float(H.max()); maps = picture("maps", (H - hmin) / (hmax - hmin), inlay, glow); core = np.maximum(np.clip(1 - dl / (g_w * .95), 0, 1), np.clip(-nl / .05, 0, 1) * (nl < 0)); extra = picture("extra", order, core, np.zeros_like(core))
# The disc itself: true height for what the light has to go around, a bump for the finest marks.
M = 1000; g1 = np.linspace(-R, R, M); GX, GY = np.meshgrid(g1, g1); sm = blur(H, 2); s_i = np.clip(((g1 + R) / px).astype(int), 0, N - 1); Z = sm[np.ix_(s_i, s_i)]; inside = np.hypot(GX, GY) < R - .004
idx = np.arange(M * M).reshape(M, M); okq = inside[:-1, :-1] & inside[1:, :-1] & inside[:-1, 1:] & inside[1:, 1:]; q = np.stack([idx[:-1, :-1], idx[:-1, 1:], idx[1:, 1:], idx[1:, :-1]], -1)[okq]; used = np.unique(q); re = -np.ones(M * M, int); re[used] = np.arange(len(used)); q = re[q]
me = bpy.data.meshes.new("disc"); me.vertices.add(len(used)); me.vertices.foreach_set("co", np.stack([GX, GY, Z], -1).reshape(-1, 3)[used].astype(np.float32).ravel()); me.loops.add(q.size); me.loops.foreach_set("vertex_index", q.ravel().astype(np.int32)); me.polygons.add(len(q)); me.polygons.foreach_set("loop_start", np.arange(0, q.size, 4, dtype=np.int32)); me.polygons.foreach_set("use_smooth", np.ones(len(q), bool)); me.update(); me.validate()
mt = bpy.data.materials.new("slab"); mt.use_nodes = True; n, l = mt.node_tree.nodes, mt.node_tree.links; bs = n["Principled BSDF"]; tc = n.new("ShaderNodeTexCoord"); mp = n.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value = (1 / (2 * R),) * 2 + (1,); mp.inputs["Location"].default_value = (.5, .5, 0); l.new(tc.outputs["Object"], mp.inputs[0])
def tex(i): t = n.new("ShaderNodeTexImage"); t.image = i; t.extension = "EXTEND"; l.new(mp.outputs[0], t.inputs[0]); s = n.new("ShaderNodeSeparateColor"); l.new(t.outputs[0], s.inputs[0]); return s
A, B = tex(maps), tex(extra); nz = n.new("ShaderNodeTexNoise"); nz.inputs["Scale"].default_value = 3.2; nz.inputs["Detail"].default_value = 9; nz.inputs["Roughness"].default_value = .68; l.new(tc.outputs["Object"], nz.inputs["Vector"])
def ramp(sock, *stops):
    c = n.new("ShaderNodeValToRGB"); e = c.color_ramp.elements; e[0].position, e[0].color = stops[0]; e[1].position, e[1].color = stops[-1]
    for pos, col in stops[1:-1]: z = e.new(pos); z.color = col
    l.new(sock, c.inputs[0]); return c.outputs[0]
def mixc(fa, x, y): m = n.new("ShaderNodeMix"); m.data_type = "RGBA"; l.new(fa, m.inputs[0]); l.new(x, m.inputs[6]); l.new(y, m.inputs[7]); return m.outputs[2]
def mixf(fa, x, y):
    m = n.new("ShaderNodeMix"); m.data_type = "FLOAT"; l.new(fa, m.inputs[0])
    for s, val in ((m.inputs[2], x), (m.inputs[3], y)):
        if isinstance(val, bpy.types.NodeSocket): l.new(val, s)
        else: s.default_value = val
    return m.outputs[0]
slate = ramp(nz.outputs[0], (.3, (.010, .012, .016, 1)), (.52, (.030, .034, .042, 1)), (.72, (.070, .072, .078, 1))); brass = ramp(nz.outputs[0], (.32, (.16, .075, .022, 1)), (.55, (.62, .37, .115, 1)), (.75, (.86, .60, .24, 1)))
l.new(mixc(A.outputs["Green"], slate, brass), bs.inputs["Base Color"]); l.new(A.outputs["Green"], bs.inputs["Metallic"]); sr = n.new("ShaderNodeMapRange"); sr.inputs[3].default_value, sr.inputs[4].default_value = .72, .36; l.new(nz.outputs[0], sr.inputs[0]); l.new(mixf(A.outputs["Green"], sr.outputs[0], .27), bs.inputs["Roughness"])
bu = n.new("ShaderNodeBump"); bu.inputs["Strength"].default_value = .55; bu.inputs["Distance"].default_value = (hmax - hmin); l.new(A.outputs["Red"], bu.inputs["Height"]); l.new(bu.outputs[0], bs.inputs["Normal"])
nz2 = n.new("ShaderNodeTexNoise"); nz2.inputs["Scale"].default_value = 6; nz2.inputs["Detail"].default_value = 6; l.new(tc.outputs["Object"], nz2.inputs["Vector"]); heat = ramp(nz2.outputs[0], (.32, (1, .115, .003, 1)), (.5, (1, .20, .010, 1)), (.68, (1, .33, .03, 1)))
lp = n.new("ShaderNodeLightPath"); st = n.new("ShaderNodeMapRange"); st.inputs[3].default_value, st.inputs[4].default_value = 40, 1.55; l.new(lp.outputs["Is Camera Ray"], st.inputs[0]); mu = n.new("ShaderNodeMath"); mu.operation = "MULTIPLY"; l.new(A.outputs["Blue"], mu.inputs[0]); l.new(st.outputs[0], mu.inputs[1]); now = n.new("ShaderNodeValue"); now.outputs[0].default_value = 2; su = n.new("ShaderNodeMath"); su.operation = "SUBTRACT"; l.new(now.outputs[0], su.inputs[0]); l.new(B.outputs["Red"], su.inputs[1]); gate_ = n.new("ShaderNodeMapRange"); gate_.inputs[2].default_value = .07; l.new(su.outputs[0], gate_.inputs[0]); mv = n.new("ShaderNodeMath"); mv.operation = "MULTIPLY"; l.new(mu.outputs[0], mv.inputs[0]); l.new(gate_.outputs[0], mv.inputs[1]); hot = n.new("ShaderNodeRGB"); hot.outputs[0].default_value = (1, .52, .10, 1); pw_ = n.new("ShaderNodeMath"); pw_.operation = "POWER"; pw_.inputs[1].default_value = 1.7; l.new(B.outputs["Green"], pw_.inputs[0]); l.new(mixc(pw_.outputs[0], heat, hot.outputs[0]), bs.inputs["Emission Color"]); l.new(mv.outputs[0], bs.inputs["Emission Strength"])
disc = add("disc", me, mt); disc.location.z = .16
for k in (0, 3, 6, 9):  # The jewels.
    gx, gy = P(1.66, gate[k]); bpy.ops.mesh.primitive_uv_sphere_add(radius=.094, segments=10, ring_count=8, location=(gx, gy, .16 - .016)); o = bpy.context.object; o.scale = (1, 1, .72); o.rotation_euler = (0, 0, .3 * k)
    jm = bpy.data.materials.new("jewel"); jm.use_nodes = True; jb = jm.node_tree.nodes["Principled BSDF"]; col = ((.62, .006, .012), (.004, .34, .13))[(k // 3) % 2]; jb.inputs["Base Color"].default_value = (*col, 1); jb.inputs["Roughness"].default_value = .04; jb.inputs["Transmission Weight"].default_value = .82; jb.inputs["IOR"].default_value = 1.76; jb.inputs["Coat Weight"].default_value = 1; jb.inputs["Coat Roughness"].default_value = .02; jb.inputs["Emission Color"].default_value = (*col, 1); jb.inputs["Emission Strength"].default_value = .10; o.data.materials.append(jm)
bpy.ops.mesh.primitive_cylinder_add(vertices=256, radius=R - .004, depth=.4, location=(0, 0, -.135)); base = bpy.context.object; sm_ = bpy.data.materials.new("side"); sm_.use_nodes = True; sm_.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (.03, .033, .04, 1); sm_.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = .5; base.data.materials.append(sm_)
stone, ground = lay_floor()
world = bpy.data.worlds.new("w"); scene.world = world; world.use_nodes = True; wn, wl = world.node_tree.nodes, world.node_tree.links; env = wn.new("ShaderNodeTexEnvironment"); env.image = bpy.data.images.load(os.path.join(BAHAN, "ruang.hdr")); wl.new(env.outputs[0], wn["Background"].inputs[0]); wn["Background"].inputs[1].default_value = .035
lamp("AREA", "moon", (4.6, 5.4, 5.2), (0, .3, 0), 520, (.42, .60, 1), size=1.6); lamp("AREA", "moon2", (-5.6, 3.4, 3.2), (0, 0, 0), 150, (.45, .60, 1), size=1.4); lamp("AREA", "soft", (-1.6, -5.2, 4.8), (0, 0, 0), 70, (1, .86, .70), size=1.4)
# Candles: they give the size of things away.
random.seed(11); CANDLE = 1; dish = bpy.data.materials.new("dish"); dish.use_nodes = True; db_ = dish.node_tree.nodes["Principled BSDF"]; db_.inputs["Base Color"].default_value = (.20, .105, .035, 1); db_.inputs["Metallic"].default_value = 1; db_.inputs["Roughness"].default_value = .42; wax = bpy.data.materials.new("wax"); wax.use_nodes = True; wb = wax.node_tree.nodes["Principled BSDF"]; wb.inputs["Base Color"].default_value = (.78, .62, .42, 1); wb.inputs["Subsurface Weight"].default_value = .7; wb.inputs["Subsurface Radius"].default_value = (.12, .05, .02); wb.inputs["Roughness"].default_value = .42
fl = bpy.data.materials.new("flame"); fl.use_nodes = True; fb = fl.node_tree.nodes["Principled BSDF"]; fb.inputs["Base Color"].default_value = (0, 0, 0, 1); fb.inputs["Emission Color"].default_value = (1, .46, .10, 1); fb.inputs["Emission Strength"].default_value = 26; am_ = fl.copy(); am_.name = 'amber'; am_.node_tree.nodes['Principled BSDF'].inputs['Emission Color'].default_value = (1, .26, .02, 1); am_.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = 5
for x, y, hgt, rad in ((-3.25, 1.75, .62, .12), (-3.5, 1.35, .36, .14), (-2.95, 2.25, .44, .10), (3.35, 1.6, .55, .13), (3.05, 2.1, .34, .11), (3.7, 1.15, .28, .14), (-1.4, 3.5, .5, .12), (1.7, 3.4, .42, .12), (-3.62, -.9, .22, .14), (3.7, -1.0, .30, .13), (-3.95, 1.0, .20, .11), (4.05, 1.75, .66, .12), (-2.3, 3.0, .26, .13), (2.45, 2.95, .58, .10), (.2, 3.85, .30, .12)):
    bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=rad, depth=hgt, location=(x, y, hgt / 2)); c = bpy.context.object; c.data.materials.append(wax); bv = c.modifiers.new("b", "BEVEL"); bv.width = .025; bv.segments = 4
    for p in c.data.polygons: p.use_smooth = True
    for _ in range(4): t0 = random.uniform(0, 6.28); dh = random.uniform(.3, .8) * hgt; bpy.ops.mesh.primitive_uv_sphere_add(radius=.022, location=(x + rad * math.cos(t0), y + rad * math.sin(t0), hgt - dh / 2)); d_ = bpy.context.object; d_.scale = (1, 1, dh / .044); d_.data.materials.append(wax)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=.028, segments=24, ring_count=16, location=(x, y, hgt + .085)); f = bpy.context.object; f.scale = (.8, .8, 2.5); f.data.materials.append(fl)
    bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=.007, depth=.07, location=(x, y, hgt + .025)); w_ = bpy.context.object; w_.data.materials.append(sm_)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=rad * 1.4, segments=48, ring_count=16, location=(x, y, .05)); pw = bpy.context.object; pw.scale = (1, 1, .2); pw.data.materials.append(dish)
    for p in pw.data.polygons: p.use_smooth = True
    li = lamp("POINT", "c", (x, y, hgt + .14), (0, 0, 0), 9 * CANDLE, (1, .56, .22), shadow_soft_size=.03)
for i in range(80):
    t0, q0 = random.uniform(0, 6.28), random.uniform(3.12, 4.8); bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=random.uniform(.012, .05), location=(q0 * math.cos(t0), q0 * math.sin(t0), .025)); o = bpy.context.object; o.data.materials.append(stone)
    for vv in o.data.vertices: vv.co *= random.uniform(.6, 1.25)
# Air and floating embers.
bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 1, 2.4)); air = bpy.context.object; air.scale = (15, 14, 5.2); am = bpy.data.materials.new("air"); am.use_nodes = True; an, al = am.node_tree.nodes, am.node_tree.links; an.remove(an["Principled BSDF"]); vo = an.new("ShaderNodeVolumePrincipled"); vo.inputs["Density"].default_value = .022; vo.inputs["Anisotropy"].default_value = .3; al.new(vo.outputs[0], an["Material Output"].inputs["Volume"]); air.data.materials.append(am)
for i in range(60):
    k = random.choice([q_ for q_ in nodes if q_[2]]); bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=random.uniform(.004, .010), location=(k[0][0] + random.gauss(0, .25), k[0][1] + random.gauss(0, .25), random.uniform(.25, 1.7))); bpy.context.object.data.materials.append(am_)
cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); scene.collection.objects.link(cam); scene.camera = cam; cam.location = (0, -6.9, 6.0); cam.data.lens = 40.5; cam.rotation_euler = (Vector((0, -.16, .1)) - cam.location).to_track_quat("-Z", "Y").to_euler(); cam.data.dof.use_dof = True; cam.data.dof.focus_distance = (Vector((0, -.1, .16)) - cam.location).length; cam.data.dof.aperture_fstop = 1.1
set_up_renderer()
scene.view_settings.view_transform = "Filmic"; scene.view_settings.look = "High Contrast"; scene.view_settings.exposure = .2; scene.cycles.max_bounces = 8; scene.cycles.sample_clamp_indirect = 5; t = time.time()
def shot(name_): scene.render.filepath = os.path.join(RENDER, name_); bpy.ops.render.render(write_still=True); print("SELESAI", name_, round(time.time() - t, 1), "dtk", flush=True)
# Where the name goes: the corners of NAME_PLACE in app/ui/tree.ts, below left first.
from bpy_extras.object_utils import world_to_camera_view as to_picture
bpy.context.view_layer.update()
for x, y in ((-1.64, -.64), (1.64, -.64), (1.64, .64), (-1.64, .64)): at = to_picture(scene, cam, Vector((x, y, .16 - .040))); print("SUDUT", round(at.x, 5), round(1 - at.y, 5))
# Dark, lit, dark with the candles low, and the map that says when each spot lights up.
now.outputs[0].default_value = -1; shot("gelap.png"); now.outputs[0].default_value = 2; shot("terang.png")
now.outputs[0].default_value = -1; [setattr(o.data, "energy", o.data.energy * .45) for o in scene.objects if o.type == "LIGHT" and o.data.type == "POINT"]; fb.inputs["Emission Strength"].default_value = 17; scene.render.resolution_percentage = 50; shot("redup.png"); scene.render.resolution_percentage = 100
for o in scene.objects:
    if o.type in ("LIGHT",) or (o.type == "MESH" and o not in (disc, ground)): o.hide_render = True
fi = picture("field", field, field, field)
for o, img in ((disc, fi), (ground, None)):
    em_ = bpy.data.materials.new("order"); em_.use_nodes = True; en, el_ = em_.node_tree.nodes, em_.node_tree.links; en.remove(en["Principled BSDF"]); e_ = en.new("ShaderNodeEmission"); el_.new(e_.outputs[0], en["Material Output"].inputs["Surface"])
    if img: t1, m1, x1 = en.new("ShaderNodeTexCoord"), en.new("ShaderNodeMapping"), en.new("ShaderNodeTexImage"); m1.inputs["Scale"].default_value = (1 / (2 * R),) * 2 + (1,); m1.inputs["Location"].default_value = (.5, .5, 0); x1.image = img; el_.new(t1.outputs["Object"], m1.inputs[0]); el_.new(m1.outputs[0], x1.inputs[0]); el_.new(x1.outputs[0], e_.inputs[0])
    else: e_.inputs[0].default_value = (.45, .45, .45, 1)
    o.data.materials.clear(); o.data.materials.append(em_)
wn["Background"].inputs[1].default_value = 0; cam.data.dof.use_dof = False; scene.view_settings.view_transform = "Raw"; scene.view_settings.look = "None"; scene.view_settings.exposure = 0; scene.cycles.samples = 8; scene.cycles.use_denoising = False; scene.render.resolution_percentage = 50; shot("urut.png")
