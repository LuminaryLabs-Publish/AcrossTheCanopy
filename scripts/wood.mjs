import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {worldFactory} from '../source/production/world.mjs'
import {digest} from '../source/production/runtime.mjs'
import {oceanPatch,bakeVolume} from './ocean.mjs'
import {oceanPage} from './ocean-view.mjs'

export const hash=x=>digest(JSON.stringify(x))
export function frame(asset,label){
  const trees=asset.logs.map(l=>{
    const path=l.points.map((p,i)=>{
      const v=l.sections[Math.min(i,l.sections.length-1)]
      return [...p.slice(0,4),v.cover??0,v.rot??0,Math.max(.00001,v.ratio)]
    })
    const height=path.slice(1).reduce((s,b,i)=>s+Math.hypot(...b.slice(0,3).map((x,j)=>x-path[i][j])),0)
    return {id:l.id,path,height,phase:l.phase,direction:l.direction}
  })
  for(const t of asset.stems??[]){
    for(const [i,path] of [t.path,...t.roots].entries()){
      trees.push({id:t.id+'/'+i,root:true,start:t.path[0],phase:t.phase+i,direction:t.phase,height:i?t.height*.12:t.height,path:path.map(q=>[...q,0,-1,0])})
    }
  }
  return {trees,grow:!!asset.stems,year:asset.year,label,note:asset.note??(trees.length+' fallen logs  /  '+asset.summary.sections+' sections')}
}
export async function runWood(source,id,runner=worldFactory()){
  const parent=JSON.parse(source)
  if(parent.schema!=='canopy.trunk/1')throw Error('Expected a saved Trunk/1')
  const root=parent.parent
  const result=await runner.wood(id,root.parent.input)
  const {assets,stages,wood}=result
  if(hash(assets.Trunk)!==hash(parent.trunks)||hash(assets.Root)!==hash(root.roots)||
     hash(assets.FungalOcean)!==hash(root.parent.ocean))throw Error('Saved parent changed')
  const receipts=Object.fromEntries(stages.slice(4).map(s=>[s,hash(assets[s])]))
  const checkpoint={schema:'canopy.wood/1',source:digest(source),stages,receipts,output:result.receipt.output,wood}
  return {parent,assets,checkpoint}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const [id,src,dir]=process.argv.slice(2)
  if(!dir)throw Error('Usage: node scripts/wood.mjs factory trunk.json directory')
  const bytes=readFileSync(src)
  const {parent,assets,checkpoint:saved}=await runWood(bytes,id)
  const ocean=parent.parent.parent.ocean
  const patch=oceanPatch(ocean)
  if(hash(patch)!==parent.parent.parent.patchHash)throw Error('Ocean patch changed')
  const stops=saved.stages.slice(4)
  mkdirSync(dir,{recursive:true})
  for(const prior of stops.slice(0,-1)){
    const file=resolve(dir,prior+'.json')
    if(existsSync(file)){
      const old=JSON.parse(readFileSync(file))
      if(old.source!==saved.source||hash(old.wood)!==saved.receipts[prior])throw Error('Earlier stop changed '+prior)
    }
  }
  const frames=stops.map(k=>{
    if(k!=='WoodValidation')return frame(assets[k],k.slice(4))
    const f=frame(assets.WoodRenewal,'Validation')
    f.grow=false
    f.note=assets[k].pins.length+' verified bearings  /  brighter bands carry more weight'
    for(const tree of f.trees){
      if(tree.root)continue
      const bearings=assets[k].pins.filter(b=>b.id===tree.id)
      for(const [j,p] of tree.path.entries()){
        const force=Math.max(0,...bearings.map(b=>b.force*Math.exp(-Math.abs(j-b.at))))
        p[6]=-Math.min(1,Math.log1p(force)/6)
      }
    }
    return f
  })
  if(assets.WoodCollapse){
    const d=frames.find(f=>f.label==='Decay')
    const c=frames.find(f=>f.label==='Collapse')
    const bodies=new Map(d.trees.map(t=>[t.id,t]))
    const erosion=assets.WoodCollapse.erosion
    c.motion=assets.WoodCollapse.history.map(h=>h.poses.map(([id,start,n,a,b,y,z])=>{
      const t=bodies.get(id),src=t.path.slice(start,start+n+1)
      const path=src.map((p,i)=>{
        const curve=p[1]-src[0][1]*(1-i/n)-src[n][1]*i/n
        return [p[0],curve+a+(b-a)*i/n,p[2],p[3]*(1-erosion*p[5]),...p.slice(4),curve+y+(z-y)*i/n]
      })
      return {...t,path,height:t.height*n/(t.path.length-1)}
    }))
  }
  const camera=[235,246,-176,.82,-.43]
  parent.trunks.book={source:saved.source,camera,frames}
  const volume=bakeVolume(ocean,patch.half)
  const page=oceanPage(parent,{...patch,volume})
  const out=resolve(dir,id+'.json')
  if(resolve(src)===out)throw Error('Input path protected')
  writeFileSync(out,JSON.stringify(saved)+'\n')
  if(hash(JSON.parse(readFileSync(out)))!==hash(saved))throw Error('Disk replay mismatch')
  writeFileSync(resolve(dir,id+'.html'),page)
  console.log(id,saved.source,saved.output,saved.wood.summary)
}
