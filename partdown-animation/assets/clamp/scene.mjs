export function create({T, cad, mesh, root}) {
  const asm = cad['clamp.asm']
  const poses = Object.fromEntries(Array.from(
    asm.source.matchAll(/pose\s+(\w+)\s*=\s*\[clamp:\s*([\d.]+) deg,\s*clamp.z:\s*([\d.]+)\]/g),
    ([,name,a,z]) => [name, [Number(a), Number(z)]]
  ))
  const {open,aligned,seated} = poses
  const motion = [[0,open],[0.65,open],[2.65,aligned],[2.9,aligned],[3.9,seated],
                  [5.1,seated],[6.1,aligned],[6.35,aligned],[8.35,open],[9,open]]
  const stages = [[0,'Open'],[0.65,'Swing over'],[2.9,'Lower'],[3.9,'Clamp'],
                  [5.1,'Lift clear'],[6.35,'Swing back'],[8.35,'Open']]
  const pivot = new T.Group()
  root.add(pivot)
  const specs = Object.entries(cad).filter(([key])=>key.endsWith('.part'))
  const counts = {}
  const handles = {}
  for (const body of asm.bodies) {
    const match = specs.filter(([,part])=>Math.abs(part.bodies[0].volume/body.volume-1)<1e-5)
    if (match.length!==1) throw Error('Cannot identify a clamp solid. Check part overrides and volumes.')
    const [file,part] = match[0]
    const id = file.slice(0,-5)
    const count = counts[id]=(counts[id]||0)+1
    const object = mesh(body,part.source.match(/color "([^"]+)"/)[1])
    object.name = count===1 ? id : id+'-'+count
    handles[object.name] = object
    if (['arm','spindle','shoe','pad'].includes(id)) pivot.add(object)
    else root.add(object)
  }
  if (pivot.children.length!==4 || counts.screw!==4 || asm.bodies.length!==12)
    throw Error('Expected the four moving bodies, four screws and four fixed parts.')
  const bounds = name => new T.Box3().setFromObject(handles[name])
  const pad = bounds('pad')
  const blank = bounds('blank')
  const center = pad.getCenter(new T.Vector3())
  const target = blank.getCenter(new T.Vector3())
  const gap = pad.min.z-blank.max.z
  function position(t) {
    const n = motion.slice(1).findIndex(([end])=>t<=end)
    const [a,u]=motion[n], [b,v]=motion[n+1]
    const p=(t-a)/(b-a), s=p**3*(10-15*p+6*p*p)
    return u.map((x,i)=>x+s*(v[i]-x))
  }
  function update(t) {
    const [angle,z]=position(t)
    pivot.rotation.z=(angle-open[0])*Math.PI/180
    pivot.position.z=z-open[1]
    return angle.toFixed(1)+'°   /   '+z.toFixed(1)+' mm lift'
  }
  if (Math.abs(gap-open[1])>0.02 || Math.abs(center.x)>0.02 || Math.abs(center.y-target.x)>0.02)
    throw Error('The default STEP pose must be open on the world Z axis.')
  function radii(id) {
    const points=handles[id].geometry.attributes.position
    return Array.from({length:points.count},(_,i)=>[Math.hypot(points.getX(i),points.getY(i)),points.getZ(i)])
  }
  const shaft=radii('spindle')
  const armBase=bounds('arm').min.z
  const journal=Math.max(...shaft.filter(([,z])=>z<armBase).map(([r])=>r))
  const outer=Math.max(...shaft.map(([r])=>r))
  const bores={}
  for (const id of ['guide','collar']) bores[id]=Math.min(...radii(id).map(([r])=>r))
  const headBottom=Math.min(...shaft.filter(([r])=>r>journal+0.02).map(([,z])=>z))
  const liftFault=delta=>()=>{
    const z=pivot.position.z
    pivot.position.z+=delta
    return ()=>{pivot.position.z=z}
  }
  const physics={
    hz:120, maxTravel:1.5, tolerance:0.02, events:motion.map(([t])=>t),
    refine(a,b,t,boxA,boxB){
      const pair=[a,b].sort().join('/')
      if (handles[a].matrixWorld.equals(handles[b].matrixWorld) &&
          /^(arm\/(shoe|spindle)|(deck|guide)\/screw(-[234])?)$/.test(pair)) return 0
      if (a!=='spindle' && b!=='spindle') return
      const other=a==='spindle'?b:a, fixture=a==='spindle'?boxB:boxA
      if (other.startsWith('screw')) return fixture.distanceToPoint(new T.Vector3(0,0,fixture.max.z))-outer
      if (other in bores) return Math.min(bores[other]-journal,headBottom+pivot.position.z-fixture.max.z)
    },
    inspect(t,boxes){
      const [angle,lift]=position(t)
      const tip=boxes.get('pad'), work=boxes.get('blank')
      const distance=tip.min.z-work.max.z, point=tip.getCenter(new T.Vector3())
      const seated=t>=motion[4][0] && t<=motion[5][0]
      if (seated && Math.hypot(point.x-target.x,point.y-target.y)>0.02)
        throw Error('Off-center pad at '+t)
      if ((!seated && Math.abs(distance-lift)>0.02) || lift< -1e-6 || lift>18.000001 || angle< -1e-6 || angle>90.000001 || angle>0.00001 && lift<17.99999)
        throw Error('Bad support, travel or swing clearance at '+t)
      if (pivot.position.x || pivot.position.y || pivot.rotation.x || pivot.rotation.y ||
          Math.abs(pivot.rotation.z-(angle-open[0])*Math.PI/180)>1e-8 ||
          Object.values(handles).some(o=>!o.matrix.equals(identity)))
        throw Error('Clamp alignment changed at '+t)
      const contacts={'blank on deck':work.min.z-boxes.get('deck').max.z}
      if (seated) contacts['pad on blank']=distance
      return {angle,lift,distance,seated,support:'deck',contacts,completed:[],flights:{}}
    },
    faults:[
      {at:motion[4][0],inject:liftFault(-1),expect:'Interference between blank and pad'},
      {at:motion[4][0],inject:liftFault(1),expect:'Missed contact pad on blank'},
      {at:motion[2][0],inject(){
        handles.blank.visible=false
        return ()=>{handles.blank.visible=true}
      },expect:'Visibility mismatch for blank'}
    ]
  }
  const identity=new T.Matrix4()
  return {
    title:'Swing clamp', duration:motion.at(-1)[0], stages, update, physics,
    cameras:[
      ['Overview',[268,-315,262],[36,9,42]],
      ['Contact',[192,-155,112],[77,0,48]],
      ['Top',[34,19,492],[34,20,0]]
    ],
    highlights:[[0,2.9,0,1],[2.9,5.1,1,1],[5.1,6.35,1,1.25],[6.35,9,2,1.25]]
  }
}
