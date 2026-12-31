import {readTransfer} from './transfer.mjs'
import {filmCell} from './packing.mjs'
export function runLine(api){
const {T,scene,root,node,data,V,add,mat,pos,pivot,copy,box,mesh,cyl,dot,tube,head,torso,upper,lower,label,group}=api
const {A,B,C,D,E}=root,aa=node.A,bb=node.B,cc=node.C,dd=node.D,ee=node.E
const pi=Math.PI,H=pi/2,clamp=x=>Math.max(0,Math.min(x,1))
const dk='#183947',silver='#aabec6',gold='#ffbc23',green='#10c699'
const idle=[],drums=[],axles=[],sides=[-1,1],ns=(n,f)=>Array.from({length:n},(_,i)=>f(i))

const alpha=(col,opacity)=>new T.MeshStandardMaterial({color:col,transparent:true,opacity,side:T.DoubleSide,depthWrite:false,roughness:.18})
const clear=alpha('#b9efff',.2)
const fill=filmCell({...api,alpha,ns,transport:readTransfer(T)})
function stock(m,n,x,y,z,r,maker,step=0,range=2*pi,rate=.22){
 let q=ns(n,i=>maker(m,i))
 idle.push(t=>q.forEach((o,i)=>{
  let k=((i/n+t*rate/(2*pi))%1),a=k*range
  pos(o,x+r*Math.cos(a),y+r*Math.sin(a),z+step*k,0,0,a+H)
 }))
}
function roller(cell,key,id,r,slope=0){
 const row=data.instances.find(q=>q[0]===cell&&q[1]===key+'__1')
 const o=pivot(node[cell][key],...row[4])
 drums.push([o,id,r])
 const axis=V(...row[7]),datum=V(...row[4]),offset=datum.clone().add(o.children[0].position)
 const normal=V(-Math.sin(slope),0,Math.cos(slope)),travel=V(Math.cos(slope),0,Math.sin(slope))
 axles.push(()=>{
  const v=axis.clone().applyQuaternion(o.quaternion),center=offset.clone().applyQuaternion(o.quaternion).add(o.position)
  return [center.distanceTo(datum),v.distanceTo(V(0,1,0)),v.cross(normal).dot(travel)*r]
 })
}
for(let i of [0,1]){
 for(let [id,r] of [['a',30],['b',30],['c',30],['d',42],['e',27]])roller(id.toUpperCase(),id+'drum'+i,id,r)
 roller('B','inc'+i,'incline',28.5,25*pi/180)
}
function stripe(m,x1,x2,y,z,w,id,pitch){
 let xs=ns(Math.floor((x2-x1)/pitch),i=>box(m,'#487b80',0,y,z+.3,3,w,.7))
 idle.push((t,dist)=>xs.forEach((s,i)=>s.position.x=x1+(dist[id]+i*pitch)%(x2-x1)))
}
stripe(A,-340,788,0,884,299,'a',118);stripe(B,525,1390,35,901,496,'b',116)
stripe(C,-799,730,-195,927,271,'c',114);stripe(E,3855,5034,0,517,357,'e',190)
for(let [m,x,y,w,text] of [[A,-2350,-454,850,'A   /   HEAD PRINTING'],[B,-2350,-509,857,'B   /   UPPER BODY'],[C,-2350,-485,835,'C   /   LEG SETS'],[D,1375,-870,960,'D   /   KIT PACKING']]){
 label(m,text,x,y,550,w,146,H)
}
for(let i=0;i<5;i++)label(D,['01   HEAD','02   BODY','03   LEGS','04   BASE','05   HOOD'][i],750*i+[-108,1,103,-53,51][i],-260,2182,153,47,H)
let sign=label(E,'FORM  /  FILL  /  SEAL',3941,-412,1639,562,45,H)

for(let [i,y] of [1600,0,-1600].entries()){
 for(let x of [-2950,-1150,570])box(scene,'#f5f7f3',x,y-618,3,1610,14,2)
}
const curves=[-1,0,1].map(i=>new T.CatmullRomCurve3([
 V(-2480,86+i*90,1055),V(-2405,77+i*100,1055),V(-2325,i*112,1055),V(-2220,i*112,1055),V(-2040,i*112,1055),V(-1830,i*112,1055)
]))
for(let curve of curves){
 for(let dy of [-29,29]){
  let p=ns(28,j=>{let v=curve.getPointAt(j/27*.438);return [v.x,v.y+dy,1061]})
  tube(A,dk,p,4)
 }
 for(let dy of [-6,6])tube(A,silver,ns(36,j=>{let v=curve.getPointAt(j/35*.438);return [v.x,v.y+dy,1053]}),2)
}
for(let [j,r] of [94,150,205,297].entries()){
 let row=ns([9,14,20,30][j],i=>copy(A,'head','A.bulk.'+j+'.'+i))
 idle.push(t=>row.forEach((o,i)=>{
  let a=i*2*pi/row.length-Math.min(t,9)*(.24+.036*j)
  pos(o,-2630+r*Math.cos(a),r*Math.sin(a),j===3?1048:1013,pi,0,a)
 }))
}
const lanes=curves.map((c,i)=>ns(9,j=>head(A,j?'A.wait.'+i+'.'+j:'A'+(i+1),false)))
const heads=lanes.map(line=>line[0])
const headGeo=data.geom[data.instances.find(v=>v[2]==='head_blank')[3]][0]
const radius=Math.max(...headGeo.filter((v,i)=>i%3===0))
pivot(aa.pick,-1830,0,1103)
const orient=new T.Quaternion().setFromEuler(new T.Euler(pi,0,H))
const reverse=new T.Quaternion().setFromAxisAngle(V(0,0,1),pi)
const trunnion=V()
const out=group(B,'bodyMotion')
const blank=[]
for(let [i,s] of sides.entries()){
 pivot(bb['blankbar'+i],-2400,s*64,1010)
 for(let k of sides)blank.push([torso(B,'B.blank.'+s+'.'+k,false),s,k])
}
stock(B,12,-2995,0,837,192,(p,i)=>torso(p,'B.raw.'+i,false),0,2*pi,-.44)
stock(B,5,-2995,0,837,99,(p,i)=>torso(p,'B.rawInner.'+i,false),0,2*pi,-.19)
for(let i of [-1,1]){
 for(let s of [-1,1])box(B,silver,-2827,64*i+18*s,951,94,12,6).name='blankSupport'+i+'.'+s
}

const cleats=ns(16,i=>{
 const o=box(B,'#334e5e',0,0,0,11,193,25,0,-25*pi/180)
 o.name='cleat'+i
 return o
})
let incparts=ns(10,i=>torso(B,'B.incline.'+i))
const hose=[[-1210.3895,0,1227.0361],[-1105,0,1276],[-1015,0,1241],[-994,0,1120],[-994,0,1067]]
const hc=new T.CatmullRomCurve3(hose.map(a=>V(...a)))
tube(B,clear,hose,54,50,26)
for(let p of [0,.96]){
 let q=hc.getPointAt(p),n=hc.getTangentAt(p)
 let ring=mesh(B,new T.TorusGeometry(54,6,8,44),silver);ring.position.copy(q);ring.quaternion.setFromUnitVectors(V(0,0,1),n)
}
for(let s of sides)box(B,silver,-700,s*43,937,259,11,28).name='orientRail'+s
box(B,dk,-706,0,917,227,86,14).name='orientPlate'
stock(B,11,-871,0,965,196,(p,i)=>torso(p,'B.orient.'+i),0,2*pi,-.54)
let item=torso(B,'B01.torso'),beam=tube(B,new T.MeshBasicMaterial({color:'#21ccff'}),[[-580,-61,985],[-557,-32,985],[-540,-12,985]],1.8)
let flash=dot(B,new T.MeshBasicMaterial({color:'#5bedff'}),-540,-11,985,4.8)
const halo=add(B,new T.PointLight(0x23ceff,3800,75,1.8));pos(halo,-539,-30,985)
pivot(bb.bnest,-540,0,920);pivot(bb.bgrip,-540,0,985)
const arms=sides.map((s,i)=>copy(B,'arm'+i,'B01.arm'+i))
const hands=sides.map((s,i)=>copy(B,'hand'+i,'B01.hand'+i))
const partner=upper(B,'B02')
const parts=[item,...arms,...hands]
const offsets=[[0,0,0],[-43.5,0,5],[43.5,0,5],[-43.5,0,-6.5],[43.5,0,-6.5]]
box(B,dk,209,224,899,48,56,42).name='bodySupport'
for(let [i,s] of sides.entries()){
 pivot(bb['swing'+i],209+s*142.5,-99,882)
 for(let j=0;j<4;j++)pos(copy(B,'arm'+i,'B.armfeed.'+i+'.'+j),-190+87*s,210+51*j,925)
 pivot(bb['turn'+i],209,224*i,985)
 for(let k of [0,1])pivot(bb['grip'+i+k],209,224*i,985)
}
const spiral=ns(132,j=>{
 let k=j/131,a=2.75*pi*(k-1)+H,r=49+98*k
 return [209+Math.cos(a)*r,-472+Math.sin(a)*r,942+51*k]
})
const path=new T.CatmullRomCurve3(spiral.map(a=>V(...a)))
const Ls=path.getLength()
const fork=sides.map(s=>new T.CatmullRomCurve3([V(209,-325,993),V(182,-300,993),V(209+73*s,-259,961),V(209+142.5*s,-230,902),V(209+142.5*s,-198,882)]))
function guidePath(path,limit){
 let points=ns(133,j=>{let a=path.getPointAt(limit*j/132);return [a.x,a.y,a.z-15.6]})
 tube(B,silver,points,5.2,170)
}
guidePath(path,1)
fork.forEach(c=>guidePath(c,.925))
const queue=ns(11,i=>copy(B,'hand0','B.spiral.'+i))
const pitchFork=fork.map(f=>f.getLength())
const held=new T.Quaternion()
const kin=readTransfer(T)
const carrying=(o,key,time)=>kin.pose(o,key,time)

const hip=copy(C,'hip','C01.hip'),legs=sides.map((s,i)=>copy(C,'leg'+i,'C01.leg'+i))
let drops=ns(4,i=>copy(C,'leg'+i%2,'C.hopper.'+i))
for(let r=0;r<2;r++)stock(C,9+r*6,-2610,0,965,113+r*91,(p,i)=>copy(p,'leg'+i%2,'C.disk.'+r+'.'+i),0,2*pi,-.36)
stock(C,26,-2610,0,1001,290,(p,i)=>copy(p,'leg'+i%2,'C.rim.'+i),0,2*pi,-.43)
for(let i of [-1,0,1]){
 for(let j=0;j<9;j++)pos(copy(C,i===0?'hip':i<0?'leg0':'leg1','C.supply.'+i+'.'+j),-1384-j*94,184+i*105,921)
}
let sets=ns(11,i=>lower(C,'C.belt.'+i))
box(C,silver,-1810,184,942.25,990,12,42.5).name='hipFeedRest'
box(C,silver,-960,203,942.25,12,12,42.5).name='hipPickRest'
ns(5,i=>box(C,dk,-1360+i*123,198,913,108,101,16).name='hipSupport'+i)
pivot(cc.pickup,-960,203,921)
const ms=Object.fromEntries(['0','1'].map(i=>{
 let key='piston'+i+'__3',o=data.instances.find(p=>p[0]==='C'&&p[1]===key)
 return [i,data.samples['64'][key]-o[4][0]]
}))
return function update(t,L){
 let u=(a,b)=>clamp((t-a)/(b-a)),f=(a,b)=>{let k=u(a,b);return clamp(k*k*k*(10+k*(6*k-15)))},pulse=(a,b,c,d)=>f(a,b)-f(c,d)
 sign.visible=t<83.5||t>=95.6
 let state={}
 const feed=f(4.1,7.25),pickup=f(7.5,7.99),rise=f(8.06,8.59)
 const yaw=-H*f(8.62,9.41),roll=-H*(f(8.9,9.64)-f(16.38,16.7))
 let headX=-1830+281*f(8.63,9.49)+399*f(9.62,10.46)+405*f(14.19,14.78)+595*f(16.09,16.62)
 const hy=21*(f(8.91,9.65)-f(16.4,16.7))
 const hz=1103+105*rise-198*f(9.44,10.12)-78*f(16.69,16.88)
 const ht=2*(t-17.11),runA=kin.distance('A',ht)
 pos(aa.pick,headX,hy,hz+43*(1-pickup)+92*f(16.9,17.09),roll,0,yaw)
 trunnion.set(0,-175,33).applyQuaternion(aa.pick.quaternion).add(aa.pick.position)
 const {x:sx,y:sy,z:sz}=trunnion
 pos(aa.spindle,sx+1830,sy+175,sz-1136)
 pos(aa.extension,sx+1830,sy+175,Math.min(40,Math.max(-74,sz-1090)))
 pos(aa.quill,sx+1830,sy+175,0)
 pos(aa.cross,sx+1830,0,0)
 const headOwners=[]
 lanes.forEach((row,i)=>row.forEach((o,j)=>{
  const v=curves[i].getPointAt(1-(j*64+121*(1-feed))/curves[i].getLength())
  pos(o,v.x,v.y,v.z+48,pi,0,H)
  if(j)return
  let support='lane'
  if(t>=7.99){
   o.position.set(0,(i-1)*112,0).applyQuaternion(aa.pick.quaternion).add(V(headX,hy,hz))
   o.quaternion.copy(aa.pick.quaternion).multiply(orient)
   support=t<16.88?'pins':'belt'
  }
  if(ht>=0){support=carrying(o,'A'+i,ht);o.quaternion.multiply(reverse)}
  headOwners.push(support)
  o.eyes.visible=t>=13.07;o.smile.visible=t>=14.97
 }))
 for(let i=0;i<2;i++){
  const b=i*1.9
  pos(aa['ap'+(1+i)],0,-190*pulse(11.64+b,12.56+b,13.91+b,14.18+b),
   -90*pulse(10.54+b,10.96+b,11.16+b,11.61+b)-(111-radius)*pulse(12.61+b,13.07+b,13.36+b,13.91+b))
 }
 const centerA=heads[1].position
 Object.assign(state,{headX,headZ:hz,headOwners,outA:headX+(runA?Math.min(776,runA):0),outAY:Math.max(-310,Math.min(0,centerA.y)),outAZ:Math.max(740,hz-15-154*f(18,18.63))})
 const blankX=-2781+381*f(19.05,19.88)+410*f(20.9,21.97)
 const bz=1010+115*pulse(20.36,20.87,21.87,22.18)
 state.blankX=blankX;state.blankZ=bz
 for(let [o,s,k] of blank){
  const zrot=s*H*f(20.91,21.63),by=s*(64-29*f(21.55,21.89))
  pos(o,blankX+51*k,by,bz,zrot-s*pi,0,s<0?pi:0)
  o.print.visible=t>=23.13
  const j=s<0?0:1,ax=Math.max(blankX,-2400),az=bz+53*(1-f(19.93,20.32))
  pos(bb['blankbar'+j],ax,by,az,zrot)
  pos(bb['holder'+j],ax+2400,by-s*64-10*Math.sin(zrot),az-1010+10*(Math.cos(zrot)-1))
  pos(bb['saddle'+j],ax+2400,by-s*64-10*Math.sin(zrot),0)
  bb.cross.position.x=ax+2400
 }
 pos(bb.bp,0,271*(1-pulse(22.16,22.73,24.14,24.8)),-50*pulse(22.78,23.13,23.73,24.1))

 const beltRun=1098*clamp((t-24.87)/4.3)
 for(let [i,q] of cleats.entries()){
  const s=110*(i-10)+beltRun
  q.visible=s>=0&&s<660
  pos(q,-1790+.9063*s-7,0,924+.42262*s+1,0,-.4363)
 }
 incparts.forEach((o,i)=>{
  const x=i*110+beltRun-385
  o.visible=x>=55
  if(x<660){
   const u=x-330.5
   pos(o,-1490+.9063078*u-3.381,0,1042+.4226183*u+7.25+5*clamp((x-560)/100),0,-25*pi/180)
  }else if(x<1060){
   const v=hc.getPointAt((x-660)/400)
   const turn=clamp((x-660)/160),angle=-25*pi/180*(1-turn)
   pos(o,v.x-37*Math.sin(angle),v.y,v.z-37*Math.cos(angle)-65*clamp((x-976)/84),0,angle,H*turn)
  }else{
   const a=(x-1060)*2*pi/770
   pos(o,-871-123*Math.cos(a),-123*Math.sin(a),965,0,0,H+a)
  }
 })
 const tx=-540+350*f(32.65,33.39)+399*f(37.02,37.58)
 const ty=154*pulse(33.42,33.96,36.44,37.01)
 const turn=pi*(1-f(30.45,32.27)),load=63*(1-f(29,29.87))
 pos(bb.bnest,tx,ty,920,0,0,turn)
 pos(bb.bgrip,-540,0,985+load+82*f(29.94,30.46))
 halo.visible=flash.visible=beam.visible=t>=30.37&&t<32.6
 bb.hold1.position.z=-46*pulse(34,34.36,36.09,36.41)
 pos(bb.hold2,-164*f(44.98,45.49),0,-46*pulse(37.79,38.28,44.61,44.97))
 const gripX=209+231*(1-f(45.49,45.85))+401*f(46.42,47.02)
 const gripY=-45*f(46.44,47.02)
 const gripZ=985+124*(1-f(45.87,46.07))+116*f(46.12,46.41)-183*f(47.02,47.23)+148*f(47.36,47.64)
 const rot=-H*f(46.48,46.99),opened=9*(1-pulse(46.07,46.12,47.24,47.35))
 const bt=2*(t-47.45),runB=kin.distance('B',bt)
 pos(bb.lift,gripX-209,gripY,gripZ-985)
 pos(bb.runner,gripX-209,gripY,0)
 const bodyOwners=[]
 let bodySupport=t<46.12?'nest':'grippers'
 held.setFromAxisAngle(V(1,0,0),rot)
 for(let i=0;i<2;i++){
  const y=gripY+224*i
  pos(bb['turn'+i],gripX,y,gripZ,rot)
  for(let k=0;k<2;k++)pos(bb['grip'+i+k],gripX+sides[k]*opened,y,gripZ,rot)
  const sample=i?partner:out
  if(t<46.12)pos(sample,i?209:tx,i?224:ty,i?920:920+load,0,0,i?0:turn)
  else if(t<47.23){
   sample.quaternion.copy(held)
   sample.position.set(0,0,-65).applyQuaternion(held).add(V(gripX,y,gripZ))
  }else{
   const source=carrying(sample,'B'+i,bt)
   if(i===0)bodySupport=source
   bodyOwners.push(source)
  }
  if(t<47.23)bodyOwners.push(bodySupport)
 }
 const place=(o,id)=>{
  o.position.fromArray(offsets[id]).applyQuaternion(out.quaternion).add(out.position)
  o.quaternion.copy(out.quaternion)
 }
 place(item,0)
 const reach=f(34.53,35.31),retreat=f(35.52,36.04),seat=f(43.05,43.91)
 const sw=f(40.12,41.35),wy=99*f(41.65,42.49)
 const step=260*f(37.5,38.51)
 queue.forEach((o,i)=>{
  const p=path.getPointAt(1-(362+39*i-step)/Ls)
  pos(o,p.x,p.y,p.z,0,0,H)
 })
 for(let [i,s] of sides.entries()){
  const shift=i*.36
  const travel=-132-i*118+132*f(37.5,38.12)+i*118*f(38.12,38.53)+pitchFork[i]*f(38.12+shift+.05*i,39.33+shift)
  const point=travel<0?path.getPointAt(1+travel/Ls):fork[i].getPointAt(Math.min(1,travel/pitchFork[i]))
  const jawOpen=6*(1-pulse(41.35,41.53,44.05,44.25))
  const wx=209+43.5*s,dy=-99+wy-99*f(44.82,45.29),dz=31.5*(seat-f(44.27,44.8))
  pos(bb['wguide'+i],0,-76*(1-pulse(37.68,38.29,44.48,45.04)),0)
  if(t<35.31)pos(arms[i],-190+s*(87-43.5*reach),154,925)
  else place(arms[i],1+i)
  bb['shoulder'+i].position.x=-s*43.5*(reach-retreat)
  const a=-s*H*sw
  pos(bb['swing'+i],209+s*142.5,-99,874.2-20*pulse(41.54,41.69,42.63,42.94),0,0,-s*H*pulse(40.12,41.35,41.73,42.59))
  pos(bb['wrist'+i],0,dy,dz)
  for(let k=0;k<2;k++)pos(bb['jaw'+i+k],sides[k]*jawOpen,dy,dz)
  if(t<40.12)pos(hands[i],point.x,point.y,point.z,0,0,s*H)
  else if(t<43.91)pos(hands[i],209+s*142.5+99*Math.sin(a),-99-99*Math.cos(a)+wy,882+31.5*seat,0,0,a+s*H)
  else place(hands[i],3+i)
 }
 const mid=out.position.clone().lerp(partner.position,.5)
 Object.assign(state,{torsoX:tx,torsoY:ty,bodySupport,upperX:mid.x,upperY:mid.y,upperZ:mid.z})

 drops.forEach((o,i)=>{
  const elapsed=Math.max(0,t-49.2-i*.6)
  pos(o,-2610+(i%2?27:-27),i<2?-24:24,Math.max(994.5,1260-4905*elapsed**2))
 })
 let loadC=pulse(52.42,53.19,54.24,55.04),cY=203*(1-f(53.15,54.45)),retC=f(55.12,55.82)
 let cX=-960
 pos(cc.pickup,cX,cY,921+120*loadC+6*f(54.22,55.04)+156*retC+46*(1-f(52.03,52.42)))
 cc.pickup.position.y+=230*f(55.49,56.17)
 cc.clamp.position.y=-183*(1-f(55.39,55.95))
 cc.follower.position.y=cc.pickup.position.y-203
 cc.hold.position.y=cc.clamp.position.y
 cc.clamp.position.z=-55.5*pulse(55.91,56.44,58.91,59.43)
 let close=f(56.63,57.7),back=f(58.12,58.96)
 const transfer=f(59.92,60.56),ct=t-60.92,runC=kin.distance('C',ct)
 const tray=187*f(60.58,60.92)
 const cx=cX+tray,cy=cY-242*transfer,cz=921+120*loadC+6*f(54.22,55.04)
 pos(cc.nest,0,-242*transfer,0)
 pos(cc.hiprest,0,77*f(58.5,59.45),0)
 let legOwner=t<52.42?'locators':t<55.04?'pickup':'fixture'
 if(ct<0)pos(hip,cx,cy,cz)
 else legOwner=carrying(hip,'C0',ct)==='released'?'tote':'belt'
 for(let [i,s] of sides.entries()){
  cc['piston'+i].position.x=ms[i]*(close-back)
  legs[i].position.set(s*(80.5-64*close),0,0).applyQuaternion(hip.quaternion).add(hip.position)
  legs[i].quaternion.copy(hip.quaternion)
 }
 sets.forEach((o,i)=>carrying(o,'C'+(i+1),ct))
 Object.assign(state,{outC:hip.position.x,legY:hip.position.y,legZ:hip.position.z,lowerX:cx,lowerY:cy,press:(close-back)*64,sets:t>=60.92?1:0})

 fill(t,state,f,u,pulse)
 let dist={a:runA,b:runB,c:runC,d:state.pocket,e:state.take,incline:beltRun}
 for(let [o,n,r] of drums)o.rotation.y=dist[n]/r
 for(let fn of idle)fn(t,dist)
 state.inspect=()=>({
  t,radius,headOwners,bodyOwners,bodySupport,seal:state.seal,
  axles:axles.map(fn=>fn()),
  printing:heads.map(o=>[o.eyes.visible,o.smile.visible]),
  bulk:A.children.filter(o=>o.name.startsWith('A.bulk.')).map(o=>o.position.toArray()),
  wristFeed:[...hands,...queue].map(o=>[o.name,o.visible,...o.position.toArray()]),
  carrier:[aa.pick.position.toArray(),aa.pick.quaternion.toArray()],
  jawsAt:[gripX,gripY,gripZ,rot,opened],
  holders:[bb.blankbar0,bb.blankbar1].map(o=>[o.position.toArray(),o.quaternion.toArray()]),
  pads:[aa.ap1,aa.ap2].map(o=>o.position.toArray()),
  hopper:drops.map(o=>o.position.toArray()),
  heads:heads.filter(o=>o.visible).map(o=>[o.name,...o.position.toArray()]),
  armMoves:sides.map((s,i)=>bb['shoulder'+i].position.x),
  pose:out.quaternion.toArray(),tilt:hip.quaternion.toArray(),other:partner.position.toArray(),
  blanks:blank.map(([o])=>o.position.toArray()),lanePositions:lanes.flat().map(o=>o.position.toArray()),
  tools:[aa.ap1.position.z,aa.ap2.position.z,bb.bp.position.z],film:[state.web,state.rollAngle],
  owner:[headOwners[0],t<35.31?'shoulder slides':'body',t<40.12?'spiral or stop':t<41.53?'swing':t<43.91?'wrist guide':'body',legOwner],
  slides:sides.map((s,i)=>cc['piston'+i].position.x),arms:arms.map(o=>o.position.toArray()),hands:hands.map(o=>o.position.toArray()),body:item.position.toArray(),
  legTool:cc.pickup.position.toArray(),hip:hip.position.toArray(),legs:legs.map(o=>o.position.toArray()),press:state.press,
  pocket:state.pocket,joins:[
   ...t>=35.31?['B01.torso + B01.arm0 + B01.arm1']:[],
   ...t>=43.91?['B01 + B01.hand0 + B01.hand1']:[],
   ...t>=57.7?['C01.hip + C01.leg0 + C01.leg1']:[]
  ],counts:[state.sets,state.count,state.pouches],jaws:state.jaws,pieces:state.pieces,roller:drums.map(([o,n,r])=>[n,r,o.rotation.y,dist[n]])})
 return state
}
}
