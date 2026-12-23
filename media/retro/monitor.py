"""The handbook's monitor: the home page PC's screen, seen from the front, wide enough for a lesson demo.
blender -b media/retro/workstation.blend -P media/retro/monitor.py [-- draft]
Prints where the glass is, in percent of the picture. Keep it in sync with DemoMonitor.astro.
"""
import math
import sys
from pathlib import Path

import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector

DRAFT = 'draft' in sys.argv
ROOT = Path(__file__).resolve().parents[2]
scene = bpy.context.scene
prefs = bpy.context.preferences.addons['cycles'].preferences
prefs.compute_device_type = 'OPTIX'
prefs.get_devices()
for device in prefs.devices:
    device.use = device.type == 'OPTIX'
scene.cycles.device = 'GPU' if any(d.use for d in prefs.devices) else 'CPU'
scene.cycles.samples = 24 if DRAFT else 128
scene.render.resolution_x, scene.render.resolution_y = (800, 660) if DRAFT else (1600, 1320)

for o in list(scene.objects):
    bpy.data.objects.remove(o, do_unlink=True)
shell, black, trim, red, steel, ink, lamp, glass = [bpy.data.materials[name] for name in [
    'Biscuit ABS', 'Inset graphite', 'Burnished rim', 'Cherry enamel', 'Steel', 'Key legends', 'Power lamp', 'Phosphor']]


def finish(o, material, bevel=0):
    o.data.materials.append(material)
    if bevel:
        soft = o.modifiers.new('Soft tooling', 'BEVEL')
        soft.width, soft.segments, soft.harden_normals = bevel, 5, True
        o.modifiers.new('Normals', 'WEIGHTED_NORMAL')
    return o


def box(loc, dims, material, bevel=.03):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.object
    o.dimensions = dims
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish(o, material, bevel)


def cylinder(loc, radius, depth, material, bevel=.03):
    bpy.ops.mesh.primitive_cylinder_add(vertices=96, radius=radius, depth=depth, location=loc, rotation=(math.pi / 2, 0, 0))
    return finish(bpy.context.object, material, bevel)


def mesh(verts, faces, material, smooth=False):
    data = bpy.data.meshes.new('Part')
    data.from_pydata(verts, [], faces)
    data.update()
    for p in data.polygons:
        p.use_smooth = smooth
    o = bpy.data.objects.new('Part', data)
    scene.collection.objects.link(o)
    return finish(o, material)


def loop(w, top, bottom, r, y):
    """A rounded rectangle at depth y. Each one has the same number of points, so two can be joined."""
    points = []
    for sx, edge, sz, base in [(1, top, 1, 0), (-1, top, 1, 90), (-1, bottom, -1, 180), (1, bottom, -1, 270)]:
        for j in range(17):
            a = math.radians(base + j * 90 / 16)
            points.append((sx * (w - r) + r * math.cos(a), y, sz * (edge - r) + r * math.sin(a)))
    return points


def join(a, b, material, smooth=True):
    n = len(a)
    return mesh(a + b, [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], material, smooth)


GLASS_W, GLASS_H = 2.56, 1.6
profile = [
    (3.02, 2.02, 2.52, .3, 1.6, shell), (3.02, 2.02, 2.52, .3, -.42, shell), (2.99, 1.99, 2.49, .28, -.5, shell),
    (2.93, 1.93, 2.43, .24, -.54, shell), (2.8, 1.82, 1.82, .22, -.54, shell), (2.77, 1.79, 1.79, .21, -.5, trim),
    (2.74, 1.76, 1.76, .2, -.49, black), (GLASS_W + .03, GLASS_H + .03, GLASS_H + .03, .3, -.2, black),
    (GLASS_W, GLASS_H, GLASS_H, .28, -.18, black),
]
rings = [loop(*row[:5]) for row in profile]
for index in range(1, len(rings)):
    join(rings[index - 1], rings[index], profile[index][5], smooth=index not in (4,))
steps = 14
curve = [loop(GLASS_W * i / steps, GLASS_H * i / steps, GLASS_H * i / steps, .28 * i / steps, -.18 - .1 * (1 - (i / steps) ** 2)) for i in range(steps, 0, -1)]
n = len(curve[0])
mesh(sum(curve, []), [(k + i, k + (i + 1) % n, k + n + (i + 1) % n, k + n + i) for k in range(0, (steps - 1) * n, n) for i in range(n)]
     + [tuple(range((steps - 1) * n, steps * n))], glass, True)

# The strip under the screen
z = -2.13
for i in range(16):
    box((-2.62 + i * .085, -.545, z), (.036, .02, .26), black, .008)
bpy.ops.object.text_add(location=(0, -.55, z), rotation=(math.pi / 2, 0, 0))
text = bpy.context.object.data
text.body, text.size, text.align_x, text.align_y, text.space_character = 'SUPERPOWERS', .15, 'CENTER', 'CENTER', 1.35
text.extrude = .004
text.materials.append(trim)
for x in (1.52, 1.94):
    cylinder((x, -.54, z), .155, .03, black, .008)
    cylinder((x, -.6, z), .125, .12, steel if x < 1.7 else red, .025)
box((2.58, -.55, z), (.4, .05, .24), black, .03)
box((2.58, -.58, z), (.29, .05, .15), lamp, .025)

# The foot
box((0, .5, -2.66), (3.4, 1.7, .32), black, .05)
box((0, .4, -2.86), (4.3, 2.3, .16), shell, .06)


def light(loc, watts, color, size, at=(0, 0, 0)):
    bpy.ops.object.light_add(type='AREA', location=loc)
    o = bpy.context.object
    o.data.energy, o.data.color, o.data.shape, o.data.size = watts, color, 'DISK', size
    o.rotation_euler = (Vector(at) - o.location).to_track_quat('-Z', 'Y').to_euler()


light((-5, -6, 6), 720, (1, .8, .63), 4)
light((5, -6, 2), 150, (.95, .7, .58), 3)
light((0, -2, 7), 700, (1, .85, .7), 4)
light((3, 4, 5), 200, (.81, .89, 1), 3)
bpy.ops.object.camera_add(location=(0, -26, 0), rotation=(math.pi / 2, 0, 0))
camera = scene.camera = bpy.context.object
camera.data.lens = 146
camera.location.z = -.44
bpy.context.view_layer.update()
spots = [world_to_camera_view(scene, camera, Vector(p)) for p in [(-GLASS_W, -.18, GLASS_H), (GLASS_W, -.18, -GLASS_H)]]
print('GLASS', [(round(p.x * 100, 2), round((1 - p.y) * 100, 2)) for p in spots])
scene.render.filepath = str(Path(__file__).with_name('draft.png') if DRAFT else ROOT / 'web/src/assets/monitor.png')
bpy.ops.render.render(write_still=True)
