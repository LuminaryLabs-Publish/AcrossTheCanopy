// Project provider results to small support records. No baked meshes.
import {writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
export function bearings({Root,Trunk}){
 const hosts=new Map(Root.trees.map(t=>[t.id,t]))
 return {version:1,seed:Root.seed,centre:Root.centre,rows:Trunk.trees.map(({host,capacity,weak,support,radius})=>{
   const {at,habitat}=hosts.get(host)
   return {host,at,habitat,capacity,weak,radius,uptake:support.uptake,balance:support.balance}
 })}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const {worldFactory}=await import('../source/production/world.mjs')
 const r=await worldFactory().trunks({seed:41731,address:[0,0,-18]})
 const b=bearings({Root:r.roots,Trunk:r.trunks})
 writeFileSync(new URL('../source/data/bearings.json',import.meta.url),JSON.stringify(b)+'\n')
 console.log(r.stages,b.rows.length,b.centre)
}
