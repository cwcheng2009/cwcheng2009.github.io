# Two more Blender sculptures for the particle field: ink-drop crown splash, flying crane
import bpy, bmesh, random, struct, sys, math, bisect
from mathutils import Vector
out = sys.argv[-1]; K = 12000; random.seed(23)
bpy.ops.wm.read_factory_settings(use_empty=True)
def clear():
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
def sample(objs, k):
    dg = bpy.context.evaluated_depsgraph_get(); tris=[]
    for obj in objs:
        ev = obj.evaluated_get(dg); me = ev.to_mesh(); bm = bmesh.new(); bm.from_mesh(me)
        bmesh.ops.triangulate(bm, faces=bm.faces[:]); bm.transform(obj.matrix_world)
        tris += [[v.co.copy() for v in f.verts] for f in bm.faces]; bm.free(); ev.to_mesh_clear()
    areas=[((b-a).cross(c-a)).length/2 for a,b,c in tris]; cum=[]; s=0
    for a in areas: s+=a; cum.append(s)
    pts=[]
    for _ in range(k):
        i=bisect.bisect_left(cum, random.random()*s); a,b,c=tris[min(i,len(tris)-1)]
        r1,r2=random.random(),random.random()
        if r1+r2>1: r1,r2=1-r1,1-r2
        p=a+(b-a)*r1+(c-a)*r2; pts.append((p.x,p.z,-p.y))
    return pts
def mesh(name, verts, faces):
    me=bpy.data.meshes.new(name); me.from_pydata(verts,[],faces); o=bpy.data.objects.new(name,me); bpy.context.scene.collection.objects.link(o); return o
def tube(name, pts, radii, ring=10):
    vs=[];fs=[]; n=len(pts)
    for i,p in enumerate(pts):
        p=Vector(p); t=(Vector(pts[min(i+1,n-1)])-Vector(pts[max(i-1,0)])).normalized()
        a=t.cross(Vector((0,0,1))); a = a.normalized() if a.length>1e-4 else Vector((1,0,0)); b=t.cross(a)
        for j in range(ring):
            th=j/ring*2*math.pi; vs.append(tuple(p+(a*math.cos(th)+b*math.sin(th))*radii[i]))
    for i in range(n-1):
        for j in range(ring): fs.append((i*ring+j,i*ring+(j+1)%ring,(i+1)*ring+(j+1)%ring,(i+1)*ring+j))
    return mesh(name,vs,fs)
def sphere(loc,r):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r,location=loc,segments=16,ring_count=8); return bpy.context.object

# ---------- 1) ink-drop crown splash ----------
clear(); objs=[]
SP=18; vs=[];fs=[]; NU=180; NV=24
for i in range(NU):
    u=i/NU*2*math.pi; ph=(u*SP/(2*math.pi))%1.0
    spike=math.exp(-((ph-0.5)/0.12)**2)  # spikes between
    for j in range(NV):
        v=j/(NV-1); h=0.25+v*(0.9+0.75*spike)
        r=1.05+0.45*v*v+0.05*math.sin(u*7)
        vs.append((r*math.cos(u), r*math.sin(u), h-1.2))
for i in range(NU):
    for j in range(NV-1): fs.append((i*NV+j,((i+1)%NU)*NV+j,((i+1)%NU)*NV+j+1,i*NV+j+1))
objs.append(mesh('crown',vs,fs))
for k in range(SP):  # droplets flying off spike tips
    u=(k+0.5)/SP*2*math.pi; r=1.55+0.25*random.random(); h=0.6+0.5*random.random()
    objs.append(sphere((r*math.cos(u),r*math.sin(u),h-1.2+0.25),0.08+0.05*random.random()))
    objs.append(sphere(((r+0.35)*math.cos(u+0.05),(r+0.35)*math.sin(u+0.05),h-1.2+0.6),0.05))
# pool with ripple rings
vs=[];fs=[]; NR=40; NA=120
for i in range(NR):
    rr=1.0+i/(NR-1)*3.2
    for j in range(NA):
        a=j/NA*2*math.pi; vs.append((rr*math.cos(a),rr*math.sin(a),-1.0+0.08*math.sin(rr*5)*math.exp(-(rr-1)*0.5)))
for i in range(NR-1):
    for j in range(NA): fs.append((i*NA+j,i*NA+(j+1)%NA,(i+1)*NA+(j+1)%NA,(i+1)*NA+j))
pool=mesh('pool',vs,fs); 
crown=sample(objs, int(K*0.8)) + sample([pool], K-int(K*0.8))
# central Worthington jet + drop
clear(); jet=tube('jet',[(0,0,-1.0+t*0.12) for t in range(16)],[0.18*(1-t/18)+0.05 for t in range(16)])
drop=sphere((0,0,1.25),0.2)
jetpts=sample([jet,drop],1500); crown=crown[:K-1500]+jetpts

# ---------- 2) flying crane ----------
clear(); parts=[]
# body
bpy.ops.mesh.primitive_uv_sphere_add(radius=1,segments=24,ring_count=12); b=bpy.context.object; b.scale=(0.95,0.36,0.32); parts.append(b)
# neck: long, extended forward (cranes fly with neck straight)
neck=[(0.75+1.5*t, 0, 0.05+0.18*t-0.08*t*t) for t in [i/24 for i in range(25)]]
parts.append(tube('neck',neck,[0.17-0.11*i/24 for i in range(25)]))
hx,hz=neck[-1][0],neck[-1][2]
parts.append(sphere((hx+0.06,0,hz+0.02),0.11))
parts.append(tube('beak',[(hx+0.12+0.55*t,0,hz-0.04*t) for t in [i/8 for i in range(9)]],[0.045*(1-i/9)+0.006 for i in range(9)],6))
# long legs trailing well past the tail
for s_ in (-1,1):
    parts.append(tube('leg',[(-0.7-1.9*t,0.07*s_,-0.12-0.06*t) for t in [i/12 for i in range(13)]],[0.03]*13,6))
parts.append(tube('tail',[(-0.85-0.4*t,0,0.04) for t in [i/6 for i in range(7)]],[0.2*(1-i/8) for i in range(7)],10))
def wy(t): return 0.25+t*3.4
def wz(t): return 0.15+0.75*math.sin(t*math.pi*0.55)-0.25*max(0,t-0.75)   # arched wing, tips droop
for s_ in (-1,1):
    # inner wing (secondaries): broad
    vs=[];fs=[]; NS_,NC=36,12
    for i in range(NS_):
        t=i/(NS_-1)*0.72; lead=0.45-0.35*t; chord=1.45-0.55*t
        for j in range(NC):
            c=j/(NC-1); trail=0.12*math.sin(c*math.pi)*0 
            serr=0.12*(c>0.85)*(0.5+0.5*math.cos(t*90))   # ragged trailing edge
            vs.append((lead-c*(chord+serr), s_*wy(t), wz(t)+0.08*math.sin(c*math.pi)))
    for i in range(NS_-1):
        for j in range(NC-1): fs.append((i*NC+j,(i+1)*NC+j,(i+1)*NC+j+1,i*NC+j+1))
    parts.append(mesh('wing',vs,fs))
    # primaries: 7 separated finger feathers fanning from the wrist
    t0=0.72; wx=0.45-0.35*t0; wyy=wy(t0); wzz=wz(t0)
    for f in range(7):
        ang=math.radians(-8+f*9)      # fan backwards
        L=1.25-0.07*abs(f-2)
        vs=[];fs=[]; n=14
        for i in range(n):
            u=i/(n-1); w=0.11*(1-0.6*u)
            dx=-math.sin(ang)*L*u; dy=math.cos(ang)*L*u
            for side in (-1,1):
                vs.append((wx-0.15*f/6*1.0+dx+side*w*math.cos(ang)*-1*0, s_*(wyy+dy)+side*w*math.sin(ang)*0, wzz-0.25*u*u+side*0.0))
        # build as ribbon: offset in x for width
        vs=[]
        for i in range(n):
            u=i/(n-1); w=0.1*(1-0.55*u); dx=-math.sin(ang)*L*u; dy=math.cos(ang)*L*u
            cx_=wx-0.9*f/6+dx; cy_=wyy+dy; cz_=wzz-0.3*u*u
            vs.append((cx_+w, s_*cy_, cz_)); vs.append((cx_-w, s_*cy_, cz_))
        for i in range(n-1): fs.append((2*i,2*i+1,2*i+3,2*i+2))
        parts.append(mesh('prim',vs,fs))
crane=sample(parts,K)
# center and scale crane to ~ same size as other sculptures
cx=sum(p[0] for p in crane)/K; cy=sum(p[1] for p in crane)/K; cz=sum(p[2] for p in crane)/K
crane=[((x-cx)*0.85,(y-cy)*0.85+0.2,(z-cz)*0.85) for x,y,z in crane]
with open(out,'wb') as f:
    for pts in (crown, crane):
        for p in pts: f.write(struct.pack('<3f',*p))
print('ok',len(crown),len(crane))
