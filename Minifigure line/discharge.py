import bpy, bmesh
from mathutils import Vector, Quaternion
from pathlib import Path
from math import sin, pi, ceil, asin, cos, exp
from mathutils.bvhtree import BVHTree
import json

root = Path(__file__).parent
cad = json.loads((root / "scene.json").read_text())
fps = 120
scale = 0.01
poses = {"fps": fps, "loads": {}}

def start_world(frames,steps,iterations):
    scene = bpy.context.scene
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)
    scene.render.fps = fps
    scene.gravity = (0, 0, -9810 * scale)
    scene.frame_end = frames
    bpy.ops.rigidbody.world_add()
    world = scene.rigidbody_world
    world.point_cache.frame_start = 1
    world.point_cache.frame_end = scene.frame_end
    world.substeps_per_frame = steps
    world.solver_iterations = iterations
    world.use_split_impulse = True
    return scene

scene=start_world(721,10,24)

def solid(key, pts, center, passive, faces=()):
    data = bpy.data.meshes.new(key)
    data.from_pydata([v*scale for v in pts], [], faces)
    data.update()
    obj = bpy.data.objects.new(key, data)
    scene.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    obj.location = center*scale
    obj.rotation_mode = 'QUATERNION'
    bpy.ops.rigidbody.object_add()
    body = obj.rigid_body
    body.type = 'PASSIVE' if passive else 'ACTIVE'
    body.collision_shape = 'CONVEX_HULL'
    body.use_margin = True
    body.collision_margin = .004
    body.friction = .52 if passive else .55
    body.restitution = .39 if passive else .52
    body.linear_damping = .08
    body.angular_damping = .73
    body.use_deactivation = True
    return obj

def vertices(n):
    raw = cad["geom"][n][0]
    return [Vector(raw[k:k+3]) for k in range(0, len(raw), 3)]

def die(name,x,y=0,z=0):
    return [p+Vector(loc)-Vector((x,y,z)) for L,key,_,n,loc,*rest in cad["instances"]
            if L == 'P' and key.split('__')[0] == name for p in vertices(n)]

profiles = {
 'A': die("head",0),
 'B': die("torso",130)+die("arm0",98.5,0,-5)+die("arm1",161.5,0,-5)+die("hand0",318.5,0,6.5)+die("hand1",281.5,0,6.5),
 'C': die("hip",440)+die("leg0",376.5)+die("leg1",503.5),
 'E': [Vector((s*(2+56*sin(pi*j/18)**.39*min(1,3.1*sin(pi*i/20))),303*(j/18-.5),303*(i/20-.5))) for i in range(21) for j in range(19) for s in [-1,1]]
}
targets = []
surfaces = {'D':{'speed':335,'ramp':.2,'travel':372}}

def distance(cell,t):
    belt=surfaces[cell]
    ramp=belt['ramp']
    def drive(t):
        u=max(0,t)/ramp
        return t-ramp/2 if u>=1 else ramp*u**3*(1-u/2)
    speed=belt['speed']
    return speed*(drive(t)-drive(t-belt['travel']/speed) if 'travel' in belt else drive(t))

for cell, speed, starts, origin, pitch in [
    ('A',410,[(-150+112*s,0,932) for s in [-1,0,1]],(0,0,22),pi),
    ('B',535,[(610,-110,918),(610,114,918)],(0,0,28),-pi/2),
    ('C',654,[(-773,-242,927)]+[(-595+214*(i//2),-135 if i%2==0 else -242,927) for i in range(11)],(0,-2,42),0),
    ('E',406,[(4022,0,575)],(0,0,0),0)
]:
    offset=Vector((0,5000*'ABCE'.index(cell),0))
    pivot=Vector(origin)
    attitude=Quaternion((0,1,0),-pi/2) if cell=='E' else Quaternion((1,0,0),pitch)
    points=profiles[cell]
    guide=None
    for L,key,src,n,loc,_,jt,axis,along,limits in cad["instances"]:
        if cell!=L:continue
        if key.split('__')[0] not in {'bin','strip','band','support',cell.lower()+'drum1'}:continue
        pts=vertices(n)
        solid(cell+key,pts,Vector(loc)+offset,True)
        if key=='band__1':
            edge=min(v.y for v in pts)+loc[1]
            end=max(v.x for v in pts)+loc[0]
            level=max(v.z for v in pts)+loc[2]
        if key=='strip__1':
            tangent=Vector(along).normalized()
            normal=Vector((-tangent.y,tangent.x,0))
            face=min((v+Vector(loc)).dot(normal) for v in pts)
            guide=face-max((attitude@v).dot(normal) for v in points)
            span=[min(v.dot(tangent) for v in pts),max(v.dot(tangent) for v in pts)]
            center=Vector(loc)
            contact=max(points,key=lambda v:(attitude@v).dot(normal))
        if key=='bin__10':floor=max(v.z for v in pts)+loc[2]
    surfaces[cell]={"floor":floor,"level":level,"edge":edge,"speed":speed,"ramp":.4}
    if guide is not None:
        surfaces[cell].update(normal=list(normal),contactPlane=guide)
    for index,start in enumerate(starts):
        tag=cell+str(index)
        start=Vector(start)
        assert abs(min((attitude@v).z for v in points)+start.z-level)<.1
        lag=surfaces[cell]['ramp']/2
        if guide is not None:
            hit=lag+(guide-normal.dot(start))/(speed*normal.x)
            velocity=tangent*speed*tangent.x
            strike=start+Vector((distance(cell,hit),0,0))
            exit_time=hit+(edge-strike.y-(attitude@pivot).y)/velocity.y
            assert hit>0 and exit_time>hit
            for dt in [0,exit_time-hit]:
                u=(strike+velocity*dt+attitude@contact-center).dot(tangent)
                assert span[0]+2<u<span[1]-2,(tag,u,span)
        else:
            hit=None
            velocity=Vector((speed,0,0))
            exit_time=lag+(end-start.x-(attitude@pivot).x)/speed
        release=1+ceil(exit_time*fps)
        def carried(t):
            if hit is None or t<hit:return start+Vector((distance(cell,t),0,0))
            return strike+velocity*(t-hit)
        obj=solid(tag,[p-pivot for p in points],start+offset+attitude@pivot,False)
        body=obj.rigid_body
        if cell=='A':
            body.angular_damping=.999
            body.linear_damping=.82
            body.deactivate_linear_velocity=.12
            body.deactivate_angular_velocity=.65
        body.mass={'A':.01,'B':.035,'C':.045,'E':.17}[cell]
        obj.rotation_quaternion=attitude
        for frame in range(1,release+1):
            obj.location=(carried((frame-1)/fps)+offset+attitude@pivot)*scale
            obj.keyframe_insert(data_path="location",frame=frame)
        body.kinematic=True
        body.keyframe_insert(data_path="kinematic",frame=1)
        body.keyframe_insert(data_path="kinematic",frame=release)
        body.kinematic=False
        body.keyframe_insert(data_path="kinematic",frame=release+1)
        sample={"contact":hit,"release":(release-1)/fps,"speed":speed,"poses":[]}
        poses["loads"][tag]=sample
        targets.append((obj,offset,pivot,sample))
poses["belts"]=surfaces
for frame in range(1,scene.frame_end+1):
    scene.frame_set(frame)
    dg=bpy.context.evaluated_depsgraph_get()
    for obj,offset,origin,sample in targets:
        mat=obj.evaluated_get(dg).matrix_world
        q=mat.to_quaternion()
        p=mat.translation/scale-offset-q@origin
        sample["poses"].append([round(x,5) for x in [*p,q.x,q.y,q.z,q.w]])
for tag,sample in poses['loads'].items():
    i=round(sample['release']*fps)
    v=sample["poses"]
    print(tag,sample["contact"],sample["release"],'at edge',v[i][:3],v[i+12][:3],'final',v[-1][:3])

bpy.ops.wm.read_factory_settings(use_empty=True)
scene=start_world(1365,15,30)
poses['kit']={}
def shell(name,pts,faces,center=(0,0,0)):
    obj=solid(name,pts,Vector(center),True,faces)
    obj.rigid_body.collision_shape='MESH'
    obj.rigid_body.collision_margin=.004
    obj.rigid_body.restitution=.08
    obj.rigid_body.friction=.76
    return obj
for L,key,src,n,loc,*tail in cad['instances']:
    if (L=='D' and key in ['band__1','ddrum1__1']) or (L=='E' and key.startswith('chute__')):
        obj=solid(key,vertices(n),Vector(loc),True)
        obj.rigid_body.friction=.09
        obj.rigid_body.restitution=.1
        obj.rigid_body.collision_margin=.0005
        if key=='ddrum1__1':
            obj.rigid_body.kinematic=True
            obj.rigid_body.friction=.55
            for j in range(160):
                obj.rotation_quaternion=Quaternion((0,1,0),distance('D',j/fps)/42)
                obj.keyframe_insert(data_path='rotation_quaternion',frame=j+1)
    if L=='E' and key.startswith('forming__'):
        index=cad['geom'][n][1]
        shell(key,vertices(n),[index[i:i+3] for i in range(0,len(index),3)],loc)
def clamp(v):
    return min(1,max(0,v))
def pouch_pose(t):
    run=(t-93.72)*fps
    if run>=0:
        data=poses['loads']['E0']['poses']
        k=int(run)
        def pose(p):
            return Vector(p[:3]), Quaternion((p[6],*p[3:6])).normalized()
        a,q=pose(data[k])
        b,r=pose(data[k+1])
        return a.lerp(b,run-k),q.slerp(r,run-k)
    u=clamp((t-92.44)/1.28)
    k=u**3*(10-15*u+6*u*u)
    return Vector((3900+122*k,0,748.5-173.5*k)),Quaternion((0,1,0),-pi/2*k)
R=687/(2*pi)
walls=[]
def skin(name,rows):
    verts=[]
    faces=[]
    for i,(z,rx,ry,fold) in enumerate(rows):
        for j in range(48):
            a=2*pi*(j/48-.5)
            x=rx*cos(a)*(1-fold)+(.78 if cos(a)>=0 else -.78)*fold
            y=ry*sin(a)*(1-fold)+asin(sin(a))/(pi/2)*168.5*fold
            verts.append(Vector((x,y,z)))
            if i:
                l=i*48+j
                r=i*48+(j+1)%48
                faces.extend([(l-48,r-48,r),(l-48,r,l)])
    if name in ('top','bag'):walls.append(BVHTree.FromPolygons(verts,faces,all_triangles=True))
    return shell(name,verts,faces)
def neck(z):
    u=clamp((z-900)/225)
    return (z,R-51*(1-u),151.5+(R-151.5)*u,0)
skin('neck',[neck(900+370*i/48) for i in [0,29,30,48]]).location.x=3900*scale
for end in [False,True]:
    rows=[]
    for i in (range(42,53) if end else [*range(14),42]):
        z=303*(i/52-.5)
        fold=clamp((64-151.5+z)/40) if end else clamp((72-151.5-z)/48)
        rows.append((z,R-51,151.5,fold))
    if not end:rows.append((151.5,R-51,151.5,0))
    obj=skin('top' if end else 'bag',rows)
    skin_gap=obj.rigid_body.collision_margin/scale
    obj.rigid_body.kinematic=True
    for j in range(scene.frame_end):
        t=87.64+j/fps
        pos,rot=pouch_pose(t)
        if end:pos.z+=1400*clamp((91.68-t)/.65)
        obj.location=pos*scale
        obj.rotation_quaternion=rot
        obj.keyframe_insert(data_path='location',frame=j+1)
        obj.keyframe_insert(data_path='rotation_quaternion',frame=j+1)
bodies=[]
for i,(name,pts,x,y,pivot) in enumerate([
        ('head',profiles['A'],-108,39,(0,0,22)),
        ('upper',profiles['B'],1,39,(0,0,28)),
        ('lower',profiles['C'],103,39,(0,-2,42)),
        ('base',die('base',630),-53,-47,(0,0,5)),
        ('hood',die('hood',755),51,-47,(0,-1,25))]):
    pivot=Vector(pivot)
    q=Quaternion((0,0,1),pi)
    bottom=min(v.z for v in pts)
    entry=Vector((3389+x,y,1845-bottom))
    hull=bmesh.new()
    for v in pts:hull.verts.new(v-pivot)
    bmesh.ops.convex_hull(hull,input=list(hull.verts))
    corners=[v.co.copy() for v in hull.verts if v.link_faces]
    obj=solid(name,corners,entry+q@pivot,False)
    hull.free()
    obj.rotation_quaternion=q
    body=obj.rigid_body
    body.kinematic=True
    body.mass=[.01,.035,.045,.016,.015][i]
    body.collision_margin=.0015
    body.friction=.58
    body.restitution=.12
    body.angular_damping=.985
    body.deactivate_linear_velocity=.12
    body.deactivate_angular_velocity=.6
    foot=max(abs(v.x) for v in pts if v.z-bottom<.0003)
    lo,hi=0,1
    for _ in range(40):
        u=(lo+hi)/2
        if 72*u**3*(10-15*u+6*u*u)<foot:lo=u
        else:hi=u
    belt=surfaces['D']
    release=int(((3545+(foot if name=='head' else 0)-entry.x)/belt['speed']+belt['ramp']/2)*fps)
    for j in range(release+1):
        obj.location=(entry+Vector((distance('D',j/fps),0,0))+q@pivot)*scale
        obj.keyframe_insert(data_path='location',frame=j+1)
    body.keyframe_insert(data_path='kinematic',frame=release+1)
    body.kinematic=False
    body.keyframe_insert(data_path='kinematic',frame=release+2)
    sample={'gate':.33+.23*u,'pad':-bottom,'radius':max(v.length for v in pts),'release':release/fps,'poses':[]}
    poses['kit']['K01.'+name]=sample
    bodies.append((obj,pivot,sample))
for frame in range(1,scene.frame_end+1):
    scene.frame_set(frame)
    dg=bpy.context.evaluated_depsgraph_get()
    for obj,pivot,sample in bodies:
        mat=obj.evaluated_get(dg).matrix_world
        q=mat.to_quaternion()
        p=mat.translation/scale-q@pivot
        sample['poses'].append([round(x,6) for x in [*p,q.x,q.y,q.z,q.w]])

gain=1-exp(-1/(fps*.025))
for obj,pivot,sample in bodies:
    margin=obj.rigid_body.collision_margin/scale
    points=[v.co/scale for v in obj.data.vertices]
    previous=None
    for j,pose in enumerate(sample['poses']):
        t=87.64+j/fps
        if t<93.72+poses['loads']['E0']['release']:continue
        base,rot=pouch_pose(t)
        rot.normalize()
        inv=rot.inverted()
        q=Quaternion((pose[6],*pose[3:6])).normalized()
        center=inv@(Vector(pose[:3])-base+q@pivot)
        local=(inv@q).normalized()
        if previous:
            p0,q0=previous
            quiet=all((center-p0+local@v-q0@v).length<margin for v in points)
            if quiet and any(tree.find_nearest(center+local@v,margin+skin_gap)[0] is not None for tree in walls for v in points):
                center=p0.lerp(center,gain)
                local=q0.slerp(local,gain).normalized()
                q=(rot@local).normalized()
                p=base+rot@(center-local@pivot)
                sample['poses'][j]=[round(x,6) for x in [*p,q.x,q.y,q.z,q.w]]
        previous=center,local

(root/'discharge.json').write_text(json.dumps(poses,separators=(',',':')))
