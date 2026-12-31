import re, os, json, subprocess, tempfile, shutil
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import FreeCAD as FC
import Part
root=Path(__file__).resolve().parent
os.chdir(root)
tmp=Path(tempfile.mkdtemp(prefix="kitcad-"))
Path("STEP").mkdir(exist_ok=True)
cad=Path('CAD')
def run(*args):
 p=subprocess.run(['partup',*map(str,args)],capture_output=True,text=True)
 if p.returncode:raise ValueError(str(args)+'\n'+p.stderr+p.stdout[:900])
 return p.stdout
def compile_one(p):
 run('check',p)
 loc=Path('STEP') if p.suffix=='.asm' else tmp
 r=json.loads(run('build',p,'--verify','--json','--force','-o',loc/(p.stem+'.step')))
 assert r['audit']['passed'] and r['valid_step']
 return r['solids']
def info(m):
 s=m.read_text()
 pairs=re.findall(r'use (\w+) = part\("(\w+).part"(.*?)\)\s+joint (\w+) = (\w+)\(world, .*?origin: (\[.*?\]), z: (\[.*?\]), x: (\[.*?\])\)(.*?)\)',s)
 return pairs
parts=sorted(cad.glob("*.part"))
asms=sorted(cad.glob("*.asm"))
with ThreadPoolExecutor(5) as pool:
 counts=list(pool.map(compile_one,parts+asms))
print(len(parts),'parts,',len(asms),'modules,',sum(counts[len(parts):]),'verified assembly solids',flush=True)
styles={p.stem:re.search(r'color "(.*?)"',p.read_text())[1] for p in parts}
def endpoint(stroke):
 m=cad/'C_Leg_press_tooling.asm'
 r=json.loads(run("build",m,"--verify","--set","stroke="+str(stroke),"-o",tmp/('seat'+str(stroke)+'.step'),'--json'))
 assert r['audit']['passed']
 side=Part.read(str(tmp/('seat'+str(stroke)+'.step'))).Solids
 return {p[0]:round(s.CenterOfMass.x,4) for s,p in zip(side,info(m)) if 'piston' in p[0]}
seats={str(v):endpoint(v) for v in [32,64]}
assert abs(seats['64']['piston0__3']+991.25)<.01
assert subprocess.run(['partup','check','CAD/C_Leg_press_tooling.asm','--set','stroke=65'],capture_output=True).returncode
def check_width(v):
 obj=json.loads(run('build','CAD/head_blank.part','--set','dia='+str(v),'--verify','--json','-o',tmp/('d'+str(v)+'.step')))
 assert abs(obj['dimensions_mm'][0]-v)<.01
 return obj['dimensions_mm']
print('Head diameter check',check_width(42),check_width(46),flush=True)
layout={'A':[0,1600,0,0],'B':[0,0,0,0],'C':[0,-1600,0,0],'D':[2340,1720,0,-90],'E':[2340,1720,0,-90],'P':[0,0,0,0]}
scene={'geom':[],'instances':[], 'layout':layout,'samples':seats,'colors':styles}
seen={}
world=[]
for m in asms:
 L=m.stem[0]
 s=Part.read(str(Path('STEP')/(m.stem+'.step')))
 bodies=s.Solids
 pairs=info(m)
 assert len(bodies)==len(pairs),(m,len(pairs),len(bodies))
 for b,(name,src,arg,j,jt,xyz,z,x,limits) in zip(bodies,pairs):
  p=json.loads(xyz)
  k=(src,arg,z,x)
  assert (FC.Vector(*p)-b.CenterOfMass).Length<45,(name,m,p,b.CenterOfMass)
  if k not in seen:
   seen[k]=len(seen)
   v,f=b.tessellate(.22)
   scene['geom'].append([[round(q-c,4) for pt in v for q,c in zip(pt,p)],[q for tri in f for q in tri]])
  scene['instances'].append([L,name,src,seen[k],p,m.stem,jt,json.loads(z),json.loads(x),limits])
 if L!='P':
  a,b,c,d=layout[L]
  s.rotate(FC.Vector(),FC.Vector(0,0,1),d)
  s.translate(FC.Vector(a,b,c))
  world.append(s)
 print(m.stem,len(bodies),flush=True)
line=Part.makeCompound(world)
line.exportStep('STEP/Production_line.step')
check=Part.read('STEP/Production_line.step')
assert len(check.Solids)==len(line.Solids) and check.isValid()
print(len(check.Solids),'machine solids',check.BoundBox,len(seen),'mesh designs',seats)
Path('scene.json').write_text(json.dumps(scene,separators=(',',':')))
shutil.rmtree(tmp)
