import {build} from 'esbuild'
import {readFileSync,writeFileSync,mkdtempSync,renameSync,rmSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
const body=await build({entryPoints:['studio.mjs'],bundle:true,minify:true,write:false,legalComments:'inline',format:'iife'})
const src=execFileSync('python3',['-c',String.raw`from pathlib import Path
import sys,io,zipfile
f=io.BytesIO()
with zipfile.ZipFile(f,'w',zipfile.ZIP_DEFLATED) as out:
 for pat in ['CAD/*.asm','CAD/*.part','*.mjs','*.py','*.md','*.txt','viewer.html','discharge.json']:
  for p in sorted(Path.cwd().glob(pat)):out.write(p,p.relative_to(Path.cwd()))
sys.stdout.buffer.write(f.getvalue())`],{maxBuffer:32*1024*1024})
let html=readFileSync('viewer.html','utf8').replace('GEOMETRY_VALUE',()=>readFileSync('scene.json','utf8')).replace('SOURCES_VALUE',()=>src.toString('base64')).replace('ENGINE_VALUE',()=>body.outputFiles[0].text.replaceAll('</script','<\\/script'))
const tmp=mkdtempSync('./.check-'),candidate=tmp+'/viewer.html'
try{
 writeFileSync(candidate,html)
 execFileSync(process.execPath,['record.mjs','check',candidate],{stdio:'inherit'})
 renameSync(candidate,'Minifigure Line.html')
}finally{rmSync(tmp,{recursive:true,force:true})}
