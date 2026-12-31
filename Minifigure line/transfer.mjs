import result from './discharge.json'

export function readTransfer(T){
 const target=new T.Quaternion()
 return {
  pose(node,key,seconds){
   const load=result.loads[key]
   const t=Math.min(load.poses.length-1,Math.max(0,seconds)*result.fps)
   const i=Math.floor(t),w=t-i
   const a=load.poses[i],b=load.poses[Math.min(i+1,load.poses.length-1)]
   node.position.set(a[0]+w*(b[0]-a[0]),a[1]+w*(b[1]-a[1]),a[2]+w*(b[2]-a[2]))
   node.quaternion.fromArray(a,3).normalize().slerp(target.fromArray(b,3).normalize(),w)
   return seconds>=load.release?'released':load.contact!=null&&seconds>=load.contact?'cam':'belt'
  },
  distance(key,seconds){return Math.max(0,seconds)*result.belts[key].speed}
 }
}
