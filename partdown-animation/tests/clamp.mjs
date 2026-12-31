import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {cpSync, mkdtempSync, rmSync, symlinkSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join, resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright'

const browser=await chromium.launch({
  executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
  args:['--enable-webgl','--enable-unsafe-swiftshader',...(process.platform==='darwin'?['--use-angle=metal']:[])]
})
const temp=mkdtempSync(join(tmpdir(),'partdown-clamp-'))
try {
  for(const equal of [false,true]){
    const cwd=join(temp,equal?'equal':'original')
    cpSync(new URL('../assets/clamp/',import.meta.url),cwd,{recursive:true})
    cpSync(resolve('scripts'),join(cwd,'scripts'),{recursive:true})
    symlinkSync(resolve('node_modules'),join(cwd,'node_modules'),'junction')
    if(equal){
      const arm=JSON.parse(execFileSync('partup',['info','Partdown/arm.part','--json'],{cwd}))
      const width=arm.volume_mm3/(40*26)
      writeFileSync(join(cwd,'Partdown/blank.part'),`partdown 2
part "Equal volume workpiece" {
  color "#179BA9"
  sketch face on xy { block = rect(40, ${width}) }
  body = extrude(face, 26)
  frame base = place(origin: [0,0,0], z: [0,0,1], x: [1,0,0])
}`)
    }
    const log=execFileSync(process.env.FCPY,['-B','scripts/build.py'],{cwd,encoding:'utf8'})
    const checks=JSON.parse(log.match(/Motion checks passed (.*)/)[1])
    assert.equal(checks.bodies,12)
    assert(checks.hz>=120 && checks.samples>=1081 && checks.reverseSeeks>=28 && checks.contacts>checks.samples)
    assert.deepEqual(checks.detected.sort(),['Interference between blank and pad','Missed contact pad on blank','Visibility mismatch for blank'])
    console.log(checks)
    const path=join(cwd,'Partdown/clamp.asm')
    const input=[[90,18],[0,18],[0,0]].map(([swing,lift],id)=>
      JSON.stringify({id,op:'assembly_integrate',params:{path,overrides:{swing,lift}}})+'\n').join('')
    const poses=execFileSync('partup',['session'],{input,encoding:'utf8'}).trim().split('\n').map(row=>{
      const {result}=JSON.parse(row)
      assert(result.passed)
      return result.components
    })
    const page=await browser.newPage()
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.route(/^https?:/,r=>r.abort())
    await page.goto(pathToFileURL(join(cwd,'build/Viewer.html')).href)
    assert.deepEqual(errors,[])
    const result=await page.evaluate(()=>{
      const {root,seek}=window.studio
      const {cad}=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(document.getElementById('payload').textContent),c=>c.charCodeAt(0))))
      const parts=[]
      root.traverse(o=>{if(o.userData.file)parts.push(o)})
      const states=[0,2.75,4.5,9,4.5,1.65,0].map(t=>{
        seek(t)
        return Object.fromEntries(parts.map(p=>{
          const min=[Infinity,Infinity,Infinity],max=min.map(x=>-x)
          const v=p.position.clone()
          for(const mesh of p.children.filter(c=>c.isMesh)){
            const a=mesh.geometry.attributes.position
            for(let i=0;i<a.count;i++){
              v.fromBufferAttribute(a,i).applyMatrix4(mesh.matrixWorld).toArray().forEach((x,j)=>{
                min[j]=Math.min(min[j],x)
                max[j]=Math.max(max[j],x)
              })
            }
          }
          return [p.name,{min,max,file:p.userData.file,matrix:p.matrixWorld.toArray()}]
        }))
      })
      return {states,delta:Math.abs(cad['arm.part'].bodies[0].volume-cad['blank.part'].bodies[0].volume)}
    })
    assert.equal(result.delta<1e-7,equal)
    const [open,aligned,seated,end,back,mid,reset]=result.states
    for(const [i,state] of [open,aligned,seated].entries()){
      assert.equal(Object.keys(state).length,12)
      for(const c of poses[i]){
        const body=state[c.id]
        assert.equal(body.file,c.file)
        for(const side of ['min','max'])for(let j=0;j<3;j++){
          assert(Math.abs(body[side][j]-c['bbox_'+side+'_mm'][j])<0.02,c.id+' '+side+' at pose '+i)
        }
      }
    }
    assert.deepEqual(end,open)
    assert.deepEqual(reset,open)
    assert.deepEqual(back,seated)
    assert.deepEqual(mid.blank,open.blank)
    assert(Math.abs(mid.arm.matrix[0]-Math.SQRT1_2)<1e-6)
    assert(Math.abs(mid.pad.min[2]-mid.blank.max[2]-18)<0.02)
    assert(Math.abs(seated.pad.min[2]-seated.blank.max[2])<0.02)
    for(const i of [0,1])assert(Math.abs(seated.pad.matrix[12+i]-seated.blank.matrix[12+i])<0.02)
    assert.deepEqual(errors,[])
    await page.close()
    console.log(equal?'Equal-volume clamp passed':'Original clamp passed')
  }
} finally {
  await browser.close()
  rmSync(temp,{recursive:true,force:true})
}
