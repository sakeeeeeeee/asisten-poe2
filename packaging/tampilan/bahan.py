# What the screens are made of, from the same slate and gold as the tree: a label, a button, and the logo.
# blender -b -P bahan.py -- label|tombol|logo [width] [samples]
import os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dasar import *
kind = ARGS[0]
def smooth(lo, hi, x): t = np.clip((x - lo) / (hi - lo), 0, 1); return t * t * (3 - 2 * t)
PW, PH = {"label": (3.3, 1.02), "tombol": (2.4, 1.02), "logo": (2.0, 2.0)}[kind]; NX = 1500 if kind != "logo" else 1100; NY = round(NX * PH / PW); xs, ys = np.linspace(-PW / 2, PW / 2, NX), np.linspace(-PH / 2, PH / 2, NY); X, Y = np.meshgrid(xs, ys); px = PW / NX
def grain(cells, seed):
    k = int(cells * PH / PW) + 3; g = np.random.default_rng(seed).random((k, cells + 3)); gx, gy = (X / PW + .5) * cells, (Y / PH + .5) * (k - 3); i, j = gx.astype(int), gy.astype(int); fx, fy = smooth(0, 1, gx - i), smooth(0, 1, gy - j); return (g[j, i] * (1 - fx) + g[j, i + 1] * fx) * (1 - fy) + (g[j + 1, i] * (1 - fx) + g[j + 1, i + 1] * fx) * fy - .5
def blur(q, n):
    for _ in range(n): q = (q + np.roll(q, 1, 0) + np.roll(q, -1, 0) + np.roll(q, 1, 1) + np.roll(q, -1, 1)) / 5
    return q
gold, glow, core = np.zeros_like(X), np.zeros_like(X), np.zeros_like(X); rough = .014 * grain(12, 1) + .008 * grain(40, 2) + .0035 * grain(150, 3) + .0012 * grain(500, 4)
if kind == "logo":
    r, a = np.hypot(X, Y), np.arctan2(Y, X); E = .985 - r; H = .06 * smooth(0, .05, E); lines = lambda q, w: 1 - smooth(w, w + .008, np.abs(r - q))
    v = (r - .865) / .062; u = a * 18; braid = np.zeros_like(r)
    for ph in (0, 2 * math.pi / 3, 4 * math.pi / 3): c = .56 * np.sin(u + ph); d = np.abs(v - c) / np.sqrt(1 + (.56 * np.cos(u + ph) * 18 / .865 * .062) ** 2); braid = np.maximum(braid, np.sqrt(np.clip(1 - (d / .3) ** 2, 0, 1)) * (.6 + .4 * (.5 + .5 * np.cos(2 * (u + ph)))))
    braid *= np.abs(v) < 1.02; rim = np.maximum(lines(.955, .022), lines(.775, .013)); H += .030 * rim + .045 * braid - .03 * (np.abs(v) < 1.05); H -= .05 * smooth(.755, .735, r); gold = np.maximum.reduce([rim, (braid > .22) * 1.0])
    im = bpy.data.images.load(os.path.join(HERE, "huruf-a.png")); m = np.array(im.pixels[:], dtype=np.float32).reshape(im.size[1], im.size[0], 4)[:, :, 0]; S = .00192; ix, iy = (X / S + im.size[0] / 2).astype(int), ((Y + .02) / S + im.size[1] / 2).astype(int); ok = (ix >= 0) & (iy >= 0) & (ix < im.size[0]) & (iy < im.size[1]); A_ = np.zeros_like(r); A_[ok] = m[iy[ok], ix[ok]]; A_ = blur(A_, 2); let = smooth(.3, .7, A_); H -= .07 * let; edge_ = smooth(.02, .3, blur(let.copy(), 40)) * (1 - let); wall = (blur(let.copy(), 26) > .12) * (1 - let); gold = np.maximum(gold, wall * 1.0); H += .018 * wall; glow = let; core = np.clip((blur(let.copy(), 900) - .52) / .42, 0, 1) ** 1.6 * let; H += rough * (1 - let)
else:
    CUT = .11; ax, ay = PW / 2 - np.abs(X), PH / 2 - np.abs(Y); E = np.maximum(np.minimum(ax, ay - CUT), np.minimum(ax - CUT, ay)); H = .045 * smooth(0, .03, E)
    if kind == "label":
        rim = smooth(.004, .02, E) * (1 - smooth(.050, .062, E)); thin = 1 - smooth(.006, .012, np.abs(E - .115)); H += .020 * rim - .040 * smooth(.055, .075, E) + .010 * thin; gold = np.maximum(rim, thin)
        cx, cy = PW / 2 - .235, PH / 2 - .235; nd = np.hypot(np.abs(X) - cx, np.abs(Y) - cy); ring = 1 - smooth(.012, .018, np.abs(nd - .042)); H += .024 * ring - .02 * smooth(.036, .02, nd); gold = np.maximum(gold * (nd > .062), ring); H += rough * 1.0
    else:
        groove = 1 - smooth(.008, .016, np.abs(E - .085)); H += -.018 * groove + .012 * smooth(.1, .4, E) + rough * .16; gold = 1 - groove * .92
        for _ in range(16): c0, s0, k0 = random.uniform(-1.2, 1.2), random.uniform(-.5, .5), random.uniform(-.3, .3); H -= .0011 * np.exp(-((Y - s0 - k0 * (X - c0)) / .003) ** 2) * (np.abs(X - c0) < random.uniform(.05, .4))
inside = E > 1e-6; idx = np.arange(NX * NY).reshape(NY, NX); okq = inside[:-1, :-1] & inside[1:, :-1] & inside[:-1, 1:] & inside[1:, 1:]; q = np.stack([idx[:-1, :-1], idx[:-1, 1:], idx[1:, 1:], idx[1:, :-1]], -1)[okq]; used = np.unique(q); re = -np.ones(NX * NY, int); re[used] = np.arange(len(used)); q = re[q]
me = bpy.data.meshes.new("m"); me.vertices.add(len(used)); me.vertices.foreach_set("co", np.stack([X, Y, H], -1).reshape(-1, 3)[used].astype(np.float32).ravel()); me.loops.add(q.size); me.loops.foreach_set("vertex_index", q.ravel().astype(np.int32)); me.polygons.add(len(q)); me.polygons.foreach_set("loop_start", np.arange(0, q.size, 4, dtype=np.int32)); me.polygons.foreach_set("use_smooth", np.ones(len(q), bool)); me.update(); me.validate()
for nm, ar in (("gold", gold * (1 - (.5 if kind != 'tombol' else .12) * smooth(.16, .4, grain(26, 9)))), ("glow", glow), ("core", core)): t_ = me.attributes.new(nm, "FLOAT", "POINT"); t_.data.foreach_set("value", np.clip(ar, 0, 1).reshape(-1)[used].astype(np.float32))
mt = bpy.data.materials.new("m"); mt.use_nodes = True; n, l = mt.node_tree.nodes, mt.node_tree.links; bs = n["Principled BSDF"]; tc = n.new("ShaderNodeTexCoord"); nz = n.new("ShaderNodeTexNoise"); nz.inputs["Scale"].default_value = 4.5; nz.inputs["Detail"].default_value = 9; nz.inputs["Roughness"].default_value = .68; l.new(tc.outputs["Object"], nz.inputs["Vector"])
def attr(k): t_ = n.new("ShaderNodeAttribute"); t_.attribute_name = k; return t_.outputs["Fac"]
def ramp(*stops):
    c = n.new("ShaderNodeValToRGB"); e = c.color_ramp.elements; e[0].position, e[0].color = stops[0]; e[1].position, e[1].color = stops[-1]
    for pos, col in stops[1:-1]: z = e.new(pos); z.color = col
    l.new(nz.outputs[0], c.inputs[0]); return c.outputs[0]
def mixc(fa, x, y): m_ = n.new("ShaderNodeMix"); m_.data_type = "RGBA"; l.new(fa, m_.inputs[0]); l.new(x, m_.inputs[6]); l.new(y, m_.inputs[7]); return m_.outputs[2]
slate = ramp((.3, (.0035, .0042, .0062, 1)), (.52, (.0085, .0100, .0140, 1)), (.72, (.019, .021, .026, 1))); brass = ramp((.32, (.20, .095, .028, 1)), (.55, (.62, .37, .115, 1)), (.75, (.88, .62, .26, 1))); g_ = attr("gold")
l.new(mixc(g_, slate, brass), bs.inputs["Base Color"]); l.new(g_, bs.inputs["Metallic"]); mr = n.new("ShaderNodeMapRange"); mr.inputs[3].default_value, mr.inputs[4].default_value = .62, .30; l.new(g_, mr.inputs[0]); l.new(mr.outputs[0], bs.inputs["Roughness"])
heat = ramp((.32, (1, .115, .003, 1)), (.5, (1, .20, .010, 1)), (.68, (1, .33, .03, 1))); hot = n.new("ShaderNodeRGB"); hot.outputs[0].default_value = (1, .52, .10, 1); l.new(mixc(attr("core"), heat, hot.outputs[0]), bs.inputs["Emission Color"]); lp = n.new("ShaderNodeLightPath"); st = n.new("ShaderNodeMapRange"); st.inputs[3].default_value, st.inputs[4].default_value = 24, 1.12; l.new(lp.outputs["Is Camera Ray"], st.inputs[0]); mu = n.new("ShaderNodeMath"); mu.operation = "MULTIPLY"; l.new(attr("glow"), mu.inputs[0]); l.new(st.outputs[0], mu.inputs[1]); l.new(mu.outputs[0], bs.inputs["Emission Strength"])
add("m", me, mt); world = bpy.data.worlds.new("w"); scene.world = world; world.use_nodes = True; wn, wl = world.node_tree.nodes, world.node_tree.links; env = wn.new("ShaderNodeTexEnvironment"); env.image = bpy.data.images.load(os.path.join(BAHAN, "ruang.hdr")); wl.new(env.outputs[0], wn["Background"].inputs[0]); wn["Background"].inputs[1].default_value = .3 if kind != "logo" else .22
lamp("AREA", "k", (-2.4, 3.2, 3.6), (0, 0, 0), 240, (1, .86, .66), size=1.3); lamp("AREA", "r", (3.6, .6, 1.6), (0, 0, 0), 90, (.5, .66, 1), size=1.3); lamp("AREA", "b", (.4, -3.4, 2.2), (0, 0, 0), 36, (1, .85, .65), size=2)
cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); scene.collection.objects.link(cam); scene.camera = cam; cam.location = (0, 0, 8); cam.data.type = "ORTHO"; PADW = .03; cam.data.ortho_scale = PW + PADW
set_up_renderer()
scene.render.resolution_y = round(scene.render.resolution_x * (PH + PADW) / (PW + PADW)); scene.render.film_transparent = True; scene.view_settings.view_transform = "Filmic"; scene.view_settings.look = "High Contrast"; scene.view_settings.exposure = 1.05 if kind == 'tombol' else .25; scene.render.image_settings.file_format = "PNG"; scene.render.image_settings.color_mode = "RGBA"
scene.render.filepath = os.path.join(RENDER, f"{kind}.png"); bpy.ops.render.render(write_still=True); print("SELESAI", kind)
