"""blender -b -t 2 --factory-startup --python-exit-code 1 -P scripts/market.py -- /path/to/evidence"""
import bpy, sys, json, math, random, pathlib, bmesh
from mathutils import Vector
bpy.ops.wm.read_factory_settings(use_empty=True)
out=pathlib.Path(sys.argv[-1])
data={}
rng=random.Random(12)
materials={}
wood=(.42,.21,.09)
gold=(.97,.63,.16)
cream=(.98,.89,.63)
def tag(c,kind=8):
    o=bpy.context.object
    k=str((c,kind))
    if k not in materials:
        m=bpy.data.materials.new(k)
        m.diffuse_color=(*c,1)
        materials[k]=m
    o.data.materials.append(materials[k])
    o['kind']=kind
    return o
def box(x,y,z,w,d,h,c):
    bpy.ops.mesh.primitive_cube_add(size=1,location=(x,y,z))
    o=tag(c)
    o.scale=(w,d,h)
    return o
def branch(a,b,r,t):
    v=Vector(b)-Vector(a)
    bpy.ops.mesh.primitive_cone_add(vertices=9,radius1=r,radius2=t,depth=v.length+.03,location=Vector(a)+v/2)
    o=tag(wood,0)
    o.rotation_euler=v.to_track_quat('Z','Y').to_euler()
def emit(key,offset):
    vs=[]
    for o in list(bpy.context.scene.objects):
        if o.get('done'): continue
        o['done']=True
        o.name=key
        o.data.calc_loop_triangles()
        c=o.data.materials[0].diffuse_color
        kind=o['kind']
        for tri in o.data.loop_triangles:
            for i in tri.vertices:
                v=o.data.vertices[i]
                x,y,z=o.matrix_world@v.co
                n=v.normal if kind==0 else tri.normal
                a,b,d=(o.matrix_world.to_3x3().inverted().transposed()@n).normalized()
                uv=(x+y,z,.9) if kind==0 else (v.co.x+.5,v.co.y+.5,.96) if kind==1 else c
                vs.extend([round(t,4) for t in (x,z,-y,a,d,-b,uv[0],uv[1],kind,uv[2])])
        o.location.x+=offset
    print(key,len(vs)//30)
    data[key]=vs
# Split the leader into alternating lateral shoots, then fuse the cambium.
tips=[]
a=(0,0,-.16)
for i in range(10):
    angle=i*2.39996
    u=Vector((math.cos(angle),math.sin(angle),0))
    b=Vector((.19*math.sin(i*.78),.13*math.cos(i),.53*(i+1)))
    branch(a,b,.43-i*.035,.395-i*.035)
    if i>=2:
        elbow=b+u*(1.27-.066*i)+Vector((0,0,.48))
        branch(b,elbow,.217-i*.011,.098)
        for side in (-1,1):
            v=Vector((-u.y,u.x,0))*side
            tip=elbow+.61*u+.54*v+Vector((0,0,.58+.13*side))
            branch(elbow,tip,.102,.047)
            tips.append(tip)
    a=b
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.join()
o=bpy.context.object
bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
o.data.remesh_voxel_size=.047
bpy.ops.object.voxel_remesh()
for name,kind in [('Smooth','SMOOTH'),('Decimate','DECIMATE')]:
    m=o.modifiers.new(name,kind)
    if kind=='SMOOTH': m.iterations=4
    else: m.ratio=.048
    bpy.ops.object.modifier_apply(modifier=m.name)
bm=bmesh.new()
bm.from_mesh(o.data)
assert all(e.is_manifold for e in bm.edges)
seen=set()
todo=[next(iter(bm.verts))]
while todo:
    v=todo.pop()
    if v not in seen:
        seen.add(v)
        todo.extend(e.other_vert(v) for e in v.link_edges)
assert len(seen)==len(bm.verts)
print('Joined single manifold wood',len(seen))
emit('fork',0)
for t in tips:
    for i in range(17):
        a=i*2.4
        size=rng.uniform(.82,1.46)
        mesh=bpy.data.meshes.new('folded blade')
        mesh.from_pydata([(0,-.5,0),(-.23,-.1,.14),(.23,-.1,.14),(0,0,.21),(0,.5,.05)],[],[(0,3,1),(0,2,3),(1,3,4),(3,2,4)])
        o=bpy.data.objects.new('leaf',mesh)
        bpy.context.collection.objects.link(o)
        bpy.context.view_layer.objects.active=o
        tag((.28,.55,.18),1)
        o.location=t+Vector((-math.sin(a),math.cos(a),0))*.5*size
        o.rotation_euler=(rng.uniform(-1.1,.94),.19,a)
        o.scale=(size,size,size)
bpy.context.view_layer.update()
emit('leaves',0)
for t in tips:
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1,radius=.16,location=t-Vector((0,0,.14)))
    tag(gold)
emit('fruit',0)
for x in [-1.66,1.66]:
    for y in [-.82,.82]:
        box(x,y,1.4,.13,.13,2.8,wood)
    box(x,0,2.66,.18,2.2,.15,gold)
for i in range(11):
    x=(i-5)*.35
    cloth=(.83,.22,.115) if i%2==0 else cream
    for side in (-1,1):
        box(x,.62*side,2.9,.354,1.39,.08,cloth).rotation_euler.x=-side*.44
    box(x,-1.23,2.45,.35,.08,.31,cloth)
    box(x,-.73,.43,.33,.5,.86,wood)
box(0,-.75,.91,4,.77,.14,gold)
for x in range(-2,3):
    for j in range(4):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1,radius=.15,location=(x*.65+j%2*.3,-.96+j//2*.32,1.11))
        tag(gold if x%2 else (.55,.8,.17))
bpy.context.view_layer.update()
emit('stall',6)
for x in [-.48,.48]:
    box(x,0,5,.105,.13,10,wood)
    box(x,0,10,.15,.15,.3,gold)
# A cross-braced gantry supports the take-off boards over the ladder.
for x in [-1.15,1.15]:
    box(x,1.6,5,.22,.22,10,wood)
    box(x,1.6,10.68,.12,.12,1.36,wood)
    box(x,1.6,11.4,.27,.27,.34,gold)
    for h in [0,2.4,4.8,7.2]:
        box(x,1.6,h+.22,.29,.29,.19,gold)
        box(0,1.6,h+1.48,.12,.12,3.34,wood).rotation_euler.y=-.765*(1 if x>0 else -1)
    box(x,.81,8.87,.13,.15,2.75,gold).rotation_euler.x=.67
for h in [.28,2.68,5.08,7.48,9.68]:
    box(0,1.6,h,2.56,.2,.18,wood)
    for x in [-.48,.48]:box(x,.8,h,.135,1.62,.135,wood)
for j in range(9):
    box(0,-.49+j*.31,9.9,3.12,.305,.2,gold if j in [0,8] else wood)
box(0,1.6,10.98,2.36,.1,.1,cream)
for j in range(25):
    box(0,0,.22+.4*j,1.05,.14,.095,cream if j%5 else gold)
bpy.context.view_layer.update()
emit('ladder',10)
# Quarter-sawn shipping trunk. The diamond buckle is repeated in the ledger.
pine=(.17,.36,.28)
brick=(.72,.20,.085)
for j in range(4):
    box(0,0,.07+.135*j,.70,.47,.132,(.54+.045*j,.265,.12))
for i in [-1,1]:
    box(.22*i,0,.27,.047,.49,.58,pine)
    box(0,.245*i,.26,.205,.03,.205,gold).rotation_euler.y=.7854
    box(0,.261*i,.26,.105,.03,.105,pine).rotation_euler.y=.7854
bpy.context.view_layer.update()
emit('case',14)
# Stonewake's low sling house opens onto the commons.
for i in [-1,1]:
    for j in [-1,1]:
        box(i*2,j,1.26,.16,.16,2.52,wood)
        for h in [.18,2.33]:box(i*2,j,h,.19,.19,.11,gold)
    box(0,i,2.35,4.3,.15,.19,wood)
    box(i*1.98,0,2.53,.22,2.95,.16,wood)
    for j in range(13):
        x=(j-6)*.36
        box(x,i*.84,2.86,.363,1.94,.13,brick if j%4 else gold).rotation_euler.x=-i*.44
        box(x,i*1.7,2.36,.355,.12,.22 if j%2 else .32,cream if j%4 else gold)
    box(i*1.3,0,.37,1.07,2,.6,wood)
    box(i*1.3,0,.74,1.1,2,.22,cream)
    box(i*1.3,.6,.89,.89,.43,.13,pine)
    box(i*1.3,-.43,.87,1.13,1.07,.1,brick)
box(0,0,3.33,4.94,.22,.19,gold)
for i in [-1,1]:
    box(i*.67,-1.33,2.53,.048,.048,.46,wood)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=8,ring_count=4,radius=.19,location=(i*.67,-1.33,2.18))
    tag((1,.75,.28),9)
bpy.context.view_layer.update()
emit('bunks',19)
# Pleated, scalloped yellow silk on the market's hanging sign.
for x in [-1.5,1.5]:
    box(x,-1.28,3.08,.066,.066,1.28,wood)
box(0,-1.28,3.71,3.4,.12,.12,wood)
for i in range(-6,7):
    h=.41+.3*math.cos(i*.75)**2
    box(i*.228,-1.28+.03*math.cos(i*2),3.66-h*.5,.23,.06,h,pine if abs(i)<6 else gold)
for i in [-1,1]:
    box(0,i*.065-1.28,3.36,.32,.031,.32,gold).rotation_euler.y=.7854
    box(0,i*.082-1.28,3.36,.18,.033,.18,pine).rotation_euler.y=.7854
bpy.context.view_layer.update()
emit('sign',24)
# Windsock in six alternating flared canvas strips, pivot at tower mast.
for j in range(6):
    bpy.ops.mesh.primitive_cone_add(vertices=8,radius1=.30-j*.026,radius2=.274-j*.026,depth=.355,location=(.175+j*.35,0,-.042*j))
    o=tag(cream if j%2 else brick)
    o.rotation_euler.y=1.69
bpy.context.view_layer.update()
emit('sock',28)
for z,r,t,h in [(0,.45,.28,.21),(.31,.30,.23,.45),(.57,.23,.14,.16)]:
    bpy.ops.mesh.primitive_cone_add(vertices=12,radius1=r,radius2=t,depth=h,location=(0,0,z))
    tag((.95,.12,.05))
bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1,radius=.11,location=(0,0,-.14))
tag(gold,9)
box(0,0,.76,.08,.08,.35,wood)
bpy.context.view_layer.update()
emit('bell',31)
bpy.ops.wm.save_as_mainfile(filepath=str(out/'Market.blend'))
pathlib.Path('source/src/world/market-mesh.js').write_text('// Blender 4.3.2 export from scripts/market.py\nexport default '+json.dumps(data,separators=(',',':'))+';\n')
