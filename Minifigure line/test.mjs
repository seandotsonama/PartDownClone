import assert from 'node:assert/strict'
import {mkdirSync,readFileSync} from 'node:fs'
export async function check(p,path){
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
 for(const id of ['A0','A1','A2','B0','B1','C0','E0']){
  const {poses,release,contact}=records.loads[id]
  const k=Math.round(records.fps*release)
  const impact=poses.findIndex((p,j)=>j>k&&p[2]<records.belts[id[0]].floor+60)
  const settled=poses.at(-1)
  const speed=Math.hypot(...settled.slice(0,3).map((x,i)=>x-poses.at(-7)[i]))*records.fps/6
  if(id[0]==='A'||id[0]==='B'){
   const [x,y,z]=settled
   const a=id[0]==='A'
   assert.ok(Math.abs(x-(a?665:1257))<(a?190:150)&&Math.abs(y+(a?346:441))<(a?187:160))
   assert.ok(impact>k&&speed<2&&z>records.belts[id[0]].floor,'settling '+id+' '+speed)
  }
  assert.ok(poses[k+12][2]<poses[k][2]-1)
  stops[id]={contact,release,settled,impact:impact/records.fps,speed}
 }
 const result=await p.evaluate(({belts,stops,dies})=>{
  const expect=(ok,m)=>{if(!ok)throw Error(m)}
  const near=(x,y,d=.006)=>Math.abs(x-y)<d
  const dist=(x,y)=>Math.hypot(...x.map((v,i)=>v-y[i]))
  const pin=([p,[a,b,c,w]],[x,y,z])=>{
   const r=2*(b*z-c*y),s=2*(c*x-a*z),t=2*(a*y-b*x)
   return [p[0]+x+w*r+b*t-c*s,p[1]+y+w*s+c*r-a*t,p[2]+z+w*t+a*s-b*r]
  }
  const I=t=>line.inspect(line.clockAt(t))
  const seen={},touch={},negatives=[]
  function population(o){
   expect(o.heads.map(h=>h[0]).join()==='A1,A2,A3','lost head')
   expect(o.printing.length===3&&o.printing.every(([a,b])=>a===(o.t>=13.07)&&b===(o.t>=14.97)),'print mismatch')
   expect(o.wristFeed.length===13&&o.wristFeed.every(([k,visible],i)=>visible&&k===(i<2?'B01.hand'+i:'B.spiral.'+(i-2))),'lost hand')
   expect(o.pieces.map(x=>x[0]).join()==='K01.head,K01.upper,K01.lower,K01.base,K01.hood','kit identity')
  }
  function guide(cell,v){
   const {normal,contactPlane}=belts[cell]
   expect(near(v[0]*normal[0]+v[1]*normal[1],contactPlane,.6),'missed cam')
  }
  function seal(o){
   const s=o.seal,t=o.t
   expect(s.gap<.001&&s.registry<.0001&&s.backGap<.01&&s.seam===(t>=83.89),'back seam '+t)
   if(t>=84.56)expect(s.bottom&&s.foot&&s.edgeGap<1.61,'bottom reopened')
   if(t>=87.5&&t<91.03)expect(s.mouthGap>100&&s.draw===303,'blocked fill '+t)
   if(t>=91.68)expect(s.top&&s.lip&&s.mouthGap<1.61&&s.lowerGap<1.61,'top reopened')
   expect(s.cut===(t>=92.1),'cut order')
  }
  const inserted=(key,d)=>{
   let m
   if((m=key.match(/^A([123])\/head__1 vs pick__(\d+)$/)))return +m[2]===2*m[1]-1&&d<11.01
   if((m=key.match(/^B\.blank\.(-?1)\.(-?1)\/torso__1 vs blankbar(\d)__(\d)$/)))return +m[3]===+(m[1]>0)&&+m[4]===(m[2]>0?2:1)&&d<17.01
   if(key==='B01.torso/torso__1 vs bnest__2')return d<18.01
   if(/^(B0[12]|K01\.upper)\.torso\/torso__1 vs \1\.arm([01])\/arm\2__3$/.test(key))return d<12.01
   if(/^(B0[12]|K01\.upper)\.arm([01])\/arm\2__1 vs \1\.hand\2\/hand\2__2$/.test(key))return d<9.01
   return /^(C01|K01\.lower)\.hip\/hip__5 vs \1\.leg([01])\/leg\2__1$/.test(key)&&d<17.01
  }
  let frames=0,clearAt=0,peak=0,slide=0,prev=I(0),bowl=Infinity,feed=Infinity
  const total=Math.round(line.duration*60)
  for(let j=0;j<=total;j++){
   const o=line.inspect(j/60),t=o.t
   population(o)
   seal(o)
   expect(o.counts[0]===+(t>=60.92)&&o.counts[1]===Array.from({length:5},(_,i)=>70.86+1.8*i).filter(a=>t>=a).length&&o.counts[2]===+(t>=96.22),'count '+t)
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
     if(owner==='cam'){guide(c,v);touch[id]??=j/60}
     if(owner==='released'){expect(touch[id]!=null,'guide bypass');seen[id]??=j/60}
    })
   }
   if(t>=78.17&&t<=87.63)expect(o.pieces.every(m=>m[1]==='pocket'&&Math.abs(m[2]-o.pocket)<135&&Math.abs(m[3])<100),'pocket '+t)
   if(o.pieces.some(m=>m[1]==='tube'||m[1]==='fill chute'))expect(o.jaws===0&&o.counts[1]===5&&o.seal.bottom,'release interlock '+t)
   if(!clearAt&&o.pieces.every(m=>m[1]==='pouch'))clearAt=t
   if(t>=91.03&&t<=92.44)expect(o.pieces.every((m,k)=>m[1]==='pouch'&&m[4]+[48,74,86,13,55][k]<877),'seal clearance '+t)
   if(t>=87.64&&t<91)for(let n=0;n<5;n++)peak=Math.max(peak,60*dist(o.pieces[n].slice(2),prev.pieces[n].slice(2)))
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
  const pts=[7.99,8.06,10.96,13.07,14.97,16.88,17.11,20.32,20.91,22.18,23.13,29.87,35.31,36.44,38.12,38.53,40.12,41.53,42.49,43.91,46.12,47.23,47.45,52.42,55.04,57.7,60.92,70.86,72.66,74.46,76.26,78.06,83.89,84.56,85.38,86.96,87.64,89.5,91.68,92.1,93.72,96.22]
  for(const instant of [...Object.values(touch),...Object.values(seen)])pts.push(line.storyAt(instant))
  for(const t of pts){
   const a=I(t-.00001),b=I(t+.00001)
   for(const k of ['arms','hands','body','legs','hip','other','blanks'])expect(dist(a[k].flat(),b[k].flat())<.15,'handoff '+k+' '+t)
   for(const [k,n] of [['heads',1],['pieces',2]])expect(a[k].every((x,i)=>dist(x.slice(n),b[k][i].slice(n))<.15),'handoff '+k+' '+t)
   const s=JSON.stringify(I(t));I(99);I(0)
   expect(JSON.stringify(I(t))===s,'seek '+t)
  }
  expect(I(99).counts.join()==='1,5,1'&&I(0).counts.join()==='0,0,0','reset')
  function mustFail(msg,fn){
   try{fn()}catch(e){if(e.message===msg){negatives.push(msg);return}throw e}
   throw Error('undetected '+msg)
  }
  const bad=I(13.2);bad.heads.pop()
  mustFail('lost head',()=>population(bad))
  const miss=line.inspect(touch.A0).heads[0].slice(1);miss[1]-=35
  mustFail('missed cam',()=>guide('A',miss))
  const open=I(87);open.seal.edgeGap=55
  mustFail('bottom reopened',()=>seal(open))
  const tools=[
   ['A','^(pick|spindle|quill|extension)',7.5,19,'^(anvil|etch|post|stop|track|band|adrum|support|ap|guard|table)'],
   ['B','^(blankbar|holder|saddle)',19,25,'^(loader|post|bp|table|incline|guard|bowl)'],
   ['B','^(bnest|bgrip|hold)',29,46.12,'^(press|shoulder|wguide|wrist|jaw|swing|grip|turn|lift|feedarm|band|bowl)'],
   ['B','^(swing|jaw|wrist)',37.5,45.5,'^(bnest|wguide|hold|grip|turn|lift|feedarm|band|bowl|table|guard)'],
   ['B','^(grip|turn|lift|runner)',45.45,49,'^(press|bnest|hold|wguide|wrist|jaw|swing|strip|band|support|guard|post)'],
   ['C','^pickup',52,56,'^(nest|piston|rail|post|clamp|hiprest|guard)'],
   ['B','^swing',39.4,43,'^(jaw|wrist)'],
   ['B','^wrist',41,46,'^(track|bowl|table|bnest|press|wguide)'],
   ['C','^pickup',52,56,'^(hold|clamp|press)'],
   ['A','^ap[12]',10,16.5,'^(anvil|post|pick|quill|spindle)'],
   ['B','^bp',19,25,'^(post|saddle|blankbar)'],
   ['B','^(lift|turn|grip)',45.5,49,'^(bnest|press|post|hold|wrist|swing|runner|bowl)'],
   ['B','^bnest',29,46,'^(track|table|wrist|press|wguide)']
  ]
  let clearances=0
  for(const [cell,pattern,a,b] of [
   ['A','^A[.](bulk|wait)',4,9],['A','^A[123]$',4,19],
   ['B','^B[.](raw|blank)',19,25],['B','^B0',29,49],['B','^B[.]spiral',37.5,40.2],
   ['C','^C01',52,64],['D','^K01',70,91.68]
  ]){
   for(let j=Math.ceil(line.clockAt(a)*60);j<=line.clockAt(b)*60;j++){
    const s=line.inspect(j/60)
    frames++
    if(!pattern.includes('bulk')&&!pattern.includes('spiral'))for(const [c,tool,start,end,fixture] of tools){
     if(c!==cell||s.t<start||s.t>end)continue
     const hit=line.overlaps(c,tool,fixture)
     expect(!Object.keys(hit).length,JSON.stringify(hit)+' at '+s.t)
     clearances++
    }
    for(const [key,d] of Object.entries(line.overlaps(cell,pattern)))expect(inserted(key,d),key+' depth '+d+' at '+s.t)
   }
  }
  return {samples:total+1,clearanceSamples:frames,tools:clearances,handoffs:pts.length,touch,release:seen,slide,peak,bowl,feed,clearAt:line.clockAt(clearAt),lead:91.03-clearAt,negatives}
 },{belts:records.belts,stops,dies})
 console.log('PASS',result)
 const obstruction=data.instances.find(e=>e[0]==='B'&&e[1]==='press__2')
 obstruction[4]=[-190,154,952]
 const fault=await p.context().browser().newPage({offline:true})
 const broken=readFileSync('Minifigure Line.html','utf8').replace(readFileSync('scene.json','utf8'),()=>JSON.stringify(data))
 await fault.setContent(broken)
 const hit=await fault.evaluate(()=>{
  line.inspect(line.clockAt(35.31))
  return line.overlaps('B','^B01')
 })
 assert.ok(hit['B01.torso/torso__1 vs press__2']>20)
 console.log('PASS detected obstructed torso path')
 await fault.close()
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
