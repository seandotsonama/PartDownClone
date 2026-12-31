export function clearance(T,data,node,root){
 const V=(...q)=>new T.Vector3(...q)
 const shape=new Map(),list={},units={}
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
   shape.set(n,{mid,half,vertices:local.map(v=>v.sub(mid)),axes,inside:src.startsWith('sleeve')?inside:0})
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
  units[cell]=[]
  root[cell].traverse(o=>{
   if(!o.userData.cad)return
   const spec=parts.filter(r=>r[1].split('__')[0]===o.userData.cad)
   units[cell].push({o,bodies:spec.map(r=>obstacle(o,r))})
  })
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
  b.extent.set(0,0,0)
  for(let k=0;k<3;k++){
   let a=b.axes[k].copy(b.s.axes[k]).applyQuaternion(b.q),h=b.s.half[k]
   b.extent.x+=Math.abs(a.x)*h;b.extent.y+=Math.abs(a.y)*h;b.extent.z+=Math.abs(a.z)*h
  }
 }
 const rad=(b,n)=>Math.abs(b.axes[0].dot(n))*b.s.half[0]+Math.abs(b.axes[1].dot(n))*b.s.half[1]+Math.abs(b.axes[2].dot(n))*b.s.half[2]
 const margin=.38
 function overlap(a,b){
  dif.subVectors(b.point,a.point)
  if(Math.abs(dif.x)>a.extent.x+b.extent.x-margin||Math.abs(dif.y)>a.extent.y+b.extent.y-margin||Math.abs(dif.z)>a.extent.z+b.extent.z-margin)return 0
  let min=Infinity
  const project=n=>{
   let c=dif.dot(n)
   let r=rad(a,n)+rad(b,n)-Math.abs(c)
   if(r<margin)return false
   const w=c<0?cross.copy(n).negate():n
   let ab=support(a,w)
   let anti=V().copy(w).negate()
   min=Math.min(min,ab+support(b,anti)-Math.abs(c))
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
   if(p.s.inside>0){
    let dx=p.point.x-r.point.x,dy=p.point.y-r.point.y
    if(Math.abs(p.axes[2].z)>.999){
     if(Math.hypot(Math.abs(dx)+r.extent.x,Math.abs(dy)+r.extent.y)<p.s.inside+margin)return 0
     if(r.s.vertices.every(v=>{
      localDir.copy(v).applyQuaternion(r.q)
      return Math.hypot(localDir.x-dx,localDir.y-dy)<p.s.inside+margin
     }))return 0
    }
   }
  }
  return min
 }
 let Cell
 return (cell,active,obstacles)=>{
  Cell=cell
  let worst={}
  const all=units[cell].filter(u=>u.o.visible)
  const hardware=list[cell].filter(e=>e.o.visible||!e.id.startsWith('divider__'))
  for(let item of hardware)place(item)
  for(let u of all)for(let b of u.bodies)place(b)
  function check(a,b,tag){
   const hit=overlap(a,b)
   if(hit<=margin)return
   let k=a.o.name+'/'+a.id+' vs '+tag+b.id
   worst[k]=Math.max(hit,worst[k]||0)
  }
  if(obstacles){
   for(let a of hardware)if(active.test(a.id))for(let b of hardware){
    if(a.o!==b.o&&obstacles.test(b.id))check(a,b,'')
   }
   return worst
  }
  for(let i=0;i<all.length;i++){
   const unit=all[i]
   if(!active.test(unit.o.name))continue
   for(let b of unit.bodies){
    for(let h of hardware)check(b,h,'')
    for(let j=0;j<all.length;j++){
     if(j===i||(j<i&&active.test(all[j].o.name)))continue
     for(let e of all[j].bodies)check(b,e,e.o.name+'/')
    }
   }
  }
  return worst
 }
}
