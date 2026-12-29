// Kept self-contained for the offline field book and Node replay tests.
// Immutable control points remain in world metres. Only nearby segments
// are subdivided. Predict ahead in seconds, retain a turn margin behind.
export function forestWindow(trees,origin,limit=90){
 const cache=new Map()
 const records=trees.map((tree,i)=>{
   const lo=[Infinity,Infinity,Infinity],hi=lo.map(x=>-x)
   for(const p of tree.path)for(let j=0;j<3;j++){
     lo[j]=Math.min(lo[j],p[j]-origin[j]-p[3])
     hi[j]=Math.max(hi[j],p[j]-origin[j]+p[3])
   }
   const far=tree.path.filter((p,j,a)=>j%4===0||j===a.length-1)
   return {tree,i,lo,hi,proxy:{...tree,path:far}}
 })
 const visible=(r,eye,dir)=>{
   if(!dir)return true
   const x=(r.lo[0]+r.hi[0])*.5-eye[0],y=(r.lo[1]+r.hi[1])*.5-eye[1],z=(r.lo[2]+r.hi[2])*.5-eye[2]
   const radius=Math.hypot(r.hi[0]-r.lo[0],r.hi[1]-r.lo[1],r.hi[2]-r.lo[2])*.5+52
   return x*dir[0]+y*dir[1]+z*dir[2]+radius>=Math.hypot(x,y,z)*.43
 }
 let direction
 const distance=(p,r)=>Math.hypot(...p.map((x,i)=>Math.max(0,r.lo[i]-x,x-r.hi[i])))
 let signature='',focus=[Infinity,Infinity,Infinity],current
 function refine(tree){
   const path=[]
   for(let j=0;j<tree.path.length-1;j++){
     const p=tree.path[j],q=tree.path[j+1]
     path.push(p)
     const mid=p.map((a,k)=>(a+q[k])*.5)
     const radius=Math.min(p[3],q[3])
     mid[3]+=radius*.025*Math.sin(tree.phase+13.71*j)
     path.push(mid)
   }
   path.push(tree.path.at(-1))
   return {...tree,path}
 }
 function step(eye,velocity,dir){
   const speed=Math.hypot(...velocity)
   const look=eye.map((x,i)=>x+velocity[i]*Math.min(1.75,180/(speed||1)))
   const movement=Math.hypot(...look.map((x,j)=>x-focus[j]))
   const turn=dir&&direction?Math.hypot(...dir.map((a,i)=>a-direction[i])):0
   if(movement<27&&turn<.105&&current)return {...current,changed:false}
   focus=look;direction=dir
   const candidates=[],visibleRecords=[]
   for(const r of records){
     if(!visible(r,eye,dir))continue
     visibleRecords.push(r)
     const near=distance(eye,r)
     const predicted=distance(look,r)
     const score=Math.min(near,predicted+24)
     if(score<255||(score<315&&cache.has(r.i)))candidates.push({r,score,preload:near>255})
   }
   candidates.sort((a,b)=>a.score-b.score||a.r.i-b.r.i)
   const chosen=candidates.slice(0,limit)
   const ids=new Set(chosen.map(c=>c.r.i))
   for(const k of cache.keys())if(!ids.has(k))cache.delete(k)
   for(const {r} of chosen)if(!cache.has(r.i))cache.set(r.i,refine(r.tree))
   const key=visibleRecords.map(r=>ids.has(r.i)?'+'+r.i:'-'+r.i).join('')
   current={trees:visibleRecords.map(r=>cache.get(r.i)??r.proxy),changed:key!==signature,
      fine:cache.size,forecast:chosen.filter(c=>c.preload).length,proxies:visibleRecords.length-cache.size}
   signature=key
   return current
 }
 return step
}