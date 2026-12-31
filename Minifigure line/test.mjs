import assert from 'node:assert/strict'
import {mkdirSync,readFileSync} from 'node:fs'
export async function check(p,path,viewer){
 await p.locator('#reset').click()
 await p.locator('#speed').selectOption('2')
 await p.locator('#play').click()
 await p.waitForFunction(()=>line.status().t>.23)
 await p.locator('#play').click()
 const status=()=>p.evaluate(()=>line.status())
 let v=await status()
 assert.ok(v.t>0&&!v.playing&&v.rate===2)
 await p.locator('#cam').selectOption('Legs')
 await p.mouse.move(644,405);await p.mouse.down();await p.mouse.move(719,457,{steps:3});await p.mouse.up()
 await p.mouse.wheel(0,-80)
 assert.equal((await status()).manual,true)
 await p.locator('#fit').click()
 assert.equal((await status()).preset,'Overview')
 await p.locator('#chapters button').last().click()
 assert.equal((await status()).t,114.2)
 await p.locator('#seek').evaluate(el=>{el.value='41.6';el.dispatchEvent(new Event('input'))})
 assert.equal((await status()).t,41.6)
 await p.locator('#reset').click()
 v=await status();assert.equal(v.t,0);assert.ok(!v.manual&&!v.playing&&v.preset==='Auto')
 const data=JSON.parse(readFileSync('scene.json'))
 const records=JSON.parse(readFileSync('discharge.json'))
 const dies=data.instances.filter(e=>e[0]==='A'&&e[2]==='silicone').map(e=>e[4])
 const stops={}
 assert.equal(records.fps,120)
 const ids=['A0','A1','A2','B0','B1',...Array.from({length:12},(_,i)=>'C'+i),'E0']
 assert.deepEqual(Object.keys(records.loads).sort(),ids.sort())
 for(const id of ids){
  const {poses,release,contact}=records.loads[id]
  const k=Math.round(records.fps*release)
  const {floor}=records.belts[id[0]]
  const impact=poses.findIndex((p,j)=>j>k&&p[2]<poses[k][2]-40)
  for(const [j,p] of poses.entries()){
   assert.ok(p.length===7&&p.every(Number.isFinite)&&p[2]>floor&&Math.abs(Math.hypot(...p.slice(3))-1)<.001,'discharge '+id+' '+j)
   if(j)assert.ok(Math.hypot(...p.slice(0,3).map((x,i)=>x-poses[j-1][i]))<21,'discharge jump '+id+' '+j)
  }
  const settled=poses.at(-1)
  const speed=Math.hypot(...settled.slice(0,3).map((x,i)=>x-poses.at(-7)[i]))*records.fps/6
  if(id[0]==='A'||id[0]==='B'){
   const [x,y,z]=settled
   const a=id[0]==='A'
   assert.ok(Math.abs(x-(a?665:1257))<(a?190:150)&&Math.abs(y+(a?346:441))<(a?187:160))
  }
  assert.ok(impact>k&&speed<2,'settling '+id+' '+speed)
  assert.ok(poses[k+12][2]<poses[k][2]-1)
  stops[id]={contact,release,settled,impact:impact/records.fps,speed}
 }
 const result=await p.evaluate(({belts,stops,dies,kit})=>{
  const expect=(ok,m)=>{if(!ok)throw Error(m)}
  const near=(x,y,d=.006)=>Math.abs(x-y)<d
  const dist=(x,y)=>Math.hypot(...x.map((v,i)=>v-y[i]))
  const pin=([p,[a,b,c,w]],[x,y,z])=>{
   const r=2*(b*z-c*y),s=2*(c*x-a*z),t=2*(a*y-b*x)
   return [p[0]+x+w*r+b*t-c*s,p[1]+y+w*s+c*r-a*t,p[2]+z+w*t+a*s-b*r]
  }
  const {D,E}=line.root,bag=E.getObjectByName('K01.pouch')
  const wall=bag.getObjectByName('pouch film').geometry.attributes.position
  const sleeve=E.getObjectByName('forming film').geometry.attributes.position
  const kitIds=['K01.head','K01.upper','K01.lower','K01.base','K01.hood']
  const items=kitIds.map((id,i)=>{
   const part=D.getObjectByName(id),points=new Map(),track=kit[id]
   part.updateWorldMatrix(true,true)
   const inverse=part.matrixWorld.clone().invert()
   part.traverse(m=>{
    if(!m.isMesh)return
    const mat=inverse.clone().multiply(m.matrixWorld)
    for(let j=0;j<m.geometry.attributes.position.count;j++){
     const v=m.getVertexPosition(j,m.position.clone()).applyMatrix4(mat)
     points.set(v.toArray().join(),v)
    }
   })
   const vertices=[...points.values()],bottom=Math.min(...vertices.map(v=>v.z))
   const foot=Math.max(...vertices.filter(v=>v.z-bottom<.001).map(v=>Math.abs(v.x)))
   const start=70+i*1.8+track.gate
   expect(near(bottom,-track.pad)&&track.poses.length===1365,'kit profile '+id)
   return {part,track,vertices,foot,start,hit:start+Math.sqrt(389/9810)}
  })
  function depth(p,field,rows,top,span){
   const f=(top-p.z)*rows/span,i=Math.min(rows-1,Math.max(0,Math.floor(f))),r=f-i
   const x=Math.abs(p.x), y=p.x<0?-p.y:p.y
   let l=i*49+12,h=l+24
   const Y=j=>field.getY(j)*(1-r)+field.getY(j+49)*r
   if(y<Y(l)||y>Y(h))return Math.max(Y(l)-y,y-Y(h))
   while(h-l>1){
    const j=(l+h)>>1
    if(Y(j)<y)l=j
    else h=j
   }
   const a=y<r*field.getY(l+49)+(1-r)*field.getY(h)?l:h+49,b=l+49,c=h
   const dx=field.getX(b)-field.getX(a),dy=field.getY(b)-field.getY(a),dz=field.getZ(b)-field.getZ(a)
   const ex=field.getX(c)-field.getX(a),ey=field.getY(c)-field.getY(a),ez=field.getZ(c)-field.getZ(a)
   const nx=dy*ez-dz*ey,ny=dz*ex-dx*ez,nz=dx*ey-dy*ex
   return Math.sign(nx)*((x-field.getX(a))*nx+(y-field.getY(a))*ny+(p.z-field.getZ(a))*nz)/Math.hypot(nx,ny,nz)
  }
  let filmOverlap=0,samples=0,settling=0
  const v=bag.position.clone()
  function cached(part,p){
   expect(p.length===7&&p.every(Number.isFinite)&&near(Math.hypot(...p.slice(3)),1,.00001)&&
    part.position.distanceTo(v.fromArray(p))<.004&&part.quaternion.angleTo(part.quaternion.clone().fromArray(p,3).normalize())<.0001,'kit cache '+part.name)
  }
  function contain(part,vertices,t){
   const m=bag.matrixWorld.clone().invert().multiply(part.matrixWorld)
   let gap=Infinity
   for(const point of vertices){
    if(t>=91.03&&t<=92.7)expect(v.copy(point).applyMatrix4(part.matrixWorld).z<858.5,'in seal jaws '+part.name)
    v.copy(point).applyMatrix4(m)
    if(v.z>151.5&&t<91.03){
     v.z+=748.5
     if(v.z>1270)continue
     filmOverlap=Math.max(filmOverlap,depth(v,sleeve,48,1270,370))
    }else{
     gap=Math.min(gap,151.5-Math.abs(v.z),-depth(v,wall,52,151.5,303))
     filmOverlap=Math.max(filmOverlap,-gap)
    }
    expect(filmOverlap<=1,'film crossing '+part.name)
   }
   if(t>=98.95)expect(gap<=.55,'unsupported '+part.name)
  }
  function transfer(track,i){
   const pivot=[[0,0,22],[0,0,28],[0,-2,42],[0,0,5],[0,-1,25]][i]
   const path=track.poses.map(p=>pin([p.slice(0,3),p.slice(3)],pivot))
   const release=Math.round(track.release*120),exit=path.findIndex(p=>p[0]>=3850)
   const speed=j=>(path[j][0]-path[j-1][0])*120
   expect(near(speed(release),335,.2)&&near(speed(release+1),335,18),'belt velocity '+i)
   expect(speed(exit)>1000&&near(speed(exit),speed(exit+1),35),'chute velocity '+i)
   let flight=0,best=0
   for(let j=1;j<path.length-1;j++){
    const delta=path[j].map((x,k)=>(path[j+1][k]+path[j-1][k]-2*x)*120)
    flight=path[j][2]<1680&&path[j][2]>920&&dist(delta,[0,0,-9810/120])<5?flight+1:0
    best=Math.max(best,flight)
   }
   const rest=20*dist(path.at(-1),path.at(-7))
   expect(best>=6&&rest<2,'kit fall or settling '+i+' '+best+' '+rest)
  }
  items.forEach(({track},i)=>transfer(track,i))
  const I=t=>line.inspect(line.clockAt(t))
  const drives={A:['A1','A2','A3'],B:['bodyMotion','B02'],C:['C01.hip',...Array.from({length:11},(_,i)=>'C.belt.'+i)],D:kitIds,E:['K01.pouch']}
  const step=.002
  let startError=0
  function velocity(first,mid,second,expected,id){
   const speed=mid.clone().multiplyScalar(-3).addScaledVector(first,4).sub(second).multiplyScalar(1/(2*step))
   const error=speed.distanceTo(expected)
   expect(error<1,'drive velocity '+id)
   startError=Math.max(startError,error)
  }
  for(const [key,start] of Object.entries({A:18.22,B:62.1,C:77.12,D:107.84,E:113.92})){
   const {speed,ramp}=belts[key],parts=drives[key].map(id=>line.root[key].getObjectByName(id))
   const samples=dt=>{
    const o=line.inspect(start+dt)
    return {belt:o.roller.find(([id])=>id===key.toLowerCase())[3],pos:parts.map(p=>p.position.clone())}
   }
   const origin=samples(0)
   for(let j=0;j<=Math.round(ramp*120);j++){
    const u=j/(ramp*120),dx=speed*ramp*u**3*(1-u/2),{belt,pos}=samples(j/120)
    expect(near(belt-origin.belt,dx),'drive distance '+key)
    pos.forEach((p,i)=>expect(p.sub(origin.pos[i]).distanceTo(v.set(dx,0,0))<.006,'load slip '+parts[i].name))
   }
   for(const u of [0,.5,1])for(const s of [-1,1]){
    const [mid,a,b]=[0,1,2].map(n=>samples(u*ramp+s*n*step).pos)
    mid.forEach((p,i)=>velocity(a[i],p,b[i],v.set(s*speed*u,0,0),parts[i].name))
   }
  }
  const relative=(part,instant)=>{
   line.inspect(instant)
   bag.updateWorldMatrix(true,false)
   part.updateWorldMatrix(true,false)
   return bag.matrixWorld.clone().invert().multiply(part.matrixWorld)
  }
  function moving(item,a,b,dt){
   const w=v.clone()
   let travel=0
   for(const pt of item.vertices)travel=Math.max(travel,v.copy(pt).applyMatrix4(a).distanceTo(w.copy(pt).applyMatrix4(b)))
   if(dt){
    expect(travel/dt<2,'unsettled '+item.part.name)
    settling=Math.max(settling,travel/dt)
   }else expect(travel>1,'frozen '+item.part.name)
  }
  const lastFrame=items[0].track.poses.length-1
  const restTimes=[line.duration-.05,...Array.from({length:7},(_,i)=>line.clockAt(87.64)+(lastFrame-6+i)/120),line.duration].sort((a,b)=>a-b)
  for(const item of items){
   for(const [a,b] of [[109.55,111.23],[112.64,113.92],[113.92,114.32],[116.62,117.7]]){
    moving(item,relative(item.part,a),relative(item.part,b))
   }
   let last=relative(item.part,restTimes[0])
   for(let i=1;i<restTimes.length;i++){
    const pose=relative(item.part,restTimes[i])
    moving(item,last,pose,restTimes[i]-restTimes[i-1])
    last=pose
   }
  }
  const seen={},touch={},negatives=[]
  const inventory=[]
  for(const cell of 'ABCD')line.root[cell].traverse(o=>{
   if(o.userData.cad)inventory.push([o,o.name,line.root[cell]])
  })
  expect(new Set(inventory.map(x=>x[1])).size===inventory.length,'duplicate part ID')
  function population(o){
   expect(o.heads.map(h=>h[0]).join()==='A1,A2,A3','lost head')
   for(const [part,id,cell] of inventory){
    const expected=!id.startsWith('B.incline.')||+id.split('.').at(-1)*110+1098*Math.min(1,Math.max(0,(o.t-24.87)/4.3))>=440
    let visible=part.children[0].visible
    for(let p=part;p!==cell;p=p.parent)visible=visible&&p.visible
    if(part.name!==id||visible!==expected)throw Error('inventory '+id+' at '+o.t)
   }
   expect(o.printing.length===3&&o.printing.every(([a,b])=>a===(o.t>=13.07)&&b===(o.t>=14.97)),'print mismatch')
   expect(o.wristFeed.length===13&&o.wristFeed.every(([k,visible],i)=>visible&&k===(i<2?'B01.hand'+i:'B.spiral.'+(i-2))),'lost hand')
   expect(o.pieces.map(x=>x[0]).join()==='K01.head,K01.upper,K01.lower,K01.base,K01.hood','kit identity')
  }
  function guide(cell,v){
   const {normal,contactPlane}=belts[cell]
   expect(near(v[0]*normal[0]+v[1]*normal[1],contactPlane,.01),'missed cam')
  }
  function seal(o){
   const s=o.seal,t=o.t
   expect(s.gap<.001&&s.registry<.0001&&s.backGap<.01&&s.seam===(t>=83.89),'back seam '+t)
   if(t>=84.56)expect(s.bottom&&s.foot&&s.edgeGap<1.61,'bottom reopened')
   if(t>=87.5&&t<91.03)expect(s.mouthGap>100&&s.draw===303,'blocked fill '+t)
   if(t>=91.68)expect(s.top&&s.lip&&s.mouthGap<1.61&&s.lowerGap<1.61,'top reopened')
   expect(s.cut===(t>=92.1),'cut order')
  }
  const inserted=(key,d,t)=>{
   let m
   if((m=key.match(/^A([123])\/head__1 vs pick__(\d+)$/)))return t>=7.5&&t<=17.1&&+m[2]===2*m[1]-1&&d<11.01
   if((m=key.match(/^B\.blank\.(-?1)\.(-?1)\/torso__1 vs blankbar(\d)__(\d)$/)))return t>=19.93&&t<=22.2&&+m[3]===+(m[1]>0)&&+m[4]===(m[2]>0?2:1)&&d<17.01
   if(key==='B01.torso/torso__1 vs bnest__2')return t>=29&&t<=46.3&&d<18.01
   if(/^(B0[12]|K01\.upper|tray\.1\.\d+\.\d+)\.torso\/torso__1 vs \1\.arm([01])\/arm\2__3$/.test(key))return d<12.01
   if(/^(B0[12]|K01\.upper|tray\.1\.\d+\.\d+)\.arm([01])\/arm\2__1 vs \1\.hand\2\/hand\2__2$/.test(key))return d<9.01
   return /^(C01|K01\.lower|C\.belt\.\d+|tray\.2\.\d+\.\d+)\.hip\/hip__5 vs \1\.leg([01])\/leg\2__1$/.test(key)&&d<17.01
  }
  let frames=0,clearAt=0,peak=0,slide=0,prev=I(0),bowl=Infinity,feed=Infinity
  const total=Math.round(line.duration*60)
  const fits={
   'A_pick/pick__11 vs spindle__1':10.01,
   'A_extension/extension__1 vs quill__1':29.51,
   'A_spindle/spindle__2 vs quill__1':26.01,
   'E_guide0/guide0__2 vs post__3':7.61,
   'E_guide1/guide1__2 vs post__3':9.01,
   'E_guide1/guide1__2 vs post__4':3.51,
   'E_guide2/guide2__2 vs post__4':3.51,
   'E_guide2/guide2__2 vs cage__12':25.51,
   'E_roll/roll__2 vs post__1':52.51,
   'E_roll/roll__2 vs post__2':41.51
  }
  for(let i=0;i<2;i++){
   fits['B_inc'+i+'/inc'+i+'__1 vs incline__1']=16.01
   for(const [cell,plates] of Object.entries({A:[3],B:[5],C:[5,7],D:[3,5],E:[3,5]})){
    const shaft=cell.toLowerCase()+'drum'+i,key=cell+'_'+shaft+'/'+shaft+'__'
    for(const plate of plates){
     fits[key+'2 vs support__'+plate]=26.01
     fits[key+'3 vs support__'+plate]=30.01
    }
    for(const belt of [1,2]){
     const thickness=belt===1?12:10
     fits[key+'1 vs band__'+belt]=thickness+.01
     if(cell!=='D')fits[key+'2 vs band__'+belt]=thickness-(cell==='E'?8.1:9)+.01
    }
   }
   fits['B_holder'+i+'/holder'+i+'__2 vs saddle'+i+'__1']=24.51
   fits['B_blankbar'+i+'/blankbar'+i+'__5 vs holder'+i+'__1']=14.01
   fits['B_shoulder'+i+'/shoulder'+i+'__2 vs press__'+(2+2*i)]=42.01
   fits['B_turn'+i+'/turn'+i+'__3 vs lift__'+(1+2*i)]=7.01
   fits['C_piston'+i+'/piston'+i+'__1 vs press__'+(2+7*i)]=45.51
   for(let j of [1,2])fits['E_seal'+i+'/seal'+i+'__'+j+' vs slide__'+(1+i)]=66.01
  }
  function gravity(o){
   o.hopper.forEach((p,i)=>expect(near(p[2],Math.max(994.5,1260-4905*Math.max(0,o.t-49.2-i*.6)**2)),'impossible fall'))
   o.pieces.forEach((p,i)=>{
    const {start,hit,track,foot}=items[i],dt=o.t-start
    if(o.t>=70+i*1.8+.33&&o.t<hit+.045){
     for(let j=0;j<2;j++){
      const gap=(2*j-1)*D.getObjectByName('D_door'+i+j).position.x-foot
      expect(dt<0?gap<=.002:gap>=-.002,'gate support '+p[0])
     }
     const rise=Math.max(0,o.t-hit)
     const z=2039.5+track.pad-4905*Math.max(0,Math.min(dt,hit-start))**2+4905*rise*(.045-rise)
     expect(near(p[4],z)&&p[1]===(dt<0?'gate ':'chute ')+(i+1),'gate drop '+p[0])
    }
    if(o.t>=hit+.045&&o.t<87.64)expect(near(p[4],1845+track.pad)&&p[1]==='pocket','pocket support '+p[0])
   })
  }
  const pts=[
   0,4.1,7.25,7.5,7.99,8.06,8.59,8.62,8.63,8.9,8.91,9.41,9.44,9.49,9.62,9.64,9.65,10.12,
   10.46,10.54,10.96,11.16,11.61,11.64,12.44,12.56,12.61,12.86,13.06,13.07,13.36,13.51,13.54,13.91,14.18,14.19,
   14.46,14.51,14.78,14.97,15.26,15.81,16.08,16.09,16.38,16.4,16.62,16.69,16.7,16.88,16.9,17.09,17.11,18,
   18.63,19,19.05,19.88,19.93,20.32,20.36,20.87,20.9,20.91,21.55,21.63,21.87,21.89,21.97,22.16,22.18,22.2,
   22.73,22.78,23.13,23.73,24.1,24.14,24.8,24.87,25,29,29.17,29.87,29.94,30.37,30.45,30.46,32.27,32.6,
   32.65,33.39,33.42,33.5,33.96,34,34.36,34.53,35.31,35.52,36.04,36.09,36.41,36.44,37.01,37.02,37.5,37.58,
   37.68,37.79,38.12,38.28,38.29,38.51,38.53,40,40.12,41.35,41.53,41.54,41.65,41.69,41.73,42.49,42.59,42.63,
   42.94,43.05,43.91,44.05,44.25,44.27,44.48,44.6,44.61,44.8,44.82,44.97,44.98,45.04,45.29,45.49,45.5,45.85,
   45.87,46.07,46.12,46.41,46.42,46.44,46.48,46.99,47.02,47.23,47.24,47.35,47.36,47.45,47.64,49,52.03,52.42,
   53.15,53.19,54.22,54.24,54.45,55.04,55.12,55.39,55.49,55.82,55.91,55.95,56.17,56.44,56.63,57.7,58.12,58.5,
   58.91,58.96,59.43,59.45,59.92,60.56,60.58,60.92,67,70.86,72.66,74.46,76.26,78.06,78.1,79.25,80,80.22,
   83.48,83.66,83.89,84,84.56,84.95,85.35,85.38,86.96,87.56,87.64,88.53,88.65,89.5,89.61,90.38,91,91.03,
   91.65,91.68,91.85,92.1,92.13,92.18,92.27,92.44,92.7,93.72,94,99,
   17.31,47.65,61.32,87.84,87.64+372/335,87.84+372/335,94.12,
   ...line.shots.map(row=>row[0])
  ]
  for(const [id,s] of Object.entries(stops)){
   const base={A:17.11,B:47.45,C:60.92,E:93.72}[id[0]]
   for(const v of [s.contact,s.release,s.impact])if(v!=null)pts.push(base+v/('AB'.includes(id[0])?2:1))
  }
  for(let i=0;i<4;i++)pts.push(49.2+i*.6,49.2+i*.6+Math.sqrt(265.5/4905),71+i*1.8,71.8+i*1.8,24.87+(440-110*i)*4.3/1098)
  for(let i=0;i<5;i++){
   const a=70+i*1.8,{start,hit,track}=items[i]
   pts.push(a,a+.33,a+.56,start,hit,hit+.045,a+.83,a+.99,87.64+track.release)
   for(const level of [1714,900-track.radius]){
    const j=track.poses.findIndex(p=>p[2]<=level),z=track.poses[j-1][2]
    pts.push(87.64+(j-1+(z-level)/(z-track.poses[j][2]))/120)
   }
  }
  const events=new Map(pts.map(t=>[line.clockAt(t),null]))
  const ticks=new Set(Array.from({length:total+1},(_,j)=>j/60))
  for(const t of pts)for(const d of [-.00001,0,.00001])ticks.add(line.clockAt(Math.min(99,Math.max(0,t+d))))
  const native=new Map(Array.from({length:lastFrame+1},(_,j)=>[line.clockAt(87.64)+j/120,j]))
  for(const k of native.keys())ticks.add(k)
  for(const instant of [...ticks].sort((a,b)=>a-b)){
   const o=line.inspect(instant),t=o.t
   population(o)
   gravity(o)
   if(native.has(instant)){
    bag.updateWorldMatrix(true,false)
    for(const {part,vertices,track} of items){
     part.updateWorldMatrix(true,false)
     cached(part,track.poses[native.get(instant)])
     if(part.position.z<1270+track.radius)contain(part,vertices,t)
     samples++
    }
   }
   if(events.has(instant))events.set(instant,JSON.stringify(o))
   for(const cell of 'ABCD'){
    const hits=line.overlaps(cell)
    for(const [key,d] of Object.entries(hits)){
     if(d<fits[key]||inserted(key,d,t))continue
     const pad=key.match(/^A_ap([12])\/ap\1__(5|8|11) vs etch__([1-6])$/)
     if(pad&&+pad[3]===(+pad[2]-2)/3+3*(pad[1]-1)&&Math.abs(t-11.06-1.9*(pad[1]-1))<.15&&d<.71)continue
     throw Error(key+' depth '+d+' at '+t)
    }
    frames++
   }
   seal(o)
   expect(o.counts[0]===+(t>=60.92)&&o.counts[1]===Array.from({length:5},(_,i)=>70.86+1.8*i).filter(a=>t>=a).length&&o.counts[2]===+(t-93.72>=stops.E0.release),'count '+t)
   expect(o.joins.length===+(t>=35.31)+ +(t>=43.91)+ +(t>=57.7),'join timing '+t)
   expect(o.press>=0&&o.press<=64&&near(o.slides[0],o.press)&&near(o.slides[1],-o.press),'press stroke '+t)
   slide=Math.max(slide,Math.abs(o.press-prev.press)*60)
   expect(near(o.film[0],-203*o.film[1])&&o.seal.rolls.every((v,i)=>near(v*32.5*(i===1?1:-1),o.film[0])),'web travel '+t)
   o.roller.forEach(([id,r,angle,d],i)=>{
    const [center,axis,v]=o.axles[i]
    expect(center<.001&&axis<.001&&near(v,r)&&near(v*angle,d),'drum '+id+' '+t)
   })
   if(t<=7.99){
    let all=o.lanePositions.concat(o.bulk)
    for(let i=0;i<all.length;i++)for(let k=0;k<i;k++){
     const [x,y,z]=all[i],[a,b,c]=all[k]
     if(Math.abs(c-z)<48)bowl=Math.min(bowl,Math.hypot(a-x,b-y)-2*o.radius)
    }
    expect(bowl>0,'head separation '+bowl+' '+t)
   }
   if(t>=7.99&&t<=16.88)for(let i=0;i<3;i++)expect(dist(o.heads[i].slice(1),pin(o.carrier,[0,(i-1)*112,0]))<.01,'head seating '+t)
   if(t>=20.32&&t<25)for(let i=0;i<4;i++)expect(dist(o.blanks[i],pin(o.holders[i>>1],[i%2?51:-51,0,0]))<.01,'base seating '+t)
   if(t>=20.91&&t<=21.63)expect(o.blanks.every(v=>v[2]>1075),'turn before lift '+t)
   if(t>=37.5&&t<=43.91)for(let i=0;i<o.wristFeed.length;i++){
    for(let k=0;k<i;k++)feed=Math.min(feed,dist(o.wristFeed[i].slice(2),o.wristFeed[k].slice(2)))
    expect(dist(o.wristFeed[i].slice(2),prev.wristFeed[i].slice(2))<9,'hand discontinuity '+t)
   }
   expect(feed>23,'spiral pitch '+feed)
   for(let i=0;i<2;i++){
    const side=i?1:-1
    if(t>=35.31)expect(dist(o.arms[i],pin([o.body,o.pose],[43.5*side,0,5]))<.005,'shoulder '+t)
    if(t>=43.91)expect(dist(o.hands[i],pin([o.body,o.pose],[43.5*side,0,-6.5]))<.005,'wrist '+t)
    if(t>=36.44&&t<=46.12)expect(o.armMoves[i]===0,'press not retracted '+t)
    if(t>=46.12&&t<47.23){
     let [x,y,z,rot,open]=o.jawsAt
     expect(!open&&dist([x,y+224*i+65*Math.sin(rot),z-65*Math.cos(rot)],i?o.other:o.body)<.01,'gripper coupling '+t)
    }
    if(t>=56.63&&t<=57.7)expect(near(Math.abs(o.legs[i][0]+960)+13.5,94-o.press),'platen '+t)
    if(t>=57.7)expect(dist(o.legs[i],pin([o.hip,o.tilt],[16.5*side,0,0]))<.005,'leg seat '+t)
   }
   if(t>=52.42&&t<=55.04)expect(dist(o.legTool,o.hip)<.005,'leg pickup '+t)
   if(t>=58.97&&t<60.92)expect(o.press===0,'press clearance '+t)
   if(t>=16.88&&t<=19||t>=47.23&&t<=49){
    const a=t<19.1,c=a?'A':'B',time=2*(t-(a?17.11:47.45))
    const points=a?o.heads.map(v=>v.slice(1)):[o.body,o.other],owners=a?o.headOwners:o.bodyOwners
    points.forEach((v,i)=>{
     const id=c+i,info=stops[id],owner=owners[i]
     const before=time<info.contact
     expect(owner===(time>=info.release?'released':before?'belt':'cam'),'unrecorded support '+id+' '+t)
     if(before)expect(near(v[1],a?0:i?114:-110,.65),'early steering '+id+' '+t)
     if(owner!=='released')expect(near(v[2],belts[c].level+(a?48:17)),'belt support '+id+' '+t)
     if(owner==='cam'){guide(c,v);touch[id]??=instant}
     if(owner==='released'){expect(touch[id]!=null,'guide bypass');seen[id]??=instant}
    })
   }
   if(t>=78.17&&t<=87.63)expect(o.pieces.every(m=>m[1]==='pocket'&&Math.abs(m[2]-o.pocket)<135&&Math.abs(m[3])<100),'pocket '+t)
   if(o.pieces.some(m=>m[1]==='tube'||m[1]==='fill chute'))expect(o.jaws===0&&o.counts[1]===5&&o.seal.bottom,'release interlock '+t)
   if(!clearAt&&o.pieces.every(m=>m[1]==='pouch'))clearAt=t
   if(t>=91.03&&t<=92.44)expect(o.pieces.every((m,k)=>m[1]==='pouch'&&m[4]+[48,74,86,13,55][k]<877),'seal clearance '+t)
   if(t>=87.64&&t<91&&t>prev.t)for(let n=0;n<5;n++)peak=Math.max(peak,dist(o.pieces[n].slice(2),prev.pieces[n].slice(2))/(t-prev.t))
   prev=o
  }
  expect(slide<144&&peak<5000&&clearAt>87.64&&clearAt<91,'speed or clearance '+slide+' '+peak+' '+clearAt)
  expect(Object.keys(touch).length===5&&Object.keys(seen).length===5,'cam count')
  for(const [index,t] of [13.18,15.13].entries()){
   const s=I(t),pad=s.pads[index]
   const row=dies.slice(index*3,index*3+3)
   expect(row.length===3&&row.every(([x,y,z],i)=>near(x+pad[0],s.heads[i][1])&&near(y+pad[1],s.heads[i][2]-21)&&near(z+pad[2],s.heads[i][3]+s.radius)),'three pad contacts '+t)
  }
  expect(near(I(11).tools[0],-90)&&near(I(23.4).tools[2],-50),'plate or torso print')
  expect(near(I(57.165).press,32)&&near(I(57.85).press,64),'CAD endpoints')
  expect(I(84.68).jaws===1&&I(92).jaws===1&&I(90).jaws===0,'seal order')

  for(const [instant,s] of [...events].reverse()){
   const t=line.storyAt(instant)
   const a=I(Math.max(0,t-.00001)),b=I(Math.min(99,t+.00001))
   for(const k of ['arms','hands','body','legs','hip','other','blanks','hopper'])expect(dist(a[k].flat(),b[k].flat())<.15,'handoff '+k+' '+t)
   for(const [k,n] of [['heads',1],['pieces',2]])expect(a[k].every((x,i)=>dist(x.slice(n),b[k][i].slice(n))<.15),'handoff '+k+' '+t)
   expect(JSON.stringify(line.inspect(instant))===s,'reverse seek '+t)
   expect(JSON.stringify(line.inspect(instant))===s,'paused '+t)
   I(99);I(0)
   expect(JSON.stringify(line.inspect(instant))===s,'seek '+t)
  }
  expect(I(99).counts.join()==='1,5,1'&&I(0).counts.join()==='0,0,0','reset')
  function mustFail(msg,fn){
   try{fn()}catch(e){if(e.message===msg){negatives.push(msg);return}throw e}
   throw Error('undetected '+msg)
  }
  const head=line.root.A.getObjectByName('A1'),next=line.root.A.getObjectByName('A2')
  head.visible=false
  mustFail('lost head',()=>population(I(13.2)))
  head.visible=true
  const floated=I(49.35);floated.hopper[0][2]+=10
  mustFail('impossible fall',()=>gravity(floated))
  const {part,track,start,vertices}=items[0],dropped=I(start+.05)
  dropped.pieces[0][4]+=10
  mustFail('gate drop K01.head',()=>gravity(dropped))
  const still=relative(part,line.duration)
  mustFail('frozen K01.head',()=>moving(items[0],still,still))
  mustFail('unsettled K01.head',()=>moving(items[0],still,still.clone().multiply(still.clone().makeRotationX(.01)),1/120))
  const stopped=head.position.clone()
  mustFail('drive velocity A1',()=>velocity(stopped,stopped,stopped,v.set(410,0,0),'A1'))
  I(87.64)
  const bad=track.poses[0].slice()
  bad[0]+=10
  mustFail('kit cache K01.head',()=>cached(part,bad))
  cached(part,track.poses[0])
  I(92)
  bag.updateWorldMatrix(true,false)
  part.position.z=900
  part.updateWorldMatrix(true,false)
  mustFail('in seal jaws K01.head',()=>contain(part,vertices,92))
  I(92)
  part.position.x+=200
  part.updateWorldMatrix(true,false)
  const saved=filmOverlap
  mustFail('film crossing K01.head',()=>contain(part,vertices,92))
  filmOverlap=saved
  I(92)
  part.updateWorldMatrix(true,false)
  contain(part,vertices,92)
  I(99)
  bag.updateWorldMatrix(true,false)
  part.position.copy(bag.position)
  part.updateWorldMatrix(true,false)
  mustFail('unsupported K01.head',()=>contain(part,vertices,99))
  const miss=line.inspect(touch.A0).heads[0].slice(1);miss[1]-=35
  mustFail('missed cam',()=>guide('A',miss))
  const open=I(87);open.seal.edgeGap=55
  mustFail('bottom reopened',()=>seal(open))
  I(0)
  next.position.z+=800
  const key='A1/head__1 vs A2/head__1'
  head.position.copy(next.position);head.position.z+=47
  expect(!line.overlaps('A','^A[12]$')[key],'rejected 1 mm overlap')
  head.position.z-=.0001
  expect(line.overlaps('A','^A[12]$')[key]>1,'missed overlap above 1 mm')
  head.position.copy(next.position);head.position.y-=50
  line.overlaps('A','^A[12]$')
  expect(!line.overlaps('A')[key],'crossing start')
  head.position.y+=100
  const hit=line.overlaps('A')[key]
  expect(hit>0&&!line.overlaps('A','^A[12]$')[key],'missed between-frame collision')
  negatives.push('between-frame collision')
  population(I(0));gravity(I(49.35));seal(I(87));guide('A',line.inspect(touch.A0).heads[0].slice(1))
  expect(!line.overlaps('A','^A[12]$')[key],'reset crossing')
  return {kitPoses:samples,filmOverlap,settling,startError,parts:inventory.length,samples:ticks.size,clearanceSamples:frames,loads:Object.keys(stops).length,events:events.size,touch,release:seen,slide,peak,bowl,feed,clearAt:line.clockAt(clearAt),lead:91.03-clearAt,negatives}
 },{belts:records.belts,stops,dies,kit:records.kit})
 console.log('PASS',result)
 const obstruction=data.instances.find(e=>e[0]==='B'&&e[1]==='press__2')
 obstruction[4]=[-190,154,952]
 const fault=await p.context().browser().newPage({offline:true})
 const broken=readFileSync(viewer,'utf8').replace(readFileSync('scene.json','utf8'),()=>JSON.stringify(data))
 await fault.setContent(broken)
 const hit=await fault.evaluate(()=>{
  line.inspect(line.clockAt(35.31))
  return line.overlaps('B','^B01')
 })
 assert.ok(hit['B01.torso/torso__1 vs press__2']>20)
 console.log('PASS detected obstructed torso path')
 await fault.close()
 await p.locator('#reset').click()
 if(!path)return
 mkdirSync(path,{recursive:true})
 await p.setViewportSize({width:390,height:844})
 await p.locator('#chapters button').nth(4).click()
 await p.waitForFunction(()=>line.status().shot===15)
 await p.screenshot({path:path+'/mobile.png'})
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&document.querySelector('#stage').clientHeight>230))
 await p.setViewportSize({width:1440,height:900})
 await p.locator('#seek').evaluate(el=>{el.value=String(line.clockAt(57.8));el.dispatchEvent(new Event('input'))})
 await p.waitForFunction(()=>line.status().shot===17)
 await p.screenshot({path:path+'/viewer.png'})
 const transfer=p.waitForEvent('download')
 await p.locator('#source').click()
 const file=await transfer
 await file.saveAs(path+'/source.zip')
 console.log('PASS offline player controls, seek, reset, viewport, embedded project')
}
