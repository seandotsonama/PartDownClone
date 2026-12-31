import bpy
from mathutils import Vector, Quaternion
from pathlib import Path
from math import sin, pi, ceil
import json

root = Path(__file__).parent
cad = json.loads((root / "scene.json").read_text())
fps = 120
scale = 0.01
poses = {"fps": fps, "loads": {}}
scene = bpy.context.scene
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
scene.render.fps = fps
scene.gravity = (0, 0, -9810 * scale)
scene.frame_end = 721
bpy.ops.rigidbody.world_add()
world = scene.rigidbody_world
world.point_cache.frame_start = 1
world.point_cache.frame_end = scene.frame_end
world.substeps_per_frame = 10
world.solver_iterations = 24
world.use_split_impulse = True

def solid(key, pts, center, passive):
    data = bpy.data.meshes.new(key)
    data.from_pydata([v*scale for v in pts], [], [])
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
surfaces = {}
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
    surfaces[cell]={"floor":floor,"level":level,"edge":edge,"speed":speed}
    if guide is not None:
        surfaces[cell].update(normal=list(normal),contactPlane=guide)
    for index,start in enumerate(starts):
        tag=cell+str(index)
        start=Vector(start)
        assert abs(min((attitude@v).z for v in points)+start.z-level)<.1
        if guide is not None:
            hit=(guide-normal.dot(start))/(speed*normal.x)
            velocity=tangent*speed*tangent.x
            strike=start+Vector((speed*hit,0,0))
            exit_time=hit+(edge-strike.y-(attitude@pivot).y)/velocity.y
            assert hit>0 and exit_time>hit
            for dt in [0,exit_time-hit]:
                u=(strike+velocity*dt+attitude@contact-center).dot(tangent)
                assert span[0]+2<u<span[1]-2,(tag,u,span)
        else:
            hit=None
            velocity=Vector((speed,0,0))
            exit_time=(end-start.x-(attitude@pivot).x)/speed
        release=1+ceil(exit_time*fps)
        def carried(t):
            if hit is None or t<hit:return start+Vector((speed*t,0,0))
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
(root/'discharge.json').write_text(json.dumps(poses,separators=(',',':')))
