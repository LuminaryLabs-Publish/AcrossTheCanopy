import archive from '../../data/fallen.json' with {type:'json'}
import {historyKey} from './substrate.js'
import {sea} from './ocean-floor.js'
const {hypot,sin,cos,PI,min,max}=Math

// Replay only timber with enough remaining volume to bridge its supports.
// Each record can be claimed once, only by the band containing its seat.
export function fallenBeds(w,low,top,paths,add){
 if(archive.seed!==w.world||low>sea(w.world).datum+800)return []
 if(archive.hash!==historyKey(w.world).hash)throw Error('Wrong timber survey')
 const datum=sea(w.world).datum,occupied=new Set(),logs=[]
 for(const [record,n,level,length,radius,rot,drift,young,food,standing,compact] of archive.rows){
   const y=datum+level
   if(y<low||y>=top)continue
   const next=(n+1)%w.stems
   if(next===w.stems/4||next===3*w.stems/4)continue
   const q=max(2,min(14,Math.round((y-low)*16/(top-low))))
   const a=paths[n*3][q],b=paths[next*3][q]
   const u=b[0]-a[0],v=b[2]-a[2],span=hypot(u,v)
   if(span+drift>length||occupied.has(n+'/'+q))continue
   const soft=1-rot*.48
   const r=min(radius*soft,Math.sqrt(standing/(.55*PI*span))*.86)
   if(r<1.7)continue
   occupied.add(n+'/'+q)
   const path=Array.from({length:11},(_,i)=>{
     const t=i/10,bow=sin(PI*t)
     return [a[0]+u*t-v/span*bow*drift,a[1]-bow*(4+rot*10+compact*6),
       a[2]+v*t+u/span*bow*drift,r*(1-.28*t+.046*cos(i*2+record))]
   })
   add(path)
   const id='catch/'+w.world+'/'+record
   const entry={id,record,path,seat:[n,next,q],rot,standing,soil:food*compact}
   // A sapling is paid for by the nutrient transfer recorded in the census.
   // Never spend all the nutrient pool on another full-size living trunk.
   const reserve=standing*min(food,young)
   if(reserve>2){
     const [x,h,z,R]=path[3+record%5]
     const height=min(49,12+Math.sqrt(reserve))
     const base=min(R*.58,Math.sqrt(reserve/(.55*PI*height)))
     const axis=Array.from({length:7},(_,i)=>{
       const t=i/6
       return [x+t*t*5*cos(record),h+t*height,z+t*t*4*sin(record),base*(1-.77*t)]
     })
     entry.child={id:id+'/successor',base,height,reserve,axis}
     add(axis)
   }
   logs.push(entry)
 }
 return logs
}
