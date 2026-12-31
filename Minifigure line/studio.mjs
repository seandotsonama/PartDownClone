import * as T from 'three'
import {clearance} from './clearance.mjs'
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js'
import {mergeGeometries,toCreasedNormals} from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {shots,shotAt,duration,chapters,names,storyAt,clockAt} from './shots.mjs'
import {runLine} from './motion.mjs'
const data=JSON.parse(document.getElementById('geometry').textContent)
const $=x=>document.getElementById(x)
const screen=$('stage'),hud=$('overlay'),ctx=hud.getContext('2d')
const renderer=new T.WebGLRenderer({canvas:screen,antialias:true,preserveDrawingBuffer:true,alpha:false,powerPreference:'high-performance'})
renderer.shadowMap.enabled=true
renderer.shadowMap.type=T.PCFShadowMap
renderer.setPixelRatio(1)
const scene=new T.Scene(),camera=new T.PerspectiveCamera(38,16/9,3,40000)
camera.up.set(0,0,1)
const orbit=new OrbitControls(camera,screen)
orbit.maxPolarAngle=Math.PI*.491
orbit.minDistance=55
orbit.maxDistance=20100
orbit.zoomToCursor=true
const pi=Math.PI,rad=pi/180
const V=(...v)=>new T.Vector3(...v)
const root={},node={},materials={},models={},origins={}
const add=(parent,obj)=>{parent.add(obj);return obj}
function group(parent,name){const n=add(parent,new T.Group());n.name=name||'';return n}
function pos(o,x=0,y=0,z=0,a=0,b=0,c=0){o.position.set(x,y,z);o.rotation.set(a,b,c,'XYZ');return o}
function mat(c,options={}){
 if(typeof c!=='string')return c
 if(!materials[c]){
 let shiny=['#617f90','#b6cbd4','#d7e3e7','#7c9caa','#284655'].includes(c)
 materials[c]=new T.MeshStandardMaterial({color:c,metalness:shiny?.34:.055,roughness:shiny?.36:.46,...options})
 if(c==='#90dbe6')Object.assign(materials[c],{transparent:true,opacity:.135,depthWrite:false})
 }
 return materials[c]
}
function mesh(parent,geo,c){let o=add(parent,new T.Mesh(geo,mat(c)));o.castShadow=!o.material.transparent;o.receiveShadow=!o.material.transparent;return o}
const plain=new T.BoxGeometry()
function box(parent,c,x,y,z,w,d,h,a=0,b=0,q=0){let o=mesh(parent,plain,c);o.scale.set(w,d,h);return pos(o,x,y,z,a,b,q)}
function cyl(parent,c,x,y,z,r,h,a=0,b=0){let g=new T.CylinderGeometry(r,r,h,32);g.rotateX(pi/2);return pos(mesh(parent,g,c),x,y,z,a,b)}
function tube(parent,c,p,r,steps=42,edges=8){return mesh(parent,new T.TubeGeometry(new T.CatmullRomCurve3(p.map(k=>V(...k))),steps,r,edges,false),c)}
function dot(parent,c,x,y,z,r){return pos(mesh(parent,new T.SphereGeometry(r,15,10),c),x,y,z)}
for(const [L,p] of Object.entries(data.layout)){
 root[L]=pos(group(scene,L),...p.slice(0,3),0,0,p[3]*rad);node[L]={}
}
root.P.visible=false
const prep=data.geom.map(([v,i])=>{
 const b=new T.BufferGeometry()
 b.setAttribute('position',new T.Float32BufferAttribute(v,3));b.setIndex(i)
 const geom=toCreasedNormals(b,.46);geom.computeBoundingSphere();return geom
})
const batch={}
for(const [L,id,src,key,xyz] of data.instances){
 let g=id.split('__')[0],name=L+'_'+g,col=data.colors[src]
 if(!batch[name]){batch[name]={};node[L][g]=group(root[L],name)}
 ;(batch[name][col]??=[]).push(prep[key].clone().translate(...xyz))
}
for(let [name,colors] of Object.entries(batch)){
 const [L,g]=name.split('_')
 for(const [color,geos] of Object.entries(colors)){
  const geo=geos.length===1?geos[0]:mergeGeometries(geos)
  mesh(node[L][g],geo,color)
 }
}
function pivot(o,x,y,z){for(let m of o.children)m.position.sub(V(x,y,z));return pos(o,x,y,z)}
const piv={head:0,torso:130,arm0:55,arm1:205,hand0:275,hand1:325,leg0:360,leg1:520,hip:440,base:630,hood:755}
for(let [g,x] of Object.entries(piv)){
 let t=node.P[g]
 pivot(t,x,0,0);pos(t)
 models[g]=t
}
function copy(parent,kind,id){let c=add(parent,models[kind].clone());c.name=id;c.userData.cad=kind;return c}
const ink='#172735',yellow='#ffb91c',aqua='#00a993',brown='#924525'
function head(parent,id,paint=true){
 let o=copy(parent,'head',id)
 let eyes=group(o,'eyes'),smile=group(o,'smile')
 function decal(parent,color,geometry,x,z,r=21.04){
  const p=geometry.attributes.position
  for(let i=0;i<p.count;i++){
   const u=x+p.getX(i),v=z+p.getY(i)
   p.setXYZ(i,u,-Math.sqrt(r*r-u*u),v+(geometry.type==='PlaneGeometry'?4.6*(u/8)**2:0))
  }
  geometry.computeVertexNormals()
  mesh(parent,geometry,color)
 }
 for(let s of [-1,1]){
  decal(eyes,ink,new T.RingGeometry(0,2.25,24,4),7*s,24)
  decal(eyes,'#fffcef',new T.CircleGeometry(.65,16),7*s-.5,24.73,21.09)
  decal(smile,'#f48b27',new T.RingGeometry(0,1.84,24,4),11*s,17)
 }
 decal(smile,ink,new T.PlaneGeometry(16,2,24,1),0,13)
 eyes.visible=smile.visible=paint;o.eyes=eyes;o.smile=smile
 return o
}
function torso(parent,id,paint=true){
 let o=copy(parent,'torso',id),mark=group(o,'print')
 box(mark,brown,0,-17.02,8,56,.04,6)
 box(mark,'#4d3127',0,-17.06,29,52,.04,10,0,-.68)
 box(mark,'#bb6336',0,-17.10,29,52,.04,6.3,0,-.68)
 box(mark,yellow,0,-17.06,8,10,.04,8)
 box(mark,brown,0,-17.10,8,6,.04,4)
 for(let s of [-1,1])box(o,yellow,5*s,-17.02,51,13,.04,5,0,-s*.57)
 box(o,ink,0,-10,65,8,1.2,8)
 mark.visible=paint;o.print=mark
 return o
}
function upper(parent,id){
 const o=group(parent,id);torso(o,id+'.torso')
 for(let i of [0,1]){
  pos(copy(o,'arm'+i,id+'.arm'+i),i?43.5:-43.5,0,5)
  pos(copy(o,'hand'+i,id+'.hand'+i),i?43.5:-43.5,0,-6.5)
 }
 return o
}
function lower(parent,id){
 let o=group(parent,id);copy(o,'hip',id+'.hip')
 for(let i of [0,1])pos(copy(o,'leg'+i,id+'.leg'+i),i?16.5:-16.5,0,0)
 return o
}
function label(parent,text,x,y,z,w,h,a=0,b=0,c=0,color='#143745'){
 const cv=document.createElement('canvas');cv.width=768;cv.height=Math.round(768*h/w)
 let btx=cv.getContext('2d');btx.fillStyle=color;btx.fillRect(0,0,cv.width,cv.height)
 btx.fillStyle='#ffc039';btx.fillRect(0,0,16,cv.height);btx.fillStyle='white';btx.font='bold '+Math.floor(Math.min(cv.height*.6,1160/text.length))+'px Arial'
 btx.textAlign='center';btx.textBaseline='middle';btx.fillText(text,390,cv.height*.525,690)
 let tx=new T.CanvasTexture(cv);tx.colorSpace=T.SRGBColorSpace;tx.anisotropy=4
 let m=new T.MeshBasicMaterial({map:tx,side:T.DoubleSide})
 return pos(mesh(parent,new T.PlaneGeometry(w,h),m),x,y,z,a,b,c)
}
scene.background=new T.Color('#dce7eb')
const floor=mesh(scene,new T.PlaneGeometry(80000,80000),'#cedce1')
floor.castShadow=false;floor.position.z=-1
let grid=add(scene,new T.GridHelper(36000,90,0x99b1bf,0xa2b5bd));grid.rotation.x=pi/2;grid.material.opacity=.23;grid.material.transparent=true
const hemi=add(scene,new T.HemisphereLight(0xf5fbff,0x97b4bf,1.62));hemi.position.set(0,0,1)
const sun=add(scene,new T.DirectionalLight(0xfff4e3,2.14))
const fill=add(scene,new T.DirectionalLight(0xc3e7ff,1.14))
fill.position.set(4,1,3)
sun.castShadow=true;scene.add(sun.target);sun.shadow.mapSize.set(2048,2048)
sun.shadow.bias=-.00027;sun.shadow.normalBias=.62;sun.shadow.radius=2
let stage=runLine({T,scene,root,node,data,V,add,mat,pos,pivot,copy,box,mesh,cyl,dot,tube,head,torso,upper,lower,label,group})
const world=(L,p)=>L==='W'?V(...p):root[L].localToWorld(V(...p))
let t=0,playing=false,rate=1,manual=false,preset='Auto',capture=false,state,shot,view,dirty=true
const fixed={Overview:['W',[-125,-520,700],[-4400,-8600,5990]],Heads:['A',[-1130,0,839],[740,-3450,1970]],Torso:['B',[-1980,0,982],[420,-1830,1120]],Arms:['B',[-109,0,870],[585,-1550,838]],Legs:['C',[-1010,0,962],[234,-920,411]],Kitting:['D',[1500,-163,1561],[-1037,3621,2019]],Bagger:['E',[4040,0,1214],[1204,-2920,888]]}
let ww=0,hh=0
function resize(w,h){
 let r=Math.min(devicePixelRatio||1,2)
 ww=w||Math.round(screen.clientWidth*r);hh=h||Math.round(screen.clientHeight*r)
 if(ww<2||hh<2)return
 renderer.setSize(ww,hh,false);hud.width=ww;hud.height=hh;camera.aspect=ww/hh;camera.updateProjectionMatrix();dirty=true
}
function draw(){
 let time=storyAt(t)
 shot=shotAt(storyAt(t));let [start,L,title,detail,p,d,f]=shots[shot]
 let k=Math.max(0,Math.min(1,(storyAt(t)-start)/((shots[shot+1]?.[0]??99)-start)))
 state=stage(storyAt(t),L)
 if(preset==='Auto'&&!manual){
  p=[...p]
  if(start===7.5){p[0]=state.headX;p[2]=state.headZ+7}
  if(start===19){p[2]=state.blankZ-24;d=[183,-795+319*k,456-199*k]}
  if(start===33.5){p[1]=state.torsoY}
  if(start===16){d=[231,-637,461+324*k]}
  if(start===13)p[0]=state.headX
  if(start===16){let r=Math.min(1,Math.max(0,(k-.72)*6));p[0]=state.outA*(1-r)+652*r;p[1]=state.outAY*(1-r)-329*r;p[2]=state.outAZ-16}
  if(start===19)p[0]=state.blankX
  if(start===33.5)p[0]=Math.min(state.torsoX,206)
  if(start===22.2)d=[419,-22-145*k,209+136*k]
  if(start===60)p[2]=Math.min(941,Math.max(803,state.legZ+28))
  if(start===29)p[0]=state.torsoX
  if(start===37.5){const u=Math.min(1,Math.max(0,(k-.25)*1.65)),move=u*u*(3-2*u);p[1]+=169*move;p[2]-=42*move;d=[41,-372+204*move,517-27*move]}
  if(start===40){p[1]=-145+87*k;d=[19,-298,449]}
  if(start===45.5){let r=Math.min(1,Math.max(0,(k-.75)*6));p[0]=state.upperX*(1-r)+1240*r;p[1]=state.upperY*(1-r)-322*r;p[2]=Math.max(749,state.upperZ+19);d=[222,-675,481+296*k]}
  if(start===52){p[0]=state.lowerX;p[1]=state.lowerY}
  if(start===60){p[0]=state.outC;p[1]=state.legY}
  if(start===70)p[0]=state.pocket
  if(start===78.4){p[0]=state.pocket;p[2]=1871;d=[602,105,646]}
  if(start===83.5){let close=Math.min(1,Math.max(0,k*3.1)),feed=Math.min(1,Math.max(0,(k-.42)*2.1));const arc=Math.max(0,Math.min(1,(k-.06)*2.3)),angle=-.48+1.06*arc*arc*(3-2*arc),span=2060-910*close;p[2]=1360-421*close-168*feed;d=[span*Math.sin(angle),-span*Math.cos(angle),315-175*close]}
  if(start===87.5){p[2]=state.fillZ;p[0]=state.fillX;d=[710+159*k,-998+411*k,492-355*k]}
  if(start===94){p[0]=state.packX;p[2]=Math.max(421,state.packZ+22)}
 }
 if(preset!=='Auto'){[L,p,d]=fixed[preset];f=1;k=.5}
 if(!manual){
  let tgt=world(L,p),rel=V(...d)
  if(L!=='W')rel.applyQuaternion(root[L].quaternion)
  rel.applyAxisAngle(V(0,0,1),(.5-k)*(start===0||start===64?.33:.135))
  rel.multiplyScalar((1+(1/f-1)*k)*Math.max(1,1.67/camera.aspect))
  camera.position.copy(tgt.clone().add(rel))
  orbit.target.copy(tgt)
  orbit.update()
 }
 node.A.post.visible=manual||preset!=='Auto'||!(time>=7.48&&time<19)
 node.B.post.visible=manual||preset!=='Auto'||!(time>=19&&time<25||time>=37.5&&time<49)
 node.E.console.visible=node.E.signals.visible=manual||preset!=='Auto'||time<80
 let dist=camera.position.distanceTo(orbit.target),size=dist*.78
 camera.near=Math.max(1,dist/240);camera.far=Math.max(23000,dist*5);camera.updateProjectionMatrix()
 sun.target.position.copy(orbit.target);sun.position.copy(orbit.target).add(V(-.65,-.85,1.75).multiplyScalar(Math.max(1300,size)))
 let sh=sun.shadow.camera
 Object.assign(sh,{left:-size,right:size,bottom:-size,top:size,near:2,far:Math.max(6400,size*4)})
 sun.shadow.normalBias=Math.min(2.1,size*.00094);sun.shadow.bias=dist<730?-.000035:-.00018
 sh.updateProjectionMatrix()
 view=manual?'W':L
 for(let m of 'ABCDE'){
  root[m].visible=view==='W'||m===view||'DE'.includes(m)&&'DE'.includes(view)
  if(node[m].guard)node[m].guard.visible=view==='W'||preset!=='Auto'
  if(node[m].glass)node[m].glass.visible=view==='W'||m==='C'||preset!=='Auto'
 }
 renderer.render(scene,camera)
 decorate(shot,t,title,detail,state);dirty=false
}

function clock(s){return String(Math.floor(s/60)).padStart(2,'0')+':'+String(Math.floor(s)%60).padStart(2,'0')}
function decorate(i,t,title,detail,s){
 let L=shots[i][1],isAuto=preset==='Auto'&&!manual
 let w=ww,h=hh,unit=w/1920
 ctx.clearRect(0,0,w,h)
 ctx.save();ctx.scale(unit,unit);let H=h/unit
 let dark='#0b2738',green='#8bf0d9',amber='#ffbf38'
 function panel(x,y,w,h,r,color){ctx.fillStyle=color;ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill()}
 function txt(text,x,y,sz,color,bold=600,align='left'){
  ctx.font=bold+' '+sz+'px Arial, Helvetica, sans-serif';ctx.textAlign=align;ctx.fillStyle=color;ctx.fillText(text,x,y)
 }
 let top=32
 const small=!capture&&screen.clientWidth<=640
 if(H>580){
  ctx.font="700 23px Arial"
  let lbl=names[L],len=ctx.measureText(lbl).width+116
  panel(43,top,len,58,11,dark)
  for(let j of [0,1,2]){ctx.save();ctx.translate(64+j*13,top+16);ctx.transform(1,0,-.33,1,0,0);panel(2,0,8,26,1,[amber,'#f7faf7',green][j]);ctx.restore()}
  txt(lbl,122,top+38,23,'white',700)
  let metric=L==='W'?'CONCEPT LAYOUT':L==='A'?'23,000 HEADS / H':L==='B'?'8,000 BODIES / H':L==='C'?'14,400 SETS / H':L==='D'?s.count+' OF 5 ITEMS':s.pouches?'1 POUCH ACCEPTED':storyAt(t)<87.5?'5 ITEMS CHECKED':storyAt(t)<91?'FILL  /  CUTAWAY':'5 ITEMS IN POUCH'
  let desc='ABC'.includes(L)?'STATION REFERENCE':L==='W'?'ILLUSTRATIVE TIMING':L==='D'?'TRACKED POCKET':'TRACKED KIT'
  if(i===24||i===26){
   desc='FILM STATUS'
   metric=s.seal.cut?'POUCH CUT':s.seal.top?'TOP SEALED':i===26?'TOP SEAL':s.seal.bottom?'BOTTOM SEALED':s.seal.seam?'BACK SEALED':'FORMING TUBE'
  }
  if(small){
   $('mobilePhase').textContent=names[L].replace(/ +/g,' ')+'  ·  '+metric
   ctx.clearRect(0,0,1920,H)
  }
  if(!small)panel(1538,top,338,91,12,dark)
  if(!small){txt(desc,1852,top+30,18,green,700,'right');txt(metric,1852,top+67,29,'white',700,'right')}
  if(isAuto&&shots[i][0]===64){
   for(let [j,[x,y,x1,y1,name]] of [[665,1254,1820,1828,'HEADS'],[1257,-441,1820,969,'BODIES'],[934,-1775,1820,220,'LEG SETS']].entries()){
    let q=V(x,y,930).project(camera),r=V(x1,y1,2050).project(camera)
    let a=(q.x+1)*960,b=H*(1-q.y)/2,c=(r.x+1)*960,d=H*(1-r.y)/2
    ctx.save();ctx.strokeStyle='#093646';ctx.lineWidth=5;ctx.setLineDash([9,9]);ctx.beginPath();ctx.moveTo(a,b);ctx.lineTo(c,d);ctx.stroke();ctx.restore()
    let k=Math.max(0,Math.min(1,(storyAt(t)-64-.19*j)*.48));k=k*k*(3-2*k)
    let x2=a+(c-a)*k,y2=b+(d-b)*k
    ctx.fillStyle=amber;ctx.strokeStyle=dark;ctx.lineWidth=4;ctx.beginPath();ctx.arc(x2,y2,10,0,Math.PI*2);ctx.fill();ctx.stroke()
    panel(a-157,b-23,137,45,8,dark);txt(name,a-88,b+8,22,'white',700,'center')
   }
  }
  if(isAuto&&(i===0||shots[i][0]===64)){
   let labels=i===0?[['A   HEADS',[-2070,1610,1370]],['B   UPPER BODIES',[-1990,0,1450]],['C   LEG SETS',[-2200,-1600,1450]],['D   PACKING',[2070,-415,2120]]]:[]
   for(let [title,co] of labels){
    let r=V(...co).project(camera),x=(r.x+1)*960,y=(1-r.y)*H/2
    let width=title.length===1?55:24+title.length*14.6
    if(y>89&&y<H-155){
     ctx.strokeStyle=dark;ctx.lineWidth=2.4;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x,y-27);ctx.stroke()
     panel(x-width/2,y-72,width,47,9,dark);txt(title,x,y-40,22,'white',700,'center')
     ctx.fillStyle=amber;ctx.beginPath();ctx.arc(x,y,6,0,Math.PI*2);ctx.fill()
    }
   }
  }
 }
 if(capture||screen.clientWidth>640){
 let y=H-157
 panel(43,y,1833,125,15,'rgba(7,33,48,.955)')
 panel(68,y+27,6,70,3,amber)
 txt(title,96,y+52,39,'white',700)
 txt(detail,97,y+96,26,'#d7e9ec',400)
 txt(String(i+1).padStart(2,'0')+'  /  '+shots.length,1845,y+54,26,green,700,'right')
 txt([5,6,10,11,14,24].includes(i)?'EXTENDED VIEW':'CONCEPT TIMING',1845,y+91,18,'#b1cbd1',700,'right')
 panel(65,y+121,1785,4,2,'#456678');panel(65,y+121,1785*t/duration,4,2,amber)
 }else{
  $('mobileTitle').textContent=title;$('mobileDetail').textContent=detail
 }
 ctx.restore()
 if(!capture){
  $('seek').value=t;$('read').textContent=clock(t)+' / '+clock(duration)
  $('seek').style.setProperty('--done',100*t/duration+'%')
  let ch=chapters.findLastIndex(([a])=>a<=t)
  Array.from($('chapters').children).forEach((n,j)=>n.classList.toggle('sel',j===ch))
  $('cam').value=manual?'Orbit':preset
 }
}
function play(on){playing=on;$('play').textContent=on?'Ⅱ  Pause':'▶  Play';$('play').ariaLabel=on?'Pause':'Play'}
function seek(v,auto=false){
 t=Math.min(duration,Math.max(0,v));if(auto){manual=false;preset='Auto'}
 dirty=true
}
for(let [time,name] of chapters){
 let b=document.createElement('button');b.textContent=name;b.onclick=()=>seek(time,true);$('chapters').appendChild(b)
}
for(let label of ['Auto',...Object.keys(fixed),'Orbit'])$('cam').add(new Option(label==='Auto'?'Follow cycle':label,label))
$('cam').onchange=e=>{manual=e.target.value==='Orbit';if(!manual)preset=e.target.value;dirty=true}
$('seek').oninput=e=>{seek(Number(e.target.value))}
$('play').onclick=()=>{if(t>=duration)seek(0,true);play(!playing)}
$('reset').onclick=()=>{play(false);seek(0,true)}
$('speed').onchange=e=>rate=Number(e.target.value)
$('fit').onclick=()=>{preset='Overview';manual=false;dirty=true}
$('full').onclick=()=>document.fullscreenElement?document.exitFullscreen():$('app').requestFullscreen()
$('source').onclick=()=>{
 let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([Uint8Array.from(atob($('sources').textContent),c=>c.charCodeAt(0))],{type:'application/zip'}))
 a.download='Minifigure CAD and motion.zip';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
}
orbit.addEventListener('start',()=>{manual=true;dirty=true})
orbit.addEventListener('change',()=>{dirty=true})
window.onkeydown=e=>{
 if(['INPUT','SELECT','BUTTON'].includes(e.target.tagName))return
 if(e.key===' '){e.preventDefault();$('play').click()}
 if(e.key==='ArrowRight'||e.key==='ArrowLeft')seek(t+(e.key==='ArrowRight'?1:-1))
 if(e.key==='Home')$('reset').click()
}
let last=performance.now()
function step(now){
 let dt=Math.min((now-last)/1000,.16);last=now
 if(!capture){
  if(playing){seek(t+dt*rate);if(t>=duration)play(false)}
  if(dirty)draw()
 }
 requestAnimationFrame(step)
}
let cc=document.createElement('canvas'),ct=cc.getContext('2d',{alpha:false})
let gauge
window.line={root,
 overlaps(cell,pattern,hardware){gauge??=clearance(T,data,node,root);return gauge(cell,new RegExp(pattern),hardware&&new RegExp(hardware),pattern===undefined)},
 duration,shots,inspect(v){return stage(storyAt(v),'W').inspect()},clockAt,storyAt,
 status(){return {t,playing,manual,preset,rate,shot}},
 size(w,h){capture=true;play(false);resize(w,h);cc.width=ww;cc.height=hh},
 render(v,quality=.94){seek(v,true);draw();ct.drawImage(screen,0,0);ct.drawImage(hud,0,0);return cc.toDataURL('image/jpeg',quality).split(',')[1]},
 get calls(){return renderer.info.render}
}
window.onresize=()=>{if(!capture)resize()}
$('seek').max=duration;resize();draw();play(true);last=performance.now();requestAnimationFrame(step)
