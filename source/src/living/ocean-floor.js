import {planet} from './planet.js'
import {fungalOcean,column,clearance,hydrology,inspectOcean} from './fungal-ocean.js'
import network from '../../data/ocean.json' with {type:'json'}

// The identity and column samples belong to the world, never to a view tile.
const cache=new Map()
export function sea(seed){
 if(!cache.has(seed)){
   if(cache.size>=8)cache.delete(cache.keys().next().value)
   cache.set(seed,fungalOcean({Planet:{version:planet.version,recipe:{seed},address:[0,0,0]},job:{seed}},network))
 }
 return cache.get(seed)
}
export const pitch=16
export function point(o,c,h,section=hydrology(o,h)){
 return [c.x,h+o.datum,c.z,clearance(o,c,h,section)]
}
// Both the triangles and the contact plane use the six tetrahedra along
// the low-to-high body diagonal. Sort the three offsets to select one.
export function pore(o,x,y,z){
 const v=[x,y-o.datum,z],p=v.map(n=>Math.floor(n/pitch)*pitch)
 const f=v.map((n,i)=>(n-p[i])/pitch)
 const order=[0,1,2].sort((a,b)=>f[b]-f[a])
 let prev=clearance(o,column(o,p[0],p[2]),p[1]),space=prev
 const normal=[0,0,0]
 for(const d of order){
   p[d]+=pitch
   const q=clearance(o,column(o,p[0],p[2]),p[1])
   normal[d]=(q-prev)/pitch
   space+=(q-prev)*f[d]
   prev=q
 }
 return {space,normal}
}

export function basinFloor(o,x,y,z){
 if(y>o.datum+80)return -Infinity
 let hi=y
 for(let k=0;k<4;k++){
   const {normal,space}=pore(o,x,hi,z)
   if(normal[1]>.08&&space>=-.001&&space<normal[1]*6){
     const low=hi-space/normal[1]
     if(Math.abs(pore(o,x,low,z).space)<.005)return low
   }
   hi-=4
 }
 return -Infinity
}

export function repel(o,p){
 if(p.y>o.datum+70)return
 for(let j=0;j<4;j++){
   const {space,normal:n}=pore(o,p.x,p.y+.85,p.z)
   if(space>.9)break
   const q=n.reduce((a,v)=>a+v*v,0)
   if(q<1e-7)break
   const v=Math.min(0,(n[0]*p.vx+n[1]*p.vy+n[2]*p.vz)/q)
   const move=Math.min(4/Math.sqrt(q),(.45*Math.sqrt(q)-space)/q)
   if(move<=0)break
   for(const [i,k] of ['x','y','z'].entries()){
     p[k]+=n[i]*move
     p['v'+k]-=n[i]*v
   }
 }
}
export function ventLift(o,x,y,z){
 if(y>o.datum+60)return 0
 const cell=inspectOcean(o,x,y,z)
 return cell.steam*9
}
