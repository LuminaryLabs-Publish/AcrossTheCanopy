// Local stop/reopen tool. Stop at FungalOcean or continue through Root.
import {gzipSync} from 'node:zlib'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {worldFactory} from '../source/production/world.mjs'
import {digest} from '../source/production/runtime.mjs'
import {NEXUS_COMMIT} from '../source/src/game/content.js'
import {planet,unit} from '../source/src/living/planet.js'
import {resources,colonySite,hydrology,column,clearance} from '../source/src/living/fungal-ocean.js'
import {oceanPage} from './ocean-view.mjs'

const hash=value=>digest(JSON.stringify(value))
const home={seed:planet.homeSeed,address:[0,0,planet.skywells.offset/planet.cellMetres[2]]}
export async function checkpoint(config={}){
  const resume=config.schema==='canopy.ocean/3'
  if(config.schema&&!resume)throw Error('Expected a v3 ocean checkpoint. For earlier versions supply the saved input object.')
  const input=resume?config.input:config
  if(!input||Array.isArray(input)||typeof input!=='object'||
     Object.keys(input).some(k=>!['seed','address','ocean'].includes(k)))throw Error('Expected seed, address and ocean controls')
  const job={...home,...input}
  if(!Number.isSafeInteger(job.seed)||!Array.isArray(job.address)||job.address[1]!==0||
      job.address.some(n=>!Number.isSafeInteger(n)||Math.abs(n)>1e6))throw RangeError('Invalid ocean chart location')
  const {ocean,stages,receipt}=await worldFactory().ocean(job)
  const result={schema:'canopy.ocean/3',engine:NEXUS_COMMIT,input:job,stages,ocean,
    output:receipt.output,patchHash:hash(oceanPatch(ocean))}
  if(resume&&hash(config)!==hash(result))throw Error('Ocean checkpoint mismatch: input, output or provider changed')
  return result
}

// RG = signed current, B = food, A = mat. Shared endpoints across adjacent tiles.
export function oceanPatch(ocean,n=512,pitch=3){
  const width=n+1,half=n*pitch/2,[cx,cz]=ocean.centre
  const data=Buffer.alloc(width*width*4),sites=[]
  let j=0
  for(let k=0;k<=n;k++)for(let i=0;i<=n;i++){
    const s=resources(ocean,cx+i*pitch-half,cz+k*pitch-half)
    data[j++]=Math.round(255*unit(s.vx/6+.5))
    data[j++]=Math.round(255*unit(s.vz/6+.5))
    data[j++]=Math.round(255*s.food)
    data[j++]=Math.round(255*s.mat)
  }
  for(let k=Math.floor((cz-half)/36);k<=Math.floor((cz+half)/36);k++)
    for(let i=Math.floor((cx-half)/36);i<=Math.floor((cx+half)/36);i++){
      const f=colonySite(ocean,i,k)
      if(f&&f.x>=cx-half&&f.x<cx+half&&f.z>=cz-half&&f.z<cz+half)sites.push(f)
    }
  // Include every level in the replay check, beyond the surface texture.
  const transect=[]
  for(let depth=0;depth<=ocean.network.tier*ocean.network.levels;depth+=8){
    const line=[]
    for(let x=-240;x<=240;x+=24)line.push(clearance(ocean,column(ocean,cx+x,cz),-depth))
    transect.push(line)
  }
  return {width,half,sites,sectionHash:hash(transect),field:data.toString('base64')}
}


// Trilinear brick sampled at identical signed positions by the inspector.
export function bakeVolume(ocean,half=768,step=8){
  const {tier,levels}=ocean.network,top=80,bottom=-tier*levels-64
  const size=1+2*half/step,slices=1+(top-bottom)/step
  const data=Buffer.alloc(size*size*slices),heat=Buffer.alloc(size*size)
  const [cx,cz]=ocean.centre
  const layers=Array.from({length:slices},(_,j)=>hydrology(ocean,top-j*step))
  for(let k=0;k<size;k++)for(let i=0;i<size;i++){
    const c=column(ocean,cx+i*step-half,cz+k*step-half)
    const start=k*size+i
    heat[start]=Math.round(255*c.heat)
    for(let j=0;j<slices;j++){
      const d=clearance(ocean,c,top-j*step,layers[j])
      data[start+j*size*size]=Math.round(Math.min(255,Math.max(0,128+2*d)))
    }
  }
  return {size,slices,top,step,hash:digest(data),heat:heat.toString('base64'),
    brick:gzipSync(data,{level:2}).toString('base64')}
}

// Recheck the persisted ocean before accepting the next production stop.
// The three-step Sequence also reconstructs the same field independently.
export async function rootCheckpoint(source){
  const resume=source?.schema==='canopy.root/1'
  const first=await checkpoint(resume?source.parent:source)
  const run=await worldFactory().roots(first.input)
  if(hash(first.ocean)!==hash(run.ocean))throw Error('Root received a different ocean')
  const result={schema:'canopy.root/1',parent:first,stages:run.stages,roots:run.roots,output:run.receipt.output}
  if(resume&&hash(source)!==hash(result))throw Error('Root checkpoint mismatch')
  return result
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const [dir,recipe,mode,...rest]=process.argv.slice(2)
  if(!dir||rest.length||mode&&mode!=='--roots')throw Error('Usage: node scripts/ocean.mjs evidence/ocean [recipe.json or checkpoint.json] [--roots]')
  const input=recipe?JSON.parse(readFileSync(recipe,'utf8')):{}
  const rooted=mode==='--roots'||input.schema==='canopy.root/1'
  const stop=rooted?rootCheckpoint:checkpoint
  const saved=await stop(input),first=saved.parent??saved
  const patch=oceanPatch(first.ocean)
  if(hash(patch)!==first.patchHash)throw Error('Ocean patch mismatch')
  const volume=bakeVolume(first.ocean,patch.half)
  const html=oceanPage(saved,{...patch,volume})
  mkdirSync(dir,{recursive:true})
  const file=resolve(dir,'checkpoint.json')
  writeFileSync(file,JSON.stringify(saved,null,2)+'\n')
  await stop(JSON.parse(readFileSync(file,'utf8')))
  writeFileSync(resolve(dir,'Fungal-Ocean.html'),html)
  if(rooted)console.log(saved.roots.trees.length,'bases',saved.roots.paths.length,'paths')
  console.log(saved.stages,saved.output,patch.sites.length,'colonies',hash(patch),'volume',volume.hash)
}
