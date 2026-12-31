export function filmCell(api){
const {T,root,node,V,pos,pivot,copy,box,mesh,cyl,dot,tube,head,upper,lower,group,alpha,ns,transport}=api
const {D,E}=root,dd=node.D,ee=node.E,pi=Math.PI,H=pi/2
const kit=['head','upper','lower','base','hood']
const locations=[[-108,39],[1,39],[103,39],[-53,-47],[51,-47]]
const samples=kit.map((k,i)=>{
 let make=(parent,id)=>i===0?head(parent,id):i===1?upper(parent,id):i===2?lower(parent,id):copy(parent,k,id)
 let tray=group(D,'K'+i+'.bowl')
 pos(tray,750*i+locations[i][0],-543,0)
 for(let [j,r] of [98,192].entries()){
  let n=[j?18:8,j?8:4,j?13:6,j?10:5,j?15:6][i]
  for(let a=0;a<n;a++){
   let t=a*2*pi/n
   const radius=i===1?(j?187:105):r
   pos(make(tray,'tray.'+i+'.'+j+'.'+a),radius*Math.cos(t),radius*Math.sin(t),(j?2039.5:2001)+(i===1?16.86:0),0,0,t+(i===1?H:0))
  }
 }
 let obj=make(D,'K01.'+k)
 return {tray,obj}
})
const separators=ns(21,i=>{
 let o=i?dd.divider.clone():dd.divider
 if(i)D.add(o)
 o.name='D.wall.'+i
 return o
})
pivot(ee.roll,4195,0,2180)
for(let [i,[x,z]] of [[4024,1950],[4096,1902],[4050,1819]].entries())pivot(ee['guide'+i],x,0,z)
function art(){
 const c=document.createElement('canvas');c.width=512;c.height=512
 const q=c.getContext('2d')
 q.fillStyle='#fdf2ce';q.fillRect(0,0,512,512)
 q.fillStyle='#11394a';q.fillRect(32,24,448,465)
 q.fillStyle='#008b86';q.fillRect(32,40,448,420)
 q.fillStyle='#126162'
 for(let i=0;i<5;i++){q.beginPath();q.moveTo(32,341+i*23);q.lineTo(480,185+i*23);q.lineTo(480,197+i*23);q.lineTo(32,353+i*23);q.fill()}
 q.fillStyle='#ffbc26';q.beginPath();q.arc(256,221,109,0,pi*2);q.fill()
 q.fillStyle='#153145';q.beginPath();q.arc(223,204,10,0,pi*2);q.arc(289,204,10,0,pi*2);q.fill()
 q.lineCap='round';q.lineWidth=9;q.strokeStyle='#153145';q.beginPath();q.arc(256,214,55,.17*pi,.83*pi);q.stroke()
 q.fillStyle='#fdf7e9';q.font='bold 37px Arial';q.textAlign='center';q.fillText('FIGURE  KIT',256,398)
 q.fillStyle='#171e22';q.fillRect(6,52,20,38);q.fillRect(486,52,20,38)
 for(let i of [4,10,16,493,499,505]){q.fillStyle='#c8bca7';q.fillRect(34,i,446,2)}
 let tx=new T.CanvasTexture(c);tx.colorSpace=T.SRGBColorSpace;tx.wrapS=tx.wrapT=T.RepeatWrapping;tx.anisotropy=4
 return tx
}
const tx=art()
const wrap=new T.MeshStandardMaterial({map:tx,side:T.DoubleSide,roughness:.53,transparent:true})
const skin=new T.MeshStandardMaterial({map:tx,side:T.DoubleSide,roughness:.53,transparent:true})
const rollMat=tx.clone()
rollMat.center.set(.5,.5)
rollMat.rotation=-H
rollMat.repeat.set(1,4)
rollMat.needsUpdate=true
mesh(ee.roll,new T.CylinderGeometry(203,203,687,90,1,true),new T.MeshStandardMaterial({map:rollMat,roughness:.51,side:T.DoubleSide}))
const line=[[3992,2180],[3991,1950]]
function arc(x,z,start,stop){
 for(let i=1;i<=18;i++){
  let a=start+(stop-start)*i/18
  line.push([x+33*Math.cos(a),z+33*Math.sin(a)])
 }
}
arc(4024,1950,pi,pi*1.55)
line.push([4091,1934.6])
arc(4096,1902,pi*.55,-.32*pi)
line.push([4031,1846])
arc(4050,1819,pi*.7,pi)
const collarStart=line.length-1
let lengths=[0]
for(let i=1;i<line.length;i++)lengths.push(lengths[i-1]+Math.hypot(line[i][0]-line[i-1][0],line[i][1]-line[i-1][1]))
const wrapRows=50
const web=new T.PlaneGeometry(1,1,88,collarStart+wrapRows)
const webPos=web.attributes.position,webUV=web.attributes.uv
const along=new Float32Array(webUV.count)
const rollToTube=mesh(E,web,wrap)
rollToTube.frustumCulled=false
const R=687/(2*pi)
for(let i=0;i<=collarStart+wrapRows;i++){
 const v=Math.max(0,(i-collarStart)/wrapRows)
 const curl=v*v*(3-2*v),z=v?1819-549*v:line[i][1]
 const cx=v?4017-(117-R)*curl:line[i][0]
 for(let j=0;j<=88;j++){
  const a=(2*j/88-1)*pi,theta=a*curl,ix=i*89+j
  const x=cx+(curl?R*(Math.cos(theta)-1)/curl:0)
  const y=curl?R*Math.sin(theta)/curl:R*a
  webPos.setXYZ(ix,x,y,z)
  along[ix]=i<collarStart?1819+lengths[collarStart]-lengths[i]:z
  webUV.setXY(ix,2*j/88-.5,(along[ix]-900)/303)
 }
}
web.computeVertexNormals()
const bag=group(E,'K01.pouch')
const filmSide=(parent,material,rows)=>{
 let g=new T.PlaneGeometry(1,1,48,rows)
 let m=mesh(parent,g,material)
 m.frustumCulled=false
 return m
}
const sleeve=filmSide(E,wrap,48),pouch=filmSide(bag,skin,52)
const crimp=(g,z)=>{
 const bars=group(g,'weld')
 pos(bars,0,0,z)
 box(bars,'#f6e8bb',0,0,0,2.5,337,14)
 for(let k=-2;k<=2;k++)box(bars,'#b8a67f',0,0,k*2.5,3,333,.72)
 return bars
}
const foot=crimp(bag,-144),lip=crimp(bag,144),nextBottom=crimp(E,907)
const back=box(E,'#ffc548',3790.6,0,1169,3,12,195)
const clamp=x=>Math.max(0,Math.min(1,x))
function profile(m,rows,lower,upper,materialCoordinate,shape){
 const p=m.geometry.attributes.position,uv=m.geometry.attributes.uv
 for(let i=0;i<=rows;i++){
  let z=upper+(lower-upper)*i/rows
  const [round,width,flat]=shape(z)
  for(let j=0;j<=48;j++){
   let a=2*pi*(j/48-.5),k=i*49+j
   let x=round*Math.cos(a),y=width*Math.sin(a)
   x=x*(1-flat)+Math.sign(x)*.78*flat
   y=y*(1-flat)+Math.asin(Math.sin(a))/H*168.5*flat
   p.setXYZ(k,x,y,z)
   uv.setXY(k,j/24-.5,(z+materialCoordinate)/303)
  }
 }
 p.needsUpdate=uv.needsUpdate=true
 m.geometry.computeVertexNormals()
}
pos(sleeve,3900,0,0)
pos(nextBottom,3900,0,907)
const partsVector=V(),tilting=new T.Quaternion()

return (t,state,f,u,pulse)=>{
 let p=0
 for(let i=0;i<4;i++)p+=750*f(71.0+i*1.8,71.8+i*1.8)
 p+=389*f(78.1,79.25)+Math.min(372,335*Math.max(0,t-87.64))
 let count=0,items=[]
 separators.forEach((o,i)=>{
  const x=p+375*(i-11);o.position.x=x;o.visible=x>=-375&&x<3724
 })
 const draw=303*f(85.38,86.96)
 const tail=180*f(80.22,83.66)
 const travel=tail+draw
 ee.roll.rotation.y=-travel/203
 for(let i=0;i<3;i++)ee['guide'+i].rotation.y=(i===1?1:-1)*travel/32.5
 const dateline=tail-180+draw
 for(let k=0;k<webUV.count;k++)webUV.setY(k,(along[k]-900+dateline)/303)
 webUV.needsUpdate=true
 const seam=f(83.48,83.89),weld=f(84,84.56),closing=f(91.03,91.68)
 const bottom=t>=84.56,top=t>=91.68,cut=t>=92.1
 const shut=weld-f(84.95,85.35)+closing-f(92.18,92.7)
 ee.seamer.position.x=-33*(1-seam)
 back.scale.z=Math.max(.01,195*seam);back.position.z=1267-97.5*seam
 ee.seal0.position.x=123.2*shut;ee.seal1.position.x=-123.2*shut
 ee.knife.position.x=122*shut+18*pulse(91.85,92.1,92.13,92.27)
 const bottomZ=900+180-tail-draw
 const sealFactor=(delta,extent)=>clamp((extent-Math.abs(delta))/(extent-24))
 const bodyForm=f(90.38,91.65)
 const neckRadius=R-50*f(85.38,86.96)-bodyForm
 const waist=R+36*f(85.38,86.96)+(151.5-R-36)*bodyForm
 const pinch=Math.max(72,132-draw/4)
 profile(sleeve,48,1080-tail,1270,dateline-900,z=>{
  const neck=clamp((z-900)/225)
  return [neckRadius+(R-neckRadius)*neck,waist+(R-waist)*neck,
    Math.max(weld*sealFactor(z-bottomZ,pinch),closing*sealFactor(z-900,122))]
 })
 bag.visible=draw>.002
 foot.visible=bottom;lip.visible=top;nextBottom.visible=top||bottom&&draw<14
 nextBottom.position.z=907-(top?0:Math.min(7,draw/2))
 nextBottom.scale.z=top?1:Math.max(.001,1-draw/14)
 const drop=f(92.44,93.72)
 let packX=3900+122*drop,packZ=900-draw/2-173.5*drop,tilt=-H*drop
 pos(bag,packX,0,packZ,0,tilt)
 const run=Math.max(0,t-93.72)
 if(t>=93.72){
  transport.pose(bag,'E0',run)
  packX=bag.position.x;packZ=bag.position.z
 }
 const take=transport.distance('E',run)
 profile(pouch,52,-draw/2,draw/2,draw/2,z=>{
  const d=z+draw/2,u=draw/2-z
  const fold=Math.max(weld*sealFactor(d,pinch),closing*sealFactor(u,64))
  return [neckRadius,waist,fold]
 })
 foot.position.z=-draw/2+Math.min(7,draw/2)
 if(draw<14)foot.scale.z=Math.max(.001,draw/14)
 else foot.scale.z=1
 const slice=t>=87.5&&t<91
 skin.opacity=slice?.18:1;wrap.opacity=slice?.13:1
 skin.depthWrite=wrap.depthWrite=!slice
 ee.forming.visible=!slice;ee.cage.visible=!(t>=78.4&&t<95.6)
 ee.glass.visible=!slice
 const tubeEdge=sleeve.geometry.attributes.position,bagEdge=pouch.geometry.attributes.position
 let gap=0
 if(bag.visible&&!cut)for(let k=0;k<49;k++)gap=Math.max(gap,Math.hypot(tubeEdge.getX(48*49+k)-bagEdge.getX(k),tubeEdge.getY(48*49+k)-bagEdge.getY(k),tubeEdge.getZ(48*49+k)-bagEdge.getZ(k)-packZ))
 state.seal={seam:t>=83.89,bottom,top,cut,bottomZ,draw,gap,
  backGap:Math.abs(sleeve.geometry.attributes.position.getY(0)-sleeve.geometry.attributes.position.getY(48)),
  rolls:[0,1,2].map(i=>ee['guide'+i].rotation.y),
  registry:Math.abs(webUV.getY((collarStart+wrapRows)*89)-sleeve.geometry.attributes.uv.getY(0)),
  edgeGap:Math.abs(pouch.geometry.attributes.position.getX(52*49+24))*2,
  mouthGap:Math.abs(pouch.geometry.attributes.position.getX(24))*2,
  lowerGap:Math.abs(sleeve.geometry.attributes.position.getX(48*49+24))*2,foot:bag.visible&&foot.visible||nextBottom.visible,lip:bag.visible&&lip.visible}

 for(let i=0;i<5;i++){
  let {obj,tray}=samples[i],a=70+i*1.8
  tray.rotation.z=t*(.18+i*.018)
  const [ox,oy]=locations[i],pad=i===1?18:0
  const opening=pulse(a+.33,a+.56,a+.83,a+.99)
  for(let j=0;j<2;j++)dd['door'+i+j].position.x=(2*j-1)*72*opening
  const down=u(a+.56,a+.56+Math.sqrt(389/9810))
  const bounce=u(a+.56+Math.sqrt(389/9810),a+.56+Math.sqrt(389/9810)+.045)
  let x=p>750*i?p+ox:750*i+ox
  let y=-226+(oy+226)*f(a,a+.33),z=2039.5+pad-194.5*down*down+4905*.045**2*bounce*(1-bounce)
  let owner='gate '+(i+1)
  if(t>=a+.56)owner='chute '+(i+1)
  if(t>=70.86+i*1.8){count++;owner='pocket'}
  const b=87.64+(3545-3389-ox)/335
  const entry=b+355/600
  const travelX=Math.min(3900,3545+600*(t-b))
  const dz=[17,15,-97,-12,-95][i]
  const falling=u(entry,entry+Math.sqrt((1735+pad-748.5-dz)/4905))
  if(t>=b){
   const dx=0,dy=i===0?-47:oy
   const foot=[21,55,30,37,28][i]
   const ramp=clamp((travelX-3575-foot)*Math.tan(24*pi/180)/110)
   x=travelX
   y=oy+(dy-oy)*f(b+.05,b+.38)
   z=1845+pad-110*ramp+(748.5+dz-1735-pad)*falling**2
   owner=falling===1?'pouch':falling>0?'tube':'fill chute'
   if(falling===1){
    partsVector.set(dx,dy,dz).applyQuaternion(bag.quaternion).add(bag.position)
    x=partsVector.x;y=partsVector.y;z=partsVector.z
   }
  }
  pos(obj,x,y,z,0,0,pi)
  if(falling===1){
   tilting.setFromAxisAngle(V(0,0,1),pi)
   obj.quaternion.copy(bag.quaternion).multiply(tilting)
  }
  if(obj.visible)items.push([obj.name,owner,x,y,z])
 }

 let follow=f(87.56,88.65),descend=f(88.53,89.61)
 Object.assign(state,{count,pocket:p,packX,packZ,take,pieces:items,pouches:t>=96.22?1:0,jaws:shut,fillX:3440+460*follow,web:travel,rollAngle:ee.roll.rotation.y,fillZ:1854-174*follow-900*descend})
}
}
