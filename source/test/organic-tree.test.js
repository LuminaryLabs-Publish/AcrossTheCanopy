import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {worldFactory} from '../production/world.mjs'
import {inspectSkeleton,connectionPlan,inspectWhorls} from '../src/regions/tree-connections.js'
import {sectionMesh} from '../src/regions/sections.js'
import {makeConfig,siteAt} from '../src/regions/atlas.js'
import {currentRecipe} from '../src/living/foundations.js'
import {createTerrain} from '../src/regions/routes.js'
import {streamMeshes} from '../src/regions/cell.js'
import {timber} from '../src/regions/timber.js'
import {planCanopy,canopyMesh} from '../src/regions/dense.js'
import {blueprint} from '../src/regions/sections.js'
const cfg=makeConfig(41731,currentRecipe),ter=createTerrain(cfg)

const address=[10,-2,-18],site=siteAt(cfg,...address)
const record=ter.terrain(site,1), {stand}=record
const plan=planCanopy(site,stand),shape=blueprint(site,stand)
const sha=m=>createHash('sha256').update(m).digest('hex')
test('Glass Ferns keeps every socket, support and cross-section boundary',()=>{
  const a=inspectSkeleton(stand,shape),c=connectionPlan(stand,plan)
  assert.equal(a.axes+a.seams,shape.sections.length)
  assert.equal(a.saplings,c.rootPads)
  assert.ok(c.collars>=a.branches&&c.rootPads>0)
  const broken=structuredClone(shape)
  const s=broken.sections.find(s=>s.id.endsWith('/span/4'))
  s.points[0]=s.points[0].map(v=>v+.1)
  assert.throws(()=>inspectSkeleton(stand,broken),/seam/)
  const wrong=structuredClone(plan)
  wrong.buds[0].at[0]++
  assert.throws(()=>connectionPlan(stand,wrong),/foliage/)
  wrong.roots[0].host='unknown'
  wrong.buds=plan.buds
  assert.throws(()=>connectionPlan(stand,wrong),/child/)
})
test('Two near levels have one crown owner, no opaque rosettes and bounded cutouts',()=>{
  const bud=plan.buds.find(b=>b.id===site.id+'/giant1/limb9')
  assert.ok(bud.r>8)
  for(const lod of [0,1]){
    const wood=timber(site,stand,lod,true)
    for(let i=8;i<wood.length;i+=30)assert.ok(wood[i]!==4&&wood[i]!==35)
    const canopy=canopyMesh({...plan,buds:[bud]},lod)
    const r=inspectWhorls(canopy)
    assert.ok(r.planes>20&&r.width<=1.561&&!r.closed)
    const v=canopy.findIndex((x,k)=>k%10===8&&x>=31&&x<=34)-8
    assert.ok(v>=0)
    canopy[v]+=8
    assert.throws(()=>inspectWhorls(canopy),/Oversized/)
  }
  for(const s of shape.sections){
    const near=sectionMesh(s,0)
    assert.ok(near.every(Number.isFinite)&&near.byteLength<=65536)
    assert.equal(sha(near),sha(sectionMesh(s,0)))
  }
})
test('The three Monarch projections retain the blueprint and publish live stream geometry',async()=>{
  const input={address,seed:41731,day:1,size:64}
  const runner=worldFactory()
  const a=await runner.tree('TreeBlueprint',input)
  const b=await runner.tree('Vegetation',input)
  const c=await runner.tree('TreeSection',input)
  assert.ok(!a.assets.Vegetation&&!b.assets.TreeConnections)
  assert.deepEqual(a.assets.TreeBlueprint.sections,shape.sections)
  assert.equal(a.assets.TreeBlueprint.skeleton,b.assets.Vegetation.skeleton)
  assert.equal(b.assets.Vegetation.skeleton,c.assets.TreeConnections.skeleton)
  assert.deepEqual(b.assets.Vegetation.canopy,c.assets.Vegetation.canopy)
  for(const lod of [0,1,2]){
    const live=streamMeshes(cfg,site,record,lod)
    assert.equal(sha(live.wood),c.assets.TreeConnections.wood[lod].sha256)
    assert.equal(sha(live.canopy),c.assets.Vegetation.canopy.find(m=>m.id==='canopy-'+lod).sha256)
  }
  await assert.rejects(async()=>runner.tree('unknown',input),/Unknown tree stop/)
})
