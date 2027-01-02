// Audit just the added layers, then compare streamed bytes with Monarch receipts.
// Run after building the client. No change to save data or the canonical roster.
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {sha} from '../app/store.mjs'
import {worldFactory} from '../../source/production/world.mjs'
import {buildId} from '../../source/build-id.mjs'
import {makeConfig,siteAt} from '../../source/src/regions/atlas.js'
import {currentRecipe} from '../../source/src/living/foundations.js'
import {createTerrain} from '../../source/src/regions/routes.js'
import {streamMeshes} from '../../source/src/regions/cell.js'
import {inspectWeave,growthFrame,connectedFrame,growthSlots,room} from '../../source/src/regions/woven.js'
import {planCanopy} from '../../source/src/regions/dense.js'

const seed=41731,cfg=makeConfig(seed,currentRecipe),ter=createTerrain(cfg)
const totals={cells:0,beds:0,dead:0,sprouts:0,curtains:0,links:0,bridges:0,mats:0}
let minimum=Infinity,leaves=0
for(let x=-6;x<=6;x++)for(let z=-4;z<=4;z++)for(const y of [0,-2,-6]){
  const s=siteAt(cfg,x,y,z),stand=ter.terrain(s,1).stand
  const w=planCanopy(s,stand).weave,q=inspectWeave(s,stand,w)
  for(const k of Object.keys(totals))totals[k]+=k==='cells'?1:q[k]
  for(const data of [growthFrame(w,0),connectedFrame(w,0)]){
    for(let i=0;i<data.length;i+=10){
      const bound=room(s,data.subarray(i,i+3))
      if(!(bound>=0))throw Error('Structural clearance '+s.id)
      minimum=Math.min(minimum,bound)
    }
  }
  const slots=growthSlots(w)
  for(let i=0;i<slots.length;i+=7){
    if(!(room(s,slots.subarray(i,i+3))>=slots[i+3]))throw Error('Growth clearance '+s.id)
    leaves++
  }
}
assert.equal(totals.cells,351)
assert.ok(totals.mats>0&&totals.dead>0&&totals.bridges>0)
const address=[10,-2,-18],site=siteAt(cfg,...address)
const factory=worldFactory(),history=[]
for(const day of [1,61,1]){
  const record=createTerrain(cfg).terrain(site,day)
  const {assets:a}=await factory.tree('TreeSection',{seed,day,address,size:64})
  const w=planCanopy(site,record.stand).weave
  const hashes=[]
  assert.equal(sha(growthFrame(w,0,false)),a.TreeBlueprint.supports.sha256)
  assert.equal(sha(growthSlots(w,false)),a.Vegetation.clusters.sha256)
  for(const lod of [0,1,2]){
    let slots
    const m=streamMeshes(cfg,site,record,lod,data=>slots=data)
    const match=(key,rows,value)=>{
      assert.equal(sha(value),rows.find(r=>r.id===key+'-'+lod).sha256,key+' level '+lod)
      hashes.push(sha(value))
    }
    match('canopy',a.Vegetation.canopy,m.canopy)
    if(lod===2){assert.equal(slots,undefined);continue}
    match('runner',a.TreeConnections.runners,m.runners)
    assert.equal(sha(slots),a.TreeSection.clusters.sha256)
    hashes.push(sha(slots))
  }
  history.push({day,skeleton:a.TreeBlueprint.skeleton,sha:sha(JSON.stringify(hashes)),checks:hashes.length+2})
}
assert.deepEqual(history[0],history.at(-1))
assert.notEqual(history[0].sha,history[1].sha)
const folder='evidence/tree-pass02'
mkdirSync(folder,{recursive:true})
const result={build:buildId(),seed,address,totals,minimumWoodMargin:minimum,leafAnchors:leaves,history}
writeFileSync(folder+'/grid.json',JSON.stringify(result,null,2)+'\n')
console.log(totals,'minimum structural margin',minimum,'m',leaves,'anchors')
