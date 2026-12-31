import {chromium} from 'playwright'
import {execFileSync,spawn} from 'node:child_process'
import {mkdirSync,readFileSync,writeFileSync,renameSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {once} from 'node:events'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {pipeline} from 'node:stream/promises'
import {overlapLimit} from './physics.mjs'

const mode=process.argv[2]||'proof'
if(!['check','proof','full','highlights'].includes(mode))throw Error('Choose check, proof, full or highlights.')
const fps=30
const browser=await chromium.launch({
  headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
  args:['--enable-webgl','--enable-unsafe-swiftshader',...(process.platform==='darwin'?['--use-angle=metal']:[])]
})
try {
  const page=await browser.newPage({viewport:{width:1440,height:900}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.route(/^https?:/,r=>r.abort())
  await page.goto(pathToFileURL(resolve(mode==='check' && process.argv[3] ? process.argv[3] : 'build/Viewer.html')).href)
  if(errors.length)throw Error(errors.join('\n'))
  const checker=createHash('sha256').update(readFileSync(new URL('./physics.mjs',import.meta.url))).digest('hex')
  const report=await page.evaluate(checker=>{
    if(document.querySelector('meta[name="physics-source"]')?.content!==checker)
      throw Error('Outdated physics checks. Rebuild with the current skill.')
    if(!window.studio?.checkMotion)throw Error('Missing physics checks. Rebuild with the current skill.')
    return window.studio.checkMotion()
  },checker)
  if(!report?.samples||report.overlapLimitMm!==overlapLimit||!report.bodies||!report.reverseSeeks||!report.directSeeks||
     !Number.isInteger(report.transfers)||!Number.isInteger(report.enclosures)||
     !Number.isInteger(report.ramps)||!Number.isInteger(report.drivenLoads)||!Number.isInteger(report.looseItems)||
     !Number.isFinite(report.peakDriveError)||report.peakDriveError<0||report.peakDriveError>=1||
     !Number.isFinite(report.peakRestSpeed)||report.peakRestSpeed<0||report.peakRestSpeed>=2||
     !Number.isFinite(report.peakVelocityError)||!Number.isFinite(report.peakWallOverlap)||
     report.intervals!==report.samples-1||!(report.hz>=60)||!Number.isFinite(report.peakRelativeTravelMm))
    throw Error('Incomplete physics checks. Rebuild with the current skill.')
  if(errors.length)throw Error(errors.join('\n'))
  console.log('Motion checks passed',JSON.stringify(report))
  const {duration,title,highlights}=await page.evaluate(()=>{
    const {duration,title,highlights,seek}=window.studio
    const a=seek(duration/3)
    seek(duration)
    if(JSON.stringify(a)!==JSON.stringify(seek(duration/3)))throw Error('Seek returned a different readout.')
    seek(0)
    return {duration,title,highlights}
  })
  const shots=mode==='full'?[[0,duration,0,1]]:highlights
  let total=0
  async function* frames(){
    for(const [i,[a,b,view,speed]] of shots.entries()){
      if(!(a>=0 && b>a && b<=duration && speed>0 && Number.isFinite(speed)))throw Error('Invalid shot '+i)
      const n=mode==='proof'?3:Math.max(2,Math.round(fps*(b-a)/speed))
      for(let j=0;j<n;j++){
        const frame=await page.evaluate(([t,v,w,rate])=>{
          if(!document.querySelector('#angle').options[v])throw Error('Unknown camera '+v)
          return window.studio.capture(t,v,w,rate)
        },[mode==='proof'||i===shots.length-1&&j===n-1 ? a+(b-a)*j/(n-1) : a+(b-a)*j/n,view,mode==='proof'?960:1920,speed])
        if(errors.length)throw Error(errors.join('\n'))
        total++
        yield Buffer.from(frame,'base64')
      }
      console.log('Shot',i+1,'of',shots.length,'at',a,'to',b,'s')
    }
  }
  if(mode==='proof'){
    mkdirSync('build/proof',{recursive:true})
    for await(const bytes of frames())writeFileSync('build/proof/'+String(total).padStart(4,'0')+'.jpg',bytes)
  }else if(mode!=='check'){
    const temp='build/'+mode+'.pending.mp4'
    const ff=spawn('ffmpeg',['-v','error','-y','-f','image2pipe','-framerate',String(fps),'-vcodec','mjpeg','-i','pipe:0',
      '-vf','scale=in_range=full:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p',
      '-c:v','libx264','-preset','fast','-crf','18','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709',
      '-movflags','+faststart','-metadata','title='+title,'-an',temp],{stdio:['pipe','ignore','inherit']})
    const [[exit]]=await Promise.all([once(ff,'close'),pipeline(frames(),ff.stdin)])
    if(exit!==0)throw Error('FFmpeg failed with code '+exit)
    const meta=JSON.parse(execFileSync('ffprobe',['-v','error','-select_streams','v:0','-count_frames',
      '-show_entries','stream=width,height,codec_name,pix_fmt,r_frame_rate,nb_read_frames,duration','-of','json',temp])).streams[0]
    if(meta.width!==1920||meta.height!==1080||meta.codec_name!=='h264'||meta.pix_fmt!=='yuv420p'||
       meta.r_frame_rate!=='30/1'||Number(meta.nb_read_frames)!==total||Math.abs(Number(meta.duration)-total/fps)>.001)
      throw Error('Unexpected output '+JSON.stringify(meta))
    renameSync(temp,'build/'+mode+'.mp4')
    console.log(JSON.stringify(meta))
  }
} finally {
  await browser.close()
}
