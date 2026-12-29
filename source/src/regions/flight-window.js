import {forecast,sectionLead} from './sections.js'

// Reuse the tree section forecast, extended by the worker and visibility
// window for larger structures. Carry both trajectories through a bank.
export function tracks(p,latency=150,wind){
 const eta=sectionLead(latency)
 const lead=Math.min(3.5,2+Math.max(0,eta-.60))
 const points=[p]
 for(const v of forecast(p,latency,wind)){
   const t=Math.min(lead/eta,280/Math.max(1,Math.hypot(...v)))
   points.push({x:p.x+v[0]*t,y:p.y+v[1]*t,z:p.z+v[2]*t})
 }
 return points
}
export function windowFor(w,points){
 const bands=points.map(p=>Math.min(w.sections-1,Math.max(0,Math.floor((w.top-p.y)/w.height))))
 return {bands,first:Math.max(0,Math.min(...bands)-4),end:Math.min(w.sections,Math.max(...bands)+5)}
}
