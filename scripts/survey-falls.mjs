import {readFileSync,writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {unpack} from '../source/src/living/planet-history.js'
import {rimwatch} from '../source/src/living/rimwatch.js'
export function falls(file){
 const w=rimwatch(file.seed),m=v=>Math.round(v*100)/100,rows=[]
 unpack(file).forEach((r,i)=>{
   const d=Math.hypot(r.x-w.x,r.z-w.z)
   if(d>1070||d<r.aperture||r.height<100||r.rot<.3||r.level<116||r.loss>=r.mass)return
   const angle=Math.atan2(r.x-w.x,r.z-w.z)/(2*Math.PI)
   const sector=Math.floor(((angle+1)%1)*w.stems)
   rows.push([i,sector,...[r.level-r.buried,r.height,r.radius,r.rot,r.drift,r.young/r.mass,
     r.food/r.mass,r.mass-r.loss,r.compact].map(m)])
 })
 return {hash:file.digest,seed:file.seed,rows}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const file=JSON.parse(readFileSync(process.argv[2]??'evidence/Foundations/ecological.json'))
 const stack=falls(file)
 writeFileSync(new URL('../source/data/fallen.json',import.meta.url),JSON.stringify(stack)+'\n')
 console.log(stack.rows.length,'fallen candidates')
}
