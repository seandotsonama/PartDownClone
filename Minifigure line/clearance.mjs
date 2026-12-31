export function clearance(T,data,node,root){
 const V=(...q)=>new T.Vector3(...q)
 const shape=new Map(),list={},units={},bins={}
 function obstacle(o,entry){
  const [,id,src,n,xyz,,,z,x]=entry
  if(!shape.has(n)){
   const vertices=data.geom[n][0]
   const axes=[V(...x),V(...z).cross(V(...x)),V(...z)]
   const local=[],lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity]
   let inside=Infinity
   for(let i=0;i<vertices.length;i+=3){
    let v=V().fromArray(vertices,i)
    local.push(v)
    let p=axes.map(a=>v.dot(a))
    for(let k=0;k<3;k++){lo[k]=Math.min(lo[k],p[k]);hi[k]=Math.max(hi[k],p[k])}
    inside=Math.min(inside,Math.hypot(...p.slice(0,2)))
   }
   const mid=V(),half=[]
   for(let k=0;k<3;k++){
    mid.addScaledVector(axes[k],(lo[k]+hi[k])/2)
    half.push((hi[k]-lo[k])/2)
   }
   shape.set(n,{mid,half,vertices:local.map(v=>v.sub(mid)),indices:data.geom[n][1],axes,inside:src.startsWith('sleeve')?inside:0})
  }
  let s=shape.get(n)
  return {id,src,o,s,local:s.mid.clone().add(V(...xyz)).add(o.children[0].position),axes:[V(),V(),V()],point:V(),extent:V(),q:new T.Quaternion()}
 }
 const parts=data.instances.filter(r=>r[0]==='P')
 for(let cell of 'ABCD'){
  list[cell]=data.instances.filter(r=>r[0]===cell).map(entry=>obstacle(node[cell][entry[1].split('__')[0]],entry))
  if(cell==='D')list[cell].push(...data.instances.filter(r=>r[0]==='E').map(entry=>obstacle(node.E[entry[1].split('__')[0]],entry)))
  if(cell==='D'){
   const walls=list.D.filter(b=>b.id.startsWith('divider__'))
   for(let o of root.D.children.filter(o=>o.name.startsWith('D.wall.')&&o!==node.D.divider)){
    for(let a of walls)list.D.push({...a,o,point:V(),extent:V(),axes:[V(),V(),V()],q:new T.Quaternion()})
   }
  }
  for(const o of root[cell].children){
   if(!o.name||o.geometry?.type!=='BoxGeometry')continue
   const half=o.scale.toArray().map(v=>v/2)
   const vertices=Array.from({length:8},(_,i)=>V(...half.map((v,k)=>i&(1<<k)?v:-v)))
   const s={half,vertices,axes:[V(1,0,0),V(0,1,0),V(0,0,1)]}
   list[cell].push({id:o.name,src:'box',o,s,local:V(),axes:[V(),V(),V()],point:V(),extent:V(),q:new T.Quaternion()})
  }
  units[cell]=[]
  root[cell].traverse(o=>{
   if(!o.userData.cad)return
   const spec=parts.filter(r=>r[1].split('__')[0]===o.userData.cad)
   units[cell].push({o,bodies:spec.map(r=>obstacle(o,r))})
  })
  const prints=units[cell].flatMap(({o})=>[o.eyes,o.smile,o.print].filter(Boolean))
  const floor=data.instances.find(r=>r[0]===cell&&r[1]==='bin__10')
  if(prints.length&&floor){
   const [vertices,index]=data.geom[floor[3]],points=[],faces=[]
   for(let i=0;i<vertices.length;i+=3)points.push(V().fromArray(vertices,i).add(V(...floor[4])))
   const z=Math.max(...points.map(p=>p.z))
   for(let i=0;i<index.length;i+=3){
    const a=points[index[i]],b=points[index[i+1]],c=points[index[i+2]]
    if(a.z===z&&b.z===z&&c.z===z)faces.push(new T.Triangle(a,b,c))
   }
   bins[cell]={prints,faces,z}
  }
 }
 const center=V(),q=new T.Quaternion(),dif=V(),cross=V(),localDir=V(),radial=V()
 const support=(b,n)=>{
  localDir.copy(n).applyQuaternion(q.copy(b.q).invert())
  let d=-Infinity
  for(let v of b.s.vertices)d=Math.max(d,v.dot(localDir))
  return d
 }
 function place(b){
  const o=b.o
  b.q.copy(o.quaternion)
  b.point.copy(b.local).applyQuaternion(b.q).add(o.position)
  for(let owner=o.parent;owner!==root[Cell]&&owner!==root.E;owner=owner.parent){
   b.point.applyQuaternion(owner.quaternion).add(owner.position)
   b.q.premultiply(owner.quaternion)
  }
  orient(b)
 }
 function orient(b){
  b.extent.set(0,0,0)
  for(let k=0;k<3;k++){
   let a=b.axes[k].copy(b.s.axes[k]).applyQuaternion(b.q),h=b.s.half[k]
   b.extent.x+=Math.abs(a.x)*h;b.extent.y+=Math.abs(a.y)*h;b.extent.z+=Math.abs(a.z)*h
  }
 }
 const rad=(b,n)=>Math.abs(b.axes[0].dot(n))*b.s.half[0]+Math.abs(b.axes[1].dot(n))*b.s.half[1]+Math.abs(b.axes[2].dot(n))*b.s.half[2]
 const overlapLimit=1, resolution=.38
 function throughBore(tube,part,limit){
  const h=tube.s.half[2],delta=part.point.clone().sub(tube.point)
  const mesh=part.s.vertices.map(v=>v.clone().applyQuaternion(part.q).add(delta))
  const inside=v=>v.x*v.x+v.y*v.y<=limit
  if(mesh.some(v=>Math.abs(v.z)<=h&&!inside(v)))return false
  const ids=part.s.indices
  for(let i=0;i<ids.length;i++){
   const a=mesh[ids[i]],b=mesh[ids[i%3===2?i-2:i+1]]
   if(inside(a)&&inside(b))continue
   for(const z of [-h,h]){
    if((a.z-z)*(b.z-z)<0&&!inside(localDir.lerpVectors(a,b,(z-a.z)/(b.z-a.z))))return false
   }
  }
  return true
 }
 function overlap(a,b){
  const margin=a.src==='silicone'&&b.src==='corner_ink'?resolution:overlapLimit
  dif.subVectors(b.point,a.point)
  if(Math.abs(dif.x)>a.extent.x+b.extent.x-margin||Math.abs(dif.y)>a.extent.y+b.extent.y-margin||Math.abs(dif.z)>a.extent.z+b.extent.z-margin)return 0
  for(const [p,r] of [[a,b],[b,a]]){
   if(!p.s.inside||Math.abs(p.axes[2].z)<.999999)continue
   const dx=p.point.x-r.point.x,dy=p.point.y-r.point.y,limit=(p.s.inside+margin)**2
   if((Math.abs(dx)+r.extent.x)**2+(Math.abs(dy)+r.extent.y)**2<limit)return 0
   if(r.s.vertices.every(v=>{
    localDir.copy(v).applyQuaternion(r.q)
    return (localDir.x-dx)**2+(localDir.y-dy)**2<limit
   }))return 0
   if(r.s.indices&&throughBore(p,r,limit))return 0
  }
  let min=Infinity
  const closest=V()
  const project=n=>{
   let c=dif.dot(n)
   let r=rad(a,n)+rad(b,n)-Math.abs(c)
   if(r<margin)return false
   const w=c<0?cross.copy(n).negate():n
   let ab=support(a,w)
   let anti=V().copy(w).negate()
   const d=ab+support(b,anti)-Math.abs(c)
   if(d<min){min=d;closest.copy(w)}
   return min>margin
  }
  for(let n of a.axes)if(!project(n))return 0
  for(let n of b.axes)if(!project(n))return 0
  for(let x of a.axes)for(let y of b.axes){
   center.crossVectors(x,y)
   if(center.lengthSq()>.0001&&!project(center.normalize()))return 0
  }
  for(let [p,r] of [[a,b],[b,a]]){
   if(!(p.src.startsWith('sleeve')||p.src.startsWith('drum')||p.src==='head_blank'||p.src==='limb'))continue
   let n=p.axes[2];radial.copy(dif).addScaledVector(n,-dif.dot(n))
   let length=radial.length()
   if(length>.0001&&!project(radial.normalize()))return 0
  }
  if((a.src==='head_blank'&&b.id==='band__1')||(b.src==='head_blank'&&a.id==='band__1')){
   for(let i=1;i<90;i++)if(!project(center.set(0,-Math.sin(i*Math.PI/180),Math.cos(i*Math.PI/180))))return 0
  }
  if(a.item&&b.item&&a.item!==b.item){
   for(let step=.5;step>.0001;step/=2){
    const n=closest.clone(),x=V().crossVectors(n,Math.abs(n.z)<.8?V(0,0,1):V(1,0,0)).normalize(),y=V().crossVectors(n,x)
    for(let i=0;i<12;i++){
     const angle=i*Math.PI/6
     if(!project(center.copy(n).addScaledVector(x,step*Math.cos(angle)).addScaledVector(y,step*Math.sin(angle)).normalize()))return 0
    }
   }
  }
  return min
 }
 let Cell
 const tools={A:/^(pick|spindle|quill|extension|cross|ap[12])/,B:/^(blankbar|holder|saddle|cross|bp|bnest|bgrip|hold|swing|jaw|wrist|wguide|shoulder|lift|runner|turn|grip)/,C:/^(clamp|piston|nest|hiprest|pickup|hold|follower)/,D:/^(door|seal|knife|seamer|divider)/}
 const scene={}
 for(const cell of 'ABCD'){
  const inventory=units[cell].flatMap(u=>u.bodies)
  scene[cell]=[...inventory,...list[cell]]
  scene[cell].forEach((b,i)=>{
   b.index=i
   b.part=i<inventory.length
   b.item=b.o.name.match(/^K01\.\w+/)?.[0]
   b.tool=!b.part&&(tools[cell].test(b.id)||/^(cleat|[abcde]drum|inc[01]|roll|guide[012]__)/.test(b.id))
   b.radius=/^([abcde]drum|inc[01]|roll|guide[012]__)/.test(b.id)?Math.hypot(b.s.half[0],b.s.half[1]):Math.hypot(...b.s.half)
   b.width=2*Math.min(...b.s.half)
   b.prev={point:V(),extent:V(),q:new T.Quaternion()}
  })
 }
 const middle=()=>({point:V(),extent:V(),q:new T.Quaternion(),axes:[V(),V(),V()]})
 const first=middle(),second=middle(),relative=new T.Quaternion()
 function between(b,u,out){
  if(!b.travel)return b
  out.s=b.s;out.src=b.src;out.id=b.id;out.item=b.item
  out.point.lerpVectors(b.prev.point,b.point,u)
  out.q.slerpQuaternions(b.prev.q,b.q,u)
  orient(out)
  return out
 }
 function swept(a,b){
  let depth=overlap(a,b)
  if(!a.history||!b.history||a.travel+b.travel<resolution)return depth
  const before=dif.subVectors(b.prev.point,a.prev.point).applyQuaternion(q.copy(a.prev.q).invert())
  const after=localDir.subVectors(b.point,a.point).applyQuaternion(q.copy(a.q).invert())
  const turn=q.copy(a.prev.q).invert().multiply(b.prev.q).normalize().angleTo(relative.copy(a.q).invert().multiply(b.q).normalize())
  if(turn<1e-7&&before.distanceToSquared(after)<1e-12)return depth
  const steps=Math.ceil((a.travel+b.travel)/Math.max(resolution,Math.min(4,(a.width+b.width)/3)))
  for(let i=1;i<steps;i++){
   depth=Math.max(depth,overlap(between(a,i/steps,first),between(b,i/steps,second)))
  }
  return depth
 }
 return (cell,active,obstacles,continuous)=>{
  Cell=cell
  const worst={},moving=[]
  const bin=bins[cell]
  if(bin&&!obstacles){
   const tote=node[cell].bin
   tote.updateWorldMatrix(true,false)
   const inverse=tote.matrixWorld.clone().invert(),matrix=new T.Matrix4(),p=V()
   for(const mark of bin.prints){
    if(!mark.visible||!mark.parent.visible||!active.test(mark.parent.name))continue
    mark.updateWorldMatrix(true,true)
    mark.traverseVisible(m=>{
     if(!m.isMesh)return
     matrix.multiplyMatrices(inverse,m.matrixWorld)
     for(let i=0;i<m.geometry.attributes.position.count;i++){
      m.getVertexPosition(i,p).applyMatrix4(matrix)
      const depth=bin.z-p.z
      if(depth<=overlapLimit||!bin.faces.some(face=>face.containsPoint(p)))continue
      const key=mark.parent.name+'/'+mark.name+' vs bin__10'
      worst[key]=Math.max(worst[key]||0,depth)
     }
    })
   }
  }
  for(const b of scene[cell]){
   if(!b.o.visible&&(b.part||b.id.startsWith('divider__')||b.id.startsWith('cleat'))){b.placed=false;continue}
   b.history=continuous&&b.placed
   if(b.history){
    b.prev.point.copy(b.point);b.prev.q.copy(b.q);b.prev.extent.copy(b.extent)
   }
   place(b)
   b.placed=continuous
   const angle=b.history&&!b.q.equals(b.prev.q)?b.q.angleTo(b.prev.q):0
   b.travel=b.history?b.point.distanceTo(b.prev.point)+b.radius*angle:0
   if(!Number.isFinite(b.travel)||b.travel>110)throw Error('Discontinuous motion '+b.o.name+'/'+b.id+' '+b.travel+' mm')
   const pad=b.radius*(1-Math.cos(angle/2))
   b.left=b.point.x-b.extent.x;b.right=b.point.x+b.extent.x
   b.front=b.point.y-b.extent.y;b.back=b.point.y+b.extent.y
   b.low=b.point.z-b.extent.z;b.high=b.point.z+b.extent.z
   if(b.travel){
    const p=b.prev.point,e=b.prev.extent
    b.left=Math.min(b.left,p.x-e.x)-pad;b.right=Math.max(b.right,p.x+e.x)+pad
    b.front=Math.min(b.front,p.y-e.y)-pad;b.back=Math.max(b.back,p.y+e.y)+pad
    b.low=Math.min(b.low,p.z-e.z)-pad;b.high=Math.max(b.high,p.z+e.z)+pad
   }
   moving.push(b)
  }
  moving.sort((a,b)=>a.left-b.left)
  for(let i=0;i<moving.length;i++){
   const x=moving[i]
   for(let j=i+1;j<moving.length;j++){
    const y=moving[j]
    if(y.left>=x.right-resolution)break
    if(x.o===y.o||x.front>=y.back-resolution||x.back<=y.front+resolution||x.low>=y.high-resolution||x.high<=y.low+resolution)continue
    if(x.history&&y.history&&!x.travel&&!y.travel)continue
    let a=x.index<y.index?x:y,b=a===x?y:x
    if(continuous){
     if(!a.part&&!a.tool&&!b.tool)continue
     if(!a.part&&!a.tool)[a,b]=[b,a]
    }else if(obstacles){
     if(a.part)continue
     if(!active.test(a.id)||!obstacles.test(b.id))[a,b]=[b,a]
     if(!active.test(a.id)||!obstacles.test(b.id))continue
    }else{
     if(!a.part)continue
     if(!active.test(a.o.name)){
      if(!b.part||!active.test(b.o.name))continue
      ;[a,b]=[b,a]
     }
    }
    const depth=swept(a,b)
    if(depth>0){
     const key=a.o.name+'/'+a.id+' vs '+(b.part?b.o.name+'/':'')+b.id
     worst[key]=Math.max(worst[key]||0,depth)
    }
   }
  }
  return worst
 }
}
