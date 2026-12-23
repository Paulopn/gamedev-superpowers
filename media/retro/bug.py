"""The "fix a bug" poster: a pixel bug under a magnifying glass, with the materials and lights of the other objects.
blender -b media/retro/workstation.blend -P media/retro/bug.py
"""
from math import cos, pi, radians, sin
from pathlib import Path

import bpy
from mathutils import Vector

scene = bpy.context.scene
prefs = bpy.context.preferences.addons['cycles'].preferences
prefs.compute_device_type = 'OPTIX'
prefs.get_devices()
for device in prefs.devices:
    device.use = device.type == 'OPTIX'
scene.cycles.device = 'GPU' if any(d.use for d in prefs.devices) else 'CPU'
scene.cycles.samples = 64
scene.render.resolution_x, scene.render.resolution_y = 800, 600
for o in list(scene.objects):
    if o.type not in ('LIGHT', 'CAMERA'):
        bpy.data.objects.remove(o, do_unlink=True)
shell, black, red, gold, cream = [bpy.data.materials[name] for name in [
    'Biscuit ABS', 'Inset graphite', 'Cherry enamel', 'Burnished rim', 'Key legends']]

pivot = bpy.data.objects.new('Pivot', None)
scene.collection.objects.link(pivot)
pivot.location, pivot.rotation_euler = (0, 0, 2.2), (radians(-12), 0, radians(-10))


def finish(material, bevel):
    o = bpy.context.object
    o.parent = pivot
    o.data.materials.append(material)
    if bevel:
        soft = o.modifiers.new('Soft', 'BEVEL')
        soft.width, soft.segments, soft.harden_normals = bevel, 4, True
    return o


def box(x, y, z, w, d, h, material, bevel=.03):
    bpy.ops.mesh.primitive_cube_add(location=(x, y, z), size=1)
    bpy.context.object.dimensions = (w, d, h)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish(material, bevel)


# The tile and the bug on it
box(-.35, 0, .1, 4.3, .6, 3.3, shell, .3)
box(-.35, -.27, .1, 3.86, .2, 2.86, black, .16)
BUG = ['..#...#..', '...#.#...', '#..###..#', '.#o###o#.', '..#####..', '###.#.###', '..##.##..', '.#.###.#.', '#...#...#']
size = .27
for row, line in enumerate(BUG):
    for column, cell in enumerate(line):
        if cell != '.':
            box(-.62 + (column - 4) * size, -.48, .1 + (4 - row) * size, size * .94, .26, size * .94, cream if cell == 'o' else red, .025)

# The magnifying glass over it
center, radius, tilt = Vector((.85, -1.35, -.45)), 1.08, radians(-38)
bpy.ops.mesh.primitive_torus_add(location=center, rotation=(pi / 2, 0, 0), major_radius=radius, minor_radius=.13, major_segments=96, minor_segments=24)
finish(shell, 0)
bpy.ops.object.shade_smooth()
bpy.ops.mesh.primitive_torus_add(location=center, rotation=(pi / 2, 0, 0), major_radius=radius - .11, minor_radius=.05, major_segments=96, minor_segments=16)
finish(gold, 0)
bpy.ops.object.shade_smooth()
for start, length, thick, material in [(radius + .1, .34, .13, gold), (radius + .4, 1.5, .2, black), (radius + 1.86, .16, .21, red)]:
    along = Vector((cos(tilt), 0, sin(tilt)))
    bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=thick, depth=length, location=center + along * (start + length / 2))
    bpy.context.object.rotation_euler = along.to_track_quat('Z', 'Y').to_euler()
    finish(material, .05)
lens = bpy.data.materials.new('Lens')
lens.use_nodes = True
shader = lens.node_tree.nodes.get('Principled BSDF')
shader.inputs['Base Color'].default_value = (.86, .95, 1, 1)
shader.inputs['Roughness'].default_value = .03
shader.inputs['Transmission Weight'].default_value = 1
shader.inputs['IOR'].default_value = 1.14
shader.inputs['Specular IOR Level'].default_value = .08
bpy.ops.mesh.primitive_uv_sphere_add(segments=96, ring_count=48, radius=1, location=center)
bpy.context.object.scale = (radius - .08, .2, radius - .08)
finish(lens, 0)
bpy.ops.object.shade_smooth()

camera = scene.camera
camera.location = (4, -11, 5.5)
camera.rotation_euler = (Vector((.25, 0, 1.95)) - camera.location).to_track_quat('-Z', 'Y').to_euler()
camera.data.type, camera.data.ortho_scale = 'ORTHO', 6.9
scene.render.filepath = str(Path(__file__).resolve().parents[2] / 'web/src/assets/studio-bug.png')
bpy.ops.render.render(write_still=True)
