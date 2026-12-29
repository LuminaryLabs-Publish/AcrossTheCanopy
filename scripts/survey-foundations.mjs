// Compact, browser-readable projection of the accepted factory checkpoint.
// Store the census, never a baked mesh or a second set of scene positions.
import {unpack} from '../source/src/living/planet-history.js'
import {readBands,cell} from '../source/src/living/forest-globe.js'
import {readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
export function project(s){
 const rows=unpack(s)
 if(s.step!==10||s.generations!==160||s.count!==10000)throw Error('Expected the final century-scale checkpoint')
 const width=32,pitch=416,z0=-2016
 const buckets=Array.from({length:width*width},()=>[])
 const keys=['water','heat','nutrient','support','trait','level','buried','fire','compact','void','wind','vitality']
 const scales={level:800,buried:1800}
 for(const r of rows){
   const x=Math.floor(r.x/pitch)+16,z=Math.floor((r.z-z0)/pitch)+16
   if(x>=0&&x<width&&z>=0&&z<width)buckets[z*width+x].push(r)
 }
 const pixels=readBands(s.globe.frames.at(-1)),i=cell(0,0)*4
 const nearby=Array.from(pixels.slice(i,i+4))
 const data=Buffer.alloc(buckets.length*(keys.length+1))
 let valid=0
 buckets.forEach((b,j)=>{
    if(!b.length)return
    valid++
    const at=j*(keys.length+1)
    data[at]=Math.min(255,b.length)
    keys.forEach((k,l)=>{data[at+l+1]=Math.round(Math.min(1,b.reduce((a,r)=>a+r[k],0)/b.length/(scales[k]??1))*255)})
 })
 return {version:1,seed:s.seed,hash:s.digest,generation:s.generations,count:s.count,years:s.stats.years,
   width,pitch,z0,keys,valid,nearby,data:data.toString('base64')}
}
export async function growSurvey(){
 const {worldFactory}=await import('../source/production/world.mjs')
 const home=JSON.parse(readFileSync('.agent/evidence/ocean-checkpoint.json')).input
 const runner=worldFactory()
 const result=await runner.wood('PlanetHistory',{...home,history:{step:10,placement:'habitat',fromSeed:true}})
 console.log(result.wood.stats)
 if(result.wood.stats.regrowing<500)throw Error('Survey cannot sustain renewal')
 return result.wood
}
if(import.meta.url===pathToFileURL(resolve(process.argv[1]??'.')).href){
 const archived=process.argv.includes('--archive')
 const s=archived?JSON.parse(readFileSync('evidence/Planet/P10.json')):await growSurvey()
 const reference=JSON.parse(readFileSync('.agent/evidence/planet.json')).passes.at(-1)
 if(archived&&s.digest!==reference.hash)throw Error('History receipt changed')
 const map=project(s)
 if(!archived){
   writeFileSync('evidence/Foundations/ecological.json',JSON.stringify(s)+'\n')
   writeFileSync('source/data/substrate.json',JSON.stringify(map,null,2)+'\n')
 }
 console.log(map.valid,map.hash)
}
