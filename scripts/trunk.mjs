// Stop at Trunk, using a verified Root checkpoint. The parent is kept intact.
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {worldFactory} from '../source/production/world.mjs'
import {digest} from '../source/production/runtime.mjs'
import {rootCheckpoint,oceanPatch,bakeVolume} from './ocean.mjs'
import {oceanPage} from './ocean-view.mjs'

const hash=v=>digest(JSON.stringify(v))
export async function trunkCheckpoint(saved){
  const resume=saved?.schema==='canopy.trunk/1'
  const parent=resume?saved.parent:saved
  if(parent?.schema!=='canopy.root/1')throw Error('Provide a saved Root or Trunk checkpoint')
  await rootCheckpoint(parent)
  const run=await worldFactory().trunks(parent.parent.input)
  if(hash(run.roots)!==hash(parent.roots)||hash(run.ocean)!==hash(parent.parent.ocean))
    throw Error('Trunk received different parent data')
  const result={schema:'canopy.trunk/1',parent,stages:run.stages,trunks:run.trunks,output:run.receipt.output}
  if(resume&&hash(result)!==hash(saved))throw Error('Trunk checkpoint mismatch')
  return result
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const [dir,source]=process.argv.slice(2)
  if(!dir||!source)throw Error('Usage: node scripts/trunk.mjs output-directory root-or-trunk-checkpoint.json')
  const saved=await trunkCheckpoint(JSON.parse(readFileSync(source,'utf8')))
  const parent=saved.parent.parent
  const patch=oceanPatch(parent.ocean)
  if(hash(patch)!==parent.patchHash)throw Error('Ocean patch mismatch')
  const volume=bakeVolume(parent.ocean,patch.half)
  const html=oceanPage(saved,{...patch,volume})
  mkdirSync(dir,{recursive:true})
  const json=resolve(dir,'checkpoint.json')
  if(resolve(source)===json)throw Error('Use a separate directory to preserve the input checkpoint')
  writeFileSync(json,JSON.stringify(saved,null,2)+'\n')
  await trunkCheckpoint(JSON.parse(readFileSync(json,'utf8')))
  writeFileSync(resolve(dir,'Trunks.html'),html)
  console.log(saved.stages,saved.output,saved.trunks.trees.length,'hosts',saved.trunks.years,volume.hash)
}