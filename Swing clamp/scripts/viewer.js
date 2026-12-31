import * as T from 'three'
import {assemblyPhysics,verifyMotion} from './scripts/physics.mjs'
import {toCreasedNormals} from 'three/addons/utils/BufferGeometryUtils.js'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js'

const $=id=>document.getElementById(id)
const {cad,notices,assembly,motion}=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob($('payload').textContent),x=>x.charCodeAt(0))))
const host=$('stage'), scene=new T.Scene(), root=new T.Group()
const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
host.appendChild(renderer.domElement)
scene.background=new T.Color('#edf2f3')
const pmrem=new T.PMREMGenerator(renderer)
scene.environment=pmrem.fromScene(new RoomEnvironment(),0.04).texture
scene.environmentIntensity=0.62
pmrem.dispose()
const camera=new T.PerspectiveCamera(32,1,0.1,1e6)
camera.up.set(0,0,1)
const controls=new OrbitControls(camera,renderer.domElement)
scene.add(root)

function mesh(body,color) {
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(body.xyz,3))
  geometry.setIndex(body.indices)
  const m=new T.Mesh(toCreasedNormals(geometry,Math.PI/6),new T.MeshStandardMaterial({color,metalness:0.34,roughness:0.42}))
  m.castShadow=m.receiveShadow=true
  return m
}
function cameraViews(root,label){
  const box=new T.Box3().setFromObject(root)
  const center=box.getCenter(new T.Vector3()), size=box.getSize(new T.Vector3())
  const r=size.length()
  return [[label,[1.25,-1.45,1.02]],['Side',[0,-2.2,0.15]],['Top',[0,-0.01,2.2]]]
    .map(([title,v])=>[title,new T.Vector3(...v).multiplyScalar(r).add(center).toArray(),center.toArray()])
}
function partColor(part){
  return part.source.match(/\bcolor\s+"(#[\da-fA-F]{6})"/)?.[1]||'#668594'
}
function inspectPart({cad,mesh,root}){
  const [name,part]=Object.entries(cad)[0]
  for(const [i,b] of part.bodies.entries()){
    const solid=mesh(b,partColor(part))
    solid.name=name+'-'+(i+1)
    root.add(solid)
  }
  const cameras=cameraViews(root,'Orbit')
  return {title:part.source.match(/\bpart\s+"([^"]+)"/)?.[1]||name,duration:8,
    stages:[[0,'Part inspection']],cameras,highlights:[[0,4,0,1],[4,6,1,1],[6,8,2,1]],
    update(t){return part.dimensions.map(n=>Number(n.toFixed(3))).join(' × ')+' mm'},
    orbit:true}
}
function mount({center,along_x,along_z}){
  const origin=new T.Vector3(...center)
  const x=new T.Vector3(...along_x).sub(origin).normalize()
  const z=new T.Vector3(...along_z).sub(origin).normalize()
  const y=new T.Vector3().crossVectors(z,x).normalize()
  return new T.Matrix4().makeBasis(x,y,z).setPosition(origin)
}
function playAssembly({cad,mesh,root}){
  const {instances,axes,poses}=assembly
  const {timeline,highlights}=motion
  const objects=new Map(), templates=new Map(), drives=[]
  for(const {id,file,design} of instances){
    const part=cad[file]
    const bodies=part.variants?.[design]??part.bodies
    if(!templates.has(bodies)){
      const group=new T.Group()
      for(const body of bodies)group.add(mesh(body,partColor(part)))
      templates.set(bodies,group)
    }
    const object=templates.get(bodies).clone()
    object.children.forEach((body,i)=>{body.name=bodies.length===1?id:id+'#'+(i+1)})
    object.name=id
    object.userData.file=file
    objects.set(id,object)
  }
  for(const node of instances){
    const object=objects.get(node.id)
    if(!node.joint){
      root.add(object)
      continue
    }
    const base=new T.Group(), drive=new T.Group()
    base.applyMatrix4(mount(node.parentFrame))
    object.applyMatrix4(mount(node.childFrame).invert())
    if(!node.sameWay)object.applyMatrix4(new T.Matrix4().makeRotationX(Math.PI))
    const parent=node.parent?objects.get(node.parent):root
    parent.add(base)
    base.add(drive)
    drive.add(object)
    if(node.kind!=='fixed')drives.push({node,drive})
  }
  const stages=timeline.flatMap(([at,pose,label],i)=>label||!i?[[at,label||pose]]:[])
  const keys=Object.keys(axes)
  function update(t){
    const end=timeline.findIndex(([at],i)=>i>0&&at>=t)
    const [a,from]=timeline[end-1], [b,to]=timeline[end]
    const u=(t-a)/(b-a), k=u**3*(10-15*u+6*u*u)
    const values=Object.create(null)
    const metrics=[]
    for(const key of keys){
      const {unit,value,limit,label}=axes[key]
      const start=poses[from][key]??value, finish=poses[to][key]??value
      const v=start+k*(finish-start)
      if(limit&&(v<limit[0]-1e-7||v>limit[1]+1e-7))throw Error('Travel outside limits for '+key)
      values[key]=v
      metrics.push(label[0].toUpperCase()+label.slice(1)+' '+v.toFixed(1)+(unit==='deg'?'°':' mm'))
    }
    for(const {node:{kind,joint},drive} of drives){
      if(kind!=='prismatic')drive.rotation.z=T.MathUtils.degToRad(values[joint])
      if(kind!=='revolute')drive.position.z=values[kind==='cylindrical'?joint+'.z':joint]
    }
    return metrics.join('   /   ')||instances.length+' components'
  }
  update(0)
  root.updateMatrixWorld(true)
  const physics=assemblyPhysics(assembly,motion,objects,drives)
  return {title:motion.title||assembly.title,duration:timeline.at(-1)[0],stages,update,physics,
    cameras:motion.cameras??cameraViews(root,'Overview'),highlights}
}
const model=create({T,cad,mesh,root})
const {title,duration,stages,cameras,highlights}=model
if(!(duration>0)||stages[0][0]!==0||stages.some(([t],i)=>t<0||t>duration||i>0&&t<=stages[i-1][0]))throw Error('Check the stage times.')
model.update(0)
const bounds=new T.Box3().setFromObject(root)
const center=bounds.getCenter(new T.Vector3()), span=bounds.getSize(new T.Vector3()).length()
if(!Number.isFinite(span)||span<=0)throw Error('Empty model at the start of the cycle.')
camera.near=span/10000
camera.far=span*100
renderer.shadowMap.enabled=true
renderer.shadowMap.type=T.PCFShadowMap
const floor=new T.Mesh(new T.PlaneGeometry(15*span,15*span),new T.ShadowMaterial({opacity:0.16}))
floor.position.set(center.x,center.y,model.floorZ??bounds.min.z-0.0005*span)
floor.receiveShadow=true
const light=new T.DirectionalLight(0xfff8ee,2.05)
light.position.copy(center).addScaledVector(new T.Vector3(-0.6,-0.9,1.8),span)
light.target.position.copy(center)
light.castShadow=true
light.shadow.mapSize.set(2048,2048)
Object.assign(light.shadow.camera,{left:-span,right:span,bottom:-span,top:span,near:span*.01,far:span*5})
light.shadow.camera.updateProjectionMatrix()
light.shadow.normalBias=span*.00024
scene.add(light,light.target,floor,new T.HemisphereLight(0xe6f4ff,0xf4eadd,0.55))
let time=0, playing=false, previous=0, filming=false
function aim(index,t){
  const [,eye,target]=cameras[index]
  controls.target.fromArray(target)
  camera.position.fromArray(eye).sub(controls.target)
  if(model.orbit && index===0){
    const angle=t/duration*Math.PI*2
    camera.position.applyAxisAngle(camera.up,angle)
    camera.position.z*=1+0.58*Math.sin(angle)
    camera.position.setLength(span*2.2)
  }
  camera.position.multiplyScalar(Math.max(1,1.18/camera.aspect)).add(controls.target)
  controls.update()
}
function resize(){
  if(filming||!host.clientHeight)return
  renderer.setPixelRatio(Math.min(devicePixelRatio,2))
  renderer.setSize(host.clientWidth,host.clientHeight)
  camera.aspect=host.clientWidth/host.clientHeight
  camera.updateProjectionMatrix()
  aim(+$('angle').value,time)
  draw(time)
}
function draw(t){
  time=Math.max(0,Math.min(duration,t))
  const metric=model.update(time)
  if(model.orbit && +$('angle').value===0)aim(0,time)
  const phase=stages.findLastIndex(([at])=>time>=at)
  $('phase').textContent=stages[phase][1]
  $('metric').textContent=metric
  $('clock').textContent=time.toFixed(2)+' / '+duration.toFixed(2)+' s'
  $('seek').value=time
  Array.from($('chapters').children).forEach((b,i)=>b.classList.toggle('current',i===phase))
  renderer.render(scene,camera)
  return {time,phase:stages[phase][1],metric}
}
function play(on){
  playing=on
  previous=performance.now()
  $('toggle').textContent=playing?'Pause':'Play'
}
function seek(t){play(false);return draw(t)}
function tick(now){
  if(filming)return
  if(playing){
    draw(time+Math.max(0,now-previous)*0.001*Number($('speed').value))
    if(time>=duration)play(false)
  }
  previous=now
  requestAnimationFrame(tick)
}
document.title=$('name').textContent=title
$('seek').max=duration
$('seek').oninput=e=>seek(Number(e.target.value))
$('reset').onclick=()=>seek(0)
$('toggle').onclick=()=>{if(time>=duration)seek(0);play(!playing)}
for(const [i,[label]] of cameras.entries())$('angle').add(new Option(label,i))
$('angle').onchange=$('fit').onclick=()=>{aim(+$('angle').value,time);draw(time)}
for(const [t,label] of stages){
  const button=document.createElement('button')
  button.textContent=label
  button.onclick=()=>seek(t)
  $('chapters').appendChild(button)
}
for(const file of [...Object.keys(cad),'Credits'])$('file').add(new Option(file,file))
$('file').onchange=()=>$('code').textContent=cad[$('file').value]?.source??notices
$('source').onclick=()=>{play(false);$('file').onchange();$('dialog').showModal()}
$('close').onclick=()=>$('dialog').close()
controls.addEventListener('change',()=>{if(!playing&&!filming)renderer.render(scene,camera)})
new ResizeObserver(resize).observe(host)
resize()
requestAnimationFrame(tick)
const canvas=document.createElement('canvas'), ctx=canvas.getContext('2d',{alpha:false})
window.studio={duration,highlights:highlights??[[0,duration,0,1]],title,seek,root,
  checkMotion(){
    play(false)
    const report=verifyMotion(root,model,create===inspectPart)
    seek(0)
    return report
  },
  capture(t,view,width,speed=1){
    if(!filming){
      play(false)
      filming=true
      canvas.width=width
      canvas.height=width*9/16
      renderer.setPixelRatio(1)
      renderer.setSize(width,canvas.height,false)
      camera.aspect=16/9
      camera.updateProjectionMatrix()
    }
    $('angle').value=String(view)
    aim(view,t)
    const {phase,metric}=draw(t)
    ctx.drawImage(renderer.domElement,0,0)
    ctx.save()
    ctx.scale(width/1920,width/1920)
    ctx.fillStyle='#147368'
    ctx.font='bold 23px system-ui'
    ctx.fillText(title.toUpperCase(),68,70,1350)
    ctx.fillStyle='#142f38'
    ctx.font='bold 51px system-ui'
    ctx.fillText(phase,65,133,1420)
    ctx.textAlign='right'
    ctx.font='bold 29px system-ui'
    ctx.fillText((speed===1?'':speed+'×   /   ')+t.toFixed(2)+' s',1852,75)
    ctx.fillText(metric,1852,1015,1700)
    ctx.fillStyle='#c4d2d6'
    ctx.fillRect(68,1043,1784,6)
    ctx.fillStyle='#087d72'
    ctx.fillRect(68,1043,1784*time/duration,6)
    ctx.restore()
    return canvas.toDataURL('image/jpeg',0.94).split(',')[1]
  }
}
