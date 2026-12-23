"""Run with blender -b -t 8 -P media/retro/workstation.py [-- draft]."""
import bpy, math, sys
from pathlib import Path
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view

folder = Path(__file__).resolve().parent
draft = 'draft' in sys.argv
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 5 if draft else 48
scene.cycles.use_denoising = True
prefs = bpy.context.preferences.addons['cycles'].preferences
try:
    prefs.compute_device_type = 'OPTIX'
    prefs.get_devices()
    for device in prefs.devices:
        device.use = device.type == 'OPTIX'
    if any(d.use for d in prefs.devices):
        scene.cycles.device = 'GPU'
except TypeError:
    pass
scene.render.film_transparent = True
scene.render.resolution_x,scene.render.resolution_y = (960,720) if draft else (1920,1440)
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGBA'
scene.view_settings.view_transform = 'AgX'
scene.view_settings.look = 'AgX - Medium High Contrast'
scene.world = bpy.data.worlds.new('Midnight studio')
scene.world.color = (.085,.09,.098)

def mat(name,color,rough=.37,metal=0,glow=0):
    m=bpy.data.materials.new(name)
    m.use_nodes=True
    bs=m.node_tree.nodes.get('Principled BSDF')
    bs.inputs['Base Color'].default_value=(*color,1)
    bs.inputs['Metallic'].default_value=metal
    bs.inputs['Roughness'].default_value=rough
    if glow:
        bs.inputs['Emission Color'].default_value=(*color,1)
        bs.inputs['Emission Strength'].default_value=glow
    return m

shell=mat('Biscuit ABS',(.63,.56,.46),.38)
nodes=shell.node_tree.nodes
noise=nodes.new('ShaderNodeTexNoise')
noise.inputs['Scale'].default_value=420
bump=nodes.new('ShaderNodeBump')
bump.inputs['Strength'].default_value=.23
bump.inputs['Distance'].default_value=.0025
shell.node_tree.links.new(noise.outputs['Fac'],bump.inputs['Height'])
shell.node_tree.links.new(bump.outputs['Normal'],nodes.get('Principled BSDF').inputs['Normal'])
trim=mat('Burnished rim',(.24,.13,.074),.28,.4)
black=mat('Inset graphite',(.012,.015,.017))
keys=mat('Double shot keys',(.038,.043,.048))
red=mat('Cherry enamel',(.67,.014,.012),.21,.12)
iron=mat('Steel',(.17,.15,.14),.2,.86)
ink=mat('Key legends',(.81,.68,.46))
led=mat('Power lamp',(1,.35,.036),.23,0,5)
# The screen is off: the page draws the picture on it, and nothing else may show before that.
glass=mat('Phosphor',(.01,.012,.018),.2)
glass.node_tree.nodes.get('Principled BSDF').inputs['Specular IOR Level'].default_value=.14

def finish(o,m,b=0):
    o.data.materials.append(m)
    if b:
        a=o.modifiers.new('Soft tooling','BEVEL')
        a.width=b
        a.segments=5
        a.harden_normals=True
        o.modifiers.new('Normals','WEIGHTED_NORMAL')
    return o

def box(name,loc,dims,m,b=.025,angle=0):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc)
    o=bpy.context.object
    o.name=name
    o.dimensions=dims
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    o.rotation_euler.x=angle
    return finish(o,m,b)

def mesh(name,verts,faces,m,b=0):
    data=bpy.data.meshes.new(name)
    data.from_pydata(verts,[],faces)
    data.update()
    o=bpy.data.objects.new(name,data)
    scene.collection.objects.link(o)
    return finish(o,m,b)

def cylinder(name,loc,r,d,m,angle=0):
    bpy.ops.mesh.primitive_cylinder_add(vertices=64,radius=r,depth=d,location=loc)
    o=bpy.context.object
    o.name=name
    o.rotation_euler.x=angle
    return finish(o,m,min(.035,d*.29))

# Wedge chassis and sloped control deck
slope=.235
angle=math.atan(slope)
def deck(y): return 1.21+slope*(y+.38)
def on(x,y,d): return (x,y,deck(y)+d)
box('Plinth',(0,0,.195),(5.36,4.33,.29),black,.11)
box('Bottom case',(0,0,.31),(5.54,4.55,.26),shell,.09)
box('Case seam',(0,0,.443),(5.47,4.51,.05),trim)
profile=[(-2.28,.46),(2.28,.46),(2.28,1.21),(-.38,1.21),(-2.28,deck(-2.28))]
mesh('Upper case',[(x,y,z) for x in (-2.78,2.78) for y,z in profile],
     [tuple(reversed(range(5))),tuple(range(5,10))]+[(i,(i+1)%5,(i+1)%5+5,i+5) for i in range(5)],shell,.085)
box('Key well',on(-.84,-1.36,.004),(3.42,1.56,.05),black,.024,angle)
rows=['1234567890-=','QWERTYUIOP[]','ASDFGHJKL;:','ZXCVBNM,./','    ']
for j,row in enumerate(rows):
    y=-.8-.284*j
    units=([1]*len(row) if j!=4 else [1.5,7,1.5,2])
    x=-2.49
    for letter,unit in zip(row,units):
        width=3.29*unit/sum(units)
        mid=x+width/2
        box('Key '+letter,on(mid,y,.105),(width-.018,.262,.16),keys,.034,angle)
        if letter!=' ':
            bpy.ops.object.text_add(location=on(mid,y-.025,.19),rotation=(angle,0,0))
            t=bpy.context.object.data
            t.body=letter
            t.size=.088
            t.align_x='CENTER'
            t.align_y='CENTER'
            t.materials.append(ink)
        x+=width
x,y=1.37,-1.53
box('Gimbal plate',on(x,y,.024),(.69,.67,.065),iron,.03,angle)
for dx in [-.27,.27]:
    for dy in [-.25,.25]:
        cylinder('Screw',on(x+dx,y+dy,.06),.026,.013,black,angle)
for i in range(3):
    cylinder('Boot',on(x,y,.075+i*.048),.219-.037*i,.068,black,angle)
cylinder('Stick',on(x,y,.37),.068,.56,iron)
bpy.ops.mesh.primitive_uv_sphere_add(segments=64,ring_count=32,radius=.264,location=on(x,y,.73))
finish(bpy.context.object,red)
bpy.ops.object.shade_smooth()
for x,y in [(2.01,-1.59),(2.35,-1.14)]:
    cylinder('Button surround',on(x,y,.048),.217,.085,black,angle)
    cylinder('Fire',on(x,y,.13),.175,.135,red,angle)
for i in range(7):
    box('Speaker',on(.99+.069*i,-.81,.003),(.029,.29,.012),trim,.005,angle)

# CRT casing. Each loop shares the same corner samples for the nested bezel.
box('Riser',(0,.49,1.34),(5.14,2.66,.56),shell,.072)
z0=3.45
def point(x,d,z): return (x,d+.109*z,z0+z)
def loop(w,h,r,d):
    pts=[]
    for signx,signz,base in [(1,1,0),(-1,1,90),(-1,-1,180),(1,-1,270)]:
        for j in range(13):
            a=math.radians(base+j*7.5)
            pts.append(point(signx*(w-r)+r*math.cos(a),d,signz*(h-r)+r*math.sin(a)))
    return pts
def join(a,b,m,name,bevel=0):
    n=len(a)
    return mesh(name,a+b,[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)],m,bevel)
outer=loop(2.58,1.84,.18,-.5)
back=loop(2.34,1.71,.27,1.96)
join(outer,back,shell,'Hood')
mesh('Back',back,[tuple(reversed(range(len(back))))],shell)
prev=outer
for w,h,r,d,m in [(2.55,1.81,.16,-.586,shell),(2.49,1.75,.14,-.62,shell),
                  (2.32,1.59,.12,-.62,shell),(2.29,1.56,.12,-.60,trim),
                  (2.26,1.53,.14,-.58,black),(2.12,1.42,.35,-.386,black),
                  (2.06,1.38,.4,-.367,black)]:
    nxt=loop(w,h,r,d)
    join(prev,nxt,m,'Bezel')
    prev=nxt
# Curved glass
rings=[loop(2.06*i/16,1.38*i/16,.4*i/16,-.367-.105*(1-(i/16)**2)) for i in range(16,0,-1)]
n=len(rings[0])
screen=mesh('Glass',sum(rings,[]),[(k+i,k+(i+1)%n,k+n+(i+1)%n,k+n+i) for k in range(0,15*n,n) for i in range(n)]+[tuple(range(15*n,16*n))],glass)
for p in screen.data.polygons:
    p.use_smooth=True
box('Chin',(0,-.697,1.46),(5.16,.36,.52),shell,.06,.11)
box('Pilot bezel',(2.07,-.91,1.46),(.41,.08,.257),black,.035,.11)
box('Power',(2.07,-.96,1.46),(.30,.07,.18),led,.032,.11)
for z in [2.03,3.82]:
    for i in range(5):
        o=box('Vent',(2.472+.011*(z-3),.61,z+i*.112),(.031,1.12,.052),black,.014)
        o.rotation_euler.z=.098
for i in range(12):
    box('Cooling fin',(2.779,.22+i*.126,.82),(.012,.065,.31),trim,.005)

def aim(o,at): o.rotation_euler=(Vector(at)-o.location).to_track_quat('-Z','Y').to_euler()
def light(loc,watts,color,size,at=(0,0,2.2)):
    bpy.ops.object.light_add(type='AREA',location=loc)
    o=bpy.context.object
    o.data.energy=watts
    o.data.color=color
    o.data.shape='DISK'
    o.data.size=size
    aim(o,at)
light((-4,-5,7),450,(1,.79,.61),4)
light((5,-3,4),93,(.95,.64,.5),3)
light((-2,3,7),1600,(1,.83,.66),3)
light((4,4,4.7),75,(.81,.89,1),3)
light((0,-1,2.3),32,(.68,.80,1),1.7,(0,-1.4,1))
bpy.ops.object.camera_add(location=(6.05,-13.5,4.82))
camera=scene.camera=bpy.context.object
camera.data.lens=56
aim(camera,(0,-.12,2.36))
bpy.context.view_layer.update()
for x,z in [(-2.06,1.38),(2.06,1.38),(2.06,-1.38),(-2.06,-1.38)]:
    u,v,_=world_to_camera_view(scene,camera,Vector(point(x,-.367,z)))
    print('GLASS',round(u*100,3),round((1-v)*100,3))
scene.render.filepath=str(folder/'draft.png' if draft else folder.parent.parent/'web/src/assets/workstation.png')
if not draft:
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(folder/'workstation.blend'),compress=True)
bpy.ops.render.render(write_still=True)


