import chart from '../../data/bearings.json' with {type:'json'}
import {sea,pore} from './ocean-floor.js'
import {column,clearance} from './fungal-ocean.js'
import {substrate} from './substrate.js'
import {unit} from './planet.js'
import {hash} from '../regions/spatial-noise.js'
const {sin,cos,hypot,abs}=Math

// A measured stand shares the uptake of a host instead of duplicating
// that host's entire water allowance for each trunk in contact with it.
export function bearingsFor(w,foot){
 const claims=new Map()
 const bases=Array.from({length:w.stems},(_,n)=>{
   const [x,,z]=foot(n),h=substrate(w.world,x,z)
   let host,d=350
   if(chart.seed===w.world)for(const tree of chart.rows){
     const dst=hypot(tree.at[0]-x,tree.at[2]-z)
     if(dst<d){d=dst;host=tree}
   }
   if(host)claims.set(host.host,1+(claims.get(host.host)??0))
   return {x,z,h,host}
 })
 return bases.map(({x,z,h,host},n)=>{
   const rivals=bases.reduce((r,b,j)=>j===n?r:r+unit(1-hypot(b.x-x,b.z-z)/264),0)
   const shares=host?claims.get(host.host):1
   const food=(host?.uptake??h.water)/shares
   const strength=unit(.27*h.support+.26*(host?.capacity??h.nutrient)+.19*food+.16*h.nutrient+.12*(1-h.void)-.062*rivals)
   const weak=host?.weak??Math.atan2(x-w.x,z-w.z)
   return {x,z,host:host?.host,shares,food,strength,weak,ratio:host?.balance??.5,rivals,h}
 })
}

// Only reconstruct large buttresses in the lowest resident band.
// Stop inside the actual triangle mesh; reject shafts and soft pores.
export function propRoots(w,bases,paths){
 const o=sea(w.world),roots=[]
 for(const [n,f] of bases.entries()){
   const [x,y,z,r]=paths[n*3][0],side=Math.sign(z-w.z)
   const candidates=[]
   for(let u=0;u<24;u++){
     const a=2.399963*u+f.weak,reach=44+105*hash(w.seed,n,u,739)
     const X=x+reach*cos(a),Z=z+reach*sin(a)
     if(side*(Z-w.z)<73)continue
     const c=column(o,X,Z)
     if(clearance(o,c,-17)>-3)continue
     const fit=c.food*.44+.26*(1-abs(c.heat-.57))+.3*unit((c.crown+10)/48)
     candidates.push({X,Z,fit,u})
   }
   const used=new Set()
   for(const {X,Z,fit,u} of candidates.sort((a,b)=>b.fit-a.fit||a.u-b.u)){
     const sector=Math.floor(4*(Math.atan2(X-x,Z-z)+Math.PI)/Math.PI)
     if(used.has(sector))continue
     let end=o.datum+55
     while(end>o.datum-26&&pore(o,X,end,Z).space>-4)end-=3
     if(end<=o.datum-26)continue
     used.add(sector)
     const path=Array.from({length:8},(_,k)=>{
       const t=k/7,s=t*t*(3-2*t),bend=sin(Math.PI*t),dy=end-y
       return [x+(X-x)*s+9*bend*cos(u),y+dy*t+10*bend,z+(Z-z)*s+8*bend*sin(u),
         r*(.62+.12*fit+.18*f.strength)*(1-.83*t)]
     })
     roots.push({stem:n,path})
     if(used.size>=3+Math.floor(4*f.strength))break
   }
 }
 return roots
}
