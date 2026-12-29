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
  for (let k=0;k<=540;k++) {
    const [angle,z]=position(k/60)
    if (z < -1e-6 || z>18.000001 || angle< -1e-6 || angle>90.000001 || angle>0.00001 && z<17.99999)
      throw Error('Travel limit or swing clearance failed.')
  }
  update(4.5)
  root.updateMatrixWorld(true)
  const contact=bounds('pad'), c=contact.getCenter(new T.Vector3())
  if (Math.abs(contact.min.z-blank.max.z)>0.02 || Math.hypot(c.x-target.x,c.y-target.y)>0.02)
    throw Error('Pad does not seat at the workpiece center.')
  update(0)
  return {
    title:'Swing clamp', duration:9, stages, update,
    cameras:[
      ['Overview',[268,-315,262],[36,9,42]],
      ['Contact',[192,-155,112],[77,0,48]],
      ['Top',[34,19,492],[34,20,0]]
    ],
    highlights:[[0,2.9,0,1],[2.9,5.1,1,1],[5.1,6.35,1,1.25],[6.35,9,2,1.25]]
  }
}
