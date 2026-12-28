# What both scenes share: textures, lamps, the stone floor, and the settings of the renderer.
# The numbers after "--" are the width in pixels and how often each pixel is calculated.
import bpy, bmesh, math, random, sys, os, time
from mathutils import Vector, noise
ARGS = sys.argv[sys.argv.index("--") + 1:]
NUMBERS = [int(arg) for arg in ARGS if arg.isdigit()]
W = NUMBERS[0] if NUMBERS else 1920
SAMPLES = NUMBERS[1] if len(NUMBERS) > 1 else 200
HERE = os.path.dirname(os.path.abspath(__file__)); BAHAN = os.path.join(HERE, "bahan"); RENDER = os.path.join(HERE, "render")
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

def image(path, color):
    img = bpy.data.images.load(os.path.join(BAHAN, path), check_existing=True)
    img.colorspace_settings.name = "sRGB" if color else "Non-Color"
    return img

def pbr(name, folder, scale, rot=0.0, loc=(0, 0, 0), metal=None, tint=None, coord="UV", rough=(0, 1), normal=1.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links; bsdf = n["Principled BSDF"]
    uv = n.new("ShaderNodeTexCoord"); mp = n.new("ShaderNodeMapping"); l.new(uv.outputs[coord], mp.inputs["Vector"])
    mp.inputs["Scale"].default_value = (*scale, 1); mp.inputs["Rotation"].default_value = (0, 0, rot); mp.inputs["Location"].default_value = loc
    def tex(f, color):
        t = n.new("ShaderNodeTexImage"); t.image = image(f"{folder}/{f}", color); l.new(mp.outputs["Vector"], t.inputs["Vector"]); return t
    base = tex("Diffuse.jpg", True); last = base.outputs["Color"]
    if tint:
        mix = n.new("ShaderNodeMix"); mix.data_type = "RGBA"; mix.blend_type = "MULTIPLY"; mix.inputs[0].default_value = 1
        l.new(last, mix.inputs[6]); mix.inputs[7].default_value = (*tint, 1); last = mix.outputs[2]
    l.new(last, bsdf.inputs["Base Color"])
    r = tex("Rough.jpg", False); mr = n.new("ShaderNodeMapRange"); mr.inputs[3].default_value, mr.inputs[4].default_value = rough
    l.new(r.outputs["Color"], mr.inputs[0]); l.new(mr.outputs[0], bsdf.inputs["Roughness"])
    if metal is not None: bsdf.inputs["Metallic"].default_value = metal
    nt = tex("nor_gl.png", False); nm = n.new("ShaderNodeNormalMap"); nm.inputs["Strength"].default_value = normal; l.new(nt.outputs["Color"], nm.inputs["Color"])
    l.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
    return m, bsdf

def add(name, mesh, mat=None):
    o = bpy.data.objects.new(name, mesh); scene.collection.objects.link(o)
    if mat: mesh.materials.append(mat)
    return o

def lamp(kind, name, loc, target, energy, color, **kw):
    li = bpy.data.lights.new(name, kind); li.energy = energy; li.color = color
    for k, v in kw.items(): setattr(li, k, v)
    o = bpy.data.objects.new(name, li); scene.collection.objects.link(o); o.location = loc; o.visible_volume_scatter = kind == "SPOT"
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler(); return o

def floor():
    N, size = 420, 26; bm = bmesh.new(); bmesh.ops.create_grid(bm, x_segments=N, y_segments=N, size=size / 2)
    img = image("monastery_stone_floor/Displacement.jpg", False); w, h = img.size; px = img.pixels[:]; T = 1 / 5.2
    me = bpy.data.meshes.new("floor"); uvl = bm.loops.layers.uv.new("UVMap")
    for v in bm.verts:
        u, t = (v.co.x * T + .31) % 1, (v.co.y * T + .52) % 1
        v.co.z = (px[(int(t * (h - 1)) * w + int(u * (w - 1))) * 4] - .62) * .2
    for f in bm.faces:
        f.smooth = True
        for lp in f.loops: lp[uvl].uv = (lp.vert.co.x * T + .31, lp.vert.co.y * T + .52)
    bm.to_mesh(me); bm.free(); return me
def lay_floor():
    stone, _ = pbr("stone", "monastery_stone_floor", (1, 1), metal=0, tint=(.62, .6, .6), rough=(.34, .92), normal=1.1)
    return stone, add("floor", floor(), stone)

def set_up_renderer():
    scene.render.engine = "CYCLES"; prefs = bpy.context.preferences.addons["cycles"].preferences
    for kind in ("OPTIX", "CUDA"):
        try:
            prefs.compute_device_type = kind; prefs.get_devices(); on = [d for d in prefs.devices if d.type == kind]
            if on:
                for d in prefs.devices: d.use = d.type == kind
                scene.cycles.device = "GPU"; print("GPU", kind, [d.name for d in on]); break
        except Exception as e: print(kind, e)
    scene.cycles.samples = SAMPLES; scene.cycles.use_denoising = True; scene.cycles.volume_bounces = 0; scene.cycles.max_bounces = 6; scene.cycles.use_adaptive_sampling = True
    scene.render.resolution_x, scene.render.resolution_y = W, round(W * .625); scene.render.resolution_percentage = 100
    scene.view_settings.view_transform = "AgX"
    try: scene.view_settings.look = "AgX - Medium High Contrast"
    except Exception as e: print(e)
    scene.view_settings.exposure = .15
    scene.render.image_settings.file_format = "PNG"
