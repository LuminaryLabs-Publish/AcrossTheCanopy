"""Build and round-trip an editable grove from the actual regional renderer.

blender -b --factory-startup -t 4 -P scripts/region-timber-blender.py -- OUTPUT_DIR [layout]
Requires Node on PATH. Writes a .blend, .glb and JSON audit. Layout 0 uses
the opening Braidwood graft. GLSL weather, fog and motion are runtime-only.
"""
from collections import defaultdict
from hashlib import sha256
import json
import math
import os
from pathlib import Path
import struct
import subprocess
import sys

import bmesh
import bpy


def generate(layout):
    source = Path(__file__).resolve().parents[1] / 'source'
    result = subprocess.run(['node', '--input-type=module', '-e', """
      import {makeConfig,siteAt} from './src/regions/atlas.js';
      import {growStand} from './src/regions/growth.js';
      import {timber} from './src/regions/timber.js';
      import {makeTextureData} from './src/forest/surface.js';
      const config=makeConfig(41731,{version:Number(process.env.CANOPY_VERSION||1),layout:Number(process.argv[1])});
      const site=siteAt(config,0,0,0), stand=growStand(site), mesh=timber(site,stand);
      const grafts=stand.trees.flatMap(t=>t.branches).filter(b=>b.joint==='graft').length;
      console.log(JSON.stringify({config,site,components:stand.trees.length-grafts,
        trees:stand.trees.length,grafts,bytes:mesh.byteLength}));
      process.stdout.write(Buffer.from(mesh.buffer,mesh.byteOffset,mesh.byteLength));
      for(const i of [0,1]) {
        const tex=makeTextureData(i,256);
        for(const map of [tex.data,tex.normal]) process.stdout.write(Buffer.from(map));
      }
    """, str(layout)], cwd=source, check=True, stdout=subprocess.PIPE)
    line, data = result.stdout.split(b'\n', 1)
    meta = json.loads(line)
    n = meta['bytes']
    assert n % 120 == 0 and n > 0 and len(data) == n + 4 * 256**2 * 4
    meta['sha256'] = sha256(data[:n]).hexdigest()
    groups = defaultdict(list)
    for q in struct.iter_unpack('<10f', data[:n]):
        assert all(map(math.isfinite, q)) and abs(math.hypot(*q[3:6])-1) < .001
        groups[int(q[8])].append(q)
    return meta, groups, data[n:]


def textures(raw):
    size = 256 * 256 * 4
    for i, name in enumerate(['Bark colour', 'Bark normal', 'Foliage colour', 'Foliage normal']):
        image = bpy.data.images.new(name, 256, 256, alpha=False)
        image.colorspace_settings.name = 'Non-Color' if i % 2 else 'sRGB'
        image.pixels.foreach_set([v / 255 for v in raw[i*size:(i+1)*size]])
        image.pack()
        yield image


def material(kind, maps):
    name, color = {
        0: ('Bark', (.23,.11,.055)), 1: ('Blades', (.19,.47,.06)),
        2: ('Moss', (.09,.19,.04)), 3: ('Lianas', (.12,.15,.055)),
        4: ('Crowns', (.065,.28,.11)), 13: ('Brackets', (.68,.25,.13))
    }[kind]
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    mat.use_nodes = True
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    bsdf = nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = mat.diffuse_color
    bsdf.inputs['Roughness'].default_value = .45 if kind in (1, 13) else .81
    if kind in (0, 1, 4):
        albedo, normal = maps[:2] if kind == 0 else maps[2:]
        tex = nodes.new('ShaderNodeTexImage')
        tex.location = (-620, 280)
        tex.image = albedo
        links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
        tex = nodes.new('ShaderNodeTexImage')
        tex.location = (-620, -90)
        tex.image = normal
        normal_map = nodes.new('ShaderNodeNormalMap')
        normal_map.location = (-240, -90)
        normal_map.inputs['Strength'].default_value = .42
        links.new(tex.outputs['Color'], normal_map.inputs['Color'])
        links.new(normal_map.outputs[0], bsdf.inputs['Normal'])
    return mat


def build(kind, records, maps):
    mat = material(kind, maps)
    mesh = bpy.data.meshes.new(mat.name)
    vertices = {}
    ids = [vertices.setdefault((q[0], -q[2], q[1]), len(vertices)) for q in records]
    mesh.from_pydata(list(vertices), [], [ids[i:i+3] for i in range(0, len(ids), 3)])
    mesh.update()
    assert not mesh.validate(), 'Blender changed incoming geometry'
    mesh.materials.append(mat)
    uv = mesh.uv_layers.new(name='UVMap')
    uv.data.foreach_set('uv', [x for q in records for x in q[6:8]])
    mesh.polygons.foreach_set('use_smooth', [True]*len(mesh.polygons))
    mesh.normals_split_custom_set([(q[3], -q[5], q[4]) for q in records])
    shade = mesh.attributes.new('runtime_shade', 'FLOAT', 'CORNER')
    shade.data.foreach_set('value', [q[9] for q in records])
    obj = bpy.data.objects.new(mat.name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj['material_id'] = kind
    return obj


def geometry(objects):
    # GLB may split vertices at UV and normal seams. Compare every directed
    # triangle in world coordinates, including multiplicity and winding.
    result = {}
    for obj in objects:
        mesh = obj.data
        assert mesh.uv_layers.active
        pts = [tuple(round(x * 10000) for x in obj.matrix_world @ v.co) for v in mesh.vertices]
        tris = []
        for face in mesh.polygons:
            a,b,c = [pts[i] for i in face.vertices]
            tris.append(min((a,b,c), (b,c,a), (c,a,b)))
        result[obj.name] = dict(faces=len(tris), signature=sha256(repr(sorted(tris)).encode()).hexdigest())
    return result


def inspect_wood(obj):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    unseen = set(bm.verts)
    pieces = []
    while unseen:
        stack = [unseen.pop()]
        count = 0
        while stack:
            v = stack.pop()
            count += 1
            for edge in v.link_edges:
                w = edge.other_vert(v)
                if w in unseen:
                    stack.append(w)
                    unseen.remove(w)
        pieces.append(count)
    audit = dict(vertices=len(bm.verts), faces=len(bm.faces), edges=len(bm.edges),
                 boundary=sum(e.is_boundary for e in bm.edges),
                 nonmanifold=sum(not e.is_manifold for e in bm.edges),
                 winding=sum(not e.is_contiguous for e in bm.edges),
                 degenerate=sum(f.calc_area() <= 1e-10 for f in bm.faces),
                 duplicates=len(bm.faces)-len({frozenset(f.verts) for f in bm.faces}),
                 components=sorted(pieces), volume=bm.calc_volume(signed=True),
                 bounds=[list(x) for x in obj.bound_box])
    bm.free()
    return audit


def main():
    folder, *args = sys.argv[sys.argv.index('--')+1:]
    root = Path(folder).resolve()
    root.mkdir(parents=True, exist_ok=True)
    layout = int(args[0]) if args else 0
    report, groups, raw = generate(layout)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    maps = list(textures(raw))
    objects = {k: build(k, group, maps) for k, group in groups.items()}
    bpy.context.view_layer.update()
    shell = report['wood'] = inspect_wood(objects[0])
    report['blender'] = bpy.app.version_string
    report['before'] = geometry(objects.values())
    stem = root / ('grove-' + str(layout))
    bpy.context.view_layer.objects.active = objects[0]
    objects[0].select_set(True)
    for area in bpy.context.screen.areas:
        if area.type == 'VIEW_3D':
            space = area.spaces.active
            space.region_3d.view_distance = 141
            space.shading.color_type = 'MATERIAL'
            space.overlay.show_overlays = False
    bpy.ops.wm.save_as_mainfile(filepath=str(stem.with_suffix('.blend')), compress=True)
    glb = str(stem.with_suffix('.glb'))
    bpy.ops.export_scene.gltf(filepath=glb, export_format='GLB', export_tangents=True, export_extras=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=glb)
    bpy.context.view_layer.update()
    report['after'] = geometry(obj for obj in bpy.context.scene.objects if obj.type == 'MESH')
    report['passed'] = (report['before'] == report['after'] and
        len(shell['components']) == report['components'] and shell['volume'] > 0 and
        not any(shell[k] for k in ('nonmanifold','winding','degenerate','duplicates')))
    stem.with_suffix('.json').write_text(json.dumps(report, indent=2)+'\n')
    print('Shell', shell, 'Round trip', report['passed'])
    assert report['passed'], 'See JSON for mismatches'


if __name__ == '__main__':
    main()
