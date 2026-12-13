"""Turn a lift-factory export into a native, editable Y-up to Z-up assembly."""
import bpy, json, struct, sys
from pathlib import Path
from mathutils import Vector
folder=Path(sys.argv[-1])
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
info=json.loads((folder/'manifest.json').read_text())
materials={}
def finish(col,metal):
    key=tuple(round(x,2) for x in col)+(metal,)
    if key not in materials:
        mat=bpy.data.materials.new('Surface '+str(key))
        mat.use_nodes=True
        mat.diffuse_color=tuple(x**2.2 for x in key[:3])+(1,)
        node=mat.node_tree.nodes.get('Principled BSDF')
        node.inputs['Base Color'].default_value=mat.diffuse_color
        node.inputs['Metallic'].default_value=float(metal)
        node.inputs['Roughness'].default_value=.31 if metal else .76
        materials[key]=mat
    return materials[key]
for row in info['output']:
    name=row['profile']
    if name in ['tree-1','tree-2']: continue
    points=[]; faces=[]; slots=[]; lookup={}
    mesh=bpy.data.meshes.new(name)
    for tri in struct.iter_unpack('<30f',(folder/(name+'.bin')).read_bytes()):
        kind=tri[8]
        if kind==5: continue # shader billboards have no authoring surface
        col=(tri[6],tri[7],tri[9]) if kind>=7 else ((.42,.24,.12) if kind==0 else (.21,.45,.18))
        mat=finish(col,kind==9)
        if mat.name not in lookup:
            lookup[mat.name]=len(lookup)
            mesh.materials.append(mat)
        slots.append(lookup[mat.name])
        start=len(points)
        for j in (0,10,20):
            points.append((tri[j],-tri[j+2],tri[j+1]))
        faces.append((start,start+1,start+2))
    mesh.from_pydata(points,[],faces)
    mesh.polygons.foreach_set('material_index',slots)
    mesh.update()
    obj=bpy.data.objects.new(name,mesh)
    scene.collection.objects.link(obj)
    if name.startswith('crew-'):
        s=info['sites'][int(name[-1])]
        obj.location=(s['x']-3,-s['z']+3,s['y'])
    elif name=='glider': obj.location=(0,-60,40)
bpy.ops.object.camera_add(location=(-160,-238,170))
scene.camera=bpy.context.object
scene.camera.name='Survey'
scene.camera.rotation_euler=(Vector((28,12,74))-scene.camera.location).to_track_quat('-Z','Y').to_euler()
scene.camera.data.type='ORTHO'
scene.camera.data.ortho_scale=275
bpy.ops.object.light_add(type='SUN',rotation=(.4,-.6,.45))
bpy.context.object.data.energy=4
scene.world=bpy.data.worlds.new('Daylight')
scene.world.color=(.66,.8,.87)
scene.render.engine='CYCLES'
scene.cycles.samples=3
scene.render.resolution_x=760
scene.render.resolution_y=760
scene.render.resolution_percentage=100
scene.render.filepath=str(folder/'assembly.png')
bpy.ops.wm.save_as_mainfile(filepath=str(folder/'Common-Lift.blend'),compress=True)
bpy.ops.render.render(write_still=True)
