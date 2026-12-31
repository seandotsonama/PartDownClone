import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
import {spawn} from 'node:child_process'
import {mkdirSync,writeFileSync} from 'node:fs'
import {once} from 'node:events'
import {shots,duration,clockAt} from './shots.mjs'
import assert from 'node:assert/strict'
const mode=process.argv[2]||'proof',path=process.argv[3]||'proof'
const b=await chromium.launch({headless:true,executablePath:process.env.CHROME||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--enable-gpu','--ignore-gpu-blocklist','--disable-background-timer-throttling']})
try{
const p=await b.newPage({viewport:{width:1440,height:900},offline:true})
p.on('console',msg=>{if(['error','warning'].includes(msg.type()))console.log(msg.text().slice(0,500))})
let errors=[];p.on('pageerror',e=>{console.error(e);errors.push(e.message)})
let external=[];p.on('request',r=>{if(/^http/.test(r.url()))external.push(r.url())})
const viewer=mode==='check'?path:'Minifigure Line.html'
await p.goto(pathToFileURL(viewer).href)
await p.waitForFunction(()=>window.line!=null,null,{timeout:12000})
console.log('viewer ready',await p.evaluate(()=>line.calls))
await (await import('./test.mjs')).check(p,mode==='test'?path:null,viewer)
assert.deepEqual(errors,[]);assert.deepEqual(external,[])
if(mode==='proof'||mode==='movie'){
 let w=mode==='proof'?864:1920
 await p.evaluate(w=>line.size(w,w*9/16),w)
 const frame=async t=>Buffer.from(await p.evaluate(v=>line.render(v),t),'base64')
 if(mode==='movie'){
  let ff=spawn('ffmpeg',['-loglevel','error','-y','-framerate','30','-f','image2pipe','-vcodec','mjpeg','-i','pipe:0','-an','-vf','scale=in_range=pc:out_range=tv:out_color_matrix=bt709,format=yuv420p','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-vcodec','libx264','-threads','5','-preset','veryfast','-crf','17','-movflags','+faststart','-metadata','title=Minifigure kit production line | Concept walkthrough',path],{stdio:['pipe','inherit','inherit']})
  const done=once(ff,'exit'),start=Date.now()
  for(let j=0;j<Math.round(duration*30);j++){
   if(!ff.stdin.write(await frame(j/30)))await once(ff.stdin,'drain')
   if(j%150===0)console.log(j,Math.round((Date.now()-start)/1000)+'s')
  }
  ff.stdin.end();assert.equal((await done)[0],0)
 }else{
  mkdirSync(path,{recursive:true})
  if(process.argv[4]){for(let v of process.argv.slice(4))writeFileSync(path+'/'+v+'.jpg',await frame(+v))}
  else{
   for(let [i,a] of shots.entries()){
    let z=shots[i+1]?.[0]??99
    for(let [j,t] of [clockAt(a[0]),(clockAt(a[0])+clockAt(z))/2,clockAt(z)-1/30].entries())writeFileSync(path+'/'+String(i).padStart(2,'0')+'-'+j+'.jpg',await frame(t))
   }
  }
 }
}
assert.deepEqual(errors,[]);assert.deepEqual(external,[])
}finally{await b.close()}
