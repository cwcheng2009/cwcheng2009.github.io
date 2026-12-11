import bpy, math, bmesh, sys
from mathutils import Vector
out = sys.argv[-1]
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene

def mat(name, base, emit=None, strength=0.0, metal=0.0, rough=0.4):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*base, 1)
    b.inputs['Metallic'].default_value = metal; b.inputs['Roughness'].default_value = rough
    if emit:
        b.inputs['Emission Color'].default_value = (*emit, 1); b.inputs['Emission Strength'].default_value = strength
    return m

CYAN=(0.0,0.87,1.0); PINK=(1.0,0.03,0.68); LIME=(0.47,1.0,0.04)
m_core = mat('Core', (0.02,0.03,0.06), metal=1.0, rough=0.18)
m_cyan = mat('NeonCyan', CYAN, CYAN, 6)
m_pink = mat('NeonPink', PINK, PINK, 6)
m_lime = mat('NeonLime', LIME, LIME, 5)
m_white = mat('KeyWhite', (0.85,0.9,0.95), metal=0.2, rough=0.3)
m_black = mat('KeyBlack', (0.01,0.01,0.015), metal=0.6, rough=0.25)
m_dark = mat('Chrome', (0.6,0.65,0.75), metal=1.0, rough=0.12)

root = bpy.data.objects.new('SonicCore', None); sc.collection.objects.link(root)
def link(o, parent=root):
    if o.name not in sc.collection.objects: pass
    o.parent = parent; return o

# core: faceted icosphere + wire cage
bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=1.0)
core = bpy.context.object; core.name='core'; core.data.materials.append(m_core)
for p in core.data.polygons: p.use_smooth=False
link(core)
bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=1.12)
cage = bpy.context.object; cage.name='cage'
mod = cage.modifiers.new('w','WIREFRAME'); mod.thickness=0.018; mod.use_replace=True
cage.data.materials.append(m_cyan)
bpy.context.view_layer.objects.active=cage; bpy.ops.object.modifier_apply(modifier='w')
link(cage)

# spectrum ring: 64 bars radiating outward on the equator
spec = bpy.data.objects.new('spectrum', None); sc.collection.objects.link(spec); link(spec)
N=64
for i in range(N):
    a = i/N*2*math.pi
    h = 0.25 + 0.55*abs(math.sin(i*0.37)*math.cos(i*0.11)) + (0.35 if i%16==0 else 0)
    bpy.ops.mesh.primitive_cube_add(size=1)
    b = bpy.context.object; b.name=f'bar_{i:02d}'
    b.scale=(0.06,0.06,1.0)
    bpy.ops.object.transform_apply(scale=True)
    # pivot at base: shift mesh up by 0.5 so scaling z grows outward
    for v in b.data.vertices: v.co.z += 0.5
    b.location = (math.cos(a)*1.45, math.sin(a)*1.45, 0)
    b.rotation_euler = (0, math.pi/2, a)   # local +z points radially out
    b.scale = (1,1,h)
    b.data.materials.append(m_pink if i%8==0 else m_cyan)
    b.parent = spec

# orbit rings
for k,(r,tilt,m) in enumerate([(2.35,20,m_cyan),(2.6,-32,m_pink),(2.9,70,m_lime)]):
    bpy.ops.mesh.primitive_torus_add(major_radius=r, minor_radius=0.012 if k!=1 else 0.02, major_segments=96, minor_segments=6)
    t = bpy.context.object; t.name=f'orbit_{k}'; t.rotation_euler=(math.radians(tilt), math.radians(k*25), 0)
    t.data.materials.append(m); link(t)
    # node bead on each ring
    bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=0.07, location=(r,0,0))
    bd = bpy.context.object; bd.name=f'bead_{k}'; bd.data.materials.append(m); bd.parent=t

# staff lines: five thin arcs (music staff) sweeping around the core
staff = bpy.data.objects.new('staff', None); sc.collection.objects.link(staff); link(staff)
staff.rotation_euler=(math.radians(-12),0,math.radians(30))
for j in range(5):
    bpy.ops.mesh.primitive_torus_add(major_radius=1.85, minor_radius=0.006, major_segments=64, minor_segments=4, location=(0,0,-0.24+j*0.12))
    s = bpy.context.object; s.name=f'staff_{j}'
    bm = bmesh.new(); bm.from_mesh(s.data)
    # cut away ~half the ring to make an arc
    for v in [v for v in bm.verts if v.co.y < -0.3]: bm.verts.remove(v)
    bm.to_mesh(s.data); bm.free()
    s.data.materials.append(m_dark); s.parent = staff
# a few note heads on the staff
import random; random.seed(7)
for n in range(7):
    a = math.radians(20 + n*20); j = random.randint(0,4)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=0.07, location=(math.cos(a)*1.85, math.sin(a)*1.85, -0.24+j*0.12 + (0.06 if n%2 else 0)))
    nh = bpy.context.object; nh.name=f'note_{n}'; nh.scale=(1.35,1,0.8); nh.data.materials.append(m_lime); nh.parent=staff

# piano-key platform ring below
keys = bpy.data.objects.new('keys', None); sc.collection.objects.link(keys); link(keys)
keys.location=(0,0,-1.9)
K=36
for i in range(K):
    a=i/K*2*math.pi
    bpy.ops.mesh.primitive_cube_add(size=1)
    k=bpy.context.object; k.name=f'key_{i:02d}'
    black = (i%7) in (1,2,4,5,6) and False
    k.scale=(0.62,0.13,0.08); bpy.ops.object.transform_apply(scale=True)
    k.location=(math.cos(a)*2.0, math.sin(a)*2.0, 0); k.rotation_euler=(0,0,a)
    k.data.materials.append(m_white); k.parent=keys
    if (i%7) in (0,1,3,4,5):
        bpy.ops.mesh.primitive_cube_add(size=1)
        bk=bpy.context.object; bk.name=f'bkey_{i:02d}'
        bk.scale=(0.38,0.08,0.09); bpy.ops.object.transform_apply(scale=True)
        a2=(i+0.5)/K*2*math.pi
        bk.location=(math.cos(a2)*2.12, math.sin(a2)*2.12, 0.07); bk.rotation_euler=(0,0,a2)
        bk.data.materials.append(m_black); bk.parent=keys
# glowing rim under keys
bpy.ops.mesh.primitive_torus_add(major_radius=2.0, minor_radius=0.025, major_segments=96, minor_segments=6, location=(0,0,-0.07))
rim=bpy.context.object; rim.name='key_rim'; rim.data.materials.append(m_pink); rim.parent=keys

# lights / camera / world for preview render
w = bpy.data.worlds.new('W'); w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(0.004,0.005,0.01,1); sc.world=w
for loc,col,e in [((4,-3,4),(1,0.2,0.8),800),((-4,-2,2),(0.1,0.9,1),800),((0,4,5),(1,1,1),400)]:
    L=bpy.data.lights.new('L','AREA'); L.energy=e; L.color=col; L.size=3
    o=bpy.data.objects.new('L',L); o.location=loc; sc.collection.objects.link(o)
    o.rotation_euler=(Vector((0,0,0))-Vector(loc)).to_track_quat('-Z','Y').to_euler()
cam=bpy.data.objects.new('Cam',bpy.data.cameras.new('Cam')); sc.collection.objects.link(cam); sc.camera=cam
cam.location=(6.2,-6.6,2.6); cam.rotation_euler=(Vector((0,0,-0.2))-cam.location).to_track_quat('-Z','Y').to_euler()
cam.data.lens=40
sc.render.engine='CYCLES'; sc.cycles.samples=48; sc.cycles.use_denoising=True; sc.cycles.device='CPU'
sc.render.resolution_x=1280; sc.render.resolution_y=800
sc.view_settings.view_transform='AgX'
pass
# export only the sculpture
bpy.ops.object.select_all(action='DESELECT')
def sel(o):
    o.select_set(True); [sel(c) for c in o.children]
sel(root)
bpy.ops.export_scene.gltf(filepath=out+'.glb', use_selection=True, export_apply=True, export_yup=True)
bpy.ops.wm.save_as_mainfile(filepath=out+'.blend')
print('done')
