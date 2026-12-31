import {Box3, Vector3} from 'three'

const axes=['x','y','z']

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

export function verifyMotion(root, model, inspection) {
  const {duration, stages, highlights, physics} = model
  const {hz=60, tolerance, maxTravel, events, inspect, refine, active, faults} = inspection?{tolerance:0}:physics??{}
  if (!Number.isFinite(duration) || duration<=0) throw Error('Invalid cycle duration')
  if (!inspection && (!Number.isFinite(hz) || hz<60 || !Number.isFinite(tolerance) || tolerance<0 ||
      !Number.isFinite(maxTravel) || maxTravel<=0 || !Array.isArray(events) ||
      typeof inspect!=='function' || !Array.isArray(faults) || !faults.length))
    throw Error('Missing or invalid scene physics checks. See the viewer contract in references/run.md.')

  const bodies = new Map()
  root.traverse(o=>{
    if (!o.isMesh) return
    if (!o.name || bodies.has(o.name)) throw Error('Missing or duplicate mesh ID: '+o.name)
    if (o.isInstancedMesh) throw Error('Validate each instance separately: '+o.name)
    bodies.set(o.name,{mesh:o, box:new Box3(), previous:new Float64Array(o.geometry.attributes.position.count*3)})
  })
  if (!bodies.size) throw Error('No physical meshes to check')
  const boundaries = new Set([0,duration,...stages.map(s=>s[0]),...(highlights??[]).flatMap(s=>s.slice(0,2)),
                              ...(events??[]),...(faults??[]).map(f=>f.at)])
  const audit = new Set()
  for (const t of boundaries) {
    if (!Number.isFinite(t) || t<0 || t>duration) throw Error('Event outside the cycle: '+t)
    for (const offset of [-1e-5,0,1e-5]) audit.add(Math.min(duration,Math.max(0,t+offset)))
  }
  const times = new Set(audit)
  for (let i=0;i<duration*hz;i++) times.add(i/hz)
  const point = new Vector3()
  let peak=0, pairs=0, contacts=0, flights=0
  let prior=new Map(), completed=new Set()
  function sample(t,forward=false,required=[]) {
    const fail = reason=>{throw Error(reason+' at '+t+' s')}
    root.updateMatrixWorld(true)
    const boxes = new Map()
    const transforms = []
    root.traverse(o=>{
      if (!o.isMesh) return
      const id=o.name, entry=bodies.get(id)
      if (!entry || entry.mesh!==o) fail('Unexpected or substituted mesh '+id)
      const materials=Array.isArray(o.material)?o.material:[o.material]
      let visible=o.visible && materials.some(m=>m.visible && (!m.transparent || m.opacity>0))
      for (let p=o.parent;p;p=p.parent) visible=visible&&p.visible
      if (visible!==(active?active(id,t):true)) fail('Visibility mismatch for '+id)
      transforms.push([id,visible,...o.matrixWorld.elements])
      const {box,previous}=entry
      box.makeEmpty()
      const count=o.geometry.attributes.position.count
      if (!count || count*3!==previous.length) fail('Geometry changed vertex count for '+id)
      for (let i=0;i<count;i++) {
        o.getVertexPosition(i,point).applyMatrix4(o.matrixWorld)
        box.expandByPoint(point)
        if (forward&&visible&&entry.wasVisible) {
          const distance=Math.sqrt((point.x-previous[3*i])**2+(point.y-previous[3*i+1])**2+(point.z-previous[3*i+2])**2)
          if (distance>(inspection?0:maxTravel)) fail('Excess travel for '+id+' ('+distance+' mm). Check continuity and sample rate')
          peak=Math.max(peak,distance)
        }
        if (forward) point.toArray(previous,3*i)
      }
      if (forward) entry.wasVisible=visible
      if (box.isEmpty() || ![...box.min,...box.max].every(Number.isFinite)) fail('Invalid shape or pose for '+id)
      if (!visible) return
      for (const [other,b] of boxes) {
        if (axes.some(k=>Math.min(box.max[k]-b.min[k],b.max[k]-box.min[k])<=tolerance)) {
          if (forward && crosses(prior.get(id),prior.get(other),box,b,tolerance))
            fail('Possible crossing between '+other+' and '+id+'. Refine the motion steps')
          continue
        }
        const gap=refine?.(other,id,t,b,box)
        if (!Number.isFinite(gap) || gap< -tolerance) fail('Interference between '+[other,id].sort().join(' and '))
        pairs++
      }
      boxes.set(id,box)
    })
    if (transforms.length!==bodies.size) fail('Missing physical mesh')
    const state=inspection?{contacts:{},completed:[],flights:{}}:inspect(t,boxes)
    if (!state || !Array.isArray(state.completed) ||
        [state.contacts,state.flights].some(m=>!m || Object.getPrototypeOf(m)!==Object.prototype))
      fail('Missing physical state')
    for (const [id,gap] of Object.entries(state.contacts)) {
      if (!Number.isFinite(gap) || Math.abs(gap)>tolerance) fail('Missed contact '+id)
      if (forward) contacts++
    }
    for (const [id,{origin,velocity,seconds,center}] of Object.entries(state.flights)) {
      if (![origin,velocity,center].every(v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite)) ||
          !Number.isFinite(seconds)||seconds<0) fail('Invalid flight '+id)
      const expected=origin.map((p,i)=>p+velocity[i]*seconds-(i===2?4905*seconds**2:0))
      if (Math.hypot(...center.map((p,i)=>p-expected[i]))>tolerance) fail('Invalid free fall '+id)
      if (forward) flights++
    }
    const done=new Set(state.completed)
    if (done.size!==state.completed.length || state.completed.some(id=>typeof id!=='string'||!id))
      fail('Invalid or duplicate completion')
    for (const id of forward?completed:required) if (!done.has(id)) fail('Reversed process change '+id)
    if (forward) {
      completed=done
      prior=new Map(Array.from(boxes,([id,b])=>[id,b.clone()]))
    }
    if (audit.has(t)) return JSON.stringify([transforms,[...boxes],state],(_,x)=>{
      if (typeof x==='number'&&!Number.isFinite(x)) fail('Invalid process measurement')
      return x
    })
  }

  const snapshots = new Map()
  for (const t of [...times].sort((a,b)=>a-b)) {
    model.update(t)
    const snapshot=sample(t,true)
    if (audit.has(t)) snapshots.set(t,snapshot)
  }
  for (const [t,expected] of [...snapshots].reverse()) {
    model.update(t)
    if (sample(t)!==expected) throw Error('Reverse seek changed the physical state at '+t+' s')
  }
  const detected=[]
  for (const {at,inject,expect} of faults??[]) {
    if (!(Number.isFinite(at)&&at>=0&&at<=duration&&typeof expect==='string'&&expect.trim())) throw Error('Invalid fault case')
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
  model.update(0)
  if (sample(0)!==snapshots.get(0)) throw Error('Reset changed the physical state')
  return {hz,samples:times.size,bodies:bodies.size,reverseSeeks:snapshots.size,peakTravelMm:peak,
          toleranceMm:tolerance,refinedPairs:pairs,contacts,flights,completed:completed.size,detected}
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
    for (const delta of [-1,1]) faults.push({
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
    hz,tolerance,maxTravel,events:timeline.map(([t])=>t),faults,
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
