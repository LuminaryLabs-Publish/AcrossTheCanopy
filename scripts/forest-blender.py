"""Build an editable Blender scene and a quick render from Forest's hero.bin.

Run with: blender --background --python forest-blender.py -- Forest/blender
hero.bin contains interleaved little-endian float32 records:
xyz, normal, uv, material, shade (10 floats per vertex), flat triangle soup.
"""
from __future__ import annotations

import math
import os
import struct
import sys
from pathlib import Path

import bpy
from mathutils import Vector


STRIDE = 10
MATERIAL_NAMES = {0: 'Bark', 1: 'Canopy leaves', 2: 'Moss', 3: 'Vines',
                  4: 'Leaf sprays', 5: 'Distant foliage', 6: 'Far trunk'}


def cli_folder() -> Path:
    if '--' not in sys.argv or len(sys.argv[sys.argv.index('--') + 1:]) != 1:
        raise SystemExit('Usage: blender --background --python forest-blender.py -- <Forest/blender folder>')
    return Path(sys.argv[sys.argv.index('--') + 1]).expanduser().resolve()


def read_records(path: Path):
    raw = path.read_bytes()
    if not raw or len(raw) % (STRIDE * 4):
        raise ValueError(f'{path} must contain complete 10-float32 vertex records')
    values = struct.unpack('<' + 'f' * (len(raw) // 4), raw)
    if not all(math.isfinite(v) for v in values):
        raise ValueError('hero.bin contains non-finite values')
    if len(values) % (STRIDE * 3):
        raise ValueError('hero.bin must contain complete unindexed triangles')
    return [values[i:i + STRIDE] for i in range(0, len(values), STRIDE)]


def create_material(name, image_path, normal_path, color, roughness=0.82, bark_uv=False):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    mat.use_nodes = True
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    bsdf = nodes.get('Principled BSDF')
    bsdf.inputs['Roughness'].default_value = roughness
    if image_path.exists():
        image = bpy.data.images.load(str(image_path), check_existing=True)
        image.filepath = '//' + image_path.name
        tex = nodes.new('ShaderNodeTexImage')
        tex.image = image
        tex.label = name + ' albedo'
        tex.location = (-520, 160)
        if bark_uv:
            uv = nodes.new('ShaderNodeTexCoord')
            uv.location = (-930, 220)
            scale = nodes.new('ShaderNodeVectorMath')
            scale.operation = 'MULTIPLY'
            scale.inputs[1].default_value = (1.0, 0.015, 1.0)
            scale.location = (-720, 220)
            links.new(uv.outputs['UV'], scale.inputs[0])
            links.new(scale.outputs['Vector'], tex.inputs['Vector'])
        # Preserve per-vertex canopy occlusion/brightness supplied in record 10.
        vc = nodes.new('ShaderNodeVertexColor')
        vc.layer_name = 'shade_color'
        vc.location = (-520, -100)
        multiply = nodes.new('ShaderNodeMixRGB')
        multiply.blend_type = 'MULTIPLY'
        multiply.inputs[0].default_value = 0.55
        multiply.location = (-210, 140)
        links.new(tex.outputs['Color'], multiply.inputs[1])
        links.new(vc.outputs['Color'], multiply.inputs[2])
        links.new(multiply.outputs['Color'], bsdf.inputs['Base Color'])
    else:
        bsdf.inputs['Base Color'].default_value = (*color, 1)
    if normal_path.exists():
        image = bpy.data.images.load(str(normal_path), check_existing=True)
        image.filepath = '//' + normal_path.name
        image.colorspace_settings.name = 'Non-Color'
        tex = nodes.new('ShaderNodeTexImage')
        tex.image = image
        tex.label = name + ' tangent normal'
        tex.location = (-520, -360)
        normal = nodes.new('ShaderNodeNormalMap')
        normal.location = (-230, -300)
        links.new(tex.outputs['Color'], normal.inputs['Color'])
        links.new(normal.outputs['Normal'], bsdf.inputs['Normal'])
    return mat


def build_mesh(folder: Path, records):
    vertices = [tuple(r[:3]) for r in records]
    faces = [tuple(range(i, i + 3)) for i in range(0, len(vertices), 3)]
    mesh = bpy.data.meshes.new('Hero foliage · supplied triangles')
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    uv = mesh.uv_layers.new(name='UVMap')
    for polygon in mesh.polygons:
        polygon.use_smooth = True
        for loop_index in polygon.loop_indices:
            record = records[mesh.loops[loop_index].vertex_index]
            uv.data[loop_index].uv = (record[6], record[7])
    split_normals = [tuple(records[loop.vertex_index][3:6]) for loop in mesh.loops]
    mesh.normals_split_custom_set(split_normals)
    mesh.polygons.foreach_set('use_smooth', [True] * len(mesh.polygons))
    colors = mesh.color_attributes.new(name='shade_color', type='FLOAT_COLOR', domain='POINT')
    for i, record in enumerate(records):
        shade = max(0.0, min(1.0, record[9]))
        colors.data[i].color = (shade, shade, shade, 1.0)

    bark = create_material('Bark · procedural albedo and normal', folder / 'bark.png', folder / 'bark-normal.png', (0.22, 0.14, 0.085), 0.9, bark_uv=True)
    leaf = create_material('Leaf · procedural albedo and normal', folder / 'leaf.png', folder / 'leaf-normal.png', (0.12, 0.28, 0.1), 0.76)
    moss = create_material('Moss · leaf surface', folder / 'leaf.png', folder / 'leaf-normal.png', (0.12, 0.24, 0.07), 0.94)
    vines = create_material('Vines · leaf surface', folder / 'leaf.png', folder / 'leaf-normal.png', (0.18, 0.24, 0.1), 0.86)
    mats = [bark, leaf, moss, vines, leaf, leaf, bark]
    for mat in mats:
        mesh.materials.append(mat)
    for poly in mesh.polygons:
        value = int(round(records[poly.vertices[0]][8]))
        poly.material_index = max(0, min(len(mats) - 1, value))
    obj = bpy.data.objects.new('Hero tree · supplied foliage mesh', mesh)
    bpy.context.collection.objects.link(obj)
    # Retain exact Y-up vertex records locally while placing the tree in Blender's
    # conventional Z-up world. Rotation also transforms the supplied split normals.
    obj.rotation_euler[0] = math.radians(90)
    return obj


def set_render(folder: Path, obj):
    scene = bpy.context.scene
    bpy.context.view_layer.update()
    # The authored trunk extends underground. Frame its visible canopy from first
    # branches upward, while retaining every supplied triangle in the scene mesh.
    points = [obj.matrix_world @ v.co for v in obj.data.vertices if v.co.y >= 8.5]
    if not points:
        raise ValueError('No vertices at or above the authored first-branch height')
    low = Vector((min(p.x for p in points), min(p.y for p in points), min(p.z for p in points)))
    high = Vector((max(p.x for p in points), max(p.y for p in points), max(p.z for p in points)))
    center = (low + high) * 0.5
    extent = high - low
    diagonal = max(extent.length, 1.0)

    cam_data = bpy.data.cameras.new('Forest hero camera')
    cam = bpy.data.objects.new('Forest hero camera', cam_data)
    bpy.context.collection.objects.link(cam)
    scene.camera = cam
    direction = Vector((1.0, 0.62, 1.38)).normalized()
    cam.location = center + direction * diagonal * 1.85
    cam.rotation_euler = (center - cam.location).to_track_quat('-Z', 'Y').to_euler()
    cam_data.lens = 52
    cam_data.clip_start = 0.05
    cam_data.clip_end = diagonal * 8 + 100

    scene.render.engine = 'BLENDER_EEVEE'
    scene.eevee.taa_render_samples = 4
    scene.render.resolution_x = 720
    scene.render.resolution_y = 720
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.render.film_transparent = False
    scene.render.filepath = str(folder / 'tree.png')
    scene.world.color = (0.055, 0.09, 0.07)
    world = scene.world
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.22, 0.32, 0.25, 1)
    world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.75
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'
    scene.view_settings.exposure = 1.35

    # Broad, soft key and cool fill reveal leaf overlap without requiring path tracing.
    for name, pos, power, size, color in [
        ('Canopy key', center + Vector((diagonal * 0.45, diagonal * 0.35, diagonal * 0.8)), diagonal * 1250, diagonal * 0.7, (1.0, 0.88, 0.68)),
        ('Sky fill', center + Vector((-diagonal * 0.6, -diagonal * 0.35, diagonal * 0.28)), diagonal * 520, diagonal * 0.9, (0.62, 0.78, 1.0)),
    ]:
        data = bpy.data.lights.new(name, 'AREA')
        data.energy = power
        data.shape = 'DISK'
        data.size = size
        data.color = color
        light = bpy.data.objects.new(name, data)
        bpy.context.collection.objects.link(light)
        light.location = pos
        light.rotation_euler = (center - light.location).to_track_quat('-Z', 'Y').to_euler()

    # Texture paths are relative to this blend file; keeping maps linked also
    # keeps the editable scene comfortably under the delivery size budget.
    bpy.ops.wm.save_as_mainfile(filepath=str(folder / 'Living-Forest.blend'))
    bpy.ops.render.render(write_still=True)
    return center, diagonal


def main():
    folder = cli_folder()
    if not folder.is_dir():
        raise SystemExit(f'Folder not found: {folder}')
    records = read_records(folder / 'hero.bin')
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)
    obj = build_mesh(folder, records)
    center, diagonal = set_render(folder, obj)
    print(f'Forest scene generated: {len(records) // 3:,} triangles, center={tuple(round(v, 3) for v in center)}, extent={diagonal:.3f}')


if __name__ == '__main__':
    main()
