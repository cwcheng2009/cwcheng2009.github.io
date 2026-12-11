# Build two Blender sculptures and sample points on their surfaces for the web particle system
import bpy, bmesh, random, struct, sys, math
from mathutils import Vector
out = sys.argv[-1]; K = 12000; random.seed(11)
bpy.ops.wm.read_factory_settings(use_empty=True)
def sample(obj, k):
    dg = bpy.context.evaluated_depsgraph_get(); ev = obj.evaluated_get(dg); me = ev.to_mesh()
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.triangulate(bm, faces=bm.faces[:]); bm.transform(obj.matrix_world)
    tris = [[v.co.copy() for v in f.verts] for f in bm.faces]; areas = [((b-a).cross(c-a)).length/2 for a,b,c in tris]
    tot = sum(areas); cum = []; s = 0
    for a in areas: s += a; cum.append(s)
    import bisect; pts = []
    for _ in range(k):
        i = bisect.bisect_left(cum, random.random()*tot); a,b,c = tris[min(i,len(tris)-1)]
        r1, r2 = random.random(), random.random()
        if r1 + r2 > 1: r1, r2 = 1-r1, 1-r2
        p = a + (b-a)*r1 + (c-a)*r2; pts.append((p.x, p.z, -p.y))  # Blender Z-up -> web Y-up
    bm.free(); ev.to_mesh_clear(); return pts
# 1) liquid sound-core blob
bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=6, radius=1.6); o = bpy.context.object
t = bpy.data.textures.new('n','CLOUDS'); t.noise_scale = 0.9; t.noise_depth = 2
d = o.modifiers.new('d','DISPLACE'); d.texture = t; d.strength = 0.42; d.mid_level = 0.5
blob = sample(o, K)
# 2) torus knot ribbon (sound loop)
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete()
verts=[]; edges=[]
P,Q,R=3,5,1.15
for i in range(800):
    u=i/800*2*math.pi; r=R*(2+math.cos(Q*u)/1.0)/2.2
    verts.append((r*math.cos(P*u), r*math.sin(P*u), -0.9*math.sin(Q*u)/1.4))
me=bpy.data.meshes.new('k'); me.from_pydata(verts,[(i,(i+1)%800) for i in range(800)],[]); ko=bpy.data.objects.new('k',me); bpy.context.scene.collection.objects.link(ko)
bpy.context.view_layer.objects.active=ko; ko.select_set(True); bpy.ops.object.convert(target='CURVE'); ko.data.bevel_depth=0.22; ko.data.bevel_resolution=4; bpy.ops.object.convert(target='MESH')
knot = sample(ko, K)
with open(out,'wb') as f:
    for pts in (blob, knot):
        for p in pts: f.write(struct.pack('<3f', *p))
print('ok', len(blob), len(knot))
