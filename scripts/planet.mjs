import {readFileSync,existsSync,mkdirSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {performance} from 'node:perf_hooks'
import {worldFactory} from '../source/production/world.mjs'
import {digest} from '../source/production/runtime.mjs'
import {names,unpack,sha} from '../source/src/living/planet-history.js'
import {renderHistory} from './planet-view.mjs'
const base=fileURLToPath(new URL('../',import.meta.url))
export const folder=resolve(base,'evidence/Planet')
const read=p=>JSON.parse(readFileSync(p))
const path=i=>resolve(folder,'P'+String(i).padStart(2,'0'))
export async function producePass(step,write=false){
 const home=read(resolve(base,'.agent/evidence/ocean-checkpoint.json')).input
 const original=read(resolve(base,'.agent/evidence/wood.json'))
 const runner=worldFactory()
 const start=performance.now()
 const prev=path(step-1)+'.json'
 let previous=step>1&&existsSync(prev)?read(prev):undefined
 if(previous){
   const proof=resolve(base,'.agent/evidence/planet.json')
   const expected=existsSync(proof)&&read(proof).passes[step-2]
   if(expected&&expected.hash!==previous.digest)throw Error('Prior evidence changed')
 }
 let run
 for(let i=previous?step:1;i<=step;i++){
   run=await runner.wood('PlanetHistory',{...home,history:{step:i,placement:'archive',...(previous?{previous}:{})}})
   previous=run.wood
 }
 for(const [id,proof] of Object.entries(original.steps)){
   if(sha(run.assets[id])!==proof.hash)throw Error('Timber control drift '+id)
 }
 if(run.stages.some(s=>['Campaign','Branch','Leaf','FoliageCluster'].includes(s)))throw Error('Unexpected content')
 const saved=run.wood
 unpack(saved)
 if(write){
   mkdirSync(folder,{recursive:true})
   const file=path(step)
   const durationMs=Math.round(performance.now()-start)
   writeFileSync(file+'.json',JSON.stringify(saved)+'\n')
   const check=read(file+'.json')
   if(sha(check)!==sha(saved))throw Error('Saved state changed')
   writeFileSync(file+'.html',renderHistory(check,run.assets))
   const size=readFileSync(file+'.json').length
   writeFileSync(file+'-run.json',JSON.stringify({durationMs,size,output:run.receipt.output,control:original.source,anchor:saved.anchor,stages:run.stages}))
   console.log(names[step-1],saved.digest,saved.stats,{durationMs,size})
 }
 return saved
}
async function main(){
 const {call}=await import('../.agent/app/runtime.mjs')
 const step=Number(process.argv[2])
 const result=await call('factory',{factory:'PlanetHistory',step,run:true,output:true})
 if(!result.evidence.results.passed)throw Error('Kit failure')
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(e=>{console.error(e);process.exitCode=1})
