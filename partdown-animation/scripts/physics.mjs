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
  let gap=-Infinity
  for (const axis of [center,...x,...y,...x.flatMap(u=>y.map(v=>u.clone().cross(v)))]) {
    if (axis.lengthSq()<1e-12) continue
    axis.normalize()
    if (axis.dot(center)<0) axis.negate()
    let high=-Infinity,low=Infinity
    const p=a.current,q=b.current
    for (let i=0;i<p.length;i+=3) high=Math.max(high,p[i]*axis.x+p[i+1]*axis.y+p[i+2]*axis.z)
    for (let i=0;i<q.length;i+=3) low=Math.min(low,q[i]*axis.x+q[i+1]*axis.y+q[i+2]*axis.z)
    if (low>=high) return low-high
    gap=Math.max(gap,low-high)
  }
  return gap
}

export function verifyMotion(root,model,inspection=false) {
  const {duration,stages,highlights,physics}=model
  const {hz=60,tolerance,maxTravel,events,inspect,expected,inventory,refine,active,cutaway,
         faults=[],trajectories={},rollers={}}=inspection?{tolerance:0}:physics??{}
  if (!Number.isFinite(duration)||duration<=0) throw Error('Invalid cycle duration')
  if (!inspection && (!Number.isFinite(hz)||hz<60||!Number.isFinite(tolerance)||tolerance<0||
      !Number.isFinite(maxTravel)||maxTravel<=0||!Array.isArray(events)||!Array.isArray(inventory)||
      typeof inspect!=='function'||typeof expected!=='function'||!Array.isArray(faults)||!faults.length))
    throw Error('Missing or invalid scene physics checks. See the viewer contract in references/run.md.')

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
  const point=new Vector3(),rotation=new Quaternion()
  let cachedPoses=0
  for (const [id,track] of Object.entries(trajectories)) {
    const {start,fps,poses,release,impact,maxSpeed,restSpeed,contact,floor}=track
    if (!bodies.has(id)||!bodies.has(floor)||floor===id||!contact||!Number.isFinite(start)||start<0||
        !Number.isFinite(fps)||fps<=0||!Number.isFinite(maxSpeed)||maxSpeed<=0||
        !Number.isFinite(restSpeed)||restSpeed<0||restSpeed>=maxSpeed||
        !Array.isArray(poses)||!Number.isInteger(release)||!Number.isInteger(impact)||
        release<0||release>=impact||impact>=poses.length-1||start+(poses.length-1)/fps>duration+1e-9)
      throw Error('Invalid discharge trajectory '+id)
    const body=bodies.get(id).mesh
    let radius=0
    for (let i=0;i<body.geometry.attributes.position.count;i++)
      radius=Math.max(radius,body.getVertexPosition(i,point).length())
    for (const [i,p] of poses.entries()) {
      const t=Math.min(duration,start+i/fps)
      if (!Array.isArray(p)||p.length!==7||!p.every(Number.isFinite)||Math.abs(Math.hypot(...p.slice(3))-1)>.001)
        throw Error('Invalid cached pose '+id+' frame '+i)
      if (i) {
        const last=poses[i-1]
        const speed=point.fromArray(p).distanceTo(new Vector3().fromArray(last))*fps
        const angle=rotation.fromArray(last,3).normalize().angleTo(new Quaternion().fromArray(p,3).normalize())
        const settling=i>Math.max(impact,poses.length-1-Math.ceil(fps*.05))
        if (speed>maxSpeed||settling&&speed+radius*angle*fps>restSpeed+1e-6)
          throw Error('Invalid cached speed '+id+' frame '+i)
      }
      if (!cache.has(t)) cache.set(t,[])
      cache.get(t).push({id,track,i})
      times.add(t)
      cachedPoses++
      if (i===0||i===release||i===impact||i===poses.length-1) boundaries.add(t)
    }
    if (poses[impact][2]>=poses[release][2]) throw Error('No drop before impact for '+id)
  }
  for (const t of boundaries) {
    if (!Number.isFinite(t)||t<0||t>duration) throw Error('Event outside the cycle: '+t)
    for (const offset of [-1e-5,0,1e-5]) audit.add(Math.min(duration,Math.max(0,t+offset)))
  }
  for (const t of audit) times.add(t)
  for (let i=0;i<duration*hz;i++) times.add(i/hz)
  model.update(0)
  root.updateMatrixWorld(true)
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
    let previous=0
    return (t,boxes,forward)=>{
      const m=relative(),distance=travel(t)-initial
      const turn=m.clone().multiply(rest.clone().invert())
      const surface=n.clone().applyAxisAngle(axle,Math.sign(sign)*distance/radius)
      if (!boxes.has(id)||!Number.isFinite(distance)||origin.clone().applyMatrix4(m).distanceTo(fixed)>tolerance||
          localAxis.clone().transformDirection(m).distanceTo(axle)>1e-6||
          n.clone().transformDirection(turn).distanceTo(surface)*radius>tolerance+1e-7)
        throw Error('Roller axis or surface travel mismatch '+id+' at '+t+' s')
      if (forward) {
        if (Math.abs(distance-previous)>Math.min(maxTravel,radius*Math.PI/2))
          throw Error('Unresolved roller travel '+id+' at '+t+' s. Increase the sample rate')
        previous=distance
      }
    }
  })

  let changesContact=false,firstContacts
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
      o.getWorldQuaternion(entry.rotation)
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
        const measured=refine?.(id,other,t,box,b)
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
    if (forward) for (const id of releases.keys()) if (!Object.hasOwn(state.flights,id)) releases.delete(id)
    for (const [id,{origin,velocity,seconds,center}] of Object.entries(state.flights)) {
      if (![origin,velocity,center].every(v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite))||
          !Number.isFinite(seconds)||seconds<0) fail('Invalid flight '+id)
      if (!boxes.has(id)) fail('Missing falling body '+id)
      if (forward) {
        const launch=releases.get(id)
        const start=t-seconds
        if (!launch||seconds===0&&Math.abs(start-launch.start)>1e-8) {
          if (Math.abs(start)>1e-8&&!events.some(at=>Math.abs(start-at)<1e-8)||Math.abs(start-t)>1e-8)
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
      const relative=bodies.get(tool).mesh.matrixWorld.clone().invert().multiply(bodies.get(part).mesh.matrixWorld)
      const key=JSON.stringify([part,tool])
      const rest=forward&&rigid.get(key)||relative
      if (relative.elements.some((v,i)=>Math.abs(v-rest.elements[i])>(i>=12?tolerance+1e-8:1e-6)))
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
    for (const {id,track,i} of cache.get(t)??[]) {
      const {floor,poses,impact,contact}=track,p=poses[i],mesh=bodies.get(id).mesh
      if (!boxes.has(id)||!boxes.has(floor)||boxes.get(floor).max.z-boxes.get(id).min.z>overlapLimit||
          point.setFromMatrixPosition(mesh.matrixWorld).distanceTo(new Vector3().fromArray(p))>tolerance||
          mesh.getWorldQuaternion(rotation).angleTo(new Quaternion().fromArray(p,3).normalize())>1e-4)
        fail('Cached pose mismatch or floor penetration '+id+' frame '+i)
      if ((i===impact||i===poses.length-1)&&!Object.hasOwn(state.contacts,contact))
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
    if (audit.has(t)) return JSON.stringify([transforms,[...boxes],state],(_,x)=>{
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
                                [flights,'Invalid free fall '],[completed.size,'Reversed process change ']]) {
    if (count&&!detected.some(m=>m.startsWith(prefix))) throw Error('Missing fault case for '+prefix.trim())
  }
  model.update(0)
  if (sample(0)!==snapshots.get(0)) throw Error('Reset changed the physical state')
  return {hz,samples,bodies:bodies.size,reverseSeeks:snapshots.size,directSeeks:boundaries.size,
          intervals:samples-1,subdivisions,peakTravelMm:peak,peakRelativeTravelMm:relativePeak,
          overlapLimitMm:overlapLimit,toleranceMm:tolerance,refinedPairs:pairs,contacts,flights,cachedPoses,rollers:drums.length,
          completed:completed.size,crossingProbe:probe,detected}
}

export function assemblyPhysics(assembly,motion,objects,drives) {
  const {physics,timeline}=motion
  if (!Array.isArray(physics?.contacts)) throw Error('Missing assembly physics checks in motion.json')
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
    hz,tolerance,maxTravel,events:timeline.map(([t])=>t),faults,inventory:[...solids.keys()],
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
