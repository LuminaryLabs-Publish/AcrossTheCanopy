import test from 'node:test'
import assert from 'node:assert/strict'
import {worldFactory} from '../production/world.mjs'
import {loadDocuments} from '../production/runtime.mjs'
import {inspectOcean,matSurface} from '../src/living/fungal-ocean.js'
import {rootNetwork,drainDistance} from '../src/living/root-network.js'
import {checkpoint,rootCheckpoint} from '../../scripts/ocean.mjs'

const origin={seed:41731,address:[0,0,-18]}
const settings=loadDocuments().get('Root').steps[0].config
const field=(job=origin)=>worldFactory().ocean(job).then(r=>r.ocean)
const grow=(o,params={})=>rootNetwork({FungalOcean:o,job:{seed:o.seed}},{...settings,...params})

test('Root consumes the checkpoint, stops before trees, replays, and rejects altered receipts',async()=>{
  const first=await checkpoint(origin)
  const second=await rootCheckpoint(first)
  assert.deepEqual(second.parent,first)
  assert.deepEqual(second.stages,['Planet','FungalOcean','Root'])
  const copy=JSON.parse(JSON.stringify(second))
  assert.deepEqual(await rootCheckpoint(copy),second)
  copy.roots.paths[0].points[0][0]++
  await assert.rejects(rootCheckpoint(copy),/mismatch/)
  copy.parent.ocean.datum++
  await assert.rejects(rootCheckpoint(copy),/mismatch/)
})

test('Root and FungalOcean validate their own settings and ports',async()=>{
  const docs=loadDocuments(),r=docs.get('Root').steps[0]
  const f=docs.get('FungalOcean').steps[0]
  r.config.minScore=1
  assert.equal((await worldFactory(docs).roots(origin)).roots.trees.length,0)
  r.config.spacing=r.config.cell+1
  assert.throws(()=>worldFactory(docs).preflight(origin),/root ecology/)
  r.config.spacing=140
  f.config.fogDensity=-1
  assert.throws(()=>worldFactory(docs).preflight(origin),/mycelium surface/)
  f.config.fogDensity=1
  r.bind.FungalOcean='input.job'
  await assert.rejects(worldFactory(docs).roots(origin),/Unresolved input Root/)
})

test('Roots respond to heat, food and available mat, independently of the surface palette',async()=>{
  const ocean=await field(),normal=grow(ocean)
  assert.ok(normal.trees.length>0)
  const recolored={...ocean,style:{substrate:[0,0,0],fogDensity:0}}
  assert.deepEqual(grow(recolored),normal)
  for(const ocean of [{supply:0},{maturity:0}]){
    const bare=grow(await field({...origin,ocean}))
    assert.deepEqual(bare.trees,[])
    assert.deepEqual(bare.paths,[])
  }
  const scarce=grow(await field({...origin,ocean:{supply:.48}}))
  assert.ok(scarce.trees.length<normal.trees.length)
  const other=grow(ocean,{preferredHeat:.76})
  assert.notDeepEqual(other.trees.map(t=>t.at),normal.trees.map(t=>t.at))
})

test('Neighbouring chart crops share identical anchors and paths',async()=>{
  const a=grow(await field()),b=grow(await field({...origin,address:[-1,0,-18]}))
  const shared=a.trees.filter(t=>t.at[0]<b.centre[0]+768)
  assert.ok(shared.length>0)
  assert.deepEqual(shared,b.trees.filter(t=>t.at[0]>=a.centre[0]-768))
  const shape=(o,id)=>o.paths.filter(p=>p.host===id).map(p=>p.points)
  for(const t of shared)assert.deepEqual(shape(a,t.id),shape(b,t.id))
})

test('All paths connect. Bases hold, feeders reach water and shafts stay clear',async()=>{
  for(const seed of [41731,0,59,101]){
    const o=await field({...origin,seed}),r=grow(o)
    const ids=new Set(r.trees.map(t=>t.id))
    assert.ok(ids.size>0)
    assert.equal(ids.size,r.trees.length)
    for(const t of r.trees){
      const [x,y,z]=t.at
      assert.ok(Math.abs(matSurface(o,x,z)-y)<.01)
      assert.equal(inspectOcean(o,x,y-2,z).material,'mycelium')
      for(const u of r.trees)if(u!==t)assert.ok(Math.hypot(u.at[0]-x,u.at[2]-z)>=settings.spacing)
    }
    const layers=new Set()
    for(const [i,p] of r.paths.entries()){
      assert.ok(ids.has(p.host))
      if(p.kind==='tap')assert.equal(p.parent,null)
      else{
        assert.ok(p.parent<i)
        const parent=r.paths[p.parent]
        assert.equal(parent.host,p.host)
        assert.deepEqual(p.points[0].slice(0,3),parent.points[p.join].slice(0,3))
      }
      const end=inspectOcean(o,...p.points.at(-1).slice(0,3))
      if(['feeder','uptake'].includes(p.kind)){
        assert.equal(end.material,'water')
        layers.add(end.layer)
      }
      assert.notEqual(end.material,'air',p.host+' '+p.kind+' ends in air')
      for(const [j,b] of p.points.entries()){
        assert.ok(b.every(Number.isFinite)&&b[3]>0)
        const a=p.points[Math.max(0,j-1)]
        const count=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2])/3))
        for(let k=1;k<=count;k++){
          const v=n=>a[n]+(b[n]-a[n])*k/count
          assert.ok(drainDistance(o,v(0),v(1),v(2))>39+v(3))
        }
      }
    }
    if(seed===41731)assert.equal(layers.size,o.network.levels)
  }
})
