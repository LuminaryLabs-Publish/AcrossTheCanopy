import {test} from 'node:test'
import assert from 'node:assert/strict'
import {makeConfig,siteAt} from '../src/regions/atlas.js'
import {currentRecipe} from '../src/living/foundations.js'
import {createTerrain} from '../src/regions/routes.js'
import {streamMeshes} from '../src/regions/cell.js'
import {planCanopy,canopyRules,canopyMesh} from '../src/regions/dense.js'
import {growthFrame,growthSlots,connectedFrame,inspectWeave,room} from '../src/regions/woven.js'
import {createFoliageBatches,foliageTemplate} from '../src/regions/foliage-instances.js'

function specimen(i=10,j=-2,k=-18){
  const cfg=makeConfig(41731,currentRecipe)
  const site=siteAt(cfg,i,j,k),record=createTerrain(cfg).terrain(site,1)
  const {stand}=record,plan=planCanopy(site,stand)
  return {cfg,site,record,stand,plan,w:plan.weave}
}

test('biomass and runner contacts regenerate exactly on a fresh terrain and reject detached runners',()=>{
  const {site,stand,w}=specimen()
  const origin=inspectWeave(site,stand,w)
  assert.ok(origin.beds>0&&origin.bridges>0&&origin.curtains>0&&origin.sprouts>0)
  assert.ok(Math.abs(w.stored+w.decayed-w.packed)<1e-6)
  const other=specimen()
  assert.deepEqual(w,other.w)
  assert.deepEqual(growthSlots(w),growthSlots(other.w))
  const first=w.links[0]
  assert.throws(()=>inspectWeave(site,stand,{...w,links:[{...first,p:[0,0,0]}]}),/Broken runner/)
  assert.throws(()=>inspectWeave(site,stand,{...w,stored:w.stored+1}),/Biomass balance/)
  assert.throws(()=>inspectWeave(site,stand,{...w,beds:[{...w.beds[0],host:'missing'}]}),/Unsupported/)
})

test('biomass ledgers, overhead growth and occupied flight corridors are audited at multiple depths',()=>{
  let fallen=0,bridges=0
  for(const i of [-4,-2,0,2,4])for(const j of [0,-2,-6])for(const k of [-3,0,3]){
    const {w,site,stand}=specimen(i,j,k)
    const q=inspectWeave(site,stand,w)
    fallen+=q.dead;bridges+=q.bridges
    for(const model of [growthFrame(w,0),connectedFrame(w,0)]){
      for(let index=0;index<model.length;index+=10){
        if(!(room(site,model.subarray(index,index+3))>=0))assert.fail('Wood invaded lane at '+site.id)
      }
    }
    const slots=growthSlots(w)
    for(let i=0;i<slots.length;i+=7){
      assert.ok(slots[i+3]>0&&slots[i+3]<=4.201)
      assert.ok(room(site,slots.subarray(i,i+3))>=slots[i+3])
    }
  }
  assert.ok(fallen>0&&bridges>0)
})

test('section stream and Sequence share the same anchors at all near levels',()=>{
  const {cfg,record,site,plan,w}=specimen()
  assert.equal(canopyRules.detail.maxSections,54)
  assert.deepEqual(canopyRules.weave.distances,[15,77,166,1000])
  assert.ok(growthSlots(w).length>growthSlots(w,false).length)
  for(const level of [0,1,2]){
    let slots
    const m=streamMeshes(cfg,site,record,level,value=>slots=value)
    assert.deepEqual(m.canopy,canopyMesh(plan,level))
    if(level===2){assert.equal(slots,undefined);assert.equal(m.runners,undefined)}
    else{
      assert.deepEqual(m.runners,connectedFrame(w,level))
      assert.deepEqual(slots,growthSlots(w))
    }
  }
})

test('three distance bands use bounded instancing with a stable floating origin',()=>{
  const collect=createFoliageBatches()
  const slots=new Float32Array([0,0,-8,1,0,1,0, 0,0,-28,1,0,1,1, 0,0,-99,1,0,1,2,
    0,0,-169,1,0,1,0, 0,0,9,1,0,1,1])
  function packet(origin,growth=slots){
    const entry={growth,growthBase:origin}
    return {camera:{position:[0,0,0],fov:75},sunlight:{origin},visible:['a'],regions:new Map([['a',entry]])}
  }
  for(const origin of [[0,0,0],[500000,-30000,450000]]){
    const groups=collect(packet(origin),[0,0,-1])
    assert.deepEqual(groups.map(g=>g.used/6),[1,0,0,0,1,0,0,0,1])
    for(const t of [0,1,2]){
      const data=foliageTemplate(t,t)
      assert.ok(data.length%30===0&&data.every(Number.isFinite))
      if(t===0)for(let i=0;i<data.length;i+=60){
        assert.ok(Math.hypot(...[0,1,2].map(k=>data[i+50+k]-data[i+k]))*4.2<=1.56)
      }
    }
  }
  const many=new Float32Array(10000*7)
  for(let j=0;j<many.length;j+=7)many.set(slots.subarray(0,7),j)
  const g=collect(packet([0,0,0],many),[0,0,-1])
  assert.ok(g.reduce((sum,row)=>sum+row.used/6,0)<=canopyRules.weave.maxInstances)
})

test('worker placement is applied exactly once after a reserve hit or origin change',async()=>{
  const {remainingShift}=await import('../src/regions/cell-stream.js')
  const site={x:1280,y:-620,z:500},base=[1000,-700,500]
  const shift=remainingShift(site,base)
  assert.deepEqual(shift,[280,80,0])
  assert.deepEqual(remainingShift(site,base,shift),[0,0,0])
  assert.deepEqual(remainingShift(site,[1280,-620,500],shift),[-280,-80,0])
})
test('secondary admissions yield to a late frame or large cell and then resume',async()=>{
  const {secondaryWindow}=await import('../src/regions/flight-prefetch.js')
  const delay=secondaryWindow()
  assert.equal(delay(false,2,16),false)
  assert.equal(delay(false,1,980000),true)
  assert.equal(delay(false,1,980000),false)
  assert.equal(delay(true,2,0),true)
  assert.equal(delay(false,3,0),false)
  assert.equal(delay(false,7,0),true)
  assert.equal(delay(false,7,0),false)
})
