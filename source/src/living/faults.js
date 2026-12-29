// A fault weakens where a former support failed. Recruitment can close
// part of it. Everything here is a function of the signed stand, not view LOD.
import {hash} from '../regions/spatial-noise.js'
import {substrate} from './substrate.js'
import {unit} from './planet.js'
const {sin,cos,abs,hypot,PI}=Math
const ease=x=>{const f=unit(x);return f*f*(3-2*f)}

export function failureMap(w){
 const risk=w.bases.map(({strength,rivals,h},n)=>({
   n,weak:unit(.62*(1-strength)+h.fire*.55+.22*h.void+.13*rivals-.25*h.vitality),
   closure:unit(h.water*h.nutrient*.45+.31*strength+.17*h.vitality),
   phase:hash(w.seed,n,117,85)*2*PI
 }))
 const outlets=[]
 for(let k=0;k<6;k++){
   const n=risk.filter(a=>a.n>=4*k&&a.n<4*k+4&&![4,5,6,7,16,17,18,19].includes(a.n))
     .sort((a,b)=>b.weak-a.weak||a.n-b.n)[0]
   if(!n)continue
   const band=5+Math.floor(hash(w.seed,k,201,40)*58)
   const angle=(n.n+.5)*2*PI/w.stems
   outlets.push({sector:n.n,band,dx:sin(angle),dz:cos(angle),weak:n.weak})
 }
 return {risk,outlets}
}

export function weathering(w,d,a){
 if(!w.faults||d<215||d>w.depth-820)return 0
 const g=(a/(2*PI)+2)*w.stems,k=Math.floor(g)
 const sample=i=>{
   const f=w.faults.risk[i%w.stems]
   const breach=.5+.5*sin(d/770+f.phase)
   return f.weak*(49+84*breach)-f.closure*(78+95*(1-breach))
 }
 const f=ease(g-k)
 return (sample(k)*(1-f)+sample(k+1)*f)*ease((d-215)/520)*ease((w.depth-d-820)/780)
}
// Cut only where the failed interlock left room for a lateral gallery.
export function outletAt(w,x,y,z){
 if(!w?.faults)return false
 const j=(w.top-y)/w.height-.5
 return w.faults.outlets.some(g=>abs(g.band-j)<.78&&
   g.dx*(x-w.x)+g.dz*(z-w.z)>0&&abs(g.dz*(x-w.x)-g.dx*(z-w.z))<109)
}

export function erosion(seed,x,z,diameter){
 const h=substrate(seed,x,z)
 const failure=unit(h.wind*.32+h.water*.25+h.void*.29+h.fire*.62)
 const closure=unit(h.vitality*.37+h.support*.39+h.nutrient*.24)
 return {width:Math.max(50,Math.min(1000,Math.round(diameter*(1+.55*(failure-closure))))),
   depth:72*Math.round(14+21*failure+15*(1-closure)),failure,closure}
}
