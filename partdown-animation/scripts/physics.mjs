import {Box3, Quaternion, Vector3} from 'three'

const axes=['x','y','z']
export const overlapLimit=1

function crosses(a,b,c,d,tolerance) {
  if (!a || !b) return false
  for (const k of axes) {
    if (Math.max(a.max[k],c.max[k])<=Math.min(b.min[k],d.min[k])+tolerance ||
        Math.max(b.max[k],d.max[k])<=Math.min(a.min[k],c.min[k])+tolerance) return false
  }
  if (axes.every(k=>Math.min(a.max[k]-b.min[k],b.max[k]-a.min[k])>tolerance)) return false
  let start=0, end=1
  for (const axis of axes) {
    for (const [from,to] of [
      [a.max[axis]-b.min[axis],c.max[axis]-d.min[axis]],
      [b.max[axis]-a.min[axis],d.max[axis]-c.min[axis]]
    ]) {
      if (Math.max(from,to)<=tolerance) return false
      if (from<=tolerance) start=Math.max(start,(tolerance-from)/(to-from))
      if (to<=tolerance) end=Math.min(end,(tolerance-from)/(to-from))
    }
  }
  return start<end
}

function projectedGap(a,b) {
  const directions=entry=>[new Vector3(1,0,0),new Vector3(0,1,0),new Vector3(0,0,1)]
    .map(v=>v.applyQuaternion(entry.rotation))
  const x=directions(a),y=directions(b)
  const center=b.box.getCenter(new Vector3()).sub(a.box.getCenter(new Vector3()))
  const best=new Vector3()
  let gap=-Infinity
  function project(axis) {
    if (axis.lengthSq()<1e-12) return
    axis.normalize()
    if (axis.dot(center)<0) axis.negate()
    let high=-Infinity,low=Infinity
    const p=a.current,q=b.current
    for (let i=0;i<p.length;i+=3) high=Math.max(high,p[i]*axis.x+p[i+1]*axis.y+p[i+2]*axis.z)
    for (let i=0;i<q.length;i+=3) low=Math.min(low,q[i]*axis.x+q[i+1]*axis.y+q[i+2]*axis.z)
    if (low-high>gap) {gap=low-high;best.copy(axis)}
  }
  for (const axis of [center,...x,...y,...x.flatMap(u=>y.map(v=>u.clone().cross(v)))]) {
    project(axis)
    if (gap>=0) return gap
  }
  for (let step=.5;gap< -overlapLimit&&step>.0001;step/=2) {
    const n=best.clone()
    const u=(Math.abs(n.z)<.8?new Vector3(0,0,1):new Vector3(1,0,0)).cross(n).normalize()
    const v=n.clone().cross(u)
    for (let i=0;i<12&&gap< -overlapLimit;i++) {
      const angle=i*Math.PI/6
      project(n.clone().addScaledVector(u,step*Math.cos(angle)).addScaledVector(v,step*Math.sin(angle)))
    }
  }
  return gap
}

function wallClearance(part,wall,axis,facing) {
  const vertices=entry=>Array.from({length:entry.current.length/3},(_,i)=>new Vector3().fromArray(entry.current,3*i))
  const triangles=(entry,visit)=>{
    const index=entry.mesh.geometry.index?.array
    const n=index?.length??entry.current.length/3
    for (let i=0;i<n;i+=3) visit(index?.[i]??i,index?.[i+1]??i+1,index?.[i+2]??i+2,i/3)
  }
  const surface=vertices(wall),center=new Vector3()
  for (const v of surface) center.add(v)
  center.divideScalar(surface.length)
  let points=vertices(part)
  if (axis) {
    let lo=Infinity,hi=-Infinity
    for (const v of surface) {
      const h=axis.dot(v)
      lo=Math.min(lo,h)
      hi=Math.max(hi,h)
    }
    const original=points,heights=original.map(v=>axis.dot(v))
    points=original.filter((v,i)=>heights[i]>=lo&&heights[i]<=hi)
    const clip=(i,j)=>{
      const a=heights[i],b=heights[j]
      for (const h of [lo,hi]) if ((h-a)*(h-b)<0)
        points.push(original[i].clone().lerp(original[j],(h-a)/(b-a)))
    }
    if (points.length!==original.length) triangles(part,(a,b,c)=>{clip(a,b);clip(b,c);clip(c,a)})
    if (!points.length) return null
  }
  const n=new Vector3(),edge=new Vector3()
  let gap=Infinity,crossed=false
  triangles(wall,(i,j,k,face)=>{
    const a=surface[i]
    n.subVectors(surface[j],a).cross(edge.subVectors(surface[k],a)).normalize()
    if (!n.lengthSq()||axis&&Math.abs(n.dot(axis))>1-1e-8) return
    const side=n.dot(center)-n.dot(a)
    facing[face]??=Math.sign(side)
    if (Math.abs(side)<1e-9||Math.sign(side)!==facing[face]) crossed=true
    if (side<0) n.negate()
    const plane=n.dot(a)
    let far=-Infinity
    for (const v of points) {
      const d=n.dot(v)-plane
      gap=Math.min(gap,d)
      far=Math.max(far,d)
    }
    if (far<0) crossed=true
  })
  return {gap,crossed}
}

export function verifyMotion(root,model,inspection=false) {
  const {duration,stages,highlights,physics}=model
  const {hz=60,tolerance,maxTravel,events,inspect,expected,inventory,refine,active,cutaway,
         faults=[],trajectories={},rollers={},transfers,containment,ramps}=inspection?{tolerance:0,transfers:[],containment:[],ramps:[]}:physics??{}
  if (!Number.isFinite(duration)||duration<=0) throw Error('Invalid cycle duration')
  if (!inspection && (!Number.isFinite(hz)||hz<60||!Number.isFinite(tolerance)||tolerance<0||
      !Number.isFinite(maxTravel)||maxTravel<=0||!Array.isArray(events)||!Array.isArray(inventory)||
      typeof inspect!=='function'||typeof expected!=='function'||!Array.isArray(faults)||!faults.length))
    throw Error('Missing or invalid scene physics checks. See the viewer contract in references/run.md.')
  if (!Array.isArray(transfers)||!Array.isArray(containment)||!Array.isArray(ramps))
    throw Error('Declare transfers, containment and ramps for this scene. See references/run.md.')

  const bodies=new Map()
  root.traverse(o=>{
    if (!o.isMesh) return
    if (!o.name||bodies.has(o.name)) throw Error('Missing or duplicate mesh ID: '+o.name)
    if (o.isInstancedMesh) throw Error('Validate each instance separately: '+o.name)
    const n=o.geometry.attributes.position.count*3
    bodies.set(o.name,{mesh:o,box:new Box3(),previous:new Float64Array(n),current:new Float64Array(n),
                       rotation:new Quaternion(),lastRotation:new Quaternion()})
  })
  if (!bodies.size) throw Error('No physical meshes to check')
  if (!inspection && (inventory.length!==bodies.size||new Set(inventory).size!==bodies.size||
      inventory.some(id=>!bodies.has(id)))) throw Error('Physical inventory does not match the declared mesh IDs')
  const boundaries=new Set([0,duration,...stages.map(s=>s[0]),...(highlights??[]).flatMap(s=>s.slice(0,2)),
                            ...(events??[]),...faults.map(f=>f.at)])
  const times=new Set(),audit=new Set(),cache=new Map()
  const point=new Vector3(),previousPoint=new Vector3(),rotation=new Quaternion()
  const vector=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite)
  function probesAt(at,step) {
    boundaries.add(at)
    const probes=[-2,-1,0,1,2].map(i=>at+i*step)
    for (const t of probes) times.add(t)
    return probes
  }
  function velocityAt(positions,side,step) {
    return positions[2].clone().multiplyScalar(-3).addScaledVector(positions[2+side],4)
      .sub(positions[2+2*side]).multiplyScalar(side/(2*step))
  }
  const drives=ramps.map(({start,end,speed,rollers:ids,loads})=>{
    const step=Math.min(.002,1/hz,(end-start)/10)
    if (![start,end].every(Number.isFinite)||start>=end||start<2*step||end+2*step>duration||
        typeof speed!=='function'||!Array.isArray(ids)||!ids.length||new Set(ids).size!==ids.length||
        ids.some(id=>!Object.hasOwn(rollers,id))||!loads||Object.getPrototypeOf(loads)!==Object.prototype)
      throw Error('Invalid conveyor ramp at '+start)
    const parts=Object.entries(loads)
    if (parts.some(([id,contact])=>!bodies.has(id)||ids.includes(id)||typeof contact!=='string'||!contact))
      throw Error('Invalid driven load on '+ids[0])
    const checks=[start,(start+end)/2,end].map(at=>({probes:probesAt(at,step),target:speed(at),positions:[]}))
    const [a,b,c]=checks.map(check=>check.target)
    if (![a,b,c].every(Number.isFinite)||(b-a)*(c-b)<=0) throw Error('Invalid ramp speeds on '+ids[0])
    return {start,end,ids,parts,speed,step,checks,origins:new Map()}
  })
  const handoffs=transfers.map(({part,at,step,center=[0,0,0],velocity,speedTolerance,support,receiver,impact})=>{
    if (!bodies.has(part)||!Number.isFinite(at)||!Number.isFinite(step)||step<=0||step>1/hz||
        at-2*step<0||at+2*step>duration||!vector(center)||!vector(velocity)||
        !Number.isFinite(speedTolerance)||speedTolerance<0||support!==undefined&&typeof support!=='function'||
        receiver!==undefined&&(typeof receiver!=='string'||!receiver)||
        impact!==undefined&&(!impact?.contact||!vector(impact.velocity))) throw Error('Invalid transfer '+part)
    return {part,at,center,velocity,speedTolerance,support,receiver,impact,step,probes:probesAt(at,step),positions:[]}
  })
  function releaseOf(id,t) {
    return handoffs.find(h=>h.part===id&&Math.abs(t-h.at)<1e-8)
  }
  let cachedPoses=0,auditEnd=duration,peakRestSpeed=0
  function restSpeed(part,distance,seconds,limit,t) {
    if (seconds<1e-8&&distance<1e-9) return
    const speed=distance/seconds
    if (!Number.isFinite(speed)||speed>=2||speed>limit+1e-7)
      throw Error('Unsettled loose item '+part+' speed '+speed+' mm/s at '+t+' s')
    peakRestSpeed=Math.max(peakRestSpeed,speed)
  }
  function addPose(id,track,i,t,wall) {
    const p=track.poses[i]
    if (!Array.isArray(p)||p.length!==7||!p.every(Number.isFinite)||Math.abs(Math.hypot(...p.slice(3))-1)>.001)
      throw Error('Invalid cached pose '+id+' frame '+i)
    if (!cache.has(t)) cache.set(t,[])
    cache.get(t).push({id,track,i,wall})
    times.add(t)
    cachedPoses++
  }
  const enclosures=containment.map(({part,wall,start,end,axis,loose,seal,measure})=>{
    if (part===wall||!bodies.has(part)||!bodies.has(wall)||![start,end].every(Number.isFinite)||
        start<0||end>duration||start>=end||axis!==undefined&&(!vector(axis)||!axis.some(x=>x!==0))||
        measure!==undefined&&typeof measure!=='function') throw Error('Invalid enclosure '+part)
    boundaries.add(start)
    boundaries.add(end)
    const moves=[]
    if (loose!==false) {
      if (!loose||!Number.isFinite(loose.settle)||loose.settle<start||end-loose.settle<.05-1e-9||
          !Number.isFinite(loose.restSpeed)||loose.restSpeed<0||loose.restSpeed>2||
          !Array.isArray(loose.contacts)||!loose.contacts.length||loose.saved===undefined)
        throw Error('Missing loose item checks '+part)
      boundaries.add(loose.settle)
      boundaries.add(Math.max(loose.settle,end-.05))
      if (loose.saved!==null) {
        const track=loose.saved
        const {start:at,fps,poses}=track
        if (!Number.isFinite(at)||at<0||!Number.isFinite(fps)||fps<=0||!Array.isArray(poses)||poses.length<2)
          throw Error('Invalid loose item cache '+part)
        const finish=at+(poses.length-1)/fps
        if (!Number.isFinite(finish)||finish-Math.max(at,loose.settle)<.05-1e-9||finish>end+1e-9&&end!==duration)
          throw Error('Incomplete cached settling window '+part)
        boundaries.add(at)
        boundaries.add(finish-.05)
        boundaries.add(finish)
        end=Math.max(end,finish)
        auditEnd=Math.max(auditEnd,end)
        for (let i=0;i<poses.length;i++) addPose(part,track,i,at+i/fps,wall)
      }
      const windows=loose.moves
      if (!Array.isArray(windows)||start<loose.settle&&!windows.length) throw Error('Missing loose motion '+part)
      for (const [from,to] of windows) {
        if (!(from>=start&&from<to&&to<=loose.settle)) throw Error('Invalid loose motion '+part)
        boundaries.add(from)
        boundaries.add(to)
        moves.push({from,to,moved:false})
      }
    }
    if (seal!==undefined) {
      if (typeof seal.clearance!=='function'||!(seal.start>=start&&seal.start<seal.end&&seal.end<=end))
        throw Error('Invalid seal interval '+part)
      boundaries.add(seal.start)
      boundaries.add(seal.end)
    }
    return {part,wall,start,end,axis,loose,seal,measure,moves,seen:false,facing:[]}
  })
  for (const [id,track] of Object.entries(trajectories)) {
    const {start,fps,poses,release,impact,maxSpeed,restSpeed,contact,floor}=track
    if (!bodies.has(id)||!bodies.has(floor)||floor===id||!contact||!Number.isFinite(start)||start<0||
        !Number.isFinite(fps)||fps<=0||!Number.isFinite(maxSpeed)||maxSpeed<=0||
        !Number.isFinite(restSpeed)||restSpeed<0||restSpeed>=maxSpeed||
        !Array.isArray(poses)||!Number.isInteger(release)||!Number.isInteger(impact)||
        release<0||release>=impact||impact>=poses.length-1||start+(poses.length-1)/fps>duration+1e-9)
      throw Error('Invalid discharge trajectory '+id)
    const at=start+release/fps
    const handoff=releaseOf(id,at)
    if (at>0&&!handoff?.support&&!handoff?.impact) throw Error('Missing cached transfer '+id)
    const body=bodies.get(id).mesh
    let radius=0
    for (let i=0;i<body.geometry.attributes.position.count;i++)
      radius=Math.max(radius,body.getVertexPosition(i,point).length())
    for (const [i,p] of poses.entries()) {
      const t=Math.min(duration,start+i/fps)
      addPose(id,track,i,t)
      if (i) {
        const last=poses[i-1]
        const speed=point.fromArray(p).distanceTo(new Vector3().fromArray(last))*fps
        const angle=rotation.fromArray(last,3).normalize().angleTo(new Quaternion().fromArray(p,3).normalize())
        const settling=i>Math.max(impact,poses.length-1-Math.ceil(fps*.05))
        if (speed>maxSpeed||settling&&speed+radius*angle*fps>restSpeed+1e-6)
          throw Error('Invalid cached speed '+id+' frame '+i)
      }
      if (i===0||i===release||i===impact||i===poses.length-1) boundaries.add(t)
    }
    if (poses[impact][2]>=poses[release][2]) throw Error('No drop before impact for '+id)
  }
  for (const t of boundaries) {
    if (!Number.isFinite(t)||t<0||t>auditEnd) throw Error('Event outside the cycle: '+t)
    for (const offset of [-1e-5,0,1e-5]) audit.add(Math.min(auditEnd,Math.max(0,t+offset)))
  }
  for (const t of audit) times.add(t)
  for (let i=0;i<auditEnd*hz;i++) times.add(i/hz)
  model.update(0)
  root.updateMatrixWorld(true)
  const surfaceTravel=new Map()
  let peakDriveError=0
  function driveError(id,error,t) {
    if (!Number.isFinite(error)||error>=1) throw Error('Drive velocity '+id+' error '+error+' mm/s at '+t+' s')
    peakDriveError=Math.max(peakDriveError,error)
  }
  const drums=Object.entries(rollers).map(([id,r])=>{
    const mesh=bodies.get(id)?.mesh,base=bodies.get(r.support)?.mesh
    const {axis,center,normal,direction,radius,travel}=r
    if (!mesh||r.support!==undefined&&!base||mesh===base||!Number.isFinite(radius)||radius<=0||
        typeof travel!=='function'||![axis,center,normal,direction].every(v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite)))
      throw Error('Invalid roller '+id)
    const localAxis=new Vector3(...axis).normalize(),origin=new Vector3(...center)
    const n=new Vector3(...normal).normalize(),tangent=new Vector3(...direction).normalize()
    const relative=()=>base?base.matrixWorld.clone().invert().multiply(mesh.matrixWorld):mesh.matrixWorld
    const rest=relative().clone(),fixed=origin.clone().applyMatrix4(rest)
    const axle=localAxis.clone().transformDirection(rest)
    let outer=0
    for (let i=0;i<mesh.geometry.attributes.position.count;i++) {
      mesh.getVertexPosition(i,point).applyMatrix4(rest).sub(fixed)
      outer=Math.max(outer,point.addScaledVector(axle,-point.dot(axle)).length())
    }
    if (Math.abs(outer-radius)>tolerance+1e-6) throw Error('Incorrect roller radius '+id)
    const sign=axle.clone().cross(n).dot(tangent),initial=travel(0)
    if (!Number.isFinite(initial)||Math.abs(Math.abs(sign)-1)>1e-6) throw Error('Invalid roller contact direction '+id)
    const runs=drives.filter(run=>run.ids.includes(id)).sort((a,b)=>a.start-b.start)
    if (runs.some((run,i)=>i&&run.start<runs[i-1].end)) throw Error('Overlapping ramps on '+id)
    let previous=0,lastTime=0,steady
    return (t,boxes,forward)=>{
      const m=relative(),distance=travel(t)-initial
      const turn=m.clone().multiply(rest.clone().invert())
      const surface=n.clone().applyAxisAngle(axle,Math.sign(sign)*distance/radius)
      const actual=n.clone().transformDirection(turn)
      if (!boxes.has(id)||!Number.isFinite(distance)||origin.clone().applyMatrix4(m).distanceTo(fixed)>tolerance||
          localAxis.clone().transformDirection(m).distanceTo(axle)>1e-6||
          actual.distanceTo(surface)*radius>Math.min(tolerance,.006)+1e-7)
        throw Error('Roller axis or surface travel mismatch '+id+' at '+t+' s')
      const offset=Math.atan2(axle.dot(surface.clone().cross(actual)),surface.dot(actual))*Math.sign(sign)*radius
      surfaceTravel.set(id,distance+offset)
      if (forward) {
        if (Math.abs(distance-previous)>Math.min(maxTravel,radius*Math.PI/2))
          throw Error('Unresolved roller travel '+id+' at '+t+' s. Increase the sample rate')
        if (t-lastTime>1e-8) {
          const mid=(t+lastTime)/2,run=runs.find(r=>r.start<=mid&&mid<=r.end)
          const v=(distance-previous)/(t-lastTime)
          if (run) {
            const mean=(run.speed(lastTime)+4*run.speed(mid)+run.speed(t))/6
            driveError(id,Math.abs(v-mean),t)
            steady=run.speed(run.end)
          } else {
            steady??=v
            if (Math.abs(v-steady)>=1) throw Error('Undeclared speed change on '+id+' at '+t+' s')
          }
        }
        lastTime=t
        previous=distance
      }
    }
  })

  let changesContact=false,firstContacts,peakWallOverlap=0,peakVelocityError=0
  let peak=0,pairs=0,contacts=0,flights=0,samples=0,subdivisions=0,relativePeak=0
  let prior=new Map(),completed=new Set(),probe,rigid=new Map(),joins={}
  const observed=new Set(),snapshots=new Map(),releases=new Map()
  function sample(t,forward=false,required=[]) {
    const fail=reason=>{throw Error(reason+' at '+t+' s')}
    root.updateMatrixWorld(true)
    const boxes=new Map(),transforms=[]
    let first=0,second=0
    root.traverse(o=>{
      if (!o.isMesh) return
      const id=o.name,entry=bodies.get(id)
      if (!entry||entry.mesh!==o) fail('Unexpected or substituted mesh '+id)
      const materials=Array.isArray(o.material)?o.material:[o.material]
      let visible=o.visible&&materials.some(m=>m.visible&&(!m.transparent||m.opacity>0))
      for (let p=o.parent;p;p=p.parent) visible=visible&&p.visible
      const present=active?active(id,t):true,hidden=cutaway?cutaway(id,t):false
      if (typeof present!=='boolean'||typeof hidden!=='boolean'||hidden&&!present||visible!==(present&&!hidden))
        fail('Visibility mismatch for '+id)
      if (forward&&present&&entry.exited) fail('Reappeared after exit '+id)
      transforms.push([id,present,visible,...o.matrixWorld.elements])
      const {box,previous,current}=entry
      const count=o.geometry.attributes.position.count
      if (!count||count*3!==previous.length) fail('Geometry changed vertex count for '+id)
      box.makeEmpty()
      let travel=0
      for (let i=0;i<count;i++) {
        o.getVertexPosition(i,point).applyMatrix4(o.matrixWorld)
        box.expandByPoint(point)
        point.toArray(current,3*i)
        if (forward) {
          if (present&&prior.has(id)) travel=Math.max(travel,
            (point.x-previous[3*i])**2+(point.y-previous[3*i+1])**2+(point.z-previous[3*i+2])**2)
        }
      }
      if (box.isEmpty()||![...box.min,...box.max].every(Number.isFinite)) fail('Invalid shape or pose for '+id)
      if (!present) return
      o.getWorldQuaternion(entry.rotation).normalize()
      if (forward) {
        if (inspection&&travel>0) fail('Moved inspection subject '+id)
        const angle=prior.has(id)?entry.rotation.angleTo(entry.lastRotation):0
        entry.travel=Math.sqrt(travel)*(angle>1e-7?angle/(2*Math.sin(angle/2)):1)
        if (!Number.isFinite(entry.travel)) fail('Invalid angular travel for '+id)
        if (entry.travel>first) {second=first;first=entry.travel}
        else second=Math.max(second,entry.travel)
      }
      boxes.set(id,box)
    })
    if (transforms.length!==bodies.size) fail('Missing physical mesh')
    if (forward&&first+second>maxTravel) return false
    const measurements=[],walls=new Map()
    const pair=(a,b)=>JSON.stringify([a,b].sort())
    for (const check of enclosures) {
      const {part,wall,start,end,axis,measure,seal}=check
      if (t<start||t>end) continue
      const item=bodies.get(part),shell=bodies.get(wall)
      if (!boxes.has(part)||!boxes.has(wall)) fail('Missing enclosed geometry '+part+' in '+wall)
      const key=pair(part,wall)
      if (walls.has(key)) fail('Duplicate enclosure '+part+' in '+wall)
      const open=axis&&(!seal||t<seal.start)
      const result=measure?measure(t,item.mesh,shell.mesh):
        wallClearance(item,shell,open&&new Vector3(...axis).transformDirection(shell.mesh.matrixWorld),check.facing)
      if (result===null&&open) {
        walls.set(key,null)
        continue
      }
      if (!Number.isFinite(result?.gap)||typeof result.crossed!=='boolean') fail('Invalid wall measurement '+part)
      const {gap,crossed}=result
      if (crossed||gap< -overlapLimit) fail('Wall crossing '+part+' in '+wall+' gap '+gap+' mm')
      walls.set(key,gap)
      measurements.push([part,wall,gap])
      if (seal&&t>=seal.start&&t<=seal.end) {
        const clearance=seal.clearance(t,boxes)
        if (!Number.isFinite(clearance)||clearance<=0) fail('Blocked seal '+part)
        measurements.push(clearance)
      }
    }
    const ordered=[...boxes].sort((a,b)=>a[1].min.x-b[1].min.x)
    for (let i=0;i<ordered.length;i++) {
      const [id,box]=ordered[i],a=prior.get(id)
      for (let j=i+1;j<ordered.length;j++) {
        const [other,b]=ordered[j],c=prior.get(other)
        if (b.min.x>=box.max.x+(forward?first+second:0)) break
        const overlap=axes.every(k=>box.max[k]>b.min[k]&&b.max[k]>box.min[k])
        let crossed=false
        if (forward&&a&&c) {
          const travel=bodies.get(id).travel+bodies.get(other).travel
          if (travel>0&&axes.every(k=>Math.max(box.min[k]-b.max[k],b.min[k]-box.max[k])<=travel)) {
            const width=v=>Math.min(...axes.map(k=>v.max[k]-v.min[k]))
            const span=Math.min(width(a),width(box))+Math.min(width(c),width(b))
            if (span>0&&travel>span/3) return false
            if (!overlap&&crosses(a,c,box,b,tolerance)) fail('Possible crossing between '+id+' and '+other)
            if (overlap&&span<=2*overlapLimit) crossed=axes.some(k=>{
              if (box.max[k]-box.min[k]+b.max[k]-b.min[k]>2*overlapLimit) return false
              const before=a.max[k]+a.min[k]-c.max[k]-c.min[k]
              const after=box.max[k]+box.min[k]-b.max[k]-b.min[k]
              return before!==after&&before*after<=0
            })
          }
        }
        if (!overlap) continue
        const key=walls.size&&pair(id,other)
        const measured=walls.has(key)?walls.get(key)??0:refine?.(id,other,t,box,b)
        const gap=measured===undefined?projectedGap(bodies.get(id),bodies.get(other)):measured
        if (!Number.isFinite(gap)||gap< -overlapLimit||crossed&&gap<0) fail('Interference between '+[other,id].sort().join(' and '))
        if (forward) pairs++
      }
    }
    for (const check of drums) check(t,boxes,forward)
    const state=inspection?{contacts:{},completed:[],flights:{}}:inspect(t,boxes)
    if (!state||!Array.isArray(state.completed)||[state.contacts,state.flights].some(m=>!m||Object.getPrototypeOf(m)!==Object.prototype))
      fail('Missing physical state')
    for (const [id,gap] of Object.entries(state.contacts)) {
      if (!Number.isFinite(gap)||Math.abs(gap)>tolerance) fail('Missed contact '+id)
      if (forward) contacts++
    }
    for (const {start,end,ids,parts,step,checks,origins} of drives) {
      if (t<start-2*step||t>end+2*step) continue
      const drive=rollers[ids[0]],base=bodies.get(drive.support)
      const direction=new Vector3(...drive.direction).normalize()
      const inverse=base?.mesh.matrixWorld.clone().invert()
      const travel=drive.travel(t)-drive.travel(start)
      const positions=new Map()
      for (const id of ids) {
        const distance=surfaceTravel.get(id)
        positions.set(id,direction.clone().multiplyScalar(distance))
        if (forward&&t===start) origins.set(id,distance)
        if (t>=start&&t<=end&&Math.abs(distance-origins.get(id)-travel)>.006)
          fail('Drive travel '+id)
      }
      for (const [id,contact] of parts) {
        if (!boxes.has(id)) fail('Missing driven load '+id)
        const body=bodies.get(id),p=new Vector3().setFromMatrixPosition(body.mesh.matrixWorld)
        if (inverse) p.applyMatrix4(inverse)
        positions.set(id,p)
        if (t<start||t>end) continue
        if (!Object.hasOwn(state.contacts,contact)||state.flights[id]) fail('Unsupported driven load '+id)
        const q=base?base.rotation.clone().invert().multiply(body.rotation).normalize():body.rotation
        if (forward&&t===start) origins.set(id,{p,q:q.clone()})
        const origin=origins.get(id)
        if (p.distanceTo(origin.p.clone().addScaledVector(direction,travel))>.006||q.angleTo(origin.q)>1e-6)
          fail('Drive slip '+id)
      }
      if (forward) for (const check of checks) {
        const {probes,target,positions:history}=check
        if (!probes.includes(t)) continue
        history.push(positions)
        if (t===probes[4]) for (const id of positions.keys()) {
          const path=history.map(row=>row.get(id))
          for (const side of [-1,1]) {
            const v=velocityAt(path,side,step)
            driveError(id,v.distanceTo(direction.clone().multiplyScalar(target)),probes[2])
          }
        }
      }
    }
    for (const h of handoffs) {
      const {part,at,step,center,support,impact,probes,positions}=h
      if (t<probes[0]||t>probes[4]) continue
      if (!boxes.has(part)) fail('Missing transfer part '+part)
      if (support&&t>=probes[1]&&t<=probes[3]) {
        const {overlap,gap}=support(t,boxes)??{}
        if (![overlap,gap].every(Number.isFinite)||t<=at&&Math.abs(gap)>tolerance||
            (t===at?Math.abs(overlap)>tolerance:t<at?overlap<0:overlap>0)||
            t===probes[1]&&overlap===0||t===probes[3]&&overlap===0)
          fail('Incorrect support release '+part)
        measurements.push([overlap,gap])
        if (t>at&&!h.receiver&&!state.flights[part]) fail('Missing flight after release '+part)
      }
      if (h.receiver&&t===at&&!Object.hasOwn(state.contacts,h.receiver)) fail('Missing receiving support '+part)
      if (impact&&t===at&&!Object.hasOwn(state.contacts,impact.contact)) fail('Missing transfer impact '+part)
      if (!forward||!probes.includes(t)) continue
      positions.push(new Vector3(...center).applyMatrix4(bodies.get(part).mesh.matrixWorld))
      if (t===probes[4]) {
        let incoming
        for (const side of [-1,1]) {
          const v=velocityAt(positions,side,step)
          const target=side===1&&impact?impact.velocity:h.velocity
          const error=Math.max(v.distanceTo(new Vector3(...target)),incoming&&!impact?v.distanceTo(incoming):0)
          if (error>h.speedTolerance+1e-6) fail('Transfer velocity '+part+' error '+error+' mm/s')
          peakVelocityError=Math.max(peakVelocityError,error)
          incoming=v
        }
      }
    }
    for (const check of enclosures) {
      const {part,wall,start,end,loose}=check
      if (t<start||t>end) continue
      const gap=walls.get(pair(part,wall))
      if (forward&&gap!==null) {
        peakWallOverlap=Math.max(peakWallOverlap,-gap)
        check.seen=true
      }
      if (!loose) continue
      const resting=t>=loose.settle
      if (resting&&(gap===null||state.flights[part])) fail('Unsettled loose item '+part)
      if (state.grips?.[part]||Object.values(state.joins??{}).some(j=>j.members.includes(part)&&j.members.includes(wall)))
        fail('Attached loose item '+part)
      if ((resting||!state.flights[part])&&!loose.contacts.some(id=>Object.hasOwn(state.contacts,id)))
        fail('Unsupported loose item '+part)
      if (!forward) continue
      const frame=bodies.get(wall)
      const origin=new Vector3().setFromMatrixPosition(frame.mesh.matrixWorld)
      const inverse=frame.rotation.clone().invert()
      const data=bodies.get(part).current
      const saved=cache.get(t)?.find(row=>row.id===part&&row.wall===wall)
      if (saved&&saved.i>=saved.track.poses.length-1-Math.ceil(saved.track.fps*.05)) {
        const pose=saved.track.poses[saved.i],mesh=bodies.get(part).mesh
        const center=new Vector3().fromArray(pose).sub(origin).applyQuaternion(inverse)
        const q=inverse.clone().multiply(new Quaternion().fromArray(pose,3)).normalize()
        const scale=mesh.getWorldScale(new Vector3())
        check.saved??=new Float64Array(data.length)
        for (let i=0;i<data.length;i+=3) {
          mesh.getVertexPosition(i/3,point).multiply(scale).applyQuaternion(q).add(center)
          if (check.savedTime!==undefined)
            restSpeed(part,point.distanceTo(previousPoint.fromArray(check.saved,i)),t-check.savedTime,loose.restSpeed,t)
          point.toArray(check.saved,i)
        }
        check.savedTime=t
      }
      const moves=check.moves.filter(m=>m.from<=t&&t<=m.to&&!m.moved)
      if (!moves.length&&!resting) continue
      for (const m of moves) m.initial??=new Float64Array(data.length)
      if (resting) check.last??=new Float64Array(data.length)
      for (let i=0;i<data.length;i+=3) {
        point.fromArray(data,i).sub(origin).applyQuaternion(inverse)
        for (const m of moves) {
          if (t===m.from) point.toArray(m.initial,i)
          else if (point.distanceTo(previousPoint.fromArray(m.initial,i))>tolerance) m.moved=true
        }
        if (t>loose.settle) restSpeed(part,point.distanceTo(previousPoint.fromArray(check.last,i)),t-check.time,loose.restSpeed,t)
        if (resting) point.toArray(check.last,i)
      }
      check.time=t
      if (moves.some(m=>t===m.to&&!m.moved)) fail('Fixed loose item '+part)
    }
    if (forward) for (const id of releases.keys()) if (!Object.hasOwn(state.flights,id)) releases.delete(id)
    for (const [id,{origin,velocity,seconds,center}] of Object.entries(state.flights)) {
      if (![origin,velocity,center].every(v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite))||
          !Number.isFinite(seconds)||seconds<0) fail('Invalid flight '+id)
      if (!boxes.has(id)) fail('Missing falling body '+id)
      const handoff=releaseOf(id,t-seconds)
      if (t-seconds>1e-8&&!handoff?.support&&!handoff?.impact) fail('Missing support release '+id)
      if (handoff) {
        const actual=new Vector3(...handoff.center).applyMatrix4(bodies.get(id).mesh.matrixWorld)
        if (actual.distanceTo(new Vector3(...center))>tolerance||
            new Vector3(...velocity).distanceTo(new Vector3(...(handoff.impact?.velocity??handoff.velocity)))>handoff.speedTolerance)
          fail('Invalid free fall '+id)
      }
      if (forward) {
        const launch=releases.get(id)
        const start=t-seconds
        if (!launch||seconds===0&&Math.abs(start-launch.start)>1e-8) {
          if (Math.abs(start)>1e-8&&!handoff&&!events.some(at=>Math.abs(start-at)<1e-8)||Math.abs(start-t)>1e-8)
            fail('Missing release event '+id)
          releases.set(id,{start,origin:[...origin],velocity:[...velocity]})
        } else if (Math.abs(start-launch.start)>1e-8||origin.some((v,i)=>Math.abs(v-launch.origin[i])>1e-7)||
                   velocity.some((v,i)=>Math.abs(v-launch.velocity[i])>1e-7)) fail('Changed release state '+id)
      }
      const target=origin.map((p,i)=>p+velocity[i]*seconds-(i===2?4905*seconds**2:0))
      if (Math.hypot(...center.map((p,i)=>p-target[i]))>tolerance) fail('Invalid free fall '+id)
      if (forward) flights++
    }
    if (forward) {
      const ids=Object.keys(state.contacts).sort()
      firstContacts??=JSON.stringify(ids)
      if (JSON.stringify(ids)!==firstContacts) changesContact=true
    }
    const done=new Set(state.completed)
    if (done.size!==state.completed.length||state.completed.some(id=>typeof id!=='string'||!id))
      fail('Invalid or duplicate completion')
    for (const id of forward?completed:required) if (!done.has(id)) fail('Reversed process change '+id)
    if (!inspection) {
      const plan=expected(t)
      for (const name of ['contacts','completed','flights']) {
        const ids=plan?.[name]
        const actual=name==='completed'?state.completed:Object.keys(state[name])
        if (!Array.isArray(ids)||new Set(ids).size!==ids.length||ids.length!==actual.length||
            ids.some(id=>typeof id!=='string'||!id||!actual.includes(id)))
          fail('Unexpected '+name+' expected '+JSON.stringify(ids)+' observed '+JSON.stringify(actual))
      }
      for (const name of new Set([...Object.keys(plan),'owners','grips','joins','counts'])) {
        if (['contacts','completed','flights'].includes(name)) continue
        if (JSON.stringify(plan[name])!==JSON.stringify(state[name])) fail('Incorrect '+name)
      }
    }
    const held=new Map()
    function attachment(part,tool) {
      if (part===tool||!boxes.has(part)||!boxes.has(tool)) fail('Invalid attachment '+part+' to '+tool)
      const a=bodies.get(tool),b=bodies.get(part)
      const relative=a.mesh.matrixWorld.clone().invert().multiply(b.mesh.matrixWorld)
      const orientation=a.rotation.clone().invert().multiply(b.rotation).normalize()
      const key=JSON.stringify([part,tool])
      const rest=forward&&rigid.get(key)||{relative,orientation}
      if (orientation.angleTo(rest.orientation)>1e-6||
          relative.elements.some((v,i)=>Math.abs(v-rest.relative.elements[i])>(i>=12?tolerance+1e-8:1e-6)))
        fail('Slipped attachment '+part+' to '+tool)
      held.set(key,rest)
    }
    for (const [part,tool] of Object.entries(state.grips??{})) attachment(part,tool)
    for (const [id,{at,members}] of Object.entries(state.joins??{})) {
      if (!done.has(id)||!boundaries.has(at)||at>t||!Array.isArray(members)||members.length<2||
          new Set(members).size!==members.length||members.some(part=>!bodies.has(part))) fail('Invalid join '+id)
      if (members.some(part=>boxes.has(part))) for (const part of members.slice(1)) attachment(part,members[0])
    }
    if (forward) {
      for (const [id,record] of Object.entries(joins))
        if (record!==JSON.stringify(state.joins?.[id])) fail('Changed join '+id)
      joins=Object.fromEntries(Object.entries(state.joins??{}).map(([id,join])=>[id,JSON.stringify(join)]))
      rigid=held
    }
    for (const {id,track,i,wall} of cache.get(t)??[]) {
      const {floor,poses,impact,contact}=track,p=poses[i],mesh=bodies.get(id).mesh
      if (!boxes.has(id)||!wall&&(!boxes.has(floor)||boxes.get(floor).max.z-boxes.get(id).min.z>overlapLimit)||
          point.setFromMatrixPosition(mesh.matrixWorld).distanceTo(new Vector3().fromArray(p))>tolerance||
          mesh.getWorldQuaternion(rotation).normalize().angleTo(new Quaternion().fromArray(p,3).normalize())>1e-4)
        fail('Cached pose mismatch or floor penetration '+id+' frame '+i)
      if (!wall&&(i===impact||i===poses.length-1)&&!Object.hasOwn(state.contacts,contact))
        fail('Missing impact or resting support '+id)
    }
    if (forward) {
      const candidates=probe?[]:ordered.filter(([,b])=>axes.every(k=>b.max[k]-b.min[k]>tolerance))
      if (candidates.length>1) {
        const a=candidates[0][1],b=candidates[1][1]
        const offset=b.getCenter(new Vector3()).sub(a.getCenter(new Vector3()))
        const distance=b.max.x-b.min.x+a.max.x-a.min.x
        const left=a.clone().translate(offset).translate(new Vector3(-distance,0,0))
        const right=a.clone().translate(offset).translate(new Vector3(distance,0,0))
        if (!crosses(left,b,right,b,tolerance)) fail('Missed between-sample crossing')
        probe=[candidates[0][0],candidates[1][0]]
      }
      for (const [id,entry] of bodies) {
        if (prior.has(id)&&!boxes.has(id)) entry.exited=true
        if (!boxes.has(id)) continue
        observed.add(id)
        entry.lastRotation.copy(entry.rotation)
        const saved=entry.previous
        entry.previous=entry.current
        entry.current=saved
      }
      peak=Math.max(peak,first)
      relativePeak=Math.max(relativePeak,first+second)
      samples++
      completed=done
      prior=new Map(Array.from(boxes,([id,b])=>[id,b.clone()]))
    }
    if (audit.has(t)) return JSON.stringify([transforms,[...boxes],state,measurements],(_,x)=>{
      if (typeof x==='number'&&!Number.isFinite(x)) fail('Invalid process measurement')
      return x
    })
  }

  function advance(from,t,depth=0) {
    model.update(t)
    const snapshot=sample(t,true)
    if (snapshot===false) {
      const mid=(from+t)/2
      if (depth>=16||mid===from||mid===t) {
        const [id,body]=[...bodies].sort((a,b)=>b[1].travel-a[1].travel)[0]
        throw Error('Discontinuous or unresolved travel for '+id+' ('+body.travel+' mm) at '+t+' s')
      }
      subdivisions++
      advance(from,mid,depth+1)
      advance(mid,t,depth+1)
    } else if (audit.has(t)) snapshots.set(t,snapshot)
  }
  let last=0
  for (const t of [...times].sort((a,b)=>a-b)) {
    const mid=(last+t)/2
    if (last<mid&&mid<t) {
      advance(last,mid)
      last=mid
    }
    advance(last,t)
    last=t
  }
  for (const id of bodies.keys()) if (!observed.has(id)) throw Error('Never present during playback '+id)
  for (const h of handoffs) if (h.positions.length!==5) throw Error('Unresolved transfer '+h.part)
  for (const r of drives) if (r.checks.some(c=>c.positions.length!==5)) throw Error('Unresolved ramp on '+r.ids[0])
  for (const c of enclosures) if (!c.seen) throw Error('Never entered '+c.wall+' for '+c.part)
  for (const [t,baseline] of [...snapshots].reverse()) {
    model.update(t)
    if (sample(t)!==baseline) throw Error('Reverse seek changed the physical state at '+t+' s')
  }
  for (const t of boundaries) {
    model.update(0)
    model.update(t)
    if (sample(t)!==snapshots.get(t)) throw Error('Direct seek changed the physical state at '+t+' s')
    model.update(t)
    if (sample(t)!==snapshots.get(t)) throw Error('Paused state changed at '+t+' s')
  }
  const detected=[]
  for (const {at,inject,expect} of faults) {
    if (typeof inject!=='function'||typeof expect!=='string'||!expect.trim()) throw Error('Invalid fault case')
    model.update(at)
    const baseline=snapshots.get(at)
    if (sample(at)!==baseline) throw Error('Direct seek changed the physical state at '+at+' s')
    const required=JSON.parse(baseline)[2].completed
    const restore=inject()
    let message=''
    try {sample(at,false,required)} catch (e) {message=e.message} finally {restore()}
    if (!message.startsWith(expect)) throw Error('Expected fault "'+expect+'" at '+at+' s, got '+(message||'no error'))
    if (sample(at)!==baseline) throw Error('Fault was not restored at '+at+' s')
    detected.push(expect)
  }
  for (const [count,prefix] of [[!inspection,'Visibility mismatch for '],[changesContact,'Missed contact '],
                                [drives.some(r=>r.parts.length),'Drive slip '],
                                [enclosures.some(c=>c.loose),'Unsupported loose item '],
                                [handoffs.some(h=>h.support),'Incorrect support release '],
                                [enclosures.length,'Wall crossing '],[enclosures.some(c=>c.seal),'Blocked seal '],
                                [flights,'Invalid free fall '],[completed.size,'Reversed process change ']]) {
    if (count&&!detected.some(m=>m.startsWith(prefix))) throw Error('Missing fault case for '+prefix.trim())
  }
  model.update(0)
  if (sample(0)!==snapshots.get(0)) throw Error('Reset changed the physical state')
  return {hz,samples,bodies:bodies.size,reverseSeeks:snapshots.size,directSeeks:boundaries.size,
          ramps:drives.length,drivenLoads:drives.reduce((n,r)=>n+r.parts.length,0),peakDriveError,
          looseItems:enclosures.filter(c=>c.loose).length,peakRestSpeed,
          transfers:handoffs.length,enclosures:enclosures.length,peakVelocityError,peakWallOverlap,
          intervals:samples-1,subdivisions,peakTravelMm:peak,peakRelativeTravelMm:relativePeak,
          overlapLimitMm:overlapLimit,toleranceMm:tolerance,refinedPairs:pairs,contacts,flights,cachedPoses,rollers:drums.length,
          completed:completed.size,crossingProbe:probe,detected}
}

export function assemblyPhysics(assembly,motion,objects,drives) {
  const {physics,timeline}=motion
  if (!Array.isArray(physics?.contacts)) throw Error('Missing assembly physics checks in motion.json')
  if (physics.transfers?.length||physics.containment?.length||physics.ramps?.length||physics.rollers)
    throw Error('Use a custom scene for rollers, ramps, transfers and containment checks')
  const {hz,tolerance,maxTravel,contacts,fixedFits={},shafts=[]}=physics
  const solids=new Map()
  for (const group of objects.values()) {
    for (const child of group.children) if (child.isMesh) solids.set(child.name,child)
  }
  function solid(id) {
    if (!solids.has(id)) throw Error('Unknown solid in physics checks: '+id)
    return solids.get(id)
  }
  const pairs=new Map()
  const key=(a,b)=>JSON.stringify([a,b].sort())
  function driver(o) {
    while (o && !drives.some(d=>d.drive===o)) o=o.parent
    return o
  }
  for (const [a,others] of Object.entries(fixedFits)) for (const b of others) {
    const first=solid(a), second=solid(b)
    if (!assembly.checked || driver(first)!==driver(second))
      throw Error('Fixed fits require a rigid connection and check no_collisions(): '+a+' and '+b)
    const relative=()=>first.matrixWorld.clone().invert().multiply(second.matrixWorld).elements
    const rest=relative()
    pairs.set(key(a,b),()=>relative().every((v,i)=>Math.abs(v-rest[i])<1e-7)?0:undefined)
  }

  function profile(id) {
    const points=solid(id).geometry.attributes.position
    return Array.from({length:points.count},(_,i)=>[Math.hypot(points.getX(i),points.getY(i)),points.getZ(i)])
  }
  for (const {shaft,bores,beside=[]} of shafts) {
    const points=profile(shaft)
    const bottom=Math.min(...points.map(([,z])=>z))
    const journal=Math.max(...points.filter(([,z])=>z===bottom).map(([r])=>r))
    const head=Math.min(...points.filter(([r])=>r>journal+1e-5).map(([,z])=>z))
    const radius=Math.max(...points.map(([r])=>r))
    const axis=solid(shaft).matrixWorld.elements
    for (const id of bores) {
      const bore=Math.min(...profile(id).map(([r])=>r))
      const center=solid(id).matrixWorld.elements
      pairs.set(key(shaft,id),(a,boxA,boxB)=>{
        if (Math.abs(axis[10]-1)>1e-7 || Math.abs(center[10]-1)>1e-7) return
        const offset=Math.hypot(axis[12]-center[12],axis[13]-center[13])
        return Math.min(bore-journal-offset,head+axis[14]-(a===id?boxA:boxB).max.z)
      })
    }
    for (const id of beside) {
      solid(id)
      pairs.set(key(shaft,id),(a,boxA,boxB)=>{
        if (Math.abs(axis[10]-1)>1e-7) return
        const box=a===id?boxA:boxB
        return box.distanceToPoint(new Vector3(axis[12],axis[13],box.max.z))-radius
      })
    }
  }

  const subject=contacts.length?solid(contacts[0].part):solids.values().next().value
  const faults=[{at:0,expect:'Visibility mismatch for '+subject.name,inject(){
    subject.visible=false
    return ()=>{subject.visible=true}
  }}]
  const supports=contacts.map(({part,on,pose,joint,clearance})=>{
    solid(part)
    solid(on)
    const name=part+' on '+on
    if (!pose) return {part,on,name}
    const drive=drives.find(d=>d.node.joint===joint && d.node.kind==='cylindrical')?.drive
    const times=timeline.flatMap(([t,p],i)=>p===pose?[[t,timeline[i+1]?.[1]===p?timeline[i+1][0]:t]]:[])
    if (!drive || !times.length || !Number.isFinite(clearance) || clearance<=0) throw Error('Invalid contact '+name)
    for (const delta of [-overlapLimit-1,1]) faults.push({
      at:times[0][0],expect:delta<0?'Interference between '+[part,on].sort().join(' and '):'Missed contact '+name,
      inject(){
        const z=drive.position.z
        drive.position.z+=delta
        return ()=>{drive.position.z=z}
      }
    })
    return {part,on,name,drive,clearance,times}
  })
  return {
    hz,tolerance,maxTravel,events:timeline.map(([t])=>t),faults,inventory:[...solids.keys()],transfers:[],containment:[],ramps:[],
    expected(t){
      const ids=supports.filter(s=>!s.times||s.times.some(([a,b])=>t>=a&&t<=b)).map(s=>s.name)
      return {contacts:ids,completed:[],flights:[]}
    },
    refine(a,b,t,boxA,boxB){return pairs.get(key(a,b))?.(a,boxA,boxB)},
    inspect(t,boxes){
      const required={}
      for (const {part,on,name,drive,clearance,times} of supports) {
        const top=boxes.get(part), base=boxes.get(on)
        const gap=top.min.z-base.max.z
        if (drive) {
          const seated=times.some(([a,b])=>t>=a && t<=b)
          if (Math.abs(drive.rotation.z)>1e-7 && gap<clearance-1e-6)
            throw Error('Insufficient swing clearance for '+name+' at '+t+' s')
          if (!seated) {
            if (Math.abs(gap-drive.position.z)>tolerance) throw Error('Incorrect lift for '+name+' at '+t+' s')
            continue
          }
          const offset=top.getCenter(new Vector3()).sub(base.getCenter(new Vector3()))
          if (Math.hypot(offset.x,offset.y)>tolerance) throw Error('Off-center contact '+name+' at '+t+' s')
        }
        if (['x','y'].some(k=>Math.min(top.max[k],base.max[k])<=Math.max(top.min[k],base.min[k])))
          throw Error('Unsupported part '+part+' at '+t+' s')
        required[name]=gap
      }
      return {contacts:required,completed:[],flights:{}}
    }
  }
}
