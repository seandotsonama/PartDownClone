import result from './discharge.json'

export function readTransfer(T){
 const target=new T.Quaternion()
 const loads={...result.loads,...result.kit}
 function distance(key,seconds){
  const {speed,ramp,travel}=result.belts[key]
  function drive(t){
   const u=Math.max(0,t)/ramp
   return u>=1?t-ramp/2:ramp*u**3*(1-u/2)
  }
  return speed*(travel?drive(seconds)-drive(seconds-travel/speed):drive(seconds))
 }
 return {
  kit:result.kit,distance,
  pose(node,key,seconds){
   const load=loads[key]
   const t=Math.min(load.poses.length-1,Math.max(0,seconds)*result.fps)
   const i=Math.floor(t),w=t-i
   const a=load.poses[i],b=load.poses[Math.min(i+1,load.poses.length-1)]
   const end=load.contact??load.release
   if(i<=Math.floor(end*result.fps)){
    node.position.fromArray(load.poses[0])
    node.position.x+=distance(key[0]==='K'?'D':key[0],Math.min(seconds,end))
    if(seconds>end)node.position.lerp(new T.Vector3().fromArray(b),(seconds-end)/((i+1)/result.fps-end))
   }else node.position.set(a[0]+w*(b[0]-a[0]),a[1]+w*(b[1]-a[1]),a[2]+w*(b[2]-a[2]))
   node.quaternion.fromArray(a,3).normalize().slerp(target.fromArray(b,3).normalize(),w)
   return seconds>=load.release?'released':load.contact!=null&&seconds>=load.contact?'cam':'belt'
  }
 }
}
